"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { AlertCircle, Check, Clock, Lock, RefreshCw, X } from "lucide-react";
import { WorkspaceSectionTransition } from "../common/WorkspaceSectionTransition";
import { useWorkspace, useWorkspaceCapabilities } from "@/lib/workspace";
import { formatPaise, formatTitleStatus, kolkataToday, parsePaiseInput, pluralizeCount } from "@/lib/workspace/money";
import type {
  WorkspaceFeeObligation,
  WorkspaceFeeReceipt,
  WorkspaceFeesData,
} from "@/lib/workspace";
import type { StudentProfile, UserRole } from "@/types";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { FeeReceiptModal, type FeeReceiptVoucherData } from "./FeeReceiptModal";

const DemoFeeExtras =
  process.env.NODE_ENV === "production" ||
  process.env.NEXT_PUBLIC_AUTH_MODE === "server"
    ? null
    : dynamic(
        () => import("./DemoFeeExtras").then((m) => m.DemoFeeExtras),
        { ssr: false }
      );

type AdminFeeTab = "ledgers" | "collection" | "review" | "receipts" | "payee";

export interface FeesModuleProps {
  role: UserRole;
  studentId?: string;
  parentStudent?: StudentProfile | null;
  onNavigateTab?: (tab: string) => void;
}

function formatWorkspaceError(reason: string | undefined, fallback: string): string {
  switch (reason) {
    case "unauthorized":
      return "Your session expired. Sign in again to access fees.";
    case "forbidden":
      return "You do not have permission to access this fee record.";
    case "conflict":
      return "This record changed, balance was exceeded, or the request key was already used. Refresh and review before retrying.";
    case "invalid_request":
      return fallback || "Check the entered values and try again.";
    case "incomplete_setup":
      return "Your account is not linked to a student record yet.";
    case "unavailable":
      return fallback || "Receiving details are not configured yet.";
    default:
      return fallback || "Unable to complete request. Try again.";
  }
}

function PayerObligationCard({
  item,
  data,
  page,
  studentId,
  busy,
  isServerMode,
  onSubmitUpi,
  onOpenReceipt,
}: {
  item: WorkspaceFeeObligation;
  data: WorkspaceFeesData;
  page: number;
  studentId?: string;
  busy: boolean;
  isServerMode: boolean;
  onSubmitUpi: (input: {
    obligationId: string;
    amountPaise: number;
    transferOn: string;
    referenceId: string;
  }) => Promise<boolean>;
  onOpenReceipt: (receipt: WorkspaceFeeReceipt, periodKey: string, remainingBalancePaise: number) => void;
}) {
  const workspace = useWorkspace();
  const [expanded, setExpanded] = useState(item.balancePaise > 0);
  const [amountText, setAmountText] = useState((item.balancePaise / 100).toFixed(2));
  const [transferOn, setTransferOn] = useState(kolkataToday());
  const [referenceId, setReferenceId] = useState("");
  const [copyMsg, setCopyMsg] = useState("");
  const [formErr, setFormErr] = useState("");

  const parsedPaise = parsePaiseInput(amountText);
  const validAmount = parsedPaise !== null && parsedPaise > 0 && parsedPaise <= item.balancePaise;

  const qrResult =
    validAmount && data.payee?.upiId
      ? workspace.getUpiQrUrl({
          obligationId: item.id,
          amountPaise: parsedPaise,
          page,
          studentId,
        })
      : null;

  const qrUrl = qrResult?.ok ? qrResult.data : "";
  const upiAppUrl =
    validAmount && data.payee?.upiId
      ? `upi://pay?${new URLSearchParams({
          pa: data.payee.upiId,
          pn: data.payee.name,
          am: (parsedPaise / 100).toFixed(2),
          cu: "INR",
        })}`
      : "";

  const obSubmissions = data.submissions.filter((s) => s.obligationId === item.id);
  const obPayments = data.payments.filter((p) => p.obligationId === item.id);
  const obAdjustments = data.adjustments.filter((a) => a.obligationId === item.id);
  const paymentIds = new Set(obPayments.map((p) => p.id));
  const obReceipts = data.receipts.filter((r) => paymentIds.has(r.paymentId));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr("");
    if (!validAmount || parsedPaise === null) {
      setFormErr("Enter a positive amount up to the remaining balance.");
      return;
    }
    const cleanRef = referenceId.trim();
    if (!/^[A-Za-z0-9/-]{2,100}$/.test(cleanRef)) {
      setFormErr("Enter a valid UPI reference ID (2-100 letters, digits, /, or -).");
      return;
    }
    const ok = await onSubmitUpi({
      obligationId: item.id,
      amountPaise: parsedPaise,
      transferOn,
      referenceId: cleanRef,
    });
    if (ok) {
      setReferenceId("");
    }
  };

  return (
    <Card padding="md" style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "var(--space-2)" }}>
        <div style={{ minWidth: 0, overflowWrap: "anywhere" }}>
          <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>{item.periodKey}</h3>
          <p style={{ margin: "4px 0 0", fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
            {item.studentName} - Due {item.dueOn} - Balance <strong>{formatPaise(item.balancePaise)}</strong> of {formatPaise(item.amountPaise)}
          </p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <Badge variant={item.balancePaise === 0 ? "success" : "warning"} size="sm">
            {item.balancePaise === 0 ? "Settled" : "Due"}
          </Badge>
          {item.balancePaise > 0 && data.payee?.upiId && (
            <Button
              type="button"
              size="sm"
              variant={expanded ? "secondary" : "primary"}
              onClick={() => setExpanded((prev) => !prev)}
            >
              {expanded ? "Hide UPI Panel" : "Pay via UPI"}
            </Button>
          )}
        </div>
      </div>

      {item.balancePaise > 0 &&
        (data.payee?.upiId ? (
          expanded && (
            <div style={{ display: "grid", gap: "var(--space-3)", paddingTop: "var(--space-3)", borderTop: "1px solid var(--color-border)" }}>
              <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--color-primary)" }}>
                Payee: <strong>{data.payee.name}</strong>. Verify receiving details before transferring. Returning from a UPI app does not settle this ledger.
              </p>
              <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "var(--space-2)", fontSize: "var(--text-xs)" }}>
                <span>UPI ID: <strong>{data.payee.upiId}</strong></span>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(data.payee?.upiId ?? "");
                      setCopyMsg("UPI ID copied.");
                    } catch {
                      setCopyMsg("Could not copy automatically. Select and copy the UPI ID manually.");
                    }
                  }}
                >
                  Copy UPI ID
                </Button>
              </div>
              {data.payee.phone && (
                <p style={{ margin: 0, fontSize: "var(--text-xs)" }}>Payment phone: {data.payee.phone}</p>
              )}
              {copyMsg && (
                <p role="status" style={{ margin: 0, fontSize: "11px", color: "var(--color-positive)" }}>
                  {copyMsg}
                </p>
              )}

              <label className="server-label" style={{ maxWidth: "240px" }}>
                Intended amount in rupees
                <input
                  aria-label={`Intended amount in rupees for ${item.periodKey}`}
                  inputMode="decimal"
                  value={amountText}
                  onChange={(e) => setAmountText(e.target.value)}
                  className="server-field"
                />
              </label>

              {!validAmount && (
                <p role="alert" style={{ margin: 0, fontSize: "11px", color: "var(--color-danger)" }}>
                  Enter an amount above zero and no greater than {formatPaise(item.balancePaise)}.
                </p>
              )}

              {validAmount && qrUrl && (
                <div style={{ display: "grid", gap: "var(--space-2)", justifyItems: "start" }}>
                  <Image
                    src={qrUrl}
                    unoptimized
                    alt={`UPI QR for ${data.payee.name} and ${formatPaise(parsedPaise)}`}
                    width={220}
                    height={220}
                    style={{ maxWidth: "100%", height: "auto", border: "1px solid var(--color-border)", borderRadius: "var(--radius-md)" }}
                  />
                  <div style={{ display: "flex", gap: "var(--space-4)", flexWrap: "wrap", fontSize: "var(--text-xs)" }}>
                    {isServerMode && (
                      <a href={`${qrUrl}&download=1`} style={{ textDecoration: "underline", color: "var(--color-primary)" }}>
                        Download QR
                      </a>
                    )}
                    {upiAppUrl && (
                      <a href={upiAppUrl} style={{ textDecoration: "underline", color: "var(--color-primary)" }}>
                        Open in UPI app for {formatPaise(parsedPaise)}
                      </a>
                    )}
                  </div>
                </div>
              )}

              {validAmount && qrResult && !qrResult.ok && (
                <p role="alert" style={{ margin: 0, fontSize: "11px", color: "var(--color-danger)" }}>
                  {qrResult.error || "Unable to generate UPI QR code."}
                </p>
              )}

              <form onSubmit={handleSubmit} style={{ display: "grid", gap: "var(--space-3)" }}>
                <p style={{ margin: 0, fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                  {isServerMode
                    ? "After transferring, submit your UPI reference for manual verification. No proof upload is available."
                    : "After transferring, submit your UPI reference for manual verification. Optional demo screenshot upload is available below."}
                </p>
                {formErr && (
                  <p role="alert" style={{ margin: 0, fontSize: "11px", color: "var(--color-danger)" }}>
                    {formErr}
                  </p>
                )}
                <div className="server-form-grid">
                  <label className="server-label">
                    Transfer date (Asia/Kolkata)
                    <input
                      className="server-field"
                      type="date"
                      required
                      value={transferOn}
                      onChange={(e) => setTransferOn(e.target.value)}
                    />
                  </label>
                  <label className="server-label">
                    UPI reference
                    <input
                      className="server-field"
                      required
                      minLength={2}
                      maxLength={100}
                      value={referenceId}
                      onChange={(e) => setReferenceId(e.target.value)}
                      placeholder="UTR / reference number"
                    />
                  </label>
                  <div style={{ display: "flex", alignItems: "end" }}>
                    <Button type="submit" size="sm" disabled={busy || !validAmount}>
                      {busy ? "Submitting..." : "Submit for review"}
                    </Button>
                  </div>
                </div>
              </form>
            </div>
          )
        ) : (
          <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
            UPI payments are unavailable until the academy configures receiving details. Contact the administrator about cash collection.
          </p>
        ))}

      {obSubmissions.length > 0 && (
        <div style={{ display: "grid", gap: "6px", borderTop: "1px solid var(--color-border-subtle)", paddingTop: "var(--space-2)" }}>
          {obSubmissions.map((subm) => (
            <div key={subm.id} className="server-list-row" style={{ gap: "8px", flexWrap: "wrap" }}>
              <span style={{ fontSize: "var(--text-xs)" }}>
                UPI Ref <strong>{subm.referenceId || "Pending"}</strong>: {formatPaise(subm.amountPaise)} on {subm.transferOn}
                {subm.reviewReason ? ` - ${subm.reviewReason}` : ""}
                {subm.status === "pending" ? " (Not yet settled in this ledger)" : ""}
              </span>
              <Badge variant={subm.status === "verified" ? "success" : subm.status === "rejected" ? "danger" : "warning"} size="sm">
                {subm.status || "pending"}
              </Badge>
            </div>
          ))}
        </div>
      )}

      {obPayments.length > 0 && (
        <div style={{ display: "grid", gap: "6px", borderTop: "1px solid var(--color-border-subtle)", paddingTop: "var(--space-2)" }}>
          {obPayments.map((pay) => (
            <div key={pay.id} className="server-list-row" style={{ gap: "8px", flexWrap: "wrap" }}>
              <span style={{ fontSize: "var(--text-xs)" }}>
                Collected <strong>{formatPaise(pay.amountPaise)}</strong> by {formatTitleStatus(pay.method)} on {pay.collectedOn}.
              </span>
              <Badge variant="success" size="sm">Paid</Badge>
            </div>
          ))}
        </div>
      )}

      {obAdjustments.length > 0 && (
        <div style={{ display: "grid", gap: "6px", borderTop: "1px solid var(--color-border-subtle)", paddingTop: "var(--space-2)" }}>
          {obAdjustments.map((adj) => (
            <div key={adj.id} className="server-list-row" style={{ gap: "8px", flexWrap: "wrap" }}>
              <span style={{ fontSize: "var(--text-xs)" }}>
                {adj.kind}: <strong>{formatPaise(adj.amountPaise)}</strong> - {adj.reason}
              </span>
            </div>
          ))}
        </div>
      )}

      {obReceipts.length > 0 && (
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          {obReceipts.map((rec) => (
            <Button
              key={rec.receiptNumber}
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => onOpenReceipt(rec, item.periodKey, item.balancePaise)}
            >
              View Receipt {rec.receiptNumber}
            </Button>
          ))}
        </div>
      )}
    </Card>
  );
}

export function FeesModule({
  role,
  studentId,
  parentStudent,
  onNavigateTab,
}: FeesModuleProps) {
  const workspace = useWorkspace();
  const caps = useWorkspaceCapabilities();
  const isServerMode = caps.persistsToDatabase;

  const isUnlinkedParent = role === "parent" && parentStudent === null;
  const scopedStudentId =
    role === "parent"
      ? parentStudent === null
        ? undefined
        : parentStudent?.id ?? studentId
      : role === "student"
        ? studentId
        : undefined;

  const showDemoExtras =
    !isServerMode &&
    (caps.supportsPaymentProofUpload ||
      caps.supportsBankTransferInstructions ||
      caps.supportsPerTeacherPaymentDestination ||
      caps.supportsDemoReset);

  const [data, setData] = useState<WorkspaceFeesData | null>(null);
  const [pendingRegCount, setPendingRegCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);

  const [page, setPage] = useState(0);
  const [pendingPage, setPendingPage] = useState(0);
  const [enrollmentPage, setEnrollmentPage] = useState(0);
  const [adminTab, setAdminTab] = useState<AdminFeeTab>("ledgers");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "paid">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [receiptSearch, setReceiptSearch] = useState("");

  const [obEnrollmentId, setObEnrollmentId] = useState("");
  const [obPeriodKey, setObPeriodKey] = useState("");
  const [obAmountText, setObAmountText] = useState("");
  const [obDueOn, setObDueOn] = useState(kolkataToday());

  const [cashObligationId, setCashObligationId] = useState("");
  const [cashAmountText, setCashAmountText] = useState("");
  const [cashDate, setCashDate] = useState(kolkataToday());

  const [adjObligationId, setAdjObligationId] = useState("");
  const [adjKind, setAdjKind] = useState<"discount" | "waiver">("discount");
  const [adjAmountText, setAdjAmountText] = useState("");
  const [adjReason, setAdjReason] = useState("");

  const [verifyChecks, setVerifyChecks] = useState<Record<string, boolean>>({});
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});

  const [payeeName, setPayeeName] = useState("");
  const [payeeUpi, setPayeeUpi] = useState("");
  const [payeePhone, setPayeePhone] = useState("");
  const [payeePassword, setPayeePassword] = useState("");

  const [activeVoucher, setActiveVoucher] = useState<FeeReceiptVoucherData | null>(null);

  const inFlightRef = useRef(false);
  const retryKeysRef = useRef<Map<string, string>>(new Map());

  const getIdempotencyKey = useCallback((action: string, payload: Record<string, unknown>) => {
    const fingerprint = `${action}:${JSON.stringify(payload)}`;
    let existing = retryKeysRef.current.get(fingerprint);
    if (!existing) {
      existing = crypto.randomUUID();
      retryKeysRef.current.set(fingerprint, existing);
    }
    return { fingerprint, key: existing };
  }, []);

  const refresh = useCallback(() => {
    setRevision((r) => r + 1);
  }, []);

  useEffect(() => {
    if (role === "teacher" || role === "developer" || isUnlinkedParent || (role === "parent" && !scopedStudentId)) {
      return;
    }

    const controller = new AbortController();
    let active = true;
    queueMicrotask(() => {
      if (active) {
        setLoading(true);
        setLoadError(null);
      }
    });

    void (async () => {
      try {
        const feePromise = workspace.readFees(
          {
            studentId: scopedStudentId,
            page,
            pendingPage,
            enrollmentPage,
          },
          controller.signal
        );
        const regPromise =
          role === "academy-admin" && onNavigateTab
            ? workspace.listRegistrations(controller.signal).catch(() => null)
            : Promise.resolve(null);

        const [feeRes, regRes] = await Promise.all([feePromise, regPromise]);
        if (!active || controller.signal.aborted) return;

        if (!feeRes.ok) {
          setData(null);
          setLoadError(formatWorkspaceError(feeRes.reason, feeRes.error));
          return;
        }
        setData(feeRes.data);
        setPayeeName(feeRes.data.payee?.name ?? "");
        setPayeeUpi(feeRes.data.payee?.upiId ?? "");
        setPayeePhone(feeRes.data.payee?.phone ?? "");

        if (regRes && regRes.ok) {
          setPendingRegCount(
            regRes.data.registrations.filter((r) => r.status === "pending").length
          );
        }
      } catch {
        if (active && !controller.signal.aborted) {
          setLoadError("Unable to load fee ledger. Please try again.");
        }
      } finally {
        if (active && !controller.signal.aborted) {
          setLoading(false);
        }
      }
    })();

    return () => {
      active = false;
      controller.abort();
    };
  }, [workspace, role, scopedStudentId, isUnlinkedParent, page, pendingPage, enrollmentPage, revision, onNavigateTab]);

  useEffect(() => {
    if (isServerMode || typeof window === "undefined") return;
    const handleStorage = () => setRevision((r) => r + 1);
    window.addEventListener("aroush-demo-storage-change", handleStorage);
    return () => window.removeEventListener("aroush-demo-storage-change", handleStorage);
  }, [isServerMode]);

  const filteredObligations = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.obligations.filter((item) => {
      if (statusFilter === "pending" && item.balancePaise === 0) return false;
      if (statusFilter === "paid" && item.balancePaise > 0) return false;
      if (q) {
        const hay = `${item.studentName} ${item.periodKey} ${item.dueOn} ${item.id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, statusFilter, searchQuery]);

  const filteredReceipts = useMemo(() => {
    if (!data) return [];
    const q = receiptSearch.trim().toLowerCase();
    if (!q) return data.receipts;
    return data.receipts.filter((r) =>
      `${r.receiptNumber} ${r.studentName} ${r.method} ${r.collectedOn} ${r.paymentId}`
        .toLowerCase()
        .includes(q)
    );
  }, [data, receiptSearch]);

  const totals = useMemo(() => {
    const totalChargedPaise = data?.obligations.reduce((sum, item) => sum + item.amountPaise, 0) ?? 0;
    const totalBalancePaise = data?.obligations.reduce((sum, item) => sum + item.balancePaise, 0) ?? 0;
    const totalCollectedPaise = data?.payments.reduce((sum, item) => sum + item.amountPaise, 0) ?? 0;
    const totalAdjustedPaise = data?.adjustments.reduce((sum, item) => sum + item.amountPaise, 0) ?? 0;
    return { totalChargedPaise, totalBalancePaise, totalCollectedPaise, totalAdjustedPaise };
  }, [data]);

  const unpaidObligations = useMemo(
    () => (data?.obligations ?? []).filter((o) => o.balancePaise > 0),
    [data]
  );

  const runMutation = async (
    fn: () => Promise<boolean>
  ) => {
    if (inFlightRef.current) return false;
    inFlightRef.current = true;
    setBusy(true);
    setNotice(null);
    try {
      return await fn();
    } catch {
      setNotice({ type: "error", text: "An unexpected error occurred. Try again." });
      return false;
    } finally {
      inFlightRef.current = false;
      setBusy(false);
    }
  };

  const handleCreateObligation = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountPaise = parsePaiseInput(obAmountText);
    if (!obEnrollmentId) {
      setNotice({ type: "error", text: "Select an enrollment first." });
      return;
    }
    if (obPeriodKey.trim().length < 2 || obPeriodKey.trim().length > 80) {
      setNotice({ type: "error", text: "Period label must be between 2 and 80 characters." });
      return;
    }
    if (!amountPaise) {
      setNotice({ type: "error", text: "Enter a positive rupee amount with up to 2 decimal places." });
      return;
    }
    const basePayload = {
      enrollmentId: obEnrollmentId,
      periodKey: obPeriodKey.trim(),
      amountPaise,
      dueOn: obDueOn,
    };
    const { fingerprint, key } = getIdempotencyKey("obligation", basePayload);
    await runMutation(async () => {
      const res = await workspace.createFeeObligation({ ...basePayload, requestKey: key });
      if (!res.ok) {
        if (res.reason === "invalid_request" || res.reason === "forbidden" || res.reason === "unauthorized") {
          retryKeysRef.current.delete(fingerprint);
        }
        setNotice({ type: "error", text: formatWorkspaceError(res.reason, res.error) });
        return false;
      }
      retryKeysRef.current.delete(fingerprint);
      setObPeriodKey("");
      setObAmountText("");
      setNotice({ type: "success", text: `Fee obligation created for ${formatPaise(amountPaise)}.` });
      refresh();
      return true;
    });
  };

  const handleRecordCash = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountPaise = parsePaiseInput(cashAmountText);
    if (!cashObligationId) {
      setNotice({ type: "error", text: "Select an unpaid obligation first." });
      return;
    }
    if (!amountPaise) {
      setNotice({ type: "error", text: "Enter a positive rupee amount with up to 2 decimal places." });
      return;
    }
    const basePayload = {
      obligationId: cashObligationId,
      amountPaise,
      collectedOn: cashDate,
    };
    const { fingerprint, key } = getIdempotencyKey("cash", basePayload);
    await runMutation(async () => {
      const res = await workspace.recordCashPayment({ ...basePayload, requestKey: key });
      if (!res.ok) {
        if (res.reason === "invalid_request" || res.reason === "forbidden" || res.reason === "unauthorized") {
          retryKeysRef.current.delete(fingerprint);
        }
        setNotice({ type: "error", text: formatWorkspaceError(res.reason, res.error) });
        return false;
      }
      retryKeysRef.current.delete(fingerprint);
      setCashAmountText("");
      setCashObligationId("");
      setNotice({
        type: "success",
        text: `Cash payment recorded (${formatPaise(res.data.receipt.amountPaise)}). Receipt: ${res.data.receipt.receiptNumber}.`,
      });
      refresh();
      return true;
    });
  };

  const handleRecordAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountPaise = parsePaiseInput(adjAmountText);
    if (!adjObligationId) {
      setNotice({ type: "error", text: "Select an unpaid obligation first." });
      return;
    }
    if (!amountPaise) {
      setNotice({ type: "error", text: "Enter a positive rupee amount with up to 2 decimal places." });
      return;
    }
    if (adjReason.trim().length < 2 || adjReason.trim().length > 500) {
      setNotice({ type: "error", text: "Enter an adjustment reason between 2 and 500 characters." });
      return;
    }
    const basePayload = {
      obligationId: adjObligationId,
      kind: adjKind,
      amountPaise,
      reason: adjReason.trim(),
    };
    const { fingerprint, key } = getIdempotencyKey("adjustment", basePayload);
    await runMutation(async () => {
      const res = await workspace.recordFeeAdjustment({ ...basePayload, requestKey: key });
      if (!res.ok) {
        if (res.reason === "invalid_request" || res.reason === "forbidden" || res.reason === "unauthorized") {
          retryKeysRef.current.delete(fingerprint);
        }
        setNotice({ type: "error", text: formatWorkspaceError(res.reason, res.error) });
        return false;
      }
      retryKeysRef.current.delete(fingerprint);
      setAdjAmountText("");
      setAdjReason("");
      setAdjObligationId("");
      setNotice({ type: "success", text: `${adjKind === "waiver" ? "Waiver" : "Discount"} recorded for ${formatPaise(amountPaise)}.` });
      refresh();
      return true;
    });
  };

  const handleSubmitUpi = async (input: {
    obligationId: string;
    amountPaise: number;
    transferOn: string;
    referenceId: string;
  }): Promise<boolean> => {
    const basePayload = {
      studentId: scopedStudentId,
      obligationId: input.obligationId,
      amountPaise: input.amountPaise,
      transferOn: input.transferOn,
      referenceId: input.referenceId,
    };
    const { fingerprint, key } = getIdempotencyKey("submit", basePayload);
    return runMutation(async () => {
      const res = await workspace.submitUpiPayment({ ...basePayload, requestKey: key });
      if (!res.ok) {
        if (res.reason === "invalid_request" || res.reason === "forbidden" || res.reason === "unauthorized") {
          retryKeysRef.current.delete(fingerprint);
        }
        setNotice({ type: "error", text: formatWorkspaceError(res.reason, res.error) });
        return false;
      }
      retryKeysRef.current.delete(fingerprint);
      setNotice({
        type: "success",
        text: `UPI reference ${input.referenceId.toUpperCase()} submitted for ${formatPaise(input.amountPaise)}. Pending manual review.`,
      });
      refresh();
      return true;
    });
  };

  const handleReviewSubmission = async (id: string, decision: "verify" | "reject") => {
    if (decision === "verify" && !verifyChecks[id]) {
      setNotice({ type: "error", text: "Confirm that settlement was checked independently before verifying." });
      return;
    }
    const reason = (rejectReasons[id] ?? "").trim();
    if (decision === "reject" && (reason.length < 2 || reason.length > 500)) {
      setNotice({ type: "error", text: "Enter a rejection reason between 2 and 500 characters." });
      return;
    }
    await runMutation(async () => {
      const res = await workspace.reviewUpiSubmission({
        id,
        decision,
        confirmVerification: decision === "verify" ? true : undefined,
        reason: decision === "reject" ? reason : undefined,
      });
      if (!res.ok) {
        setNotice({ type: "error", text: formatWorkspaceError(res.reason, res.error) });
        return false;
      }
      setNotice({
        type: "success",
        text:
          decision === "verify" && res.data.receipt
            ? `Submission verified. Issued receipt ${res.data.receipt.receiptNumber}.`
            : "Submission rejected.",
      });
      refresh();
      return true;
    });
  };

  const handleUpdatePayee = async (e: React.FormEvent) => {
    e.preventDefault();
    const pwd = payeePassword;
    setPayeePassword("");
    if (payeeName.trim().length < 2) {
      setNotice({ type: "error", text: "Approved payee name must be at least 2 characters." });
      return;
    }
    if (caps.requiresAdminPasswordForPayeeChange && !pwd) {
      setNotice({ type: "error", text: "Administrator password is required to change receiving details." });
      return;
    }
    await runMutation(async () => {
      const res = await workspace.updatePayee({
        name: payeeName.trim(),
        upiId: payeeUpi.trim(),
        phone: payeePhone.trim(),
        adminPassword: pwd,
        version: data?.payeeVersion ?? null,
      });
      if (!res.ok) {
        setNotice({ type: "error", text: formatWorkspaceError(res.reason, res.error) });
        if (res.reason === "conflict") refresh();
        return false;
      }
      setNotice({ type: "success", text: "Central receiving details updated." });
      refresh();
      return true;
    });
  };

  if (role === "teacher" || role === "developer") {
    return (
      <Card padding="lg" style={{ textAlign: "center", margin: "var(--space-6) 0" }}>
        <div style={{ marginBottom: "var(--space-2)" }}>
          <Lock size={40} style={{ margin: "0 auto" }} aria-hidden="true" />
        </div>
        <h2 style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: "0 0 var(--space-2)" }}>
          Access Restricted: Fee Ledgers &amp; Financial Controls
        </h2>
        <p role="alert" style={{ fontSize: "var(--text-sm)", color: "var(--color-neutral-dark)", maxWidth: "520px", margin: "0 auto", lineHeight: 1.5 }}>
          Fee ledgers, payment verification, and receiving details are restricted strictly to Academy Administrators, linked students, and verified parents.
        </p>
      </Card>
    );
  }

  if (isUnlinkedParent || (role === "parent" && !scopedStudentId)) {
    return (
      <Card padding="lg">
        <div style={{ textAlign: "center", padding: "var(--space-8)" }}>
          <p role="status" style={{ fontSize: "var(--text-base)", color: "var(--color-primary)", margin: "0 0 var(--space-4)" }}>
            Your account is not linked to a student yet
          </p>
          <Link
            href="/#enquiry"
            style={{
              color: "var(--color-primary)",
              fontWeight: 600,
              textDecoration: "underline",
              fontSize: "var(--text-sm)",
            }}
          >
            Contact Academy Office
          </Link>
        </div>
      </Card>
    );
  }

  const openReceiptModal = (rec: WorkspaceFeeReceipt, periodKey?: string, remainingBalancePaise?: number) => {
    setActiveVoucher({
      receiptNumber: rec.receiptNumber,
      paymentId: rec.paymentId,
      studentName: rec.studentName,
      amountPaise: rec.amountPaise,
      method: rec.method,
      collectedOn: rec.collectedOn,
      periodKey,
      payeeName: data?.payee?.name,
      remainingBalancePaise,
    });
  };

  const title =
    role === "academy-admin"
      ? "Academy Financial Control & Subject-Wise Fee Management"
      : role === "parent"
        ? `Ward Fee Account & Receipts${parentStudent?.name ? ` - ${parentStudent.name}` : ""}`
        : "My Enrolled Subject Fees & Receipts";

  return (
    <section aria-label="Fees and Receipts" style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)", minWidth: 0 }}>
      <Card padding="md" style={{ borderLeft: "4px solid var(--color-accent)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-3)" }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              <h2 style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: 0 }}>
                {title}
              </h2>
              <Badge variant="accent" size="sm">
                {isServerMode ? "Paise-Exact Ledger" : "Subject-Wise Isolation"}
              </Badge>
            </div>
            <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: "4px 0 0" }}>
              {role === "academy-admin"
                ? "Manage fee obligations, cash collections, discounts/waivers, manual UPI review, official receipts, and central payee details."
                : "View obligations, official receipts, payment history, and submit UPI references for manual review."}
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={loading || busy}
            onClick={refresh}
            style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
          >
            <RefreshCw size={14} aria-hidden="true" /> Refresh Ledger
          </Button>
        </div>

        {role === "academy-admin" && (
          <div role="tablist" aria-label="Fee management sections" style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "var(--space-4)" }}>
            {(
              [
                { id: "ledgers", label: `Obligations & Dues (${data?.obligations.length ?? 0})` },
                { id: "collection", label: "Cash & Adjustments" },
                { id: "review", label: `UPI Review Queue (${data?.pending.length ?? 0})` },
                { id: "receipts", label: `Official Receipts (${data?.receipts.length ?? 0})` },
                { id: "payee", label: "Receiving Details" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={adminTab === tab.id}
                className={`server-subtab-btn ${adminTab === tab.id ? "is-active" : ""}`}
                onClick={() => setAdminTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}
      </Card>

      {role === "academy-admin" && pendingRegCount > 0 && onNavigateTab && (
        <div
          role="alert"
          style={{
            backgroundColor: "var(--brand-limestone-light)",
            border: "1px solid var(--color-warning-border)",
            borderRadius: "var(--radius-md)",
            padding: "var(--space-3) var(--space-4)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "var(--space-3)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
            <Clock size={18} aria-hidden="true" />
            <div>
              <div style={{ fontWeight: 600, fontSize: "var(--text-xs)", color: "var(--color-primary)" }}>
                {pendingRegCount} Registration Application{pendingRegCount > 1 ? "s" : ""} Awaiting Review
              </div>
              <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                New applicant accounts remain blocked until approved by an administrator.
              </div>
            </div>
          </div>
          <Button type="button" variant="primary" size="sm" onClick={() => onNavigateTab("Registration Approvals")}>
            Review Applications
          </Button>
        </div>
      )}

      {notice && (
        <div
          role={notice.type === "error" ? "alert" : "status"}
          style={{
            padding: "var(--space-3) var(--space-4)",
            borderRadius: "var(--radius-md)",
            border: `1px solid ${notice.type === "error" ? "var(--color-danger-border)" : "var(--color-success-border)"}`,
            backgroundColor: notice.type === "error" ? "var(--brand-limestone-light)" : "var(--brand-sage-light)",
            color: notice.type === "error" ? "var(--color-danger)" : "var(--color-positive)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "var(--space-2)",
            fontSize: "var(--text-xs)",
            fontWeight: 500,
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            {notice.type === "error" ? <AlertCircle size={15} aria-hidden="true" /> : <Check size={15} aria-hidden="true" />}
            {notice.text}
          </span>
          <button
            type="button"
            aria-label="Dismiss message"
            onClick={() => setNotice(null)}
            style={{ background: "none", border: "none", cursor: "pointer", color: "inherit", padding: "2px" }}
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}

      {loading && !data ? (
        <Card padding="lg">
          <p role="status" style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-neutral-dark)" }}>
            Loading fee ledger and receipts...
          </p>
        </Card>
      ) : loadError ? (
        <Card padding="lg">
          <div role="alert" style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "var(--space-3)" }}>
            <span style={{ color: "var(--color-danger)", fontSize: "var(--text-sm)", fontWeight: 600 }}>
              {loadError}
            </span>
            <Button type="button" variant="secondary" size="sm" onClick={refresh}>
              Retry
            </Button>
          </div>
        </Card>
      ) : data ? (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "var(--space-3)" }}>
            <Card padding="md">
              <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)", textTransform: "uppercase", fontWeight: 600 }}>
                Total Charged (Page {page + 1})
              </span>
              <div style={{ fontSize: "var(--text-xl)", fontWeight: 700, marginTop: "4px" }}>
                {formatPaise(totals.totalChargedPaise)}
              </div>
              <span style={{ fontSize: "10px", color: "var(--color-neutral-dark)" }}>
                {pluralizeCount(data.obligations.length, "obligation loaded", "obligations loaded")}
              </span>
            </Card>
            <Card padding="md">
              <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)", textTransform: "uppercase", fontWeight: 600 }}>
                Verified Collected
              </span>
              <div style={{ fontSize: "var(--text-xl)", fontWeight: 700, color: "var(--color-success)", marginTop: "4px" }}>
                {formatPaise(totals.totalCollectedPaise)}
              </div>
              <span style={{ fontSize: "10px", color: "var(--color-neutral-dark)" }}>
                Adjustments: {formatPaise(totals.totalAdjustedPaise)}
              </span>
            </Card>
            <Card padding="md">
              <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)", textTransform: "uppercase", fontWeight: 600 }}>
                Balance Due (Page {page + 1})
              </span>
              <div style={{ fontSize: "var(--text-xl)", fontWeight: 700, color: totals.totalBalancePaise > 0 ? "var(--color-warning)" : "var(--color-success)", marginTop: "4px" }}>
                {formatPaise(totals.totalBalancePaise)}
              </div>
              <span style={{ fontSize: "10px", color: "var(--color-neutral-dark)" }}>
                {unpaidObligations.length} unpaid obligations
              </span>
            </Card>
            <Card padding="md">
              <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)", textTransform: "uppercase", fontWeight: 600 }}>
                {role === "academy-admin" ? "UPI Review Queue" : "Official Receipts"}
              </span>
              <div style={{ fontSize: "var(--text-xl)", fontWeight: 700, marginTop: "4px" }}>
                {role === "academy-admin" ? data.pending.length : data.receipts.length}
              </div>
              <span style={{ fontSize: "10px", color: "var(--color-neutral-dark)" }}>
                Payee: {data.payee?.name || "Not configured"}
              </span>
            </Card>
          </div>

          <WorkspaceSectionTransition
            transitionKey={role === "academy-admin" ? adminTab : role}
            style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)", minWidth: 0 }}
          >
          {role === "academy-admin" && adminTab === "ledgers" && (
            <>
              <Card padding="lg">
                <h3 style={{ fontSize: "var(--text-base)", margin: "0 0 4px" }}>Create Fee Obligation</h3>
                <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: "0 0 var(--space-3)" }}>
                  Enter the enrollment, billing period, exact rupee amount (up to 2 decimal places), and due date.
                </p>
                <form onSubmit={handleCreateObligation} style={{ display: "grid", gap: "var(--space-3)" }}>
                  <div className="server-form-grid">
                    <label className="server-label">
                      Enrollment
                      <select
                        className="server-field"
                        required
                        value={obEnrollmentId}
                        onChange={(e) => setObEnrollmentId(e.target.value)}
                      >
                        <option value="">Select enrollment</option>
                        {data.enrollments.map((item) => (
                          <option value={item.id} key={item.id}>
                            {item.studentName} ({item.id.slice(0, 8)})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="server-label">
                      Period
                      <input
                        className="server-field"
                        required
                        minLength={2}
                        maxLength={80}
                        placeholder="e.g. November 2026"
                        value={obPeriodKey}
                        onChange={(e) => setObPeriodKey(e.target.value)}
                      />
                    </label>
                    <label className="server-label">
                      Amount in rupees
                      <input
                        className="server-field"
                        required
                        inputMode="decimal"
                        placeholder="e.g. 1400.00"
                        value={obAmountText}
                        onChange={(e) => setObAmountText(e.target.value)}
                      />
                    </label>
                    <label className="server-label">
                      Due date (Asia/Kolkata)
                      <input
                        className="server-field"
                        type="date"
                        required
                        value={obDueOn}
                        onChange={(e) => setObDueOn(e.target.value)}
                      />
                    </label>
                  </div>
                  <div>
                    <Button type="submit" size="sm" disabled={busy || data.enrollments.length === 0}>
                      {busy ? "Creating..." : "Create obligation"}
                    </Button>
                  </div>
                </form>
              </Card>

              <Card padding="lg" style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-2)" }}>
                  <h3 style={{ fontSize: "var(--text-base)", margin: 0 }}>Obligations and dues</h3>
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                    <select
                      aria-label="Filter obligations by status"
                      className="server-field"
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value as "all" | "pending" | "paid")}
                    >
                      <option value="all">All Statuses</option>
                      <option value="pending">Due / Pending</option>
                      <option value="paid">Paid / Settled</option>
                    </select>
                    <input
                      aria-label="Search obligations"
                      className="server-field"
                      placeholder="Search student or period..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>
                </div>

                {filteredObligations.length === 0 ? (
                  <p role="status" style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-neutral-dark)" }}>
                    No obligations match the current filter on this page.
                  </p>
                ) : (
                  <div tabIndex={0} role="region" aria-label="Fee obligations table" style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--text-xs)", textAlign: "left", minWidth: "680px" }}>
                      <thead>
                        <tr style={{ backgroundColor: "var(--color-surface-muted)", borderBottom: "1px solid var(--color-border)" }}>
                          <th scope="col" style={{ padding: "10px 12px" }}>Student</th>
                          <th scope="col" style={{ padding: "10px 12px" }}>Period</th>
                          <th scope="col" style={{ padding: "10px 12px" }}>Due Date</th>
                          <th scope="col" style={{ padding: "10px 12px" }}>Total</th>
                          <th scope="col" style={{ padding: "10px 12px" }}>Remaining</th>
                          <th scope="col" style={{ padding: "10px 12px" }}>Status</th>
                          <th scope="col" style={{ padding: "10px 12px", textAlign: "right" }}>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredObligations.map((item) => (
                          <tr key={item.id} style={{ borderBottom: "1px solid var(--color-border-subtle)" }}>
                            <td style={{ padding: "10px 12px", fontWeight: 600 }}>{item.studentName}</td>
                            <td style={{ padding: "10px 12px" }}>{item.periodKey}</td>
                            <td style={{ padding: "10px 12px" }}>{item.dueOn}</td>
                            <td style={{ padding: "10px 12px" }}>{formatPaise(item.amountPaise)}</td>
                            <td style={{ padding: "10px 12px", fontWeight: 600 }}>{formatPaise(item.balancePaise)}</td>
                            <td style={{ padding: "10px 12px" }}>
                              <Badge variant={item.balancePaise === 0 ? "success" : "warning"} size="sm">
                                {item.balancePaise === 0 ? "Paid" : "Pending"}
                              </Badge>
                            </td>
                            <td style={{ padding: "10px 12px", textAlign: "right" }}>
                              {item.balancePaise > 0 ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => {
                                    setCashObligationId(item.id);
                                    setCashAmountText((item.balancePaise / 100).toFixed(2));
                                    setAdjObligationId(item.id);
                                    setAdminTab("collection");
                                  }}
                                >
                                  Collect / Adjust
                                </Button>
                              ) : (
                                <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>Settled</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </>
          )}

          {role === "academy-admin" && adminTab === "collection" && (
            <>
              <div className="server-form-grid" style={{ alignItems: "start" }}>
                <Card padding="lg">
                  <h3 style={{ fontSize: "var(--text-base)", margin: "0 0 4px" }}>Record cash collection</h3>
                  <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: "0 0 var(--space-3)" }}>
                    {data.payee?.name
                      ? `Central payee: ${data.payee.name}`
                      : "Configure the approved payee name before recording cash."}
                  </p>
                  <form onSubmit={handleRecordCash} style={{ display: "grid", gap: "var(--space-3)" }}>
                    <label className="server-label">
                      Obligation
                      <select className="server-field" required value={cashObligationId} onChange={(e) => setCashObligationId(e.target.value)}>
                        <option value="">Select obligation</option>
                        {unpaidObligations.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.studentName}: {item.periodKey}, due {formatPaise(item.balancePaise)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="server-label">
                      Collected amount in rupees
                      <input className="server-field" required inputMode="decimal" value={cashAmountText} onChange={(e) => setCashAmountText(e.target.value)} />
                    </label>
                    <label className="server-label">
                      Collection date (Asia/Kolkata)
                      <input className="server-field" type="date" required value={cashDate} onChange={(e) => setCashDate(e.target.value)} />
                    </label>
                    <div>
                      <Button type="submit" size="sm" disabled={busy || !data.payee?.name || unpaidObligations.length === 0}>
                        {busy ? "Recording..." : "Issue cash receipt"}
                      </Button>
                    </div>
                  </form>
                </Card>

                <Card padding="lg">
                  <h3 style={{ fontSize: "var(--text-base)", margin: "0 0 4px" }}>Discount or waiver</h3>
                  <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: "0 0 var(--space-3)" }}>
                    Provide an explicit reason. Posted adjustments cannot be deleted.
                  </p>
                  <form onSubmit={handleRecordAdjustment} style={{ display: "grid", gap: "var(--space-3)" }}>
                    <label className="server-label">
                      Obligation
                      <select className="server-field" required value={adjObligationId} onChange={(e) => setAdjObligationId(e.target.value)}>
                        <option value="">Select obligation</option>
                        {unpaidObligations.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.studentName}: {item.periodKey}, due {formatPaise(item.balancePaise)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="server-label">
                      Type
                      <select className="server-field" value={adjKind} onChange={(e) => setAdjKind(e.target.value === "waiver" ? "waiver" : "discount")}>
                        <option value="discount">Discount</option>
                        <option value="waiver">Waiver</option>
                      </select>
                    </label>
                    <label className="server-label">
                      Amount in rupees
                      <input className="server-field" required inputMode="decimal" value={adjAmountText} onChange={(e) => setAdjAmountText(e.target.value)} />
                    </label>
                    <label className="server-label">
                      Reason
                      <input className="server-field" required minLength={2} maxLength={500} value={adjReason} onChange={(e) => setAdjReason(e.target.value)} />
                    </label>
                    <div>
                      <Button type="submit" size="sm" disabled={busy || unpaidObligations.length === 0}>
                        {busy ? "Recording..." : "Record adjustment"}
                      </Button>
                    </div>
                  </form>
                </Card>
              </div>

              {data.payments.length > 0 && (
                <Card padding="lg">
                  <h3 style={{ fontSize: "var(--text-base)", margin: "0 0 var(--space-2)" }}>Posted payment history</h3>
                  {data.payments.map((pay) => (
                    <div key={pay.id} className="server-list-row" style={{ gap: "8px", flexWrap: "wrap" }}>
                      <Badge variant="success" size="sm">{formatTitleStatus(pay.method)}</Badge>
                      <strong style={{ marginRight: "auto" }}>{formatPaise(pay.amountPaise)}</strong>
                      <span style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>{pay.collectedOn}</span>
                    </div>
                  ))}
                </Card>
              )}

              {data.adjustments.length > 0 && (
                <Card padding="lg">
                  <h3 style={{ fontSize: "var(--text-base)", margin: "0 0 var(--space-2)" }}>Adjustment history</h3>
                  {data.adjustments.map((adj) => (
                    <div key={adj.id} className="server-list-row" style={{ gap: "8px", flexWrap: "wrap" }}>
                      <Badge variant="neutral" size="sm">{adj.kind}</Badge>
                      <strong style={{ marginRight: "auto" }}>{formatPaise(adj.amountPaise)}</strong>
                      <span style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>{adj.reason}</span>
                    </div>
                  ))}
                </Card>
              )}
            </>
          )}

          {role === "academy-admin" && adminTab === "review" && (
            <Card padding="lg">
              <h3 style={{ fontSize: "var(--text-base)", margin: "0 0 var(--space-3)" }}>Pending UPI review</h3>
              {data.pending.length === 0 ? (
                <p role="status" style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-neutral-dark)" }}>
                  No submissions awaiting review.
                </p>
              ) : (
                <div style={{ display: "grid", gap: "var(--space-3)" }}>
                  {data.pending.map((item) => (
                    <div key={item.id} className="server-list-row" style={{ flexDirection: "column", alignItems: "stretch", gap: "var(--space-2)", padding: "var(--space-3)", border: "1px solid var(--color-border)", borderRadius: "var(--radius-md)" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", flexWrap: "wrap" }}>
                        <strong>{formatPaise(item.amountPaise)}</strong>
                        <span style={{ fontSize: "var(--text-xs)" }}>Reference: {item.referenceId}</span>
                        <span style={{ fontSize: "var(--text-xs)" }}>Transfer date: {item.transferOn}</span>
                        {item.reusedReference && <Badge variant="danger" size="sm">Reused Reference</Badge>}
                      </div>
                      <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
                        Do not approve based only on a reference, screenshot, or UPI app return. Check settlement in the receiving account independently.
                      </p>
                      <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "var(--text-xs)" }}>
                        <input
                          type="checkbox"
                          checked={Boolean(verifyChecks[item.id])}
                          onChange={(e) => setVerifyChecks((prev) => ({ ...prev, [item.id]: e.target.checked }))}
                        />
                        I checked settlement in the receiving account
                      </label>
                      <div style={{ display: "flex", gap: "var(--space-3)", flexWrap: "wrap", alignItems: "end" }}>
                        <Button
                          type="button"
                          size="sm"
                          disabled={busy}
                          onClick={() => { void handleReviewSubmission(item.id, "verify"); }}
                        >
                          Verify and issue receipt
                        </Button>
                        <label className="server-label" style={{ flex: "1 1 220px" }}>
                          Rejection reason
                          <input
                            className="server-field"
                            maxLength={500}
                            value={rejectReasons[item.id] ?? ""}
                            onChange={(e) => setRejectReasons((prev) => ({ ...prev, [item.id]: e.target.value }))}
                          />
                        </label>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={busy}
                          onClick={() => { void handleReviewSubmission(item.id, "reject"); }}
                        >
                          Reject
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

          {role === "academy-admin" && adminTab === "receipts" && (
            <Card padding="lg" style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-2)" }}>
                <h3 style={{ fontSize: "var(--text-base)", margin: 0 }}>Official Fee Receipts ({filteredReceipts.length})</h3>
                <input
                  aria-label="Search official receipts"
                  className="server-field"
                  placeholder="Search receipt or student..."
                  value={receiptSearch}
                  onChange={(e) => setReceiptSearch(e.target.value)}
                />
              </div>
              {filteredReceipts.length === 0 ? (
                <p role="status" style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-neutral-dark)" }}>
                  No receipts on this page.
                </p>
              ) : (
                <div tabIndex={0} role="region" aria-label="Official fee receipts table" style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--text-xs)", textAlign: "left", minWidth: "620px" }}>
                    <thead>
                      <tr style={{ backgroundColor: "var(--color-surface-muted)", borderBottom: "1px solid var(--color-border)" }}>
                        <th scope="col" style={{ padding: "10px 12px" }}>Receipt No</th>
                        <th scope="col" style={{ padding: "10px 12px" }}>Student</th>
                        <th scope="col" style={{ padding: "10px 12px" }}>Method</th>
                        <th scope="col" style={{ padding: "10px 12px" }}>Date</th>
                        <th scope="col" style={{ padding: "10px 12px" }}>Amount</th>
                        <th scope="col" style={{ padding: "10px 12px", textAlign: "right" }}>Voucher</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredReceipts.map((rec) => (
                        <tr key={rec.receiptNumber} style={{ borderBottom: "1px solid var(--color-border-subtle)" }}>
                          <td style={{ padding: "10px 12px", fontWeight: 700 }}>{rec.receiptNumber}</td>
                          <td style={{ padding: "10px 12px" }}>{rec.studentName}</td>
                          <td style={{ padding: "10px 12px" }}>{formatTitleStatus(rec.method)}</td>
                          <td style={{ padding: "10px 12px" }}>{rec.collectedOn}</td>
                          <td style={{ padding: "10px 12px", fontWeight: 600 }}>{formatPaise(rec.amountPaise)}</td>
                          <td style={{ padding: "10px 12px", textAlign: "right" }}>
                            <Button type="button" size="sm" variant="secondary" onClick={() => openReceiptModal(rec)}>
                              View / Print Receipt
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {role === "academy-admin" && adminTab === "payee" && (
            <Card padding="lg">
              <h3 style={{ fontSize: "var(--text-base)", margin: "0 0 4px" }}>Central receiving details</h3>
              <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: "0 0 var(--space-3)" }}>
                {caps.requiresAdminPasswordForPayeeChange
                  ? "Only an administrator can change receiving details. Re-enter your password to save. Optimistic version check protects against concurrent edits."
                  : "Demo central receiving details used by canonical fee flows."}
              </p>
              <form onSubmit={handleUpdatePayee} style={{ display: "grid", gap: "var(--space-3)" }}>
                <div className="server-form-grid">
                  <label className="server-label">
                    Approved payee name
                    <input className="server-field" required minLength={2} maxLength={100} value={payeeName} onChange={(e) => setPayeeName(e.target.value)} />
                  </label>
                  <label className="server-label">
                    UPI ID
                    <input className="server-field" maxLength={128} placeholder="Optional" value={payeeUpi} onChange={(e) => setPayeeUpi(e.target.value)} />
                  </label>
                  <label className="server-label">
                    Payment phone (+91)
                    <input className="server-field" maxLength={13} placeholder="Optional" value={payeePhone} onChange={(e) => setPayeePhone(e.target.value)} />
                  </label>
                  {caps.requiresAdminPasswordForPayeeChange && (
                    <label className="server-label">
                      Administrator password
                      <input className="server-field" type="password" required autoComplete="current-password" value={payeePassword} onChange={(e) => setPayeePassword(e.target.value)} />
                    </label>
                  )}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)", flexWrap: "wrap" }}>
                  <Button type="submit" size="sm" disabled={busy}>
                    {busy ? "Saving..." : "Save receiving details"}
                  </Button>
                  {data.payeeVersion && (
                    <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                      Version: {data.payeeVersion}
                    </span>
                  )}
                </div>
              </form>
            </Card>
          )}

          {(role === "student" || role === "parent") && (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-2)" }}>
                <select
                  aria-label="Filter fee obligations"
                  className="server-field"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as "all" | "pending" | "paid")}
                >
                  <option value="all">All Obligations</option>
                  <option value="pending">Due Only</option>
                  <option value="paid">Settled Only</option>
                </select>
                <input
                  aria-label="Search fee obligations"
                  className="server-field"
                  placeholder="Search period or due date..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              {filteredObligations.length === 0 ? (
                <Card padding="md">
                  <p role="status" style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-neutral-dark)" }}>
                    No fee obligations on this page.
                  </p>
                </Card>
              ) : (
                filteredObligations.map((item) => (
                  <PayerObligationCard
                    key={`${item.id}-${item.balancePaise}`}
                    item={item}
                    data={data}
                    page={page}
                    studentId={scopedStudentId}
                    busy={busy}
                    isServerMode={isServerMode}
                    onSubmitUpi={handleSubmitUpi}
                    onOpenReceipt={openReceiptModal}
                  />
                ))
              )}

              <Card padding="lg" style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
                <h3 style={{ fontSize: "var(--text-base)", margin: 0 }}>Official Fee Receipts &amp; Vouchers</h3>
                {data.receipts.length === 0 ? (
                  <p role="status" style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-neutral-dark)" }}>
                    No receipts on this page.
                  </p>
                ) : (
                  <div tabIndex={0} role="region" aria-label="Student receipts table" style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--text-xs)", textAlign: "left", minWidth: "560px" }}>
                      <thead>
                        <tr style={{ backgroundColor: "var(--color-surface-muted)", borderBottom: "1px solid var(--color-border)" }}>
                          <th scope="col" style={{ padding: "10px 12px" }}>Receipt No</th>
                          <th scope="col" style={{ padding: "10px 12px" }}>Method</th>
                          <th scope="col" style={{ padding: "10px 12px" }}>Date</th>
                          <th scope="col" style={{ padding: "10px 12px" }}>Amount</th>
                          <th scope="col" style={{ padding: "10px 12px", textAlign: "right" }}>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.receipts.map((rec) => (
                          <tr key={rec.receiptNumber} style={{ borderBottom: "1px solid var(--color-border-subtle)" }}>
                            <td style={{ padding: "10px 12px", fontWeight: 700 }}>{rec.receiptNumber}</td>
                            <td style={{ padding: "10px 12px" }}>{formatTitleStatus(rec.method)}</td>
                            <td style={{ padding: "10px 12px" }}>{rec.collectedOn}</td>
                            <td style={{ padding: "10px 12px", fontWeight: 600 }}>{formatPaise(rec.amountPaise)}</td>
                            <td style={{ padding: "10px 12px", textAlign: "right" }}>
                              <Button type="button" size="sm" variant="secondary" onClick={() => openReceiptModal(rec)}>
                                View / Print Receipt
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </>
          )}
          </WorkspaceSectionTransition>

          {(page > 0 || data.hasMore || (role === "academy-admin" && (pendingPage > 0 || data.pendingHasMore || enrollmentPage > 0 || data.enrollmentHasMore))) && (
            <Card padding="md">
              <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "var(--space-3)" }}>
                <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                  <Button type="button" variant="secondary" size="sm" disabled={busy || page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>
                    Previous ledger page
                  </Button>
                  <span style={{ fontSize: "var(--text-xs)" }}>Page {page + 1}</span>
                  <Button type="button" variant="secondary" size="sm" disabled={busy || !data.hasMore} onClick={() => setPage((p) => p + 1)}>
                    Next ledger page
                  </Button>
                </div>
                {role === "academy-admin" && (pendingPage > 0 || data.pendingHasMore) && (
                  <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                    <strong style={{ fontSize: "var(--text-xs)" }}>UPI Queue:</strong>
                    <Button type="button" variant="secondary" size="sm" disabled={busy || pendingPage === 0} onClick={() => setPendingPage((p) => Math.max(0, p - 1))}>
                      Previous
                    </Button>
                    <span style={{ fontSize: "var(--text-xs)" }}>Page {pendingPage + 1}</span>
                    <Button type="button" variant="secondary" size="sm" disabled={busy || !data.pendingHasMore} onClick={() => setPendingPage((p) => p + 1)}>
                      Next
                    </Button>
                  </div>
                )}
                {role === "academy-admin" && (enrollmentPage > 0 || data.enrollmentHasMore) && (
                  <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                    <strong style={{ fontSize: "var(--text-xs)" }}>Enrollments:</strong>
                    <Button type="button" variant="secondary" size="sm" disabled={busy || enrollmentPage === 0} onClick={() => setEnrollmentPage((p) => Math.max(0, p - 1))}>
                      Previous
                    </Button>
                    <span style={{ fontSize: "var(--text-xs)" }}>Page {enrollmentPage + 1}</span>
                    <Button type="button" variant="secondary" size="sm" disabled={busy || !data.enrollmentHasMore} onClick={() => setEnrollmentPage((p) => p + 1)}>
                      Next
                    </Button>
                  </div>
                )}
              </div>
            </Card>
          )}
        </>
      ) : null}

      {showDemoExtras && DemoFeeExtras && (
        <DemoFeeExtras
          role={role}
          studentId={scopedStudentId}
          studentName={parentStudent?.name}
          guardianName={parentStudent?.guardianName}
          onMutated={refresh}
        />
      )}

      {activeVoucher && (
        <FeeReceiptModal
          isOpen={true}
          onClose={() => setActiveVoucher(null)}
          voucher={activeVoucher}
          mode={isServerMode ? "server" : "demo"}
        />
      )}
    </section>
  );
}
