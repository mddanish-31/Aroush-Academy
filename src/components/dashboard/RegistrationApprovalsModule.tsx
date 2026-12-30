"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertCircle, Lock, RefreshCw, X } from "lucide-react";
import { WorkspaceSectionTransition } from "../common/WorkspaceSectionTransition";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useAuth } from "@/lib/auth/AuthContext";
import { useWorkspace, useWorkspaceCapabilities } from "@/lib/workspace";
import type { WorkspaceRegistrationRow } from "@/lib/workspace";
import type { StudentProfile, UserRole } from "@/types";

type FilterTab = "all" | "pending" | "approved" | "rejected";

interface ApprovedSessionInfo {
  studentId?: string;
  admissionNumber?: string;
  activationToken?: string;
}

export interface RegistrationApprovalsModuleProps {
  role?: UserRole;
}

function formatDisplayDate(value: string, isServerMode: boolean): string {
  if (!value) return "-";
  if (!isServerMode) return value;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function RegistrationApprovalsModule({ role }: RegistrationApprovalsModuleProps) {
  const { user, serverAuth } = useAuth();
  const workspace = useWorkspace();
  const caps = useWorkspaceCapabilities();
  const isServerMode = caps.persistsToDatabase;

  const effectiveRole: UserRole | undefined =
    role ?? (isServerMode ? (serverAuth.status === "authenticated" ? serverAuth.user.role : undefined) : user?.role);
  const isAdmin = effectiveRole === "academy-admin";

  const [requests, setRequests] = useState<WorkspaceRegistrationRow[]>([]);
  const [parentAccounts, setParentAccounts] = useState<{ id: string; name: string; phone: string }[]>([]);
  const [classMap, setClassMap] = useState<Record<string, string>>({});
  const [boardMap, setBoardMap] = useState<Record<string, string>>({});
  const [demoStudents, setDemoStudents] = useState<StudentProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  const [activeTab, setActiveTab] = useState<FilterTab>("pending");
  const [searchQuery, setSearchQuery] = useState("");
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<{
    type: "success" | "error";
    text: string;
    activationToken?: string;
    studentId?: string;
    admissionNumber?: string;
  } | null>(null);
  const [approvedSessionById, setApprovedSessionById] = useState<Record<string, ApprovedSessionInfo>>({});

  const [reviewModalReq, setReviewModalReq] = useState<WorkspaceRegistrationRow | null>(null);
  const [matchedStudentId, setMatchedStudentId] = useState<string>("");
  const [selectedParentUserId, setSelectedParentUserId] = useState<string>("");
  const [modalError, setModalError] = useState<string | null>(null);

  const [rejectModalReq, setRejectModalReq] = useState<WorkspaceRegistrationRow | null>(null);
  const [rejectionReason, setRejectionReason] = useState(
    "Incomplete verification details. Please contact the front office."
  );

  useEffect(() => {
    if (!reviewModalReq && !rejectModalReq) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !processingId) {
        setReviewModalReq(null);
        setRejectModalReq(null);
        setModalError(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [reviewModalReq, rejectModalReq, processingId]);

  useEffect(() => {
    if (isServerMode || typeof window === "undefined") return;
    const handleUpdate = () => setRevision((r) => r + 1);
    window.addEventListener("aroush-registration-updated", handleUpdate);
    window.addEventListener("aroush-demo-storage-change", handleUpdate);
    return () => {
      window.removeEventListener("aroush-registration-updated", handleUpdate);
      window.removeEventListener("aroush-demo-storage-change", handleUpdate);
    };
  }, [isServerMode]);

  useEffect(() => {
    if (!isAdmin) return;
    const controller = new AbortController();
    let active = true;

    void Promise.resolve().then(async () => {
      if (!active) return;
      setLoading(true);
      setLoadError(null);

      try {
        const res = await workspace.listRegistrations(controller.signal);
        if (!active || controller.signal.aborted) return;

        if (!res.ok) {
          setRequests([]);
          setLoadError(
            res.reason === "forbidden"
              ? "Access to registration approvals is restricted to Academy Administrators."
              : res.reason === "unauthorized"
                ? "Sign in again as Academy Administrator to review registrations."
                : res.error || "Could not load registration requests."
          );
          return;
        }

        const nextClasses: Record<string, string> = {};
        for (const cls of res.data.classes) nextClasses[cls.id] = cls.name;
        const nextBoards: Record<string, string> = {};
        for (const brd of res.data.boards) nextBoards[brd.id] = brd.name;

        setRequests(res.data.registrations);
        setParentAccounts(res.data.parentAccounts);
        setClassMap(nextClasses);
        setBoardMap(nextBoards);

        if (caps.supportsRegistrationStudentMatching && workspace.readDemoSnapshot) {
          const snap = workspace.readDemoSnapshot();
          if (snap.ok) setDemoStudents(snap.data.students);
        } else {
          setDemoStudents([]);
        }
      } catch {
        if (active && !controller.signal.aborted) {
          setLoadError("Could not load registration requests. Please try again.");
        }
      } finally {
        if (active && !controller.signal.aborted) {
          setLoading(false);
        }
      }
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [workspace, isAdmin, caps.supportsRegistrationStudentMatching, revision]);

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    for (const req of requests) {
      if (req.status === "pending") pending++;
      else if (req.status === "approved") approved++;
      else if (req.status === "rejected") rejected++;
    }
    return {
      pending,
      approved,
      rejected,
      all: requests.length,
    };
  }, [requests]);

  const filteredRequests = useMemo(() => {
    return requests.filter((req) => {
      if (activeTab !== "all" && req.status !== activeTab) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const classLabel = (req.classId && classMap[req.classId]) || req.classGrade || "";
        const boardLabel = (req.boardId && boardMap[req.boardId]) || "";
        const hay = [
          req.name,
          req.identifier,
          req.role,
          req.id,
          classLabel,
          boardLabel,
          req.wardName ?? "",
          req.guardianName ?? "",
          req.guardianEmail ?? "",
          req.guardianPhone ?? "",
          req.guardianIdentifier ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [requests, activeTab, searchQuery, classMap, boardMap]);

  if (!isAdmin) {
    return (
      <Card padding="lg" style={{ textAlign: "center", margin: "var(--space-6) 0" }}>
        <div style={{ marginBottom: "var(--space-2)" }}>
          <Lock size={40} style={{ margin: "0 auto" }} aria-hidden="true" />
        </div>
        <h2 style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: "0 0 var(--space-2)" }}>
          Access Restricted: Registration Approvals
        </h2>
        <p role="alert" style={{ fontSize: "var(--text-sm)", color: "var(--color-neutral-dark)", maxWidth: "520px", margin: "0 auto", lineHeight: 1.5 }}>
          Reviewing and approving student or guardian registration applications is reserved strictly for Academy Administrators.
        </p>
      </Card>
    );
  }

  const openReviewModal = (req: WorkspaceRegistrationRow) => {
    setReviewModalReq(req);
    setActionNotice(null);
    setModalError(null);
    setSelectedParentUserId("");

    if (caps.supportsRegistrationStudentMatching) {
      const targetName = req.role === "parent" ? req.wardName || req.name : req.name;
      const cleanTarget = targetName.toLowerCase().trim();
      const cleanIdentifier = req.identifier.toLowerCase().trim();
      const candidate = demoStudents.find(
        (s) =>
          (s.linkedUserIdentifier && s.linkedUserIdentifier.toLowerCase().trim() === cleanIdentifier) ||
          s.guardianPhone.toLowerCase().trim() === cleanIdentifier ||
          s.name.toLowerCase() === cleanTarget ||
          (cleanTarget.length >= 4 && s.name.toLowerCase().includes(cleanTarget))
      );
      setMatchedStudentId(req.linkedStudentId || candidate?.id || "");
    } else {
      setMatchedStudentId("");
    }
  };

  const handleConfirmApproval = async () => {
    if (!reviewModalReq || processingId) return;
    if (reviewModalReq.status === "approved" && !caps.supportsApprovedRegistrationRelink) {
      setModalError(
        "Post-approval student re-linking is not supported in server mode because records are bound atomically on initial approval."
      );
      return;
    }

    const req = reviewModalReq;
    setProcessingId(req.id);
    setModalError(null);
    setActionNotice(null);

    try {
      const res = await workspace.approveRegistration(
        caps.supportsRegistrationStudentMatching
          ? {
              id: req.id,
              linkedStudentId: matchedStudentId || undefined,
              linkedStudentIds: matchedStudentId ? [matchedStudentId] : undefined,
            }
          : {
              id: req.id,
              parentUserId: selectedParentUserId || undefined,
            }
      );

      if (!res.ok) {
        setModalError(res.error || "Failed to approve registration request.");
        return;
      }

      if (caps.supportsRegistrationStudentMatching) {
        const matched = demoStudents.find((s) => s.id === matchedStudentId);
        const wasApproved = req.status === "approved";
        setActionNotice({
          type: "success",
          text: matched
            ? `${wasApproved ? "Academic link updated" : "Application"} for "${req.name}" ${wasApproved ? "and" : "approved and"} explicitly linked to academic record ${matched.name} (${matched.id.toUpperCase()}). The user may now sign in.`
            : `${wasApproved ? "Record updated" : "Application approved"} for "${req.name}" without academic record link (Requires Review). Portal access remains restricted until linked.`,
        });
      } else {
        const { studentId, admissionNumber, activationToken } = res.data;
        setApprovedSessionById((prev) => ({
          ...prev,
          [req.id]: { studentId, admissionNumber, activationToken },
        }));
        const idParts: string[] = [];
        if (admissionNumber) idParts.push(`Admission No: ${admissionNumber}`);
        if (studentId) idParts.push(`Student ID: ${studentId}`);
        const idSummary = idParts.length > 0 ? ` (${idParts.join(", ")})` : "";
        setActionNotice({
          type: "success",
          text: `Application approved for "${req.name}"${idSummary}.`,
          activationToken,
          studentId,
          admissionNumber,
        });
      }

      setReviewModalReq(null);
      setRevision((r) => r + 1);
      if (isServerMode && typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("aroush-registration-updated"));
      }
    } catch {
      setModalError("An unexpected error occurred while processing registration approval.");
    } finally {
      setProcessingId(null);
    }
  };

  const openRejectModal = (req: WorkspaceRegistrationRow) => {
    setRejectModalReq(req);
    setRejectionReason("Incomplete verification details. Please contact the front office.");
    setModalError(null);
    setActionNotice(null);
  };

  const handleConfirmReject = async () => {
    if (!rejectModalReq || processingId) return;
    const trimmedReason = rejectionReason.trim();
    if (!trimmedReason) {
      setModalError("Please enter a rejection reason before confirming.");
      return;
    }
    if (isServerMode && trimmedReason.length < 5) {
      setModalError("Reason must be at least 5 characters.");
      return;
    }

    const req = rejectModalReq;
    setProcessingId(req.id);
    setModalError(null);

    try {
      const res = await workspace.rejectRegistration({ id: req.id, reason: trimmedReason });
      if (!res.ok) {
        setModalError(res.error || "Failed to reject registration request.");
        return;
      }

      setActionNotice({
        type: "success",
        text: `Application for "${req.name}" (${req.identifier}) has been rejected. Login access is blocked.`,
      });
      setRejectModalReq(null);
      setRevision((r) => r + 1);
      if (isServerMode && typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("aroush-registration-updated"));
      }
    } catch {
      setModalError("An unexpected error occurred while rejecting registration.");
    } finally {
      setProcessingId(null);
    }
  };

  const matchingParentCandidates = reviewModalReq
    ? parentAccounts.filter(
        (parent) =>
          parent.phone === (reviewModalReq.guardianPhone ?? reviewModalReq.guardianIdentifier ?? "")
      )
    : [];

  const isReadOnlyApprovedModal =
    Boolean(reviewModalReq && reviewModalReq.status === "approved" && !caps.supportsApprovedRegistrationRelink);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)", minWidth: 0 }}>
      <Card padding="md">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            flexWrap: "wrap",
            gap: "var(--space-3)",
            marginBottom: "var(--space-4)",
          }}
        >
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", marginBottom: "4px", flexWrap: "wrap" }}>
              <h2 style={{ fontSize: "var(--text-lg)", margin: 0 }}>
                Applicant Registration &amp; Identity Matching
              </h2>
              <Badge variant="accent" size="sm">
                {isServerMode ? "Atomic Provisioning" : "Administrative Gatekeeper (Flow B)"}
              </Badge>
            </div>
            <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: 0 }}>
              {isServerMode
                ? "Review self-registration submissions, verify guardian details, link or provision parent accounts, and issue one-time activation codes."
                : "Review self-registration submissions, verify identity, and explicitly bind user accounts to official academic student records before granting portal access."}
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={loading || processingId !== null}
            onClick={() => setRevision((r) => r + 1)}
            style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
          >
            <RefreshCw size={14} aria-hidden="true" />
            <span>Refresh List</span>
          </Button>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
            gap: "var(--space-3)",
            borderTop: "1px solid var(--color-border)",
            paddingTop: "var(--space-4)",
          }}
        >
          {(
            [
              {
                key: "pending",
                label: "Pending Review",
                count: counts.pending,
                activeBg: "var(--color-warning-bg)",
                activeBorder: "var(--color-warning)",
                valueColor: "var(--color-warning)",
                textColor: "var(--color-neutral-dark)",
              },
              {
                key: "approved",
                label: "Approved & Linked",
                count: counts.approved,
                activeBg: "var(--color-success-bg)",
                activeBorder: "var(--color-positive)",
                valueColor: "var(--color-positive)",
                textColor: "var(--color-neutral-dark)",
              },
              {
                key: "rejected",
                label: "Rejected Submissions",
                count: counts.rejected,
                activeBg: "var(--color-danger-bg)",
                activeBorder: "var(--color-danger)",
                valueColor: "var(--color-danger)",
                textColor: "var(--color-neutral-dark)",
              },
              {
                key: "all",
                label: "Total Applications",
                count: counts.all,
                activeBg: "var(--color-primary)",
                activeBorder: "var(--color-primary)",
                valueColor: "var(--brand-white)",
                textColor: "var(--brand-limestone)",
              },
            ] as const
          ).map((item) => {
            const isSelected = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                style={{
                  textAlign: "left",
                  padding: "var(--space-3)",
                  borderRadius: "var(--radius-md)",
                  backgroundColor: isSelected ? item.activeBg : "var(--color-surface-muted)",
                  border: `1px solid ${isSelected ? item.activeBorder : "var(--color-border)"}`,
                  color: item.key === "all" && isSelected ? "var(--brand-white)" : "var(--color-primary)",
                  cursor: "pointer",
                  transition: "all var(--transition-fast)",
                }}
              >
                <div
                  style={{
                    fontSize: "11px",
                    color: item.key === "all" && isSelected ? item.textColor : "var(--color-neutral-dark)",
                    fontWeight: 500,
                  }}
                >
                  {item.label}
                </div>
                <div
                  style={{
                    fontSize: "var(--text-xl)",
                    fontWeight: 700,
                    color: item.key === "all" && !isSelected ? "var(--color-primary)" : item.valueColor,
                    marginTop: "2px",
                  }}
                >
                  {item.count}
                </div>
              </button>
            );
          })}
        </div>
      </Card>

      {actionNotice && (
        <div
          style={{
            backgroundColor: actionNotice.type === "success" ? "var(--color-success-bg)" : "var(--color-danger-bg)",
            border: `1px solid ${actionNotice.type === "success" ? "var(--color-success-border)" : "var(--color-danger-border)"}`,
            borderRadius: "var(--radius-md)",
            padding: "var(--space-3) var(--space-4)",
            display: "flex",
            flexDirection: "column",
            gap: "6px",
            fontSize: "var(--text-xs)",
            fontWeight: 500,
            color: actionNotice.type === "success" ? "var(--color-positive)" : "var(--color-danger)",
          }}
          role={actionNotice.type === "error" ? "alert" : "status"}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
            <span>{actionNotice.text}</span>
            <button
              type="button"
              onClick={() => setActionNotice(null)}
              aria-label="Dismiss notice"
              style={{ border: "none", background: "none", cursor: "pointer", color: "inherit", padding: "2px" }}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
          {actionNotice.activationToken && (
            <div style={{ color: "var(--color-primary)", fontWeight: 600, overflowWrap: "anywhere" }}>
              Parent activation code (shown once, expires in 24 hours):{" "}
              <code>{actionNotice.activationToken}</code>. Verify identity manually before sharing. Activate at{" "}
              <Link href="/activate" style={{ textDecoration: "underline" }}>
                /activate
              </Link>
              .
            </div>
          )}
        </div>
      )}

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-3)" }}>
        <div
          style={{
            display: "flex",
            gap: "var(--space-1)",
            backgroundColor: "var(--color-surface-muted)",
            padding: "3px",
            borderRadius: "var(--radius-md)",
            border: "1px solid var(--color-border)",
            flexWrap: "wrap",
          }}
          role="tablist"
          aria-label="Filter registrations by status"
        >
          {(
            [
              { id: "pending", label: `Pending (${counts.pending})` },
              { id: "approved", label: `Approved (${counts.approved})` },
              { id: "rejected", label: `Rejected (${counts.rejected})` },
              { id: "all", label: `All (${counts.all})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                padding: "6px 12px",
                borderRadius: "var(--radius-sm)",
                border: "none",
                fontSize: "var(--text-xs)",
                fontWeight: activeTab === tab.id ? 600 : 400,
                backgroundColor: activeTab === tab.id ? "var(--color-surface)" : "transparent",
                color: activeTab === tab.id ? "var(--color-primary)" : "var(--color-neutral-dark)",
                boxShadow: activeTab === tab.id ? "var(--shadow-sm)" : "none",
                cursor: "pointer",
                transition: "all var(--transition-fast)",
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <input
          type="text"
          aria-label="Search applicant name, email, guardian, or role"
          placeholder="Search applicant name, email, guardian, or role..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          style={{
            flex: "1 1 240px",
            maxWidth: "360px",
            padding: "7px 12px",
            borderRadius: "var(--radius-md)",
            border: "1px solid var(--color-input-border)",
            backgroundColor: "var(--color-surface)",
            fontSize: "var(--text-xs)",
            color: "var(--color-primary)",
            outline: "none",
          }}
        />
      </div>

      <WorkspaceSectionTransition transitionKey={activeTab}>
      {loading ? (
        <Card padding="lg">
          <p role="status" style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-neutral-dark)" }}>
            Loading registration requests...
          </p>
        </Card>
      ) : loadError ? (
        <Card padding="lg">
          <div role="alert" style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)", alignItems: "flex-start" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", color: "var(--color-danger)", fontWeight: 600, fontSize: "var(--text-sm)" }}>
              <AlertCircle size={16} aria-hidden="true" />
              <span>{loadError}</span>
            </div>
            <Button type="button" variant="secondary" size="sm" onClick={() => setRevision((r) => r + 1)}>
              Retry
            </Button>
          </div>
        </Card>
      ) : (
        <div style={{ backgroundColor: "var(--color-surface)", borderRadius: "var(--radius-lg)", border: "1px solid var(--color-border)", overflow: "hidden" }}>
          <div tabIndex={0} role="region" aria-label="Registration approvals table" style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "var(--text-xs)", minWidth: "780px" }}>
              <thead>
                <tr style={{ backgroundColor: "var(--color-surface-muted)", borderBottom: "1px solid var(--color-border)" }}>
                  <th scope="col" style={{ padding: "10px 14px", fontWeight: 600 }}>Applicant</th>
                  <th scope="col" style={{ padding: "10px 14px", fontWeight: 600 }}>Contact &amp; Guardian</th>
                  <th scope="col" style={{ padding: "10px 14px", fontWeight: 600 }}>Role &amp; Scope</th>
                  <th scope="col" style={{ padding: "10px 14px", fontWeight: 600 }}>Linked Academic Record</th>
                  <th scope="col" style={{ padding: "10px 14px", fontWeight: 600 }}>Submitted On</th>
                  <th scope="col" style={{ padding: "10px 14px", fontWeight: 600 }}>Status</th>
                  <th scope="col" style={{ padding: "10px 14px", fontWeight: 600, textAlign: "right" }}>Administrative Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredRequests.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ padding: "var(--space-10) var(--space-4)", textAlign: "center" }}>
                      <div style={{ fontWeight: 600, fontSize: "var(--text-sm)", color: "var(--color-primary)", marginBottom: "4px" }}>
                        {activeTab === "pending" ? "No Pending Registrations" : "No Applications Found"}
                      </div>
                      <p role="status" style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: 0 }}>
                        {activeTab === "pending"
                          ? "All submitted registration requests have been processed. New applicant submissions will appear here automatically."
                          : searchQuery.trim()
                            ? `No applications match "${searchQuery}".`
                            : `There are currently no registration applications with status "${activeTab}".`}
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredRequests.map((req) => {
                    const isProcessing = processingId === req.id;
                    const matchedStudent =
                      caps.supportsRegistrationStudentMatching && req.linkedStudentId
                        ? demoStudents.find((s) => s.id === req.linkedStudentId) ?? null
                        : null;
                    const sessionApproved = approvedSessionById[req.id];
                    const resolvedClass = (req.classId && classMap[req.classId]) || req.classGrade || null;
                    const resolvedBoard = (req.boardId && boardMap[req.boardId]) || null;

                    return (
                      <tr
                        key={req.id}
                        style={{
                          borderBottom: "1px solid var(--color-border)",
                          transition: "background-color var(--transition-fast)",
                        }}
                      >
                        <td style={{ padding: "12px 14px", verticalAlign: "middle" }}>
                          <div style={{ fontWeight: 600, color: "var(--color-primary)" }}>
                            {req.name}
                          </div>
                          <div style={{ fontSize: "10px", color: "var(--color-neutral-dark)", fontFamily: "monospace" }}>
                            Ref: {req.id}
                          </div>
                        </td>

                        <td style={{ padding: "12px 14px", verticalAlign: "middle" }}>
                          <div style={{ color: "var(--color-primary)", wordBreak: "break-all" }}>
                            {req.identifier}
                          </div>
                          {(req.guardianName || req.guardianEmail || req.guardianPhone || req.guardianIdentifier) && (
                            <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)", marginTop: "3px" }}>
                              Guardian: <strong>{req.guardianName || "Listed"}</strong>
                              {req.guardianEmail ? ` (${req.guardianEmail})` : ""}
                              {req.guardianPhone || req.guardianIdentifier
                                ? ` - ${req.guardianPhone ?? req.guardianIdentifier}`
                                : ""}
                            </div>
                          )}
                        </td>

                        <td style={{ padding: "12px 14px", verticalAlign: "middle" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                            <Badge variant={req.role === "student" ? "accent" : "default"} size="sm">
                              {req.role === "student" ? "Student" : "Parent"}
                            </Badge>
                            {resolvedClass && (
                              <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                                {resolvedClass}
                                {resolvedBoard ? ` (${resolvedBoard})` : ""}
                              </span>
                            )}
                            {!resolvedClass && resolvedBoard && (
                              <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                                {resolvedBoard}
                              </span>
                            )}
                            {req.wardName && (
                              <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                                Ward: {req.wardName}
                              </span>
                            )}
                          </div>
                        </td>

                        <td style={{ padding: "12px 14px", verticalAlign: "middle" }}>
                          {caps.supportsRegistrationStudentMatching ? (
                            matchedStudent ? (
                              <div>
                                <Badge variant="success" size="sm">
                                  {matchedStudent.id.toUpperCase()} - {matchedStudent.name}
                                </Badge>
                                <div style={{ fontSize: "10px", color: "var(--color-neutral-dark)", marginTop: "2px" }}>
                                  {matchedStudent.classGrade} ({matchedStudent.board})
                                </div>
                              </div>
                            ) : req.status === "approved" ? (
                              <Badge variant="warning" size="sm">
                                Unlinked (Requires Review)
                              </Badge>
                            ) : (
                              <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                                Pending Match
                              </span>
                            )
                          ) : sessionApproved ? (
                            <div>
                              <Badge variant="success" size="sm">
                                {sessionApproved.admissionNumber || "Provisioned"}
                              </Badge>
                              {sessionApproved.studentId && (
                                <div style={{ fontSize: "10px", color: "var(--color-neutral-dark)", marginTop: "2px" }}>
                                  ID: {sessionApproved.studentId}
                                </div>
                              )}
                            </div>
                          ) : req.status === "approved" ? (
                            <Badge variant="success" size="sm">
                              Provisioned &amp; Linked
                            </Badge>
                          ) : req.status === "rejected" ? (
                            <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                              Not Provisioned
                            </span>
                          ) : (
                            <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                              Created on Approval
                            </span>
                          )}
                        </td>

                        <td style={{ padding: "12px 14px", verticalAlign: "middle", whiteSpace: "nowrap" }}>
                          <div style={{ color: "var(--color-neutral-dark)" }}>
                            {formatDisplayDate(req.submittedAt, isServerMode)}
                          </div>
                        </td>

                        <td style={{ padding: "12px 14px", verticalAlign: "middle" }}>
                          {req.status === "pending" && (
                            <Badge variant="warning" size="sm">
                              Pending Review
                            </Badge>
                          )}
                          {req.status === "approved" && (
                            <div>
                              <Badge variant="success" size="sm">
                                Approved
                              </Badge>
                              {req.reviewedAt && (
                                <div style={{ fontSize: "10px", color: "var(--color-neutral-dark)", marginTop: "2px" }}>
                                  {formatDisplayDate(req.reviewedAt, isServerMode)}
                                </div>
                              )}
                            </div>
                          )}
                          {req.status === "rejected" && (
                            <div>
                              <Badge variant="danger" size="sm">
                                Rejected
                              </Badge>
                              {req.rejectionReason && (
                                <div
                                  style={{
                                    fontSize: "10px",
                                    color: "var(--color-neutral-dark)",
                                    marginTop: "2px",
                                    maxWidth: "200px",
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    whiteSpace: "nowrap",
                                  }}
                                  title={req.rejectionReason}
                                >
                                  {req.rejectionReason}
                                </div>
                              )}
                            </div>
                          )}
                        </td>

                        <td style={{ padding: "12px 14px", verticalAlign: "middle", textAlign: "right" }}>
                          {req.status === "pending" ? (
                            <div style={{ display: "inline-flex", gap: "var(--space-2)", alignItems: "center" }}>
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                disabled={isProcessing}
                                onClick={() => openReviewModal(req)}
                                style={{ padding: "4px 10px", fontSize: "11px" }}
                              >
                                {caps.supportsRegistrationStudentMatching ? "Review & Match" : "Review & Approve"}
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isProcessing}
                                onClick={() => openRejectModal(req)}
                                style={{
                                  padding: "4px 10px",
                                  fontSize: "11px",
                                  color: "var(--color-danger)",
                                  borderColor: "var(--color-danger-border)",
                                }}
                              >
                                Reject
                              </Button>
                            </div>
                          ) : req.status === "approved" ? (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => openReviewModal(req)}
                              style={{ padding: "3px 8px", fontSize: "10px" }}
                            >
                              {caps.supportsApprovedRegistrationRelink ? "Edit Link" : "View Details"}
                            </Button>
                          ) : (
                            <span style={{ fontSize: "11px", color: "var(--color-danger)", fontWeight: 500 }}>
                              Sign-In Blocked
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
      </WorkspaceSectionTransition>

      {reviewModalReq && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="review-applicant-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !processingId) setReviewModalReq(null);
          }}
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "var(--color-overlay)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 110,
            padding: "var(--space-4)",
          }}
        >
          <div
            style={{
              backgroundColor: "var(--color-surface)",
              borderRadius: "var(--radius-xl)",
              maxWidth: "560px",
              width: "100%",
              maxHeight: "90vh",
              overflowY: "auto",
              padding: "var(--space-6)",
              border: "1px solid var(--color-border)",
              boxShadow: "var(--shadow-lg)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-4)" }}>
              <div>
                <h3 id="review-applicant-modal-title" style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>
                  {isReadOnlyApprovedModal
                    ? "Approved Registration & Link Details"
                    : caps.supportsRegistrationStudentMatching
                      ? "Review Applicant & Bind Academic Record"
                      : "Review Applicant & Approve Account"}
                </h3>
                <span style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
                  {isServerMode
                    ? "Validate applicant and guardian identity before atomic provisioning."
                    : "Flow B: Validate applicant identity before approving portal access."}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setReviewModalReq(null)}
                aria-label="Close modal"
                style={{ border: "none", background: "none", cursor: "pointer", color: "var(--color-primary)", padding: "4px" }}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            {modalError && (
              <div
                role="alert"
                style={{
                  backgroundColor: "var(--brand-limestone-light)",
                  border: "1px solid var(--color-danger-border)",
                  borderRadius: "var(--radius-sm)",
                  padding: "8px 12px",
                  fontSize: "var(--text-xs)",
                  color: "var(--color-danger)",
                  marginBottom: "var(--space-3)",
                }}
              >
                {modalError}
              </div>
            )}

            <div
              style={{
                padding: "var(--space-3) var(--space-4)",
                backgroundColor: "var(--color-surface-muted)",
                borderRadius: "var(--radius-md)",
                border: "1px solid var(--color-border)",
                marginBottom: "var(--space-4)",
                fontSize: "var(--text-xs)",
                display: "flex",
                flexDirection: "column",
                gap: "4px",
              }}
            >
              <div><strong>Applicant Name:</strong> {reviewModalReq.name}</div>
              <div><strong>Email / Phone:</strong> {reviewModalReq.identifier}</div>
              <div><strong>Requested Portal:</strong> {reviewModalReq.role === "student" ? "Student Portal" : "Parent Portal"}</div>
              {((reviewModalReq.classId && classMap[reviewModalReq.classId]) || reviewModalReq.classGrade) && (
                <div>
                  <strong>Class / Grade:</strong>{" "}
                  {(reviewModalReq.classId && classMap[reviewModalReq.classId]) || reviewModalReq.classGrade}
                </div>
              )}
              {reviewModalReq.boardId && boardMap[reviewModalReq.boardId] && (
                <div><strong>Board:</strong> {boardMap[reviewModalReq.boardId]}</div>
              )}
              {reviewModalReq.wardName && <div><strong>Stated Ward Name:</strong> {reviewModalReq.wardName}</div>}
              {reviewModalReq.guardianName && <div><strong>Guardian Name:</strong> {reviewModalReq.guardianName}</div>}
              {reviewModalReq.guardianEmail && <div><strong>Guardian Email:</strong> {reviewModalReq.guardianEmail}</div>}
              {(reviewModalReq.guardianPhone || reviewModalReq.guardianIdentifier) && (
                <div><strong>Guardian Phone:</strong> {reviewModalReq.guardianPhone ?? reviewModalReq.guardianIdentifier}</div>
              )}
              {approvedSessionById[reviewModalReq.id]?.studentId && (
                <div>
                  <strong>Provisioned Student ID:</strong> <code>{approvedSessionById[reviewModalReq.id].studentId}</code>
                </div>
              )}
              {approvedSessionById[reviewModalReq.id]?.admissionNumber && (
                <div>
                  <strong>Admission Number:</strong> <strong>{approvedSessionById[reviewModalReq.id].admissionNumber}</strong>
                </div>
              )}
            </div>

            {caps.supportsRegistrationStudentMatching ? (
              <div style={{ marginBottom: "var(--space-4)" }}>
                <label htmlFor="review-student-match" style={{ fontSize: "var(--text-xs)", fontWeight: 700, display: "block", marginBottom: "6px" }}>
                  Select Matching Academic Student Record *
                </label>
                <select
                  id="review-student-match"
                  aria-label="Select Matching Academic Student Record *"
                  value={matchedStudentId}
                  onChange={(e) => setMatchedStudentId(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: "var(--radius-sm)",
                    border: "1px solid var(--color-input-border)",
                    fontSize: "var(--text-xs)",
                    backgroundColor: "var(--color-surface)",
                    color: "var(--color-primary)",
                    boxSizing: "border-box",
                  }}
                >
                  <option value="">-- No Match (Keep Unlinked / Requires Review) --</option>
                  {demoStudents.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.id.toUpperCase()} - {s.classGrade} - {s.board})
                    </option>
                  ))}
                </select>

                {matchedStudentId ? (
                  <div style={{ marginTop: "8px", padding: "8px 12px", backgroundColor: "var(--brand-sage-light)", border: "1px solid var(--color-success-border)", borderRadius: "var(--radius-sm)", fontSize: "11px", color: "var(--color-positive)" }}>
                    This account will be securely bound to{" "}
                    <strong>{demoStudents.find((s) => s.id === matchedStudentId)?.name} ({matchedStudentId.toUpperCase()})</strong>. Portal sign-in will exclusively resolve this student&apos;s records.
                  </div>
                ) : (
                  <div style={{ marginTop: "8px", padding: "8px 12px", backgroundColor: "var(--brand-limestone-light)", border: "1px solid var(--color-warning-border)", borderRadius: "var(--radius-sm)", fontSize: "11px", color: "var(--color-warning)" }}>
                    Notice: If approved without an academic student link, this account cannot access personal student modules. It will remain in &quot;Requires Review&quot; state until linked.
                  </div>
                )}
              </div>
            ) : isReadOnlyApprovedModal ? (
              <div
                role="status"
                style={{
                  marginBottom: "var(--space-4)",
                  padding: "10px 12px",
                  backgroundColor: "var(--color-surface-muted)",
                  border: "1px solid var(--color-border)",
                  borderRadius: "var(--radius-sm)",
                  fontSize: "var(--text-xs)",
                  color: "var(--color-neutral-dark)",
                }}
              >
                Post-approval student re-linking is unavailable in server mode. Records are provisioned and bound atomically during initial approval.
              </div>
            ) : caps.supportsRegistrationsParentLinking ? (
              <div style={{ marginBottom: "var(--space-4)" }}>
                <label htmlFor="review-parent-account" style={{ fontSize: "var(--text-xs)", fontWeight: 700, display: "block", marginBottom: "6px" }}>
                  Parent account for this student
                </label>
                <select
                  id="review-parent-account"
                  value={selectedParentUserId}
                  onChange={(e) => setSelectedParentUserId(e.target.value)}
                  className="server-field"
                >
                  <option value="">Create new parent account</option>
                  {matchingParentCandidates.map((parent) => (
                    <option key={parent.id} value={parent.id}>
                      {parent.name} - {parent.phone}
                    </option>
                  ))}
                </select>
                <div style={{ marginTop: "8px", padding: "8px 12px", backgroundColor: "var(--brand-sage-light)", border: "1px solid var(--color-border)", borderRadius: "var(--radius-sm)", fontSize: "11px", color: "var(--color-primary)" }}>
                  Confirm the guardian identity offline before approving. Approving creates the student record, links or creates the guardian account, and generates a one-time activation code.
                </div>
              </div>
            ) : null}

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)", borderTop: "1px solid var(--color-border)", paddingTop: "var(--space-3)" }}>
              <Button type="button" variant="secondary" size="sm" onClick={() => setReviewModalReq(null)}>
                {isReadOnlyApprovedModal ? "Close" : "Cancel"}
              </Button>
              {!isReadOnlyApprovedModal && (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={processingId !== null}
                  onClick={() => {
                    void handleConfirmApproval();
                  }}
                >
                  {processingId
                    ? "Processing..."
                    : caps.supportsRegistrationStudentMatching
                      ? matchedStudentId
                        ? "Approve & Bind Record"
                        : "Approve Unlinked"
                      : "Approve & Provision"}
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {rejectModalReq && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reject-applicant-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !processingId) setRejectModalReq(null);
          }}
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "var(--color-overlay)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 110,
            padding: "var(--space-4)",
          }}
        >
          <div
            style={{
              backgroundColor: "var(--color-surface)",
              borderRadius: "var(--radius-xl)",
              maxWidth: "460px",
              width: "100%",
              maxHeight: "90vh",
              overflowY: "auto",
              padding: "var(--space-6)",
              border: "1px solid var(--color-border)",
              boxShadow: "var(--shadow-lg)",
            }}
          >
            <h3 id="reject-applicant-modal-title" style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: "0 0 var(--space-2) 0", color: "var(--color-danger)" }}>
              Reject Registration Application
            </h3>
            <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: "0 0 var(--space-4) 0" }}>
              Are you sure you want to reject the application for <strong>{rejectModalReq.name}</strong> ({rejectModalReq.identifier})? Login access will be strictly blocked.
            </p>
            {modalError && (
              <div
                role="alert"
                style={{
                  backgroundColor: "var(--brand-limestone-light)",
                  border: "1px solid var(--color-danger-border)",
                  borderRadius: "var(--radius-sm)",
                  padding: "8px 12px",
                  fontSize: "var(--text-xs)",
                  color: "var(--color-danger)",
                  marginBottom: "var(--space-3)",
                }}
              >
                {modalError}
              </div>
            )}
            <div style={{ marginBottom: "var(--space-4)" }}>
              <label htmlFor="reject-reason-textarea" style={{ fontSize: "11px", fontWeight: 600, display: "block", marginBottom: "4px" }}>
                Reason for Rejection {isServerMode ? "(minimum 5 characters)" : ""}
              </label>
              <textarea
                id="reject-reason-textarea"
                rows={3}
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                style={{
                  width: "100%",
                  padding: "8px 10px",
                  fontSize: "var(--text-xs)",
                  borderRadius: "var(--radius-sm)",
                  border: "1px solid var(--color-input-border)",
                  backgroundColor: "var(--color-surface)",
                  color: "var(--color-primary)",
                  boxSizing: "border-box",
                }}
              />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)" }}>
              <Button type="button" variant="secondary" size="sm" onClick={() => setRejectModalReq(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={!rejectionReason.trim() || (isServerMode && rejectionReason.trim().length < 5) || Boolean(processingId)}
                onClick={() => {
                  void handleConfirmReject();
                }}
                style={{ backgroundColor: "var(--color-danger)", borderColor: "var(--color-danger)" }}
              >
                {processingId ? "Rejecting..." : "Confirm Rejection"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
