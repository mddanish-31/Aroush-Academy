import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

export const PRIVATE_STORAGE_MAX_BYTES = 15 * 1024 * 1024;

type StorageFolder = "materials" | "submissions";

const ALLOWED_EXT: Record<string, { mime: string; allowedClientMimes: string[] }> = {
  ".pdf": {
    mime: "application/pdf",
    allowedClientMimes: ["application/pdf", "application/x-pdf", "application/octet-stream", ""],
  },
  ".png": {
    mime: "image/png",
    allowedClientMimes: ["image/png", "application/octet-stream", ""],
  },
  ".jpg": {
    mime: "image/jpeg",
    allowedClientMimes: ["image/jpeg", "image/jpg", "image/pjpeg", "application/octet-stream", ""],
  },
  ".jpeg": {
    mime: "image/jpeg",
    allowedClientMimes: ["image/jpeg", "image/jpg", "image/pjpeg", "application/octet-stream", ""],
  },
  ".docx": {
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    allowedClientMimes: [
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/zip",
      "application/x-zip-compressed",
      "application/octet-stream",
      "",
    ],
  },
  ".pptx": {
    mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    allowedClientMimes: [
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      "application/zip",
      "application/x-zip-compressed",
      "application/octet-stream",
      "",
    ],
  },
};

function matchesMagicBytes(ext: string, buffer: Buffer): boolean {
  if (buffer.byteLength < 4) return false;
  if (ext === ".pdf") {
    return buffer.subarray(0, 5).toString("ascii") === "%PDF-";
  }
  if (ext === ".png") {
    return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  }
  if (ext === ".jpg" || ext === ".jpeg") {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (ext === ".docx" || ext === ".pptx") {
    return buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04;
  }
  return false;
}

export function sanitizeDisplayFileName(rawName: string): string {
  const base = path.basename(rawName || "document");
  const cleaned = base.replace(/[^\w.\s-]/g, "_").replace(/\s+/g, "_").replace(/_+/g, "_").slice(0, 200);
  return cleaned || "document";
}

export function storageRoot(): string {
  const configured = process.env.PRIVATE_STORAGE_DIR?.trim();
  const root = configured ? path.resolve(configured) : path.join(process.cwd(), ".aroush-private-storage");
  const publicDir = path.join(process.cwd(), "public");
  if (root === publicDir || root.startsWith(publicDir + path.sep)) {
    throw new Error("invalid_storage_root");
  }
  return root;
}

function parseStorageKey(storageKey: string): { folder: StorageFolder; fileName: string } | null {
  const match = /^(materials|submissions)\/([0-9a-f-]{36}\.(?:pdf|png|jpg|jpeg|docx|pptx))$/i.exec(storageKey);
  if (!match) return null;
  return { folder: match[1] as StorageFolder, fileName: match[2] };
}

function safeObjectPath(storageKey: string): string | null {
  const parsed = parseStorageKey(storageKey);
  if (!parsed) return null;
  const root = storageRoot();
  const resolved = path.join(root, parsed.folder, parsed.fileName);
  if (!resolved.startsWith(root + path.sep)) return null;
  return resolved;
}

export interface ValidatedUpload {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  ext: string;
}

export async function validateUploadFile(file: File): Promise<ValidatedUpload | null> {
  if (!file || file.size <= 0 || file.size > PRIVATE_STORAGE_MAX_BYTES) return null;
  const displayName = sanitizeDisplayFileName(file.name);
  const ext = path.extname(displayName).toLowerCase();
  const rule = ALLOWED_EXT[ext];
  if (!rule) return null;
  const declaredType = (file.type || "").toLowerCase();
  if (!rule.allowedClientMimes.includes(declaredType)) return null;
  const buffer = Buffer.from(await file.arrayBuffer());
  if (buffer.byteLength <= 0 || buffer.byteLength > PRIVATE_STORAGE_MAX_BYTES) return null;
  if (!matchesMagicBytes(ext, buffer)) return null;
  return {
    buffer,
    fileName: displayName,
    mimeType: rule.mime,
    sizeBytes: buffer.byteLength,
    ext,
  };
}

export async function savePrivateUpload(folder: StorageFolder, validated: ValidatedUpload): Promise<string> {
  const root = storageRoot();
  const targetDir = path.join(root, folder);
  await mkdir(targetDir, { recursive: true, mode: 0o700 });
  const storageKey = `${folder}/${randomUUID()}${validated.ext}`;
  const fullPath = safeObjectPath(storageKey);
  if (!fullPath) throw new Error("invalid_storage_key");
  await writeFile(fullPath, validated.buffer, { mode: 0o600 });
  return storageKey;
}

export async function readPrivateObject(storageKey: string): Promise<Buffer | null> {
  const parsed = parseStorageKey(storageKey);
  if (!parsed) return null;
  const configured = process.env.PRIVATE_STORAGE_DIR?.trim();
  const target = configured
    ? safeObjectPath(storageKey)
    : path.join(process.cwd(), ".aroush-private-storage", parsed.folder, parsed.fileName);
  if (!target) return null;
  try {
    return await readFile(target);
  } catch {
    return null;
  }
}

export async function removePrivateObject(storageKey: string | null | undefined): Promise<void> {
  if (!storageKey) return;
  const parsed = parseStorageKey(storageKey);
  if (!parsed) return;
  const configured = process.env.PRIVATE_STORAGE_DIR?.trim();
  const target = configured
    ? safeObjectPath(storageKey)
    : path.join(process.cwd(), ".aroush-private-storage", parsed.folder, parsed.fileName);
  if (!target) return;
  await rm(target, { force: true }).catch(() => {});
}
