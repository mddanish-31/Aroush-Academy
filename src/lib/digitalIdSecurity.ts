import type { StudentIdCardRecord, UserRole } from "@/types";
import { kolkataToday } from "@/lib/workspace/money";

export const MAX_ID_PHOTO_BYTES = 2 * 1024 * 1024;
export const ALLOWED_ID_PHOTO_MIMES = ["image/png", "image/jpeg", "image/webp"] as const;
const MEMORY_PHOTO_PREFIX = "memory-photo://";
const CALENDAR_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const ephemeralPhotoStore = new Map<string, string>();

export function isValidCalendarDateStrict(value: string): boolean {
  if (!CALENDAR_DATE_RE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function isCardExpired(
  card?: Pick<StudentIdCardRecord, "status" | "validThru"> | null,
  today = kolkataToday()
): boolean {
  if (!card) return false;
  if (card.status === "expired") return true;
  if (isValidCalendarDateStrict(card.validThru) && card.validThru < today) return true;
  return false;
}

export function isCardOfficiallyValid(
  card?: StudentIdCardRecord | null,
  today = kolkataToday()
): boolean {
  return Boolean(card && card.status === "approved" && !isCardExpired(card, today));
}

export function validateCardValidityRange(validFrom: string, validThru: string): string | null {
  if (!isValidCalendarDateStrict(validFrom) || !isValidCalendarDateStrict(validThru)) {
    return "Enter valid calendar dates (YYYY-MM-DD) for Valid From and Valid Thru.";
  }
  if (validFrom > validThru) {
    return "Valid Thru date must be on or after the Valid From date.";
  }
  return null;
}

export function isUniqueFormattedId(
  formattedId: string,
  cards: StudentIdCardRecord[],
  excludeCardId?: string
): boolean {
  const normalized = formattedId.trim().toLowerCase();
  if (!normalized) return false;
  return !cards.some(
    (card) => card.id !== excludeCardId && card.studentFormattedId.trim().toLowerCase() === normalized
  );
}

export function storeEphemeralIdPhoto(studentId: string, objectUrl: string): string {
  const key = `${MEMORY_PHOTO_PREFIX}${studentId}`;
  const prev = ephemeralPhotoStore.get(key);
  if (prev && prev !== objectUrl && prev.startsWith("blob:") && typeof URL !== "undefined") {
    try {
      URL.revokeObjectURL(prev);
    } catch {
    }
  }
  ephemeralPhotoStore.set(key, objectUrl);
  return key;
}

export function removeEphemeralIdPhoto(studentId: string): void {
  const key = `${MEMORY_PHOTO_PREFIX}${studentId}`;
  const prev = ephemeralPhotoStore.get(key);
  if (prev && prev.startsWith("blob:") && typeof URL !== "undefined") {
    try {
      URL.revokeObjectURL(prev);
    } catch {
    }
  }
  ephemeralPhotoStore.delete(key);
}

export function sanitizePersistedPhotoUrl(photoUrl?: string | null): string | undefined {
  if (!photoUrl || typeof photoUrl !== "string") return undefined;
  const trimmed = photoUrl.trim();
  if (!trimmed) return undefined;
  const lower = trimmed.toLowerCase();
  if (lower.startsWith("data:") || lower.startsWith("javascript:") || lower.startsWith("vbscript:")) {
    return undefined;
  }
  if (trimmed.startsWith(MEMORY_PHOTO_PREFIX) || trimmed.startsWith("/") || lower.startsWith("https://")) {
    return trimmed;
  }
  return undefined;
}

export function resolveDisplayIdPhotoUrl(photoUrl?: string | null): string | undefined {
  if (!photoUrl || typeof photoUrl !== "string") return undefined;
  const trimmed = photoUrl.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith(MEMORY_PHOTO_PREFIX)) {
    return ephemeralPhotoStore.get(trimmed);
  }
  const lower = trimmed.toLowerCase();
  if (lower.startsWith("data:image/svg") || lower.startsWith("javascript:") || lower.startsWith("vbscript:")) {
    return undefined;
  }
  if (lower.startsWith("blob:") || trimmed.startsWith("/") || lower.startsWith("https://")) {
    return trimmed;
  }
  return undefined;
}

export function sanitizeIdCardRecordsForStorage(cards: StudentIdCardRecord[]): StudentIdCardRecord[] {
  return cards.map((card) => {
    const cleanPhoto = sanitizePersistedPhotoUrl(card.photoUrl);
    if (cleanPhoto === card.photoUrl) return card;
    const next = { ...card };
    if (cleanPhoto) next.photoUrl = cleanPhoto;
    else delete next.photoUrl;
    return next;
  });
}

export async function validateUploadedIdPhoto(
  file: File
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!file || file.size <= 0) {
    return { ok: false, error: "Selected photo file is empty." };
  }
  if (file.size > MAX_ID_PHOTO_BYTES) {
    return { ok: false, error: "Profile photo must be 2 MB or smaller." };
  }
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith(".svg") || file.type.toLowerCase().includes("svg")) {
    return { ok: false, error: "SVG uploads are blocked for security. Upload PNG, JPG, or WEBP only." };
  }
  if (!ALLOWED_ID_PHOTO_MIMES.includes(file.type as (typeof ALLOWED_ID_PHOTO_MIMES)[number])) {
    return { ok: false, error: "Unsupported photo format. Use PNG, JPEG, or WEBP only." };
  }
  const head = new Uint8Array(await file.slice(0, 32).arrayBuffer());
  if (head.length < 12) {
    return { ok: false, error: "Uploaded photo header is incomplete or corrupted." };
  }
  const headText = new TextDecoder("utf-8", { fatal: false }).decode(head).trimStart().toLowerCase();
  if (headText.startsWith("<svg") || headText.startsWith("<?xml") || headText.startsWith("<html")) {
    return { ok: false, error: "SVG or markup content cannot be uploaded as a photo." };
  }
  const isPng =
    file.type === "image/png" &&
    head[0] === 0x89 &&
    head[1] === 0x50 &&
    head[2] === 0x4e &&
    head[3] === 0x47;
  const isJpg = file.type === "image/jpeg" && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
  const isWebp =
    file.type === "image/webp" &&
    head[0] === 0x52 &&
    head[1] === 0x49 &&
    head[2] === 0x46 &&
    head[3] === 0x46 &&
    head[8] === 0x57 &&
    head[9] === 0x45 &&
    head[10] === 0x42 &&
    head[11] === 0x50;
  if (!isPng && !isJpg && !isWebp) {
    return { ok: false, error: "Photo file bytes do not match PNG, JPEG, or WEBP signature." };
  }
  return { ok: true };
}

export function scopeIdCardsForActor(
  cards: StudentIdCardRecord[],
  actor: { role: UserRole; profileId?: string | null; allowedStudentIds?: string[] } | null | undefined,
  options?: { requestedStudentId?: string; teacherStudentIds?: Set<string>; today?: string }
): { ok: true; data: StudentIdCardRecord[] } | { ok: false; reason: "forbidden" | "incomplete_setup" } {
  const today = options?.today ?? kolkataToday();
  if (!actor) {
    const guestId = options?.requestedStudentId || "std-101";
    if (guestId !== "std-101") return { ok: false, reason: "forbidden" };
    return {
      ok: true,
      data: cards.filter((c) => c.studentId === "std-101" && isCardOfficiallyValid(c, today)),
    };
  }

  if (actor.role === "academy-admin") {
    const list = options?.requestedStudentId
      ? cards.filter((c) => c.studentId === options.requestedStudentId)
      : cards;
    return { ok: true, data: list };
  }

  if (actor.role === "student") {
    if (!actor.profileId) return { ok: false, reason: "incomplete_setup" };
    if (options?.requestedStudentId && options.requestedStudentId !== actor.profileId) {
      return { ok: false, reason: "forbidden" };
    }
    return {
      ok: true,
      data: cards.filter((c) => c.studentId === actor.profileId && isCardOfficiallyValid(c, today)),
    };
  }

  if (actor.role === "parent") {
    const wards = new Set(actor.allowedStudentIds ?? (actor.profileId ? [actor.profileId] : []));
    if (wards.size === 0) return { ok: false, reason: "incomplete_setup" };
    if (options?.requestedStudentId && !wards.has(options.requestedStudentId)) {
      return { ok: false, reason: "forbidden" };
    }
    return {
      ok: true,
      data: cards.filter(
        (c) =>
          wards.has(c.studentId) &&
          (!options?.requestedStudentId || c.studentId === options.requestedStudentId) &&
          isCardOfficiallyValid(c, today)
      ),
    };
  }

  if (actor.role === "teacher") {
    if (!actor.profileId) return { ok: false, reason: "incomplete_setup" };
    const allowed = options?.teacherStudentIds ?? new Set<string>();
    if (options?.requestedStudentId && !allowed.has(options.requestedStudentId)) {
      return { ok: false, reason: "forbidden" };
    }
    return {
      ok: true,
      data: cards.filter(
        (c) =>
          allowed.has(c.studentId) &&
          (!options?.requestedStudentId || c.studentId === options.requestedStudentId) &&
          isCardOfficiallyValid(c, today)
      ),
    };
  }

  return { ok: false, reason: "forbidden" };
}
