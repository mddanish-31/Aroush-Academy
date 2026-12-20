import "server-only";
import { createHash, createHmac } from "node:crypto";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

export type StorageFolder = "materials" | "submissions";

const STORAGE_KEY_RE = /^(materials|submissions)\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:pdf|png|jpe?g|docx|pptx))$/i;

export class PrivateStorageError extends Error {
  constructor(
    public readonly reason: "storage_unconfigured" | "storage_unavailable" | "invalid_key",
    message: string
  ) {
    super(message);
    this.name = "PrivateStorageError";
  }
}

export interface S3StorageConfig {
  mode: "s3";
  bucket: string;
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
}

export interface LocalStorageConfig {
  mode: "local";
  rootDir: string;
}

export type StorageBackendConfig = S3StorageConfig | LocalStorageConfig;

function readEnv(...names: string[]): string {
  for (const name of names) {
    const val = process.env[name]?.trim();
    if (val) return val;
  }
  return "";
}

export function isValidStorageKey(key: string): boolean {
  return STORAGE_KEY_RE.test(key);
}

export function parseStorageKeyParts(key: string): { folder: StorageFolder; fileName: string } | null {
  const match = STORAGE_KEY_RE.exec(key);
  if (!match) return null;
  return { folder: match[1] as StorageFolder, fileName: match[2] };
}

export function resolveLocalStorageRoot(): string {
  if (process.env.NODE_ENV === "production") {
    throw new PrivateStorageError("storage_unconfigured", "Private object storage credentials must be configured in production.");
  }
  const configured = readEnv("PRIVATE_STORAGE_DIR");
  const root = configured ? path.resolve(configured) : path.join(process.cwd(), ".aroush-private-storage");
  const publicDir = path.join(process.cwd(), "public");
  if (root === publicDir || root.startsWith(`${publicDir}${path.sep}`)) {
    throw new PrivateStorageError("storage_unconfigured", "Private storage directory must never be under public/.");
  }
  return root;
}

export function resolveStorageBackend(): StorageBackendConfig {
  const provider = readEnv("PRIVATE_STORAGE_PROVIDER").toLowerCase();
  const bucket = readEnv("PRIVATE_STORAGE_BUCKET", "S3_BUCKET", "R2_BUCKET");
  const endpoint = readEnv("PRIVATE_STORAGE_ENDPOINT", "S3_ENDPOINT", "R2_ENDPOINT");
  const accessKeyId = readEnv("PRIVATE_STORAGE_ACCESS_KEY_ID", "S3_ACCESS_KEY_ID", "AWS_ACCESS_KEY_ID");
  const secretAccessKey = readEnv("PRIVATE_STORAGE_SECRET_ACCESS_KEY", "S3_SECRET_ACCESS_KEY", "AWS_SECRET_ACCESS_KEY");
  const region = readEnv("PRIVATE_STORAGE_REGION", "S3_REGION", "AWS_REGION") || "auto";
  const hasAnyRemote = Boolean(bucket || endpoint || accessKeyId || secretAccessKey || (provider && provider !== "local"));

  if (hasAnyRemote && provider !== "local") {
    if (!bucket || !endpoint || !accessKeyId || !secretAccessKey) {
      throw new PrivateStorageError("storage_unconfigured", "Incomplete S3/R2 private object storage credentials.");
    }
    let parsedEndpoint: URL;
    try {
      parsedEndpoint = new URL(endpoint);
    } catch {
      throw new PrivateStorageError("storage_unconfigured", "Invalid private object storage endpoint URL.");
    }
    if (process.env.NODE_ENV === "production" && parsedEndpoint.protocol !== "https:") {
      throw new PrivateStorageError("storage_unconfigured", "Private object storage endpoint must use HTTPS in production.");
    }
    return {
      mode: "s3",
      bucket,
      endpoint: parsedEndpoint.origin + parsedEndpoint.pathname.replace(/\/+$/, ""),
      region,
      accessKeyId,
      secretAccessKey,
    };
  }

  if (process.env.NODE_ENV === "production") {
    throw new PrivateStorageError("storage_unconfigured", "Private object storage credentials must be configured in production.");
  }

  return { mode: "local", rootDir: resolveLocalStorageRoot() };
}

export function isS3StorageActive(): boolean {
  try {
    return resolveStorageBackend().mode === "s3";
  } catch {
    return false;
  }
}

function sha256Hex(data: Buffer | Uint8Array | string): string {
  return createHash("sha256").update(data).digest("hex");
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return createHmac("sha256", key).update(data, "utf8").digest();
}

function amzTimestamps(now = new Date()) {
  const iso = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  return { amzDate: iso, dateStamp: iso.slice(0, 8) };
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

function encodeS3Path(bucket: string, key: string): string {
  return `/${encodeRfc3986(bucket)}/${key.split("/").map(encodeRfc3986).join("/")}`;
}

function deriveSigningKey(secretAccessKey: string, dateStamp: string, region: string): Buffer {
  const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, "s3");
  return hmacSha256(kService, "aws4_request");
}

function buildS3ObjectUrl(cfg: S3StorageConfig, key: string): URL {
  const base = new URL(cfg.endpoint);
  const prefix = base.pathname.replace(/\/+$/, "");
  base.pathname = `${prefix}${encodeS3Path(cfg.bucket, key)}`;
  return base;
}

function signS3RequestHeaders(
  cfg: S3StorageConfig,
  method: "GET" | "HEAD" | "PUT" | "DELETE",
  key: string,
  payload: Buffer | Uint8Array | string,
  extraHeaders: Record<string, string> = {}
): { url: string; headers: Record<string, string> } {
  const target = buildS3ObjectUrl(cfg, key);
  const { amzDate, dateStamp } = amzTimestamps();
  const payloadHash = sha256Hex(payload);
  const headerEntries: Record<string, string> = {
    host: target.host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  for (const [k, v] of Object.entries(extraHeaders)) {
    headerEntries[k.toLowerCase()] = v.trim();
  }
  const sortedNames = Object.keys(headerEntries).sort();
  const canonicalHeaders = sortedNames.map((name) => `${name}:${headerEntries[name]}\n`).join("");
  const signedHeaders = sortedNames.join(";");
  const canonicalRequest = [method, target.pathname, "", canonicalHeaders, signedHeaders, payloadHash].join("\n");
  const scope = `${dateStamp}/${cfg.region}/s3/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256Hex(canonicalRequest)].join("\n");
  const signature = createHmac("sha256", deriveSigningKey(cfg.secretAccessKey, dateStamp, cfg.region))
    .update(stringToSign, "utf8")
    .digest("hex");

  headerEntries.authorization = `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
  return { url: target.toString(), headers: headerEntries };
}

export function createPresignedS3PutUrl(
  cfg: S3StorageConfig,
  key: string,
  contentType: string,
  expiresSeconds = 300
): string {
  if (!isValidStorageKey(key)) throw new PrivateStorageError("invalid_key", "Invalid storage key.");
  const target = buildS3ObjectUrl(cfg, key);
  const { amzDate, dateStamp } = amzTimestamps();
  const clampedExpiry = Math.max(30, Math.min(900, Math.floor(expiresSeconds)));
  const scope = `${dateStamp}/${cfg.region}/s3/aws4_request`;
  const params: [string, string][] = [
    ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
    ["X-Amz-Content-Sha256", "UNSIGNED-PAYLOAD"],
    ["X-Amz-Credential", `${cfg.accessKeyId}/${scope}`],
    ["X-Amz-Date", amzDate],
    ["X-Amz-Expires", String(clampedExpiry)],
    ["X-Amz-SignedHeaders", "content-type;host"],
  ];
  params.sort((a, b) => a[0].localeCompare(b[0]));
  const canonicalQuery = params.map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`).join("&");
  const canonicalHeaders = `content-type:${contentType.trim()}\nhost:${target.host}\n`;
  const canonicalRequest = ["PUT", target.pathname, canonicalQuery, canonicalHeaders, "content-type;host", "UNSIGNED-PAYLOAD"].join("\n");
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256Hex(canonicalRequest)].join("\n");
  const signature = createHmac("sha256", deriveSigningKey(cfg.secretAccessKey, dateStamp, cfg.region))
    .update(stringToSign, "utf8")
    .digest("hex");
  return `${target.origin}${target.pathname}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

async function resolveSafeLocalPath(rootDir: string, key: string): Promise<string> {
  const parts = parseStorageKeyParts(key);
  if (!parts) throw new PrivateStorageError("invalid_key", "Invalid storage key.");
  const resolved = path.resolve(rootDir, parts.folder, parts.fileName);
  const expectedBase = path.resolve(rootDir, parts.folder);
  if (!resolved.startsWith(`${expectedBase}${path.sep}`)) {
    throw new PrivateStorageError("invalid_key", "Storage path escape blocked.");
  }
  return resolved;
}

export async function putObjectToBackend(key: string, buffer: Buffer, contentType: string): Promise<void> {
  if (!isValidStorageKey(key)) throw new PrivateStorageError("invalid_key", "Invalid storage key.");
  const backend = resolveStorageBackend();
  if (process.env.NODE_ENV !== "production" && backend.mode === "local") {
    const filePath = await resolveSafeLocalPath(backend.rootDir, key);
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, buffer, { mode: 0o600 });
    return;
  }
  if (backend.mode === "local") {
    throw new PrivateStorageError("storage_unconfigured", "Private object storage credentials must be configured in production.");
  }
  const signed = signS3RequestHeaders(backend, "PUT", key, buffer, {
    "content-type": contentType,
    "content-length": String(buffer.byteLength),
  });
  let res: Response;
  try {
    res = await fetch(signed.url, { method: "PUT", headers: signed.headers, body: new Uint8Array(buffer) });
  } catch {
    throw new PrivateStorageError("storage_unavailable", "Unable to write object to private storage.");
  }
  if (!res.ok) {
    throw new PrivateStorageError("storage_unavailable", `Private storage upload failed (${res.status}).`);
  }
}

export async function getObjectFromBackend(key: string): Promise<Buffer | null> {
  if (!isValidStorageKey(key)) return null;
  const backend = resolveStorageBackend();
  if (process.env.NODE_ENV !== "production" && backend.mode === "local") {
    const filePath = await resolveSafeLocalPath(backend.rootDir, key);
    try {
      return await readFile(filePath);
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && (error as { code?: string }).code === "ENOENT") {
        return null;
      }
      throw new PrivateStorageError("storage_unavailable", "Unable to read private local storage.");
    }
  }
  if (backend.mode === "local") {
    throw new PrivateStorageError("storage_unconfigured", "Private object storage credentials must be configured in production.");
  }
  const signed = signS3RequestHeaders(backend, "GET", key, "");
  let res: Response;
  try {
    res = await fetch(signed.url, { method: "GET", headers: signed.headers });
  } catch {
    throw new PrivateStorageError("storage_unavailable", "Unable to read object from private storage.");
  }
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new PrivateStorageError("storage_unavailable", `Private storage read failed (${res.status}).`);
  }
  return Buffer.from(await res.arrayBuffer());
}

export async function headObjectInBackend(key: string): Promise<{ exists: boolean; sizeBytes?: number; contentType?: string }> {
  if (!isValidStorageKey(key)) return { exists: false };
  const backend = resolveStorageBackend();
  if (process.env.NODE_ENV !== "production" && backend.mode === "local") {
    const filePath = await resolveSafeLocalPath(backend.rootDir, key);
    try {
      const info = await stat(filePath);
      return info.isFile() ? { exists: true, sizeBytes: info.size } : { exists: false };
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && (error as { code?: string }).code === "ENOENT") {
        return { exists: false };
      }
      throw new PrivateStorageError("storage_unavailable", "Unable to stat private local storage.");
    }
  }
  if (backend.mode === "local") {
    throw new PrivateStorageError("storage_unconfigured", "Private object storage credentials must be configured in production.");
  }
  const signed = signS3RequestHeaders(backend, "HEAD", key, "");
  let res: Response;
  try {
    res = await fetch(signed.url, { method: "HEAD", headers: signed.headers });
  } catch {
    throw new PrivateStorageError("storage_unavailable", "Unable to verify private storage object.");
  }
  if (res.status === 404) return { exists: false };
  if (!res.ok) {
    throw new PrivateStorageError("storage_unavailable", `Private storage HEAD failed (${res.status}).`);
  }
  const len = Number(res.headers.get("content-length"));
  return {
    exists: true,
    sizeBytes: Number.isSafeInteger(len) && len >= 0 ? len : undefined,
    contentType: res.headers.get("content-type") ?? undefined,
  };
}

export async function deleteObjectFromBackend(key: string | null | undefined): Promise<void> {
  if (!key || !isValidStorageKey(key)) return;
  const backend = resolveStorageBackend();
  if (process.env.NODE_ENV !== "production" && backend.mode === "local") {
    const filePath = await resolveSafeLocalPath(backend.rootDir, key);
    await rm(filePath, { force: true });
    return;
  }
  if (backend.mode === "local") {
    throw new PrivateStorageError("storage_unconfigured", "Private object storage credentials must be configured in production.");
  }
  const signed = signS3RequestHeaders(backend, "DELETE", key, "");
  let res: Response;
  try {
    res = await fetch(signed.url, { method: "DELETE", headers: signed.headers });
  } catch {
    throw new PrivateStorageError("storage_unavailable", "Unable to delete object from private storage.");
  }
  if (!res.ok && res.status !== 404) {
    throw new PrivateStorageError("storage_unavailable", `Private storage delete failed (${res.status}).`);
  }
}
