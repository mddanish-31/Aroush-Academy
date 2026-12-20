"use client";

import { useState, type FormEvent } from "react";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { kolkataToday, parseRupees, rupees, type FeeData } from "./feeTypes";
import { ServerReceiptsCard } from "./ServerReceiptsCard";

type AdminFeeTab = "ledgers" | "collection" | "review" | "receipts" | "payee";

type Props = {
  data: FeeData;
  busy: boolean;
  send: (path: string, method: string, payload: Record<string, unknown>) => Promise<void>;
  onRefresh: () => void;
};
const field = (event: FormEvent<HTMLFormElement>) => new FormData(event.currentTarget);
const amount = (data: FormData) => parseRupees(String(data.get("amount") ?? ""));

export function ServerFeeAdmin({ data, busy, send, onRefresh }: Props) {
  const [adminTab, setAdminTab] = useState<AdminFeeTab>("ledgers");

  const submit = (event: FormEvent<HTMLFormElement>, action: string) => {
    event.preventDefault();
    const values = field(event);
    const amountPaise = amount(values);
    if (!amountPaise) {
      event.currentTarget
        .querySelector<HTMLInputElement>('input[name="amount"]')
        ?.setCustomValidity("Enter an amount greater than zero, with up to two decimal places.");
      event.currentTarget.reportValidity();
      return;
    }
    const requestKey = crypto.randomUUID();
    if (action === "obligation") {
      void send("/api/fees", "POST", {
        action,
        enrollmentId: values.get("enrollment"),
        periodKey: values.get("period"),
        dueOn: values.get("date"),
        amountPaise,
        requestKey,
      });
    }
    if (action === "cash") {
      void send("/api/fees", "POST", {
        action,
        obligationId: values.get("obligation"),
        collectedOn: values.get("date"),
        amountPaise,
        requestKey,
      });
    }
    if (action === "adjustment") {
      void send("/api/fees", "POST", {
        action,
        obligationId: values.get("obligation"),
        kind: values.get("kind"),
        reason: values.get("reason"),
        amountPaise,
        requestKey,
      });
    }
  };

  return (
    <>
      <Card padding="md" style={{ borderLeft: "4px solid var(--color-accent)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-3)" }}>
          <div>
            <h2 style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: 0 }}>
              Tuition Fee Ledger &amp; Settlement Hub
            </h2>
            <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: "2px 0 0" }}>
              Manage fee bills, offline cash collections, UPI verifications, adjustments, and central payee details.
            </p>
          </div>
          <Button variant="secondary" size="sm" disabled={busy} onClick={onRefresh}>
            Refresh Ledger
          </Button>
        </div>

        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "var(--space-4)" }}>
          <button type="button" className={`server-subtab-btn ${adminTab === "ledgers" ? "is-active" : ""}`} onClick={() => setAdminTab("ledgers")}>
            Obligations &amp; Dues ({data.obligations.length})
          </button>
          <button type="button" className={`server-subtab-btn ${adminTab === "collection" ? "is-active" : ""}`} onClick={() => setAdminTab("collection")}>
            Cash &amp; Adjustments
          </button>
          <button type="button" className={`server-subtab-btn ${adminTab === "review" ? "is-active" : ""}`} onClick={() => setAdminTab("review")}>
            UPI Review Queue ({data.pending.length})
          </button>
          <button type="button" className={`server-subtab-btn ${adminTab === "receipts" ? "is-active" : ""}`} onClick={() => setAdminTab("receipts")}>
            Official Receipts ({data.receipts.length})
          </button>
          <button type="button" className={`server-subtab-btn ${adminTab === "payee" ? "is-active" : ""}`} onClick={() => setAdminTab("payee")}>
            Receiving Details
          </button>
        </div>
      </Card>

      {adminTab === "ledgers" && (
        <>
          <Card padding="lg">
            <h3 style={{ fontSize: "var(--text-base)", marginBottom: "4px" }}>Create obligation</h3>
            <p style={{ fontSize: "var(--text-xs)", marginBottom: "var(--space-3)" }}>
              Enter the amount, period and due date explicitly. This does not schedule recurring billing.
            </p>
            <form onSubmit={(event) => submit(event, "obligation")} style={{ display: "grid", gap: "var(--space-3)" }}>
              <div className="server-form-grid">
                <label className="server-label">
                  Enrollment
                  <select className="server-field" name="enrollment" required defaultValue="">
                    <option value="" disabled>Select enrollment</option>
                    {data.enrollments.map((item) => (
                      <option value={item.id} key={item.id}>
                        {item.studentName} ({item.id.slice(0, 8)})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="server-label">
                  Period
                  <input className="server-field" name="period" required minLength={2} maxLength={80} />
                </label>
                <label className="server-label">
                  Amount in rupees
                  <input className="server-field" name="amount" required inputMode="decimal" onInput={(event) => event.currentTarget.setCustomValidity("")} />
                </label>
                <label className="server-label">
                  Due date (Asia/Kolkata)
                  <input className="server-field" name="date" type="date" required defaultValue={kolkataToday()} />
                </label>
              </div>
              <div>
                <Button type="submit" size="sm" disabled={busy || !data.enrollments.length}>Create obligation</Button>
              </div>
            </form>
          </Card>

          <Card padding="lg">
            <h3 style={{ fontSize: "var(--text-base)", marginBottom: "var(--space-3)" }}>Obligations and dues</h3>
            {data.obligations.length === 0 ? (
              <p role="status" style={{ margin: 0, fontSize: "var(--text-sm)" }}>No obligations on this page.</p>
            ) : (
              <div className="server-table-wrap">
                <table className="server-table">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Period</th>
                      <th>Due Date</th>
                      <th>Total</th>
                      <th>Remaining</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.obligations.map((item) => (
                      <tr key={item.id}>
                        <td><strong>{item.studentName}</strong></td>
                        <td>{item.periodKey}</td>
                        <td>{item.dueOn}</td>
                        <td>{rupees(item.amountPaise)}</td>
                        <td style={{ fontWeight: 600 }}>{rupees(item.balancePaise)}</td>
                        <td>
                          <Badge variant={item.balancePaise === 0 ? "success" : "warning"} size="sm">
                            {item.balancePaise === 0 ? "Paid" : "Pending"}
                          </Badge>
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

      {adminTab === "collection" && (
        <>
          <div className="server-form-grid" style={{ alignItems: "start" }}>
            <Card padding="lg">
              <h3 style={{ fontSize: "var(--text-base)", marginBottom: "4px" }}>Record cash collection</h3>
              <p style={{ fontSize: "var(--text-xs)", marginBottom: "var(--space-3)" }}>
                {data.payee?.name ? `Central payee: ${data.payee.name}` : "Configure the approved payee name before recording cash."}
              </p>
              <form onSubmit={(event) => submit(event, "cash")} style={{ display: "grid", gap: "var(--space-3)" }}>
                <ObligationSelect data={data} />
                <label className="server-label">
                  Collected amount in rupees
                  <input className="server-field" name="amount" required inputMode="decimal" onInput={(event) => event.currentTarget.setCustomValidity("")} />
                </label>
                <label className="server-label">
                  Collection date (Asia/Kolkata)
                  <input className="server-field" name="date" type="date" required defaultValue={kolkataToday()} />
                </label>
                <div>
                  <Button type="submit" size="sm" disabled={busy || !data.payee?.name || !data.obligations.some((item) => item.balancePaise > 0)}>
                    Issue cash receipt
                  </Button>
                </div>
              </form>
            </Card>

            <Card padding="lg">
              <h3 style={{ fontSize: "var(--text-base)", marginBottom: "4px" }}>Discount or waiver</h3>
              <p style={{ fontSize: "var(--text-xs)", marginBottom: "var(--space-3)" }}>
                Provide an explicit reason. Posted adjustments cannot be removed.
              </p>
              <form onSubmit={(event) => submit(event, "adjustment")} style={{ display: "grid", gap: "var(--space-3)" }}>
                <ObligationSelect data={data} />
                <label className="server-label">
                  Type
                  <select className="server-field" name="kind">
                    <option value="discount">Discount</option>
                    <option value="waiver">Waiver</option>
                  </select>
                </label>
                <label className="server-label">
                  Amount in rupees
                  <input className="server-field" name="amount" required inputMode="decimal" onInput={(event) => event.currentTarget.setCustomValidity("")} />
                </label>
                <label className="server-label">
                  Reason
                  <input className="server-field" name="reason" required minLength={2} maxLength={500} />
                </label>
                <div>
                  <Button type="submit" size="sm" disabled={busy || !data.obligations.some((item) => item.balancePaise > 0)}>
                    Record adjustment
                  </Button>
                </div>
              </form>
            </Card>
          </div>

          {data.adjustments.length > 0 && (
            <Card padding="lg">
              <h3 style={{ fontSize: "var(--text-base)", marginBottom: "var(--space-2)" }}>Adjustment history</h3>
              {data.adjustments.map((item) => (
                <div key={item.id} className="server-list-row" style={{ paddingTop: "var(--space-2)", paddingBottom: "var(--space-2)" }}>
                  <Badge variant="neutral" size="sm">{item.kind}</Badge>
                  <strong style={{ marginRight: "auto" }}>{rupees(item.amountPaise)}</strong>
                  <span style={{ fontSize: "var(--text-xs)" }}>{item.reason}</span>
                </div>
              ))}
            </Card>
          )}
        </>
      )}

      {adminTab === "review" && (
        <Card padding="lg">
          <h3 style={{ fontSize: "var(--text-base)", marginBottom: "var(--space-3)" }}>Pending UPI review</h3>
          {data.pending.length ? (
            <div>
              {data.pending.map((item) => (
                <div key={item.id} className="server-list-row" style={{ flexDirection: "column", gap: "var(--space-2)" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", flexWrap: "wrap" }}>
                    <strong>{rupees(item.amountPaise)}</strong>
                    <span style={{ fontSize: "var(--text-xs)" }}>Reference: {item.referenceId}</span>
                    <span style={{ fontSize: "var(--text-xs)" }}>Transfer date: {item.transferOn}</span>
                    {item.reusedReference && <Badge variant="danger" size="sm">Reused Reference</Badge>}
                  </div>
                  <p style={{ margin: 0, fontSize: "var(--text-xs)" }}>
                    Do not approve based only on a reference, screenshot or UPI app return. Check the receiving account independently.
                  </p>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "var(--text-xs)" }}>
                    <input type="checkbox" id={`verify-${item.id}`} onChange={(event) => event.currentTarget.setCustomValidity("")} />
                    I checked settlement in the receiving account
                  </label>
                  <div style={{ display: "flex", gap: "var(--space-3)", flexWrap: "wrap", alignItems: "end", width: "100%" }}>
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() => {
                        const check = document.querySelector<HTMLInputElement>(`#verify-${item.id}`)!;
                        if (!check.checked) {
                          check.setCustomValidity("Confirm that settlement was checked independently.");
                          check.reportValidity();
                          return;
                        }
                        void send("/api/fees", "PATCH", { id: item.id, decision: "verify", confirmVerification: true });
                      }}
                    >
                      Verify and issue receipt
                    </Button>
                    <label className="server-label" style={{ flex: "1 1 220px" }}>
                      Rejection reason
                      <input className="server-field" id={`reason-${item.id}`} maxLength={500} onInput={(event) => event.currentTarget.setCustomValidity("")} />
                    </label>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={busy}
                      onClick={() => {
                        const input = document.querySelector<HTMLInputElement>(`#reason-${item.id}`)!;
                        const reason = input.value.trim();
                        if (reason.length < 2) {
                          input.setCustomValidity("Enter a rejection reason with at least two characters.");
                          input.reportValidity();
                          return;
                        }
                        void send("/api/fees", "PATCH", { id: item.id, decision: "reject", reason });
                      }}
                    >
                      Reject
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p role="status" style={{ margin: 0, fontSize: "var(--text-sm)" }}>No submissions awaiting review.</p>
          )}
        </Card>
      )}

      {adminTab === "receipts" && <ServerReceiptsCard receipts={data.receipts} />}

      {adminTab === "payee" && (
        <Card padding="lg">
          <h3 style={{ fontSize: "var(--text-base)", marginBottom: "4px" }}>Central receiving details</h3>
          <p style={{ fontSize: "var(--text-xs)", marginBottom: "var(--space-3)" }}>
            Only an administrator can change receiving details. Re-enter your password to save.
          </p>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const values = field(event);
              event.currentTarget.querySelector<HTMLInputElement>('input[name="password"]')!.value = "";
              void send("/api/fees/payee", "PUT", {
                name: values.get("name"),
                upiId: values.get("upi"),
                phone: values.get("phone"),
                adminPassword: values.get("password"),
                version: data.payeeVersion ?? null,
              });
            }}
            style={{ display: "grid", gap: "var(--space-3)" }}
          >
            <div className="server-form-grid">
              <label className="server-label">
                Approved payee name
                <input className="server-field" name="name" required minLength={2} maxLength={100} defaultValue={data.payee?.name ?? ""} />
              </label>
              <label className="server-label">
                UPI ID
                <input className="server-field" name="upi" maxLength={128} defaultValue={data.payee?.upiId ?? ""} placeholder="Optional" />
              </label>
              <label className="server-label">
                Payment phone (+91)
                <input className="server-field" name="phone" maxLength={13} defaultValue={data.payee?.phone ?? ""} placeholder="Optional" />
              </label>
              <label className="server-label">
                Administrator password
                <input className="server-field" name="password" type="password" required autoComplete="current-password" />
              </label>
            </div>
            <div>
              <Button type="submit" size="sm" disabled={busy}>Save receiving details</Button>
            </div>
          </form>
        </Card>
      )}
    </>
  );
}

function ObligationSelect({ data }: { data: FeeData }) {
  return (
    <label className="server-label">
      Obligation
      <select className="server-field" name="obligation" required defaultValue="">
        <option value="" disabled>Select obligation</option>
        {data.obligations
          .filter((item) => item.balancePaise > 0)
          .map((item) => (
            <option key={item.id} value={item.id}>
              {item.studentName}: {item.periodKey}, due {rupees(item.balancePaise)}
            </option>
          ))}
      </select>
    </label>
  );
}
