import type {
  ClassroomSession,
  MeetingProvider,
  SubjectEnrollment,
} from "@/types";

export const DEFAULT_ALLOWED_MEETING_DOMAINS = [
  "meet.google.com",
  "zoom.us",
  "teams.microsoft.com",
  "teams.live.com",
  "webex.com",
] as const;

export function getAllowedMeetingDomains(overrideDomains?: string[]): string[] {
  if (overrideDomains && overrideDomains.length > 0) {
    return overrideDomains.map((d) => d.trim().toLowerCase()).filter(Boolean);
  }
  const configured =
    typeof process !== "undefined" ? process.env?.NEXT_PUBLIC_ALLOWED_MEETING_DOMAINS : undefined;
  if (configured && configured.trim().length > 0) {
    const parsed = configured
      .split(",")
      .map((d) => d.trim().toLowerCase())
      .filter(Boolean);
    if (parsed.length > 0) return parsed;
  }
  return [...DEFAULT_ALLOWED_MEETING_DOMAINS];
}

function isIpOrLocalhost(host: string): boolean {
  if (host === "localhost" || host.endsWith(".localhost")) return true;
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) return true;
  if (host.includes(":") || host.startsWith("[")) return true;
  return false;
}

function hostMatchesAllowlist(host: string, allowedDomains: string[]): boolean {
  return allowedDomains.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

export function isValidMeetingUrl(url: string, allowedDomains?: string[]): boolean {
  if (!url || typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed.startsWith("https://")) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    if (parsed.port && parsed.port !== "443") return false;
    const host = parsed.hostname.toLowerCase();
    if (!host || !host.includes(".") || isIpOrLocalhost(host)) return false;
    return hostMatchesAllowlist(host, getAllowedMeetingDomains(allowedDomains));
  } catch {
    return false;
  }
}

export function detectMeetingProvider(url: string): MeetingProvider {
  if (!url || typeof url !== "string") return "other";
  try {
    const parsed = new URL(url.trim());
    const host = parsed.hostname.toLowerCase();
    if (host === "meet.google.com") return "google-meet";
    if (host === "zoom.us" || host.endsWith(".zoom.us")) return "zoom";
    return "other";
  } catch {
    return "other";
  }
}

export function getProviderLabel(provider?: MeetingProvider): string {
  if (provider === "google-meet") return "Google Meet";
  if (provider === "zoom") return "Zoom";
  return "External Meeting";
}

export function getProviderBadgeStyle(provider?: MeetingProvider): {
  bg: string;
  color: string;
  border: string;
  icon: string;
  label: string;
} {
  if (provider === "google-meet") {
    return {
      bg: "#EBF3F7",
      color: "#2F4156",
      border: "#C8D9E6",
      icon: "GM",
      label: "Google Meet",
    };
  }
  if (provider === "zoom") {
    return {
      bg: "#F5F0EB",
      color: "#2F4156",
      border: "#567B8D",
      icon: "ZM",
      label: "Zoom",
    };
  }
  return {
    bg: "var(--color-surface-muted)",
    color: "var(--color-primary)",
    border: "var(--color-border)",
    icon: "VC",
    label: "External Meeting",
  };
}

export function getStudentOnlineClasses(
  studentId: string,
  enrollments: SubjectEnrollment[],
  sessions: ClassroomSession[]
): ClassroomSession[] {
  if (!studentId) return [];
  const activeEnrollments = enrollments.filter(
    (e) => e.studentId === studentId && e.status === "active"
  );
  if (activeEnrollments.length === 0) return [];

  return sessions.filter((s) =>
    activeEnrollments.some((e) => {
      if (s.batchId && e.batchId) {
        return s.batchId === e.batchId && s.subject.toLowerCase() === e.subjectName.toLowerCase();
      }
      return (
        s.batchName === e.batchName &&
        s.subject.toLowerCase() === e.subjectName.toLowerCase()
      );
    })
  );
}

export function isMeetingJoinable(session: ClassroomSession): boolean {
  if (session.status === "cancelled" || session.status === "completed") return false;
  const rawUrl = session.meetingUrl || session.meetingLinkDemo || "";
  return isValidMeetingUrl(rawUrl);
}

export function validateOnlineClassPayload(input: {
  topic: string;
  subject: string;
  batch: string;
  meetingUrl: string;
  date: string;
  startTime: string;
  endTime: string;
  allowedDomains?: string[];
}): { isValid: boolean; error?: string } {
  if (!input.topic || input.topic.trim().length < 3) {
    return { isValid: false, error: "A descriptive topic is required (minimum 3 characters)." };
  }
  if (!input.subject || !input.subject.trim()) {
    return { isValid: false, error: "Subject selection is required." };
  }
  if (!input.batch || !input.batch.trim()) {
    return { isValid: false, error: "Target batch selection is required." };
  }
  if (!isValidMeetingUrl(input.meetingUrl, input.allowedDomains)) {
    return {
      isValid: false,
      error: "A valid https:// meeting URL from an approved provider (meet.google.com, zoom.us, teams.microsoft.com, webex.com) without embedded credentials is required.",
    };
  }
  if (!input.date || !/^\d{4}-\d{2}-\d{2}$/.test(input.date.trim())) {
    return { isValid: false, error: "A valid session date (YYYY-MM-DD) is required." };
  }
  if (!input.startTime || !input.endTime) {
    return { isValid: false, error: "Session start and end times are required." };
  }
  if (input.endTime <= input.startTime) {
    return { isValid: false, error: "End time must be after the start time." };
  }
  return { isValid: true };
}

export function getTeacherRecentMeetingUrls(
  teacherId: string,
  sessions: ClassroomSession[]
): { url: string; label: string; subject: string; batchName: string; provider: MeetingProvider }[] {
  const seen = new Set<string>();
  const results: { url: string; label: string; subject: string; batchName: string; provider: MeetingProvider }[] = [];
  for (const s of sessions) {
    if (s.teacherId !== teacherId || s.status === "cancelled") continue;
    const url = (s.meetingUrl || s.meetingLinkDemo || "").trim();
    if (!url || !isValidMeetingUrl(url) || seen.has(url)) continue;
    seen.add(url);
    const provider = s.meetingProvider || detectMeetingProvider(url);
    results.push({
      url,
      label: `${getProviderLabel(provider)}: ${s.subject} (${s.batchName})`,
      subject: s.subject,
      batchName: s.batchName,
      provider,
    });
  }
  return results;
}
