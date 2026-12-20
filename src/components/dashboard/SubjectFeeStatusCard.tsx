"use client";

import React, { useEffect, useState } from "react";
import { CreditCard, X } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { formatPaise, formatTitleStatus } from "@/lib/workspace/money";
import type {
  WorkspaceBatchSummary,
  WorkspaceFeeReceipt,
  WorkspaceFeesData,
} from "@/lib/workspace";
import { FeeReceiptModal, type FeeReceiptVoucherData } from "./FeeReceiptModal";

export interface SubjectFeeStatusCardProps {
  role: "student" | "parent";
  studentName?: string;
  batches: WorkspaceBatchSummary[];
  fees: WorkspaceFeesData | null;
  onNavigateFees: () => void;
  onRefresh?: () => void;
  refreshDisabled?: boolean;
  isServerMode: boolean;
}

type HistoryModalState = {
  subjectName: string;
  batchName: string;
  periodLabel: string;
  totalChargedPaise: number;
  totalPaidPaise: number;
  balancePaise: number;
  statusLabel: string;
  payments: {
    id: string;
    amountPaise: number;
    method: string;
    collectedOn: string;
    periodKey: string;
    receipt?: WorkspaceFeeReceipt;
  }[];
};

function obligationBadge(balancePaise: number, paidPaise: number): { label: string; variant: "success" | "warning" | "neutral" } {
  if (balancePaise === 0) return { label: "Paid", variant: "success" };
  if (paidPaise > 0) return { label: "Partial", variant: "warning" };
  return { label: "Unpaid", variant: "warning" };
}

export function SubjectFeeStatusCard({
  role,
  studentName,
  batches,
  fees,
  onNavigateFees,
  onRefresh,
  refreshDisabled,
  isServerMode,
}: SubjectFeeStatusCardProps) {
  const [historyModal, setHistoryModal] = useState<HistoryModalState | null>(null);
  const [activeVoucher, setActiveVoucher] = useState<FeeReceiptVoucherData | null>(null);

  useEffect(() => {
    if (!historyModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setHistoryModal(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [historyModal]);

  const obligations = fees?.obligations ?? [];
  const payments = fees?.payments ?? [];
  const receipts = fees?.receipts ?? [];
  const receiptByPaymentId = new Map(receipts.map((r) => [r.paymentId, r]));

  const inactiveEnrollments = batches.filter(
    (b) => b.enrollmentStatus && b.enrollmentStatus !== "active"
  );

  const title =
    role === "parent" && studentName
      ? `${studentName}'s Enrolled Subjects & Fee Status (${batches.length})`
      : `Enrolled Subjects & Fee Status (${batches.length})`;

  const subtitle =
    role === "parent"
      ? "Monthly tuition status across all enrolled subject faculties."
      : "Each subject enrollment is managed independently with its assigned instructor, batch, and fee schedule.";

  return (
    <>
      <Card padding="lg">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "var(--space-4)",
            flexWrap: "wrap",
            gap: "var(--space-2)",
          }}
        >
          <div style={{ minWidth: 0 }}>
            <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>
              {title}
            </h3>
            <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: "2px 0 0" }}>
              {subtitle}
            </p>
            {inactiveEnrollments.length > 0 && batches.length === inactiveEnrollments.length && (
              <p role="status" style={{ fontSize: "var(--text-xs)", color: "var(--color-danger)", margin: "6px 0 0", fontWeight: 600 }}>
                No active enrollments. Existing records:{" "}
                {inactiveEnrollments
                  .map((e) => `${e.subjectName} (${formatTitleStatus(e.enrollmentStatus)})`)
                  .join(", ")}
                .
              </p>
            )}
          </div>
          {onRefresh && (
            <Button type="button" size="sm" variant="secondary" onClick={onRefresh} disabled={refreshDisabled}>
              Refresh
            </Button>
          )}
        </div>

        {batches.length === 0 ? (
          <p role="status" style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: 0 }}>
            No subject enrollments found.
          </p>
        ) : (
          <div tabIndex={0} role="region" aria-label="Dashboard fee ledger table" style={{ overflowX: "auto" }}>
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                fontSize: "var(--text-sm)",
                textAlign: "left",
              }}
            >
              <thead>
                <tr
                  style={{
                    borderBottom: "1px solid var(--color-border)",
                    color: "var(--color-neutral-dark)",
                    fontSize: "11px",
                    textTransform: "uppercase",
                  }}
                >
                  <th style={{ padding: "10px 12px" }}>Subject</th>
                  <th style={{ padding: "10px 12px" }}>Faculty &amp; Batch</th>
                  <th style={{ padding: "10px 12px" }}>Enrolled Date</th>
                  <th style={{ padding: "10px 12px" }}>Monthly Fee</th>
                  <th style={{ padding: "10px 12px" }}>Latest Fee Status</th>
                  <th style={{ padding: "10px 12px" }}>Paid / Due</th>
                  <th style={{ padding: "10px 12px" }}>Prior / Enrollment</th>
                  <th style={{ padding: "10px 12px", textAlign: "right" }}>Subject Actions</th>
                </tr>
              </thead>
              <tbody>
                {batches.map((b) => {
                  const enrObligations = obligations
                    .filter((o) => b.enrollmentId && o.enrollmentId === b.enrollmentId)
                    .sort((a, c) => (c.dueOn || "").localeCompare(a.dueOn || ""));
                  const latestOb = enrObligations[0] ?? null;
                  const prevOb = enrObligations[1] ?? null;

                  const latestPaidPaise = latestOb
                    ? payments
                        .filter((p) => p.obligationId === latestOb.id)
                        .reduce((sum, p) => sum + p.amountPaise, 0)
                    : 0;
                  const latestStatus = latestOb
                    ? obligationBadge(latestOb.balancePaise, latestPaidPaise)
                    : { label: "Not Billed", variant: "neutral" as const };

                  const prevPaidPaise = prevOb
                    ? payments
                        .filter((p) => p.obligationId === prevOb.id)
                        .reduce((sum, p) => sum + p.amountPaise, 0)
                    : 0;
                  const prevStatus = prevOb
                    ? obligationBadge(prevOb.balancePaise, prevPaidPaise)
                    : null;

                  const allEnrPayments = enrObligations.flatMap((ob) =>
                    payments
                      .filter((p) => p.obligationId === ob.id)
                      .map((p) => ({
                        id: p.id,
                        amountPaise: p.amountPaise,
                        method: p.method,
                        collectedOn: p.collectedOn,
                        periodKey: ob.periodKey,
                        receipt: receiptByPaymentId.get(p.id),
                      }))
                  );
                  const totalChargedPaise = enrObligations.reduce((s, o) => s + o.amountPaise, 0);
                  const totalBalancePaise = enrObligations.reduce((s, o) => s + o.balancePaise, 0);
                  const totalPaidPaise = allEnrPayments.reduce((s, p) => s + p.amountPaise, 0);

                  return (
                    <tr
                      key={`${b.enrollmentId ?? b.id}-${b.subjectName}`}
                      style={{ borderBottom: "1px solid var(--color-border-subtle)" }}
                    >
                      <td style={{ padding: "12px", fontWeight: 700, color: "var(--color-primary)" }}>
                        <div>{b.subjectName}</div>
                        {b.className && (
                          <div style={{ fontSize: "11px", fontWeight: 500, color: "var(--color-neutral-dark)" }}>
                            {b.className}{b.boardName ? ` (${b.boardName})` : ""}
                          </div>
                        )}
                      </td>
                      <td style={{ padding: "12px" }}>
                        <div style={{ fontWeight: 600, color: "var(--color-primary)" }}>
                          {b.teacherName ?? "Assigned Faculty"}
                        </div>
                        <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                          {b.name}
                        </div>
                      </td>
                      <td style={{ padding: "12px", fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", whiteSpace: "nowrap" }}>
                        {b.enrollmentDate || "-"}
                      </td>
                      <td style={{ padding: "12px", fontWeight: 600, whiteSpace: "nowrap" }}>
                        {typeof b.monthlyFeePaise === "number"
                          ? `${formatPaise(b.monthlyFeePaise)}/mo`
                          : "-"}
                      </td>
                      <td style={{ padding: "12px" }}>
                        <Badge variant={latestStatus.variant} size="sm">
                          {latestStatus.label}
                        </Badge>
                        {latestOb && (
                          <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)", marginTop: "2px" }}>
                            {latestOb.periodKey}
                          </div>
                        )}
                      </td>
                      <td style={{ padding: "12px" }}>
                        {latestOb ? (
                          <>
                            <span
                              style={{
                                fontWeight: 600,
                                color: latestPaidPaise > 0 ? "var(--color-success)" : "inherit",
                              }}
                            >
                              {formatPaise(latestPaidPaise)}
                            </span>
                            {latestOb.balancePaise > 0 && (
                              <div style={{ fontSize: "11px", color: "var(--color-warning)", fontWeight: 500 }}>
                                Bal: {formatPaise(latestOb.balancePaise)} (Due {latestOb.dueOn})
                              </div>
                            )}
                          </>
                        ) : (
                          <span style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
                            No invoice yet
                          </span>
                        )}
                      </td>
                      <td style={{ padding: "12px" }}>
                        {prevOb && prevStatus ? (
                          <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                            <Badge variant={prevStatus.variant} size="sm">
                              {prevStatus.label}
                            </Badge>
                            <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                              {formatPaise(prevPaidPaise)}
                            </span>
                          </div>
                        ) : (
                          <Badge
                            variant={
                              b.enrollmentStatus === "active"
                                ? "success"
                                : b.enrollmentStatus === "paused"
                                  ? "warning"
                                  : "neutral"
                            }
                            size="sm"
                          >
                            {formatTitleStatus(b.enrollmentStatus ?? b.status ?? "active")}
                          </Badge>
                        )}
                      </td>
                      <td style={{ padding: "12px", textAlign: "right", whiteSpace: "nowrap" }}>
                        <div style={{ display: "flex", justifyContent: "flex-end", gap: "6px", alignItems: "center" }}>
                          {latestOb && latestOb.balancePaise > 0 && (
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              onClick={onNavigateFees}
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "5px",
                                padding: "5px 12px",
                                fontSize: "11px",
                                fontWeight: 600,
                                borderRadius: "var(--radius-sm)",
                              }}
                            >
                              <CreditCard size={12} aria-hidden="true" />
                              <span>Pay Now · {formatPaise(latestOb.balancePaise)}</span>
                            </Button>
                          )}
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() =>
                              setHistoryModal({
                                subjectName: b.subjectName,
                                batchName: b.name,
                                periodLabel: latestOb ? latestOb.periodKey : "All Billed Periods",
                                totalChargedPaise,
                                totalPaidPaise,
                                balancePaise: totalBalancePaise,
                                statusLabel: latestStatus.label,
                                payments: allEnrPayments,
                              })
                            }
                          >
                            Fee History
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {historyModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${historyModal.subjectName} fee history`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setHistoryModal(null);
          }}
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "var(--color-overlay)",
            backdropFilter: "blur(6px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "var(--space-4)",
            zIndex: 110,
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
              boxShadow: "var(--shadow-lg)",
              border: "1px solid var(--color-border)",
              padding: "var(--space-6)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "var(--space-3)", marginBottom: "var(--space-4)" }}>
              <div>
                <h3 style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: 0, color: "var(--color-primary)" }}>
                  {historyModal.subjectName} Fee History
                </h3>
                <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: "2px 0 0" }}>
                  {historyModal.batchName} - {historyModal.periodLabel}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setHistoryModal(null)}
                style={{
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  color: "var(--color-neutral-dark)",
                  padding: "4px",
                }}
              >
                <X size={18} />
              </button>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))",
                gap: "var(--space-3)",
                padding: "var(--space-3)",
                backgroundColor: "var(--color-surface-muted)",
                borderRadius: "var(--radius-md)",
                marginBottom: "var(--space-4)",
              }}
            >
              <div>
                <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>Billed Total</div>
                <div style={{ fontSize: "var(--text-sm)", fontWeight: 700, color: "var(--color-primary)" }}>
                  {formatPaise(historyModal.totalChargedPaise)}
                </div>
              </div>
              <div>
                <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>Total Paid</div>
                <div style={{ fontSize: "var(--text-sm)", fontWeight: 700, color: "var(--color-success)" }}>
                  {formatPaise(historyModal.totalPaidPaise)}
                </div>
              </div>
              <div>
                <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>Remaining Balance</div>
                <div
                  style={{
                    fontSize: "var(--text-sm)",
                    fontWeight: 700,
                    color: historyModal.balancePaise > 0 ? "var(--color-warning)" : "var(--color-neutral-dark)",
                  }}
                >
                  {formatPaise(historyModal.balancePaise)}
                </div>
              </div>
            </div>

            <div style={{ marginBottom: "var(--space-4)" }}>
              <span style={{ fontSize: "var(--text-xs)", fontWeight: 600, textTransform: "uppercase", color: "var(--color-neutral-dark)" }}>
                Recorded Payment Transactions ({historyModal.payments.length})
              </span>
              {historyModal.payments.length === 0 ? (
                <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", marginTop: "8px" }}>
                  No payment transactions recorded for this subject enrollment yet.
                </p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "8px" }}>
                  {historyModal.payments.map((tx) => (
                    <div
                      key={tx.id}
                      style={{
                        padding: "10px 12px",
                        border: "1px solid var(--color-border)",
                        borderRadius: "var(--radius-md)",
                        backgroundColor: "var(--color-surface)",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: "8px",
                      }}
                    >
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          <strong style={{ fontSize: "var(--text-sm)", color: "var(--color-primary)" }}>
                            {formatPaise(tx.amountPaise)}
                          </strong>
                          <Badge variant={tx.method === "cash" ? "neutral" : "accent"} size="sm">
                            {formatTitleStatus(tx.method)}
                          </Badge>
                        </div>
                        <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)", marginTop: "2px" }}>
                          {tx.periodKey} - Collected on {tx.collectedOn}
                        </div>
                      </div>
                      {tx.receipt && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            setActiveVoucher({
                              receiptNumber: tx.receipt!.receiptNumber,
                              paymentId: tx.receipt!.paymentId,
                              studentName: tx.receipt!.studentName,
                              amountPaise: tx.receipt!.amountPaise,
                              method: tx.receipt!.method,
                              collectedOn: tx.receipt!.collectedOn,
                              payeeName: fees?.payee?.name,
                            })
                          }
                        >
                          View Receipt {tx.receipt.receiptNumber}
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", gap: "var(--space-2)", flexWrap: "wrap" }}>
              <Button type="button" variant="primary" size="sm" onClick={() => { setHistoryModal(null); onNavigateFees(); }}>
                Open Full Fee Ledger
              </Button>
              <Button type="button" variant="secondary" size="sm" onClick={() => setHistoryModal(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      <FeeReceiptModal
        isOpen={Boolean(activeVoucher)}
        onClose={() => setActiveVoucher(null)}
        mode={isServerMode ? "server" : "demo"}
        voucher={activeVoucher ?? undefined}
      />
    </>
  );
}
