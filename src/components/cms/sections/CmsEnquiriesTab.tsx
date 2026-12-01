"use client";

import React, { useMemo, useState } from "react";
import { Download, Search, Trash2 } from "lucide-react";
import type { CmsContent } from "@/lib/cms/content";
import { DEFAULT_ENQUIRY_FORM } from "@/lib/cms/defaults";
import {
  ENQUIRY_STATUS_OPTIONS,
  enquiriesToCsv,
  type EnquiryRecord,
  type EnquiryStatus,
} from "@/lib/cms/enquiryStatus";
import { CmsCard, CmsField, CmsToggle, cmsInputStyle } from "../CmsPrimitives";

export function CmsEnquiriesTab({
  subTab,
  draft,
  onUpdateDraft,
  enquiries,
  onUpdateEnquiry,
  onDeleteEnquiry,
  isServerMode,
}: {
  subTab: "inbox" | "settings";
  draft: CmsContent;
  onUpdateDraft: (next: CmsContent) => void;
  enquiries: EnquiryRecord[];
  onUpdateEnquiry: (id: string, patch: { status?: EnquiryStatus; internalNotes?: string }) => Promise<void>;
  onDeleteEnquiry: (id: string) => Promise<void>;
  isServerMode: boolean;
}) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [classFilter, setClassFilter] = useState<string>("all");
  const [noteEdits, setNoteEdits] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const formCfg = draft.landing.enquiryForm ?? DEFAULT_ENQUIRY_FORM;

  function setFormCfg(patch: Partial<typeof formCfg>) {
    onUpdateDraft({
      ...draft,
      landing: {
        ...draft.landing,
        enquiryForm: { ...formCfg, ...patch },
      },
    });
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enquiries.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (classFilter !== "all" && item.targetClass !== classFilter) return false;
      if (!q) return true;
      return (
        item.studentName.toLowerCase().includes(q) ||
        item.contactNumber.toLowerCase().includes(q) ||
        (item.email ?? "").toLowerCase().includes(q) ||
        item.targetBoard.toLowerCase().includes(q) ||
        item.notes.toLowerCase().includes(q)
      );
    });
  }, [enquiries, search, statusFilter, classFilter]);

  function exportLocalCsv() {
    const csv = enquiriesToCsv(filtered);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "aroush-enquiries.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  if (subTab === "settings") {
    return (
      <CmsCard title="Admissions Enquiry Form Settings" subtitle="Customize fields, dropdown options, confirmation copy, and submission availability.">
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
          <CmsToggle
            label="Enable Online Admissions Form"
            checked={formCfg.enabled}
            description="When disabled, visitors see your direct call/visit message instead of the form."
            onChange={(checked) => setFormCfg({ enabled: checked })}
          />

          {!formCfg.enabled && (
            <CmsField label="Paused / Offline Message">
              <textarea
                rows={2}
                value={formCfg.disabledMessage}
                onChange={(e) => setFormCfg({ disabledMessage: e.target.value })}
                style={cmsInputStyle}
              />
            </CmsField>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "var(--space-4)" }}>
            <CmsField label="Student Name Label">
              <input value={formCfg.studentNameLabel} onChange={(e) => setFormCfg({ studentNameLabel: e.target.value })} style={cmsInputStyle} />
            </CmsField>
            <CmsField label="Student Name Placeholder">
              <input value={formCfg.studentNamePlaceholder} onChange={(e) => setFormCfg({ studentNamePlaceholder: e.target.value })} style={cmsInputStyle} />
            </CmsField>
            <CmsField label="Contact Number Label">
              <input value={formCfg.contactNumberLabel} onChange={(e) => setFormCfg({ contactNumberLabel: e.target.value })} style={cmsInputStyle} />
            </CmsField>
            <CmsField label="Contact Number Placeholder">
              <input value={formCfg.contactNumberPlaceholder} onChange={(e) => setFormCfg({ contactNumberPlaceholder: e.target.value })} style={cmsInputStyle} />
            </CmsField>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "var(--space-3)" }}>
            <CmsToggle
              label="Include Email Field in Form"
              checked={formCfg.showEmailField}
              onChange={(checked) => setFormCfg({ showEmailField: checked })}
            />
            {formCfg.showEmailField && (
              <CmsToggle
                label="Require Email Before Submit"
                checked={formCfg.requireEmail}
                onChange={(checked) => setFormCfg({ requireEmail: checked })}
              />
            )}
          </div>

          {formCfg.showEmailField && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-4)" }}>
              <CmsField label="Email Field Label">
                <input value={formCfg.emailLabel} onChange={(e) => setFormCfg({ emailLabel: e.target.value })} style={cmsInputStyle} />
              </CmsField>
              <CmsField label="Email Field Placeholder">
                <input value={formCfg.emailPlaceholder} onChange={(e) => setFormCfg({ emailPlaceholder: e.target.value })} style={cmsInputStyle} />
              </CmsField>
            </div>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "var(--space-4)" }}>
            <CmsField label="Class Selector Label">
              <input value={formCfg.targetClassLabel} onChange={(e) => setFormCfg({ targetClassLabel: e.target.value })} style={cmsInputStyle} />
            </CmsField>
            <CmsField label="Class Options (one per line)">
              <textarea
                rows={4}
                value={formCfg.classOptions.join("\n")}
                onChange={(e) =>
                  setFormCfg({
                    classOptions: e.target.value.split("\n").map((s) => s.trim()).filter(Boolean),
                  })
                }
                style={cmsInputStyle}
              />
            </CmsField>
            <CmsField label="Board Selector Label">
              <input value={formCfg.targetBoardLabel} onChange={(e) => setFormCfg({ targetBoardLabel: e.target.value })} style={cmsInputStyle} />
            </CmsField>
            <CmsField label="Board Options (one per line)">
              <textarea
                rows={4}
                value={formCfg.boardOptions.join("\n")}
                onChange={(e) =>
                  setFormCfg({
                    boardOptions: e.target.value.split("\n").map((s) => s.trim()).filter(Boolean),
                  })
                }
                style={cmsInputStyle}
              />
            </CmsField>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "var(--space-4)" }}>
            <CmsField label="Submit Button Label">
              <input value={formCfg.submitButtonLabel} onChange={(e) => setFormCfg({ submitButtonLabel: e.target.value })} style={cmsInputStyle} />
            </CmsField>
            <CmsField label="Confirmation Heading">
              <input value={formCfg.successTitle} onChange={(e) => setFormCfg({ successTitle: e.target.value })} style={cmsInputStyle} />
            </CmsField>
          </div>

          <CmsField label="Confirmation Message After Submit">
            <textarea rows={2} value={formCfg.successMessage} onChange={(e) => setFormCfg({ successMessage: e.target.value })} style={cmsInputStyle} />
          </CmsField>
          <CmsField label="Fallback Message on Network Failure">
            <textarea rows={2} value={formCfg.offlineMessage} onChange={(e) => setFormCfg({ offlineMessage: e.target.value })} style={cmsInputStyle} />
          </CmsField>
        </div>
      </CmsCard>
    );
  }

  return (
    <CmsCard
      title="Admissions Enquiries"
      subtitle="Review incoming enquiries, track follow-up status, add internal notes, or export CSV."
      action={
        isServerMode ? (
          <a
            href={`/api/admin/enquiries?format=csv${statusFilter !== "all" ? `&status=${encodeURIComponent(statusFilter)}` : ""}${search.trim() ? `&search=${encodeURIComponent(search.trim())}` : ""}`}
            className="btn-secondary"
            style={{ fontSize: "var(--text-xs)", display: "inline-flex", alignItems: "center", gap: "6px" }}
          >
            <Download size={14} />
            <span>Export CSV</span>
          </a>
        ) : (
          <button type="button" className="btn-secondary" onClick={exportLocalCsv} style={{ fontSize: "var(--text-xs)" }}>
            <Download size={14} />
            <span>Export CSV</span>
          </button>
        )
      }
    >
      <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginBottom: "var(--space-4)" }}>
        <div style={{ position: "relative", flex: 1, minWidth: "220px" }}>
          <Search size={15} style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "var(--color-text-secondary)" }} />
          <input
            aria-label="Search enquiries"
            placeholder="Search student, phone, board, notes..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ ...cmsInputStyle, paddingLeft: "32px" }}
          />
        </div>
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          style={{ ...cmsInputStyle, width: "160px" }}
        >
          <option value="all">All Statuses</option>
          {ENQUIRY_STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by class"
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          style={{ ...cmsInputStyle, width: "160px" }}
        >
          <option value="all">All Classes</option>
          {formCfg.classOptions.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-text-secondary)" }}>
          No matching enquiries found.
        </p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
          {filtered.map((item) => {
            const currentNotes = noteEdits[item.id] ?? item.internalNotes;
            const isDirtyNote = currentNotes !== item.internalNotes;
            return (
              <div
                key={item.id}
                style={{
                  border: "1px solid var(--color-border)",
                  borderRadius: "var(--radius-md)",
                  padding: "var(--space-4)",
                  backgroundColor: "var(--brand-limestone-light)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "10px" }}>
                  <div>
                    <strong style={{ fontSize: "var(--text-base)", color: "var(--brand-ink)" }}>{item.studentName}</strong>
                    <div style={{ fontSize: "13px", color: "var(--color-text-secondary)", marginTop: "2px" }}>
                      {item.targetClass} &bull; {item.targetBoard} &bull;{" "}
                      <a href={`tel:${item.contactNumber.replace(/\s+/g, "")}`} style={{ color: "var(--brand-ink)", fontWeight: 600 }}>
                        {item.contactNumber}
                      </a>
                      {item.email ? <> &bull; {item.email}</> : ""}
                    </div>
                    <div style={{ fontSize: "11px", color: "var(--color-text-secondary)", marginTop: "2px" }}>
                      Submitted: {new Date(item.createdAt).toLocaleString()}
                      {item.handledByName ? ` | Updated by ${item.handledByName}` : ""}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                    <select
                      aria-label={`Update status for ${item.studentName}`}
                      value={item.status}
                      disabled={busyId === item.id}
                      onChange={async (e) => {
                        setBusyId(item.id);
                        await onUpdateEnquiry(item.id, { status: e.target.value as EnquiryStatus });
                        setBusyId(null);
                      }}
                      style={{ ...cmsInputStyle, width: "140px", fontWeight: 600 }}
                    >
                      {ENQUIRY_STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      aria-label={`Delete enquiry from ${item.studentName}`}
                      disabled={busyId === item.id}
                      onClick={async () => {
                        setBusyId(item.id);
                        await onDeleteEnquiry(item.id);
                        setBusyId(null);
                      }}
                      style={{ background: "none", border: "none", color: "var(--color-danger)", cursor: "pointer", padding: "6px" }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                {item.notes && (
                  <div style={{ fontSize: "13px", color: "var(--brand-ink)", padding: "8px 10px", borderRadius: "var(--radius-sm)", backgroundColor: "var(--color-surface)", border: "1px solid var(--color-border-subtle)" }}>
                    <strong>Focus / Notes:</strong> {item.notes}
                  </div>
                )}

                <div style={{ display: "flex", gap: "8px", alignItems: "flex-start", flexWrap: "wrap" }}>
                  <input
                    aria-label={`Internal follow-up notes for ${item.studentName}`}
                    placeholder="Add internal follow-up notes (e.g. Scheduled trial class for Friday)..."
                    value={currentNotes}
                    onChange={(e) => setNoteEdits({ ...noteEdits, [item.id]: e.target.value })}
                    style={{ ...cmsInputStyle, flex: 1, minWidth: "240px" }}
                  />
                  {isDirtyNote && (
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={busyId === item.id}
                      onClick={async () => {
                        setBusyId(item.id);
                        await onUpdateEnquiry(item.id, { internalNotes: currentNotes });
                        setBusyId(null);
                      }}
                      style={{ fontSize: "var(--text-xs)" }}
                    >
                      Save Note
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </CmsCard>
  );
}
