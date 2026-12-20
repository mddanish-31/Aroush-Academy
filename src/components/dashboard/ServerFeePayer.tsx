"use client";

import { useState, type FormEvent } from "react";
import Image from "next/image";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { kolkataToday, parseRupees, rupees, type FeeData, type Obligation } from "./feeTypes";
import { ServerReceiptsCard } from "./ServerReceiptsCard";

type Props = {
  data: FeeData;
  busy: boolean;
  studentId?: string;
  page: number;
  send: (path: string, method: string, payload: Record<string, unknown>) => Promise<void>;
};

function UpiInstructions({ item, data, studentId, page, busy, send }: Props & { item: Obligation }) {
  const [amount, setAmount] = useState((item.balancePaise / 100).toFixed(2));
  const [copyMessage, setCopyMessage] = useState("");
  const amountPaise = parseRupees(amount);
  const valid = !!amountPaise && amountPaise <= item.balancePaise;
  const qrParams = new URLSearchParams({ obligationId: item.id, amountPaise: String(amountPaise), page: String(page) });
  if (studentId) qrParams.set("studentId", studentId);
  const qrUrl = `/api/fees/qr?${qrParams}`;
  const appUrl =
    data.payee?.upiId && amountPaise
      ? `upi://pay?${new URLSearchParams({ pa: data.payee.upiId, pn: data.payee.name, am: (amountPaise / 100).toFixed(2), cu: "INR" })}`
      : "";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid) return;
    const values = new FormData(event.currentTarget);
    void send("/api/fees", "POST", {
      action: "submit",
      studentId,
      obligationId: item.id,
      amountPaise,
      transferOn: values.get("transferOn"),
      referenceId: values.get("referenceId"),
      requestKey: crypto.randomUUID(),
    });
  }

  return (
    <div style={{ display: "grid", gap: "var(--space-3)", marginTop: "var(--space-3)", paddingTop: "var(--space-3)", borderTop: "1px solid var(--color-border)" }}>
      <p style={{ margin: 0, fontSize: "var(--text-sm)" }}>
        Payee: <strong>{data.payee?.name}</strong>. Verify these receiving details before paying. A UPI app return does not mean the fee is settled.
      </p>
      <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "var(--space-2)", fontSize: "var(--text-sm)" }}>
        <span>UPI ID: <strong>{data.payee?.upiId}</strong></span>
        <Button
          size="sm"
          variant="secondary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(data.payee?.upiId ?? "");
              setCopyMessage("UPI ID copied.");
            } catch {
              setCopyMessage("Could not copy. Select and copy the UPI ID manually.");
            }
          }}
        >
          Copy UPI ID
        </Button>
      </div>
      {data.payee?.phone && (
        <p style={{ margin: 0, fontSize: "var(--text-sm)" }}>Payment phone: {data.payee.phone}</p>
      )}
      <label className="server-label" style={{ maxWidth: "240px" }}>
        Intended amount in rupees
        <input
          aria-label="Intended amount in rupees"
          inputMode="decimal"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          className="server-field"
        />
      </label>
      {!valid && (
        <p role="alert" style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--color-danger)" }}>
          Enter an amount above zero and no greater than the balance.
        </p>
      )}
      {valid && (
        <div style={{ display: "grid", gap: "var(--space-2)", justifyItems: "start" }}>
          <Image src={qrUrl} unoptimized alt={`UPI QR for ${data.payee?.name} and ${rupees(amountPaise)}`} width={256} height={256} style={{ maxWidth: "100%", height: "auto", border: "1px solid var(--color-border)", borderRadius: "var(--radius-md)" }} />
          <div style={{ display: "flex", gap: "var(--space-4)", flexWrap: "wrap", fontSize: "var(--text-sm)" }}>
            <a href={`${qrUrl}&download=1`}>Download QR</a>
            <a href={appUrl}>Open in UPI app for {rupees(amountPaise)}</a>
          </div>
        </div>
      )}
      {copyMessage && <p role="status" style={{ margin: 0, fontSize: "var(--text-xs)" }}>{copyMessage}</p>}
      <form onSubmit={submit} style={{ display: "grid", gap: "var(--space-3)" }}>
        <p style={{ margin: 0, fontSize: "var(--text-xs)" }}>
          After transferring, submit a reference for manual review. No proof upload is available.
        </p>
        <div className="server-form-grid">
          <label className="server-label">
            Transfer date (Asia/Kolkata)
            <input className="server-field" type="date" name="transferOn" required defaultValue={kolkataToday()} />
          </label>
          <label className="server-label">
            UPI reference
            <input className="server-field" name="referenceId" required minLength={2} maxLength={100} />
          </label>
          <div>
            <Button type="submit" disabled={busy || !valid}>Submit for review</Button>
          </div>
        </div>
      </form>
    </div>
  );
}

export function ServerFeePayer({ data, busy, studentId, page, send }: Props) {
  return (
    <>
      {!data.obligations.length && (
        <Card padding="md">
          <p role="status" style={{ margin: 0 }}>No fee obligations on this page.</p>
        </Card>
      )}
      {data.obligations.map((item) => (
        <Card key={item.id} padding="md">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "var(--space-2)" }}>
            <div>
              <h3 style={{ fontSize: "var(--text-lg)", margin: 0 }}>{item.periodKey}</h3>
              <p style={{ margin: "4px 0 0", fontSize: "var(--text-sm)" }}>
                {item.studentName}, due {item.dueOn}. Balance <strong>{rupees(item.balancePaise)}</strong> of {rupees(item.amountPaise)}.
              </p>
            </div>
            <Badge variant={item.balancePaise === 0 ? "success" : "warning"} size="sm">
              {item.balancePaise === 0 ? "Settled" : "Due"}
            </Badge>
          </div>

          {item.balancePaise > 0 &&
            (data.payee?.upiId ? (
              <UpiInstructions item={item} data={data} busy={busy} studentId={studentId} page={page} send={send} />
            ) : (
              <p style={{ marginTop: "var(--space-3)", marginBottom: 0, fontSize: "var(--text-sm)" }}>
                UPI payments are unavailable until the academy configures receiving details. Ask the administrator about cash collection.
              </p>
            ))}

          {data.submissions
            .filter((submission) => submission.obligationId === item.id)
            .map((submission) => (
              <div key={submission.id} className="server-list-row">
                <span style={{ fontSize: "var(--text-sm)" }}>
                  UPI reference <strong>{submission.referenceId}</strong>: {rupees(submission.amountPaise)}
                  {submission.reviewReason ? `, ${submission.reviewReason}` : ""}
                  {submission.status === "pending" ? " (Not yet settled in this ledger)" : ""}
                </span>
                <Badge variant={submission.status === "verified" ? "success" : submission.status === "rejected" ? "danger" : "warning"} size="sm">
                  {submission.status}
                </Badge>
              </div>
            ))}
          {data.payments
            .filter((payment) => payment.obligationId === item.id)
            .map((payment) => (
              <div key={payment.id} className="server-list-row">
                <span style={{ fontSize: "var(--text-sm)" }}>
                  Collected <strong>{rupees(payment.amountPaise)}</strong> by {payment.method} on {payment.collectedOn}.
                </span>
                <Badge variant="success" size="sm">Paid</Badge>
              </div>
            ))}
          {data.adjustments
            .filter((adjustment) => adjustment.obligationId === item.id)
            .map((adjustment) => (
              <div key={adjustment.id} className="server-list-row">
                <span style={{ fontSize: "var(--text-sm)" }}>
                  {adjustment.kind}: <strong>{rupees(adjustment.amountPaise)}</strong>. {adjustment.reason}
                </span>
              </div>
            ))}
        </Card>
      ))}
      <ServerReceiptsCard receipts={data.receipts} />
    </>
  );
}
