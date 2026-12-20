"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";

export function ServerAccount({ admin }: { admin: boolean }) {
  const [accounts, setAccounts] = useState<{ id: string; name: string; identifier: string; role: string; status: string }[]>([]);
  const [message, setMessage] = useState("");
  const [handoff, setHandoff] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!admin) return;
    const controller = new AbortController();
    fetch("/api/admin/accounts", { signal: controller.signal, cache: "no-store" })
      .then((response) => response.json())
      .then((result) => {
        if (result.ok) setAccounts(result.accounts);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [admin]);

  async function submit(event: React.FormEvent<HTMLFormElement>, url: string) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setHandoff("");
    const form = event.currentTarget;
    const payload = Object.fromEntries(new FormData(form));
    try {
      const response = await fetch(url, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error("Request could not be completed. Check details or try again later.");
      form.reset();
      if (result.activationToken || result.token) {
        setHandoff(result.activationToken ?? result.token);
        setMessage("Code shown once. Verify the recipient's identity manually before handing it over. It is not sent automatically.");
      } else {
        setMessage("Password changed. Existing sessions were revoked. Sign in again.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Request unavailable.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: "grid", gap: "var(--space-5)" }}>
      <Card padding="md">
        <h2 style={{ fontSize: "var(--text-xl)", marginBottom: "var(--space-3)" }}>Change password</h2>
        <form onSubmit={(event) => { void submit(event, "/api/auth/change-password"); }} style={{ display: "grid", gap: "var(--space-3)" }}>
          <div className="server-form-grid">
            <label className="server-label">
              Current password
              <input className="server-field" required type="password" name="currentPassword" autoComplete="current-password" />
            </label>
            <label className="server-label">
              New password (at least 12 characters)
              <input className="server-field" required minLength={12} type="password" name="newPassword" autoComplete="new-password" />
            </label>
          </div>
          <div>
            <Button type="submit" disabled={busy}>Change password</Button>
          </div>
        </form>
      </Card>

      {admin && (
        <>
          <Card padding="md">
            <h2 style={{ fontSize: "var(--text-xl)", marginBottom: "4px" }}>Provision a teacher account</h2>
            <p style={{ fontSize: "var(--text-sm)", marginBottom: "var(--space-3)" }}>
              Creates an inactive database account and teacher profile. Assign subject qualifications under Academic Setup &amp; Batches after the account holder activates their password.
            </p>
            <form onSubmit={(event) => { void submit(event, "/api/admin/teachers"); }} style={{ display: "grid", gap: "var(--space-3)" }}>
              <div className="server-form-grid">
                <label className="server-label">
                  Teacher name
                  <input className="server-field" required name="name" />
                </label>
                <label className="server-label">
                  Email
                  <input className="server-field" required type="email" name="email" />
                </label>
                <label className="server-label">
                  Phone (optional)
                  <input className="server-field" type="tel" name="phone" />
                </label>
              </div>
              <div>
                <Button type="submit" disabled={busy}>Create teacher</Button>
              </div>
            </form>
          </Card>

          <Card padding="md">
            <h2 style={{ fontSize: "var(--text-xl)", marginBottom: "4px" }}>Credential handoff</h2>
            <p style={{ fontSize: "var(--text-sm)", marginBottom: "var(--space-3)" }}>
              First verify the account holder&apos;s identity offline. Re-enter your admin password to issue a single-use code. Recovery lasts 30 minutes; activation lasts 24 hours. No message is sent automatically.
            </p>
            <form onSubmit={(event) => { void submit(event, "/api/admin/recovery"); }} style={{ display: "grid", gap: "var(--space-3)" }}>
              <div className="server-form-grid">
                <label className="server-label">
                  Code type
                  <select name="purpose" className="server-field">
                    <option value="recovery">Password recovery</option>
                    <option value="activation">Reissue activation</option>
                  </select>
                </label>
                <label className="server-label">
                  Account
                  <select name="userId" required className="server-field" defaultValue="">
                    <option value="">Select account</option>
                    {accounts.map((account) => (
                      <option value={account.id} key={account.id}>
                        {account.name} - {account.role} - {account.status} - {account.identifier}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="server-label">
                  Admin password
                  <input className="server-field" required type="password" name="adminPassword" autoComplete="current-password" />
                </label>
              </div>
              <div>
                <Button type="submit" disabled={busy}>Issue one-time code</Button>
              </div>
            </form>
          </Card>
        </>
      )}

      {message && (
        <Card padding="md">
          <p role="status" style={{ margin: 0 }}>{message}</p>
          {handoff && (
            <p style={{ marginTop: "var(--space-2)", marginBottom: 0, overflowWrap: "anywhere" }}>
              One-time code: <strong>{handoff}</strong>. Enter at <Link href="/activate">Set up password</Link>. This code will not be shown again.
            </p>
          )}
        </Card>
      )}
    </div>
  );
}
