export type EnquiryStatus = "new" | "contacted" | "follow_up" | "enrolled" | "closed";

export const ENQUIRY_STATUS_OPTIONS: { value: EnquiryStatus; label: string }[] = [
  { value: "new", label: "New" },
  { value: "contacted", label: "Contacted" },
  { value: "follow_up", label: "Follow-up" },
  { value: "enrolled", label: "Enrolled" },
  { value: "closed", label: "Closed" },
];

export const VALID_ENQUIRY_STATUSES: EnquiryStatus[] = ENQUIRY_STATUS_OPTIONS.map((o) => o.value);

export interface EnquiryRecord {
  id: string;
  studentName: string;
  contactNumber: string;
  email: string | null;
  targetClass: string;
  targetBoard: string;
  notes: string;
  sourcePage: string;
  status: EnquiryStatus;
  internalNotes: string;
  handledByName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EnquiryCounts {
  total: number;
  newCount: number;
  contactedCount: number;
  followUpCount: number;
  enrolledCount: number;
  closedCount: number;
}

export function normalizeEnquiryStatus(raw: string | undefined | null): EnquiryStatus {
  if (raw === "pending") return "follow_up";
  if (raw === "resolved") return "closed";
  return VALID_ENQUIRY_STATUSES.includes(raw as EnquiryStatus) ? (raw as EnquiryStatus) : "new";
}

export function computeEnquiryCounts(rows: { status: string }[]): EnquiryCounts {
  const normalized = rows.map((r) => normalizeEnquiryStatus(r.status));
  return {
    total: normalized.length,
    newCount: normalized.filter((s) => s === "new").length,
    contactedCount: normalized.filter((s) => s === "contacted").length,
    followUpCount: normalized.filter((s) => s === "follow_up").length,
    enrolledCount: normalized.filter((s) => s === "enrolled").length,
    closedCount: normalized.filter((s) => s === "closed").length,
  };
}

export function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function enquiriesToCsv(rows: EnquiryRecord[]): string {
  const headers = [
    "Submitted At",
    "Student Name",
    "Contact Number",
    "Email",
    "Target Class",
    "Board",
    "Status",
    "Notes",
    "Internal Notes",
    "Handled By",
  ];
  const lines = [headers.map(escapeCsvCell).join(",")];
  for (const r of rows) {
    lines.push(
      [
        r.createdAt,
        r.studentName,
        r.contactNumber,
        r.email ?? "",
        r.targetClass,
        r.targetBoard,
        r.status,
        r.notes,
        r.internalNotes,
        r.handledByName ?? "",
      ]
        .map(escapeCsvCell)
        .join(",")
    );
  }
  return lines.join("\n");
}
