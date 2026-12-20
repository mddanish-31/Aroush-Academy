import "server-only";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { signUploadIntentToken, verifyUploadIntentToken } from "./downloadToken";
import {
  createPresignedS3PutUrl,
  deleteObjectFromBackend,
  getObjectFromBackend,
  headObjectInBackend,
  isS3StorageActive,
  isValidStorageKey,
  putObjectToBackend,
  resolveLocalStorageRoot,
  resolveStorageBackend,
  type StorageFolder,
} from "./objectStorage";

export const PRIVATE_STORAGE_MAX_BYTES = 15 * 1024 * 1024;
export const SERVERLESS_PROXY_MAX_BYTES = 4 * 1024 * 1024;

const ALLOWED_MIME: Record<string, string[]> = {
  ".pdf": ["application/pdf"],
  ".png": ["image/png"],
  ".jpg": ["image/jpeg"],
  ".jpeg": ["image/jpeg"],
  ".docx": ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  ".pptx": ["application/vnd.openxmlformats-officedocument.presentationml.presentation"],
};

const DANGEROUS_ZIP_ENTRY_RE = /\.(?:exe|dll|bat|cmd|ps1|sh|js|vbs|jar|scr|msi|com|pif)$/i;

export interface ValidatedUpload {
  ext: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  buffer: Buffer;
}

export function getServerMultipartLimitBytes(): number {
  const configured = Number(process.env.PRIVATE_SERVER_UPLOAD_MAX_BYTES);
  if (Number.isSafeInteger(configured) && configured >= 256 * 1024 && configured <= PRIVATE_STORAGE_MAX_BYTES) {
    return configured + 256 * 1024;
  }
  const isServerless =
    isS3StorageActive() ||
    process.env.VERCEL === "1" ||
    Boolean(process.env.VERCEL_ENV);
  return (isServerless ? SERVERLESS_PROXY_MAX_BYTES : PRIVATE_STORAGE_MAX_BYTES) + 256 * 1024;
}

export function sanitizeDisplayFileName(rawName: string): string {
  const base = path.basename((rawName || "attachment").replace(/\\/g, "/")).replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "_").trim();
  if (!base || base === "." || base === "..") return "attachment";
  return base.slice(0, 120);
}

function validateOoxmlArchive(ext: ".docx" | ".pptx", buffer: Buffer): boolean {
  if (buffer.length < 64) return false;
  if (buffer[0] !== 0x50 || buffer[1] !== 0x4b || buffer[2] !== 0x03 || buffer[3] !== 0x04) return false;

  const minOffset = Math.max(0, buffer.length - 65557);
  let eocdOffset = -1;
  for (let i = buffer.length - 22; i >= minOffset; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      const commentLen = buffer.readUInt16LE(i + 20);
      if (i + 22 + commentLen <= buffer.length) {
        eocdOffset = i;
        break;
      }
    }
  }
  if (eocdOffset === -1) return false;

  const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
  const cdSize = buffer.readUInt32LE(eocdOffset + 12);
  const cdOffset = buffer.readUInt32LE(eocdOffset + 16);
  if (totalEntries === 0 || totalEntries > 10000 || cdSize === 0 || cdOffset + cdSize > eocdOffset) {
    return false;
  }

  let hasContentTypes = false;
  let hasRequiredFolder = false;
  let hasPrimaryXml = false;
  let pos = cdOffset;
  let seen = 0;

  while (seen < totalEntries && pos + 46 <= cdOffset + cdSize) {
    if (buffer.readUInt32LE(pos) !== 0x02014b50) return false;
    const nameLen = buffer.readUInt16LE(pos + 28);
    const extraLen = buffer.readUInt16LE(pos + 30);
    const commentLen = buffer.readUInt16LE(pos + 32);
    const localOffset = buffer.readUInt32LE(pos + 42);
    const nextPos = pos + 46 + nameLen + extraLen + commentLen;
    if (nextPos > cdOffset + cdSize || localOffset + 30 > cdOffset) return false;
    if (buffer.readUInt32LE(localOffset) !== 0x04034b50) return false;

    const entryName = buffer.toString("utf8", pos + 46, pos + 46 + nameLen);
    if (entryName.includes("..") || entryName.startsWith("/") || entryName.startsWith("\\") || DANGEROUS_ZIP_ENTRY_RE.test(entryName)) {
      return false;
    }
    if (entryName === "[Content_Types].xml") hasContentTypes = true;
    if (ext === ".docx") {
      if (entryName.startsWith("word/")) hasRequiredFolder = true;
      if (entryName === "word/document.xml" || (entryName.startsWith("word/") && entryName.endsWith(".xml"))) {
        hasPrimaryXml = true;
      }
    } else {
      if (entryName.startsWith("ppt/")) hasRequiredFolder = true;
      if (entryName === "ppt/presentation.xml" || (entryName.startsWith("ppt/") && entryName.endsWith(".xml"))) {
        hasPrimaryXml = true;
      }
    }
    pos = nextPos;
    seen++;
  }

  return seen === totalEntries && hasContentTypes && hasRequiredFolder && hasPrimaryXml;
}

function matchesMagicAndStructure(ext: string, buffer: Buffer): boolean {
  if (ext === ".pdf") {
    if (buffer.length < 10) return false;
    const header = buffer.subarray(0, 7).toString("ascii");
    if (!header.startsWith("%PDF-1.") && !header.startsWith("%PDF-2.")) return false;
    const tail = buffer.subarray(Math.max(0, buffer.length - 4096));
    return tail.includes(Buffer.from("%%EOF", "ascii"));
  }
  if (ext === ".png") {
    return (
      buffer.length >= 33 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a &&
      buffer.subarray(12, 16).toString("ascii") === "IHDR"
    );
  }
  if (ext === ".jpg" || ext === ".jpeg") {
    if (buffer.length < 12 || buffer[0] !== 0xff || buffer[1] !== 0xd8 || buffer[2] !== 0xff) {
      return false;
    }
    return buffer.subarray(Math.max(3, buffer.length - 128)).includes(Buffer.from([0xff, 0xd9]));
  }
  if (ext === ".docx" || ext === ".pptx") {
    return validateOoxmlArchive(ext, buffer);
  }
  return false;
}

export function validateUploadMetadata(
  rawName: string,
  mimeType: string,
  sizeBytes: number
): { ext: string; fileName: string; mimeType: string; sizeBytes: number } | null {
  if (!Number.isSafeInteger(sizeBytes) || sizeBytes <= 0 || sizeBytes > PRIVATE_STORAGE_MAX_BYTES) {
    return null;
  }
  const cleanName = sanitizeDisplayFileName(rawName);
  const ext = path.extname(cleanName).toLowerCase();
  const allowedMimes = ALLOWED_MIME[ext];
  if (!allowedMimes || !allowedMimes.includes(mimeType)) {
    return null;
  }
  return { ext, fileName: cleanName, mimeType, sizeBytes };
}

export function validateUploadBuffer(fileName: string, mimeType: string, buffer: Buffer): ValidatedUpload | null {
  const meta = validateUploadMetadata(fileName, mimeType, buffer.byteLength);
  if (!meta || !matchesMagicAndStructure(meta.ext, buffer)) {
    return null;
  }
  return { ...meta, buffer };
}

export function storageRoot(): string {
  return resolveLocalStorageRoot();
}

export async function validateUploadFile(file: File): Promise<ValidatedUpload | null> {
  if (!file || typeof file.size !== "number" || file.size <= 0 || file.size > PRIVATE_STORAGE_MAX_BYTES) {
    return null;
  }
  const meta = validateUploadMetadata(file.name, file.type, file.size);
  if (!meta) return null;
  const buffer = Buffer.from(await file.arrayBuffer());
  if (buffer.byteLength !== file.size) return null;
  return validateUploadBuffer(meta.fileName, meta.mimeType, buffer);
}

export async function savePrivateUpload(folder: StorageFolder, validated: ValidatedUpload): Promise<string> {
  const storageKey = `${folder}/${randomUUID()}${validated.ext}`;
  await putObjectToBackend(storageKey, validated.buffer, validated.mimeType);
  return storageKey;
}

export async function readPrivateObject(storageKey: string): Promise<Buffer | null> {
  return await getObjectFromBackend(storageKey);
}

export async function removePrivateObject(storageKey: string | null | undefined): Promise<void> {
  await deleteObjectFromBackend(storageKey);
}

export async function tryRemovePrivateObject(storageKey: string | null | undefined, context: string): Promise<boolean> {
  if (!storageKey) return true;
  try {
    await deleteObjectFromBackend(storageKey);
    return true;
  } catch (error) {
    console.error(`[academic/storage] ${context}`, error instanceof Error ? error.name : "cleanup_error");
    return false;
  }
}

export async function prepareDirectUpload(
  folder: StorageFolder,
  userId: string,
  fileName: string,
  mimeType: string,
  sizeBytes: number
): Promise<
  | { mode: "direct"; putUrl: string; storageKey: string; uploadToken: string; contentType: string; expiresInSeconds: number }
  | { mode: "multipart_fallback" }
  | null
> {
  const meta = validateUploadMetadata(fileName, mimeType, sizeBytes);
  if (!meta) return null;
  const backend = resolveStorageBackend();
  if (backend.mode !== "s3") {
    return { mode: "multipart_fallback" };
  }
  const storageKey = `${folder}/${randomUUID()}${meta.ext}`;
  const putUrl = createPresignedS3PutUrl(backend, storageKey, meta.mimeType, 300);
  const uploadToken = signUploadIntentToken(userId, storageKey, meta.mimeType, meta.sizeBytes, 300);
  return {
    mode: "direct",
    putUrl,
    storageKey,
    uploadToken,
    contentType: meta.mimeType,
    expiresInSeconds: 300,
  };
}

export async function verifyAndConsumeDirectUpload(
  folder: StorageFolder,
  userId: string,
  uploaded: {
    storageKey: unknown;
    fileName: unknown;
    mimeType: unknown;
    sizeBytes: unknown;
    uploadToken: unknown;
  }
): Promise<{ storageKey: string; validated: ValidatedUpload } | null> {
  if (
    typeof uploaded.storageKey !== "string" ||
    !isValidStorageKey(uploaded.storageKey) ||
    !uploaded.storageKey.startsWith(`${folder}/`) ||
    typeof uploaded.fileName !== "string" ||
    typeof uploaded.uploadToken !== "string"
  ) {
    return null;
  }
  const tokenCheck = verifyUploadIntentToken(uploaded.uploadToken, userId, uploaded.storageKey);
  if (!tokenCheck.ok) return null;

  const head = await headObjectInBackend(uploaded.storageKey);
  if (!head.exists || (head.sizeBytes !== undefined && head.sizeBytes !== tokenCheck.sizeBytes)) {
    await tryRemovePrivateObject(uploaded.storageKey, "invalid_direct_upload_head");
    return null;
  }
  const buffer = await getObjectFromBackend(uploaded.storageKey);
  if (!buffer || buffer.byteLength !== tokenCheck.sizeBytes) {
    await tryRemovePrivateObject(uploaded.storageKey, "missing_direct_upload_body");
    return null;
  }
  const validated = validateUploadBuffer(uploaded.fileName, tokenCheck.mimeType, buffer);
  if (!validated) {
    await tryRemovePrivateObject(uploaded.storageKey, "spoofed_direct_upload");
    return null;
  }
  return { storageKey: uploaded.storageKey, validated };
}

export async function abortDirectUpload(
  storageKey: string,
  uploadToken: string,
  userId: string
): Promise<boolean> {
  if (!isValidStorageKey(storageKey)) return false;
  const check = verifyUploadIntentToken(uploadToken, userId, storageKey);
  if (!check.ok) return false;
  await deleteObjectFromBackend(storageKey);
  return true;
}
