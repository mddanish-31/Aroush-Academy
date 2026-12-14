import "server-only";
import { and, desc, eq, ilike, or } from "drizzle-orm";
import { db } from "@/db";
import { audit_logs } from "@/db/schema/audit";
import { enquiries } from "@/db/schema/cms";
import type { SessionUser } from "@/lib/auth/session";
import {
  computeEnquiryCounts,
  enquiriesToCsv,
  escapeCsvCell,
  normalizeEnquiryStatus,
  VALID_ENQUIRY_STATUSES,
  type EnquiryCounts,
  type EnquiryRecord,
  type EnquiryStatus,
} from "./enquiryStatus";

export { enquiriesToCsv, escapeCsvCell };
export type { EnquiryCounts, EnquiryRecord, EnquiryStatus };

function mapRow(row: typeof enquiries.$inferSelect): EnquiryRecord {
  return {
    id: row.id,
    studentName: row.student_name,
    contactNumber: row.contact_number,
    email: row.email,
    targetClass: row.target_class,
    targetBoard: row.target_board,
    notes: row.notes,
    sourcePage: row.source_page,
    status: normalizeEnquiryStatus(row.status),
    internalNotes: row.internal_notes,
    handledByName: row.handled_by_name,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export interface ParsedPublicEnquiry {
  studentName: string;
  contactNumber: string;
  contactDigits: string;
  email: string | null;
  targetClass: string;
  targetBoard: string;
  notes: string;
  sourcePage: string;
}

export function parsePublicEnquiry(raw: Record<string, unknown>) {
  if (typeof raw.honeypot === "string" && raw.honeypot.trim() !== "") {
    return { ok: false as const, error: "Submission could not be processed.", status: 400 };
  }

  const studentName = typeof raw.studentName === "string" ? raw.studentName.trim() : "";
  const contactNumber = typeof raw.contactNumber === "string" ? raw.contactNumber.trim() : "";
  const email = typeof raw.email === "string" && raw.email.trim() !== "" ? raw.email.trim().slice(0, 200) : null;
  const targetClass = typeof raw.targetClass === "string" ? raw.targetClass.trim().slice(0, 80) : "Class IX";
  const targetBoard = typeof raw.targetBoard === "string" ? raw.targetBoard.trim().slice(0, 80) : "ICSE";
  const notes = typeof raw.notes === "string" ? raw.notes.trim().slice(0, 2000) : "";
  const sourcePage = typeof raw.sourcePage === "string" ? raw.sourcePage.trim().slice(0, 120) : "/";

  if (studentName.length < 2 || studentName.length > 200) {
    return { ok: false as const, error: "Please enter the student's full name (at least 2 characters).", status: 400 };
  }
  const contactDigits = contactNumber.replace(/\D/g, "");
  if (contactDigits.length < 10 || contactNumber.length > 40) {
    return { ok: false as const, error: "Please enter a valid contact number (at least 10 digits).", status: 400 };
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false as const, error: "Please enter a valid email address.", status: 400 };
  }

  const value: ParsedPublicEnquiry = {
    studentName,
    contactNumber,
    contactDigits,
    email,
    targetClass: targetClass || "Class IX",
    targetBoard: targetBoard || "ICSE",
    notes,
    sourcePage: sourcePage || "/",
  };
  return { ok: true as const, value };
}

export async function submitPublicEnquiry(raw: Record<string, unknown>, client: Pick<typeof db, "insert"> = db) {
  const parsed = parsePublicEnquiry(raw);
  if (!parsed.ok) return parsed;
  const { value } = parsed;

  const [created] = await client
    .insert(enquiries)
    .values({
      student_name: value.studentName,
      contact_number: value.contactNumber,
      email: value.email,
      target_class: value.targetClass,
      target_board: value.targetBoard,
      notes: value.notes,
      source_page: value.sourcePage,
      status: "new",
      internal_notes: "",
    })
    .returning();

  return { ok: true as const, enquiry: mapRow(created) };
}

export async function listEnquiries(params?: { status?: string; search?: string; targetClass?: string }) {
  const allRows = await db.select().from(enquiries).orderBy(desc(enquiries.created_at)).limit(500);
  const counts = computeEnquiryCounts(allRows);

  const conditions = [];
  if (params?.status && VALID_ENQUIRY_STATUSES.includes(params.status as EnquiryStatus)) {
    conditions.push(eq(enquiries.status, params.status));
  }
  if (params?.targetClass && params.targetClass !== "all") {
    conditions.push(eq(enquiries.target_class, params.targetClass));
  }
  if (params?.search && params.search.trim()) {
    const q = `%${params.search.trim()}%`;
    conditions.push(
      or(
        ilike(enquiries.student_name, q),
        ilike(enquiries.contact_number, q),
        ilike(enquiries.email, q),
        ilike(enquiries.target_board, q),
        ilike(enquiries.notes, q),
        ilike(enquiries.internal_notes, q)
      )
    );
  }

  const filtered = conditions.length > 0
    ? await db
        .select()
        .from(enquiries)
        .where(and(...conditions))
        .orderBy(desc(enquiries.created_at))
        .limit(500)
    : allRows;

  return {
    items: filtered.map(mapRow),
    counts,
    recent: allRows.slice(0, 6).map(mapRow),
  };
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function updateEnquiry(
  id: string,
  patch: { status?: string; internalNotes?: string },
  actor: SessionUser
) {
  if (!UUID_REGEX.test(id)) return { ok: false as const, error: "Invalid enquiry ID." };
  const [existing] = await db.select().from(enquiries).where(eq(enquiries.id, id)).limit(1);
  if (!existing) return { ok: false as const, error: "Enquiry not found." };

  const nextStatus =
    patch.status && VALID_ENQUIRY_STATUSES.includes(patch.status as EnquiryStatus)
      ? (patch.status as EnquiryStatus)
      : normalizeEnquiryStatus(existing.status);
  const nextNotes =
    typeof patch.internalNotes === "string" ? patch.internalNotes.slice(0, 4000) : existing.internal_notes;

  const updated = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(enquiries)
      .set({
        status: nextStatus,
        internal_notes: nextNotes,
        handled_by_id: actor.id,
        handled_by_name: actor.name,
        updated_at: new Date(),
      })
      .where(eq(enquiries.id, id))
      .returning();

    await tx.insert(audit_logs).values({
      performed_by_id: actor.id,
      performed_by_name: actor.name,
      actor_role: actor.role,
      action: "enquiry_updated",
      action_type: "UPDATE",
      category: "admissions",
      target: `enquiry:${id}`,
      entity_type: "enquiry",
      entity_id: id,
      details: `Updated enquiry for ${existing.student_name} to status ${nextStatus}`,
      source_portal: actor.role === "academy-admin" ? "admin" : "developer",
    });

    return mapRow(row);
  });

  return { ok: true as const, enquiry: updated };
}

export async function deleteEnquiry(id: string, actor: SessionUser) {
  if (!UUID_REGEX.test(id)) return { ok: false as const, error: "Invalid enquiry ID." };
  const [existing] = await db.select().from(enquiries).where(eq(enquiries.id, id)).limit(1);
  if (!existing) return { ok: false as const, error: "Enquiry not found." };

  await db.transaction(async (tx) => {
    await tx.delete(enquiries).where(eq(enquiries.id, id));
    await tx.insert(audit_logs).values({
      performed_by_id: actor.id,
      performed_by_name: actor.name,
      actor_role: actor.role,
      action: "enquiry_deleted",
      action_type: "DELETE",
      category: "admissions",
      target: `enquiry:${id}`,
      entity_type: "enquiry",
      entity_id: id,
      details: `Deleted enquiry from ${existing.student_name}`,
      source_portal: actor.role === "academy-admin" ? "admin" : "developer",
    });
  });

  return { ok: true as const };
}
