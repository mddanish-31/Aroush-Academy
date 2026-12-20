import type { WorkspaceActionResult, WorkspaceFailureReason } from "./types";

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
const ALLOWED_UPLOAD_EXTENSIONS = [".pdf", ".docx", ".pptx", ".jpg", ".jpeg", ".png"];
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UPI_REF_REGEX = /^[A-Za-z0-9/-]{2,100}$/;

export function isValidUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_REGEX.test(value);
}

export function normalizeUpiReference(value: string): string | null {
  const clean = value.trim();
  return UPI_REF_REGEX.test(clean) ? clean : null;
}

export function validateAcademicAttachment(file: File | null | undefined): string | null {
  if (!file) return null;
  if (file.size <= 0) return "Selected file is empty.";
  if (file.size > MAX_UPLOAD_BYTES) return "File exceeds 15 MB limit.";
  const lower = file.name.toLowerCase();
  if (!ALLOWED_UPLOAD_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
    return "Allowed formats: PDF, DOCX, PPTX, JPG, JPEG, PNG.";
  }
  return null;
}

const REASON_SET = new Set<WorkspaceFailureReason>([
  "unauthorized",
  "forbidden",
  "conflict",
  "invalid_request",
  "incomplete_setup",
  "not_found",
  "unavailable",
  "unsupported_in_server_mode",
  "unsupported_in_demo_mode",
  "payload_too_large",
  "file_missing",
  "token_expired",
  "storage_readonly",
  "server_error",
]);

function mapHttpStatusToReason(status: number, rawReason?: unknown): WorkspaceFailureReason {
  if (rawReason === "storage_unavailable") return "unavailable";
  if (typeof rawReason === "string" && REASON_SET.has(rawReason as WorkspaceFailureReason)) {
    return rawReason as WorkspaceFailureReason;
  }
  if (status === 401) return "unauthorized";
  if (status === 403) return "forbidden";
  if (status === 404) return "not_found";
  if (status === 409) return "conflict";
  if (status === 413) return "payload_too_large";
  if (status === 400) return "invalid_request";
  return "server_error";
}

function defaultMessageForReason(reason: WorkspaceFailureReason): string {
  switch (reason) {
    case "unauthorized":
      return "Your session has expired. Sign in again.";
    case "forbidden":
      return "You do not have permission to access or modify this record.";
    case "conflict":
      return "This record changed or conflicts with another entry. Refresh and try again.";
    case "incomplete_setup":
      return "Your account setup is incomplete. Contact academy administration.";
    case "not_found":
      return "The requested record could not be found.";
    case "unavailable":
      return "Required configuration or service is unavailable.";
    case "unsupported_in_server_mode":
      return "This feature is not yet provisioned in the server database schema.";
    case "unsupported_in_demo_mode":
      return "This action is only available in authenticated server mode.";
    case "payload_too_large":
      return "Submitted payload or attachment exceeds maximum size.";
    case "file_missing":
      return "Attachment metadata exists, but the file is unavailable in storage.";
    case "token_expired":
      return "Download token expired. Refresh and try again.";
    case "storage_readonly":
      return "File uploads are currently unavailable because storage is read-only.";
    case "invalid_request":
      return "Check the entered details and required fields.";
    default:
      return "Request could not be completed. Please try again.";
  }
}

export function failWorkspace<T>(
  reason: WorkspaceFailureReason,
  error?: string,
  status?: number
): WorkspaceActionResult<T> {
  return {
    ok: false,
    reason,
    error: error || defaultMessageForReason(reason),
    status,
  };
}

export async function requestWorkspaceJson<T>(
  input: RequestInfo | URL,
  init: RequestInit = {}
): Promise<WorkspaceActionResult<T>> {
  try {
    const response = await fetch(input, {
      credentials: "same-origin",
      cache: "no-store",
      ...init,
    });
    const parsed = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    if (!response.ok || (parsed && parsed.ok === false)) {
      const reason = mapHttpStatusToReason(response.status, parsed?.reason);
      const serverMsg = typeof parsed?.error === "string" ? parsed.error : undefined;
      return failWorkspace<T>(reason, serverMsg, response.status);
    }
    if (!parsed || typeof parsed !== "object") {
      return failWorkspace<T>("server_error", undefined, response.status);
    }
    return { ok: true, data: parsed as unknown as T };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return failWorkspace<T>("unavailable", "Request was cancelled.");
    }
    return failWorkspace<T>("server_error");
  }
}

export async function requestWorkspaceBlob(
  input: RequestInfo | URL,
  fallbackFileName = "attachment"
): Promise<
  WorkspaceActionResult<{
    objectUrl?: string;
    blob: Blob;
    fileName: string;
    mimeType?: string;
  }>
> {
  try {
    const response = await fetch(input, {
      credentials: "same-origin",
      cache: "no-store",
    });
    if (!response.ok) {
      const parsed = (await response.json().catch(() => null)) as Record<string, unknown> | null;
      const reason = mapHttpStatusToReason(response.status, parsed?.reason);
      const serverMsg = typeof parsed?.error === "string" ? parsed.error : undefined;
      return failWorkspace(reason, serverMsg, response.status);
    }
    const blob = await response.blob();
    const disposition = response.headers.get("content-disposition") ?? "";
    const match = disposition.match(/filename\*?=(?:UTF-8''|")?([^";\r\n"]+)/i);
    const decoded = match?.[1] ? decodeURIComponent(match[1].replace(/"/g, "")) : fallbackFileName;
    const mimeType = response.headers.get("content-type") ?? blob.type ?? undefined;
    const objectUrl =
      typeof URL !== "undefined" && typeof URL.createObjectURL === "function"
        ? URL.createObjectURL(blob)
        : undefined;
    return {
      ok: true,
      data: { objectUrl, blob, fileName: decoded || fallbackFileName, mimeType },
    };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return failWorkspace("unavailable", "Download was cancelled.");
    }
    return failWorkspace("server_error");
  }
}
