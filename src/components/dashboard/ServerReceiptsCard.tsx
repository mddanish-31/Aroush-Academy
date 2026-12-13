"use client";

import { useState } from "react";
import { Printer, ChevronDown, ChevronUp } from "lucide-react";
import { usePublishedSite } from "@/components/common/PublicSiteFrame";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { rupees, type Receipt } from "./feeTypes";

export function ServerReceiptsCard({ receipts }: { receipts: Receipt[] }) {
  const publishedSite = usePublishedSite();
  const [selectedNumber, setSelectedNumber] = useState<string | null>(null);
  const activeReceipt =
    receipts.find((item) => item.receiptNumber === selectedNumber) || null;

  return (
    <Card>
      <h3>Receipts</h3>
      {receipts.length === 0 ? (
        <p role="status" style={{ fontSize: "var(--text-sm)", color: "var(--color-neutral-dark)" }}>
          No receipts on this page.
        </p>
      ) : (
        <div style={{ display: "grid", gap: "8px", marginTop: "8px" }}>
          {receipts.map((receipt) => {
            const isExpanded = selectedNumber === receipt.receiptNumber;
            return (
              <div
                key={receipt.receiptNumber}
                style={{
                  border: "1px solid var(--color-border)",
                  borderRadius: "var(--radius-md)",
                  padding: "10px 12px",
                  backgroundColor: isExpanded
                    ? "var(--color-surface-muted)"
                    : "var(--color-surface)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "8px",
                    flexWrap: "wrap",
                  }}
                >
                  <div style={{ fontSize: "var(--text-sm)", color: "var(--color-primary)" }}>
                    <strong>{receipt.receiptNumber}</strong>: {receipt.studentName},{" "}
                    {rupees(receipt.amountPaise)} by {receipt.method} on{" "}
                    {receipt.collectedOn}
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    aria-expanded={isExpanded}
                    onClick={() =>
                      setSelectedNumber(isExpanded ? null : receipt.receiptNumber)
                    }
                  >
                    {isExpanded ? (
                      <>
                        Hide Receipt <ChevronUp size={14} aria-hidden="true" />
                      </>
                    ) : (
                      <>
                        View Receipt <ChevronDown size={14} aria-hidden="true" />
                      </>
                    )}
                  </Button>
                </div>

                {isExpanded && activeReceipt && (
                  <div
                    role="region"
                    aria-label={`Official receipt ${activeReceipt.receiptNumber}`}
                    style={{
                      marginTop: "10px",
                      padding: "12px",
                      borderRadius: "var(--radius-sm)",
                      border: "1px solid var(--color-border)",
                      backgroundColor: "var(--color-surface)",
                      display: "grid",
                      gap: "6px",
                      fontSize: "var(--text-xs)",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: "8px",
                        borderBottom: "1px solid var(--color-border)",
                        paddingBottom: "6px",
                      }}
                    >
                      <strong>{publishedSite.siteName} Official Fee Receipt</strong>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          if (typeof window !== "undefined") {
                            window.print();
                          }
                        }}
                      >
                        <Printer size={13} aria-hidden="true" /> Print Receipt
                      </Button>
                    </div>
                    <div>Receipt No: <strong>{activeReceipt.receiptNumber}</strong></div>
                    <div>Student: <strong>{activeReceipt.studentName}</strong></div>
                    <div>Amount Paid: <strong>{rupees(activeReceipt.amountPaise)}</strong></div>
                    <div>Method: <strong>{activeReceipt.method.toUpperCase()}</strong></div>
                    <div>Collection Date: <strong>{activeReceipt.collectedOn}</strong></div>
                    <div>Payment Ledger ID: <code>{activeReceipt.paymentId}</code></div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
