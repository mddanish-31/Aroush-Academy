import type { AuthUser } from "./authTypes";

export const STUDENT_ACCOUNT_STATUSES = ["active", "inactive", "on-leave"] as const;
export type StudentAccountStatus = (typeof STUDENT_ACCOUNT_STATUSES)[number];

export interface DashboardProfile {
  id: string;
  name: string;
  admissionNumber?: string;
  status?: StudentAccountStatus;
}

export function isStudentAccountStatus(value: unknown): value is StudentAccountStatus {
  return typeof value === "string" && (STUDENT_ACCOUNT_STATUSES as readonly string[]).includes(value);
}

export function getStudentAccountStatusBadge(
  status?: string | null,
  scope: "student" | "ward" = "student",
): { label: string; variant: "success" | "danger" | "warning" | "neutral" } {
  const normalized = typeof status === "string" ? status.trim().toLowerCase() : "";
  if (normalized === "active") {
    return {
      label: scope === "ward" ? "Ward: Active" : "Active Student",
      variant: "success",
    };
  }
  if (normalized === "inactive") {
    return {
      label: scope === "ward" ? "Ward: Inactive" : "Inactive Student",
      variant: "danger",
    };
  }
  if (normalized === "on-leave") {
    return {
      label: scope === "ward" ? "Ward: On Leave" : "On Leave Student",
      variant: "warning",
    };
  }
  if (!normalized) {
    return {
      label: scope === "ward" ? "Ward: Status Unavailable" : "Status Unavailable",
      variant: "neutral",
    };
  }
  const formatted = normalized
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
  return {
    label: scope === "ward" ? `Ward: ${formatted}` : `${formatted} Student`,
    variant: "neutral",
  };
}

export interface ServerIdentity extends AuthUser {
  profile: DashboardProfile | null;
  children: DashboardProfile[];
  profileStatus: "ready" | "missing";
}

export type ServerAuthState =
  | { status: "loading" }
  | { status: "unauthenticated" }
  | { status: "error" }
  | { status: "authenticated"; user: ServerIdentity };
