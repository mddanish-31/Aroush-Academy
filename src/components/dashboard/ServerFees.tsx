"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Clock } from "lucide-react";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { MetricCard } from "./MetricCard";
import { ServerFeeAdmin } from "./ServerFeeAdmin";
import { ServerFeePayer } from "./ServerFeePayer";
import { rupees, type FeeData } from "./feeTypes";

type Role = "academy-admin" | "student" | "parent";

export function ServerFees({
  role,
  studentId,
  onNavigateTab,
}: {
  role: Role;
  studentId?: string;
  onNavigateTab?: (tab: string) => void;
}) {
  const [data, setData] = useState<FeeData | null>(null);
  const [pendingRegCount, setPendingRegCount] = useState<number>(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(0);
  const [pendingPage, setPendingPage] = useState(0);
  const [enrollmentPage, setEnrollmentPage] = useState(0);
  const inFlight = useRef(false);
  const retry = useRef<{ fingerprint: string; key: string } | null>(null);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const params = new URLSearchParams({
          page: String(page),
          pendingPage: String(pendingPage),
          enrollmentPage: String(enrollmentPage),
        });
        if (studentId) params.set("studentId", studentId);
        const [feeRes, regRes] = await Promise.all([
          fetch(`/api/fees?${params}`, { cache: "no-store", signal }),
          role === "academy-admin"
            ? fetch("/api/admin/registrations", { cache: "no-store", signal }).catch(() => null)
            : Promise.resolve(null),
        ]);
        if (!feeRes.ok) {
          throw new Error(
            feeRes.status === 403 ? "You do not have access to this fee record." : "Unable to load fees. Try again."
          );
        }
        const result: FeeData = await feeRes.json();
        if (regRes && regRes.ok) {
          const regData = await regRes.json().catch(() => null);
          if (regData?.ok && Array.isArray(regData.registrations) && !signal?.aborted) {
            setPendingRegCount(
              regData.registrations.filter((row: { status?: string }) => row.status === "pending").length
            );
          }
        }
        if (!signal?.aborted) {
          setData(result);
          setError("");
        }
      } catch (caught) {
        if (!signal?.aborted) setError(caught instanceof Error ? caught.message : "Unable to load fees.");
      } finally {
        if (!signal?.aborted) setBusy(false);
      }
    },
    [page, pendingPage, enrollmentPage, studentId, role]
  );

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => load(controller.signal));
    return () => controller.abort();
  }, [load]);

  async function send(path: string, method: string, payload: Record<string, unknown>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setNotice("");
    const fingerprint = JSON.stringify([path, method, { ...payload, requestKey: undefined }]);
    if (method === "POST") {
      if (retry.current?.fingerprint !== fingerprint) retry.current = { fingerprint, key: crypto.randomUUID() };
      payload.requestKey = retry.current.key;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch(path, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const result: { reason?: string } = await response.json();
        throw new Error(
          result.reason === "conflict"
            ? "This record changed or the request was already used. Refresh and try again."
            : result.reason === "invalid_request"
              ? "Check the entered values and try again."
              : result.reason === "unavailable"
                ? "Receiving details are not configured."
                : "Unable to save. Try again."
        );
      }
      retry.current = null;
      await load();
      setNotice("Saved. Refresh if the updated ledger is not shown.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to save.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const pageBalancePaise = data?.obligations.reduce((sum, item) => sum + item.balancePaise, 0) ?? 0;
  const pageTotalPaise = data?.obligations.reduce((sum, item) => sum + item.amountPaise, 0) ?? 0;

  return (
    <section aria-label="Fees" style={{ display: "grid", gap: "var(--space-5)" }}>
      {data && (
        <div className="server-kpi-grid" style={{ marginBottom: 0 }}>
          <MetricCard
            metric={{
              id: "fee-ob",
              label: "Obligations (Loaded Page)",
              value: String(data.obligations.length),
              delta: `Page ${page + 1}`,
              deltaType: "neutral",
            }}
          />
          <MetricCard
            metric={{
              id: "fee-bal",
              label: "Balance Due (Loaded Page)",
              value: rupees(pageBalancePaise),
              delta: `Of ${rupees(pageTotalPaise)}`,
              deltaType: pageBalancePaise === 0 ? "positive" : "negative",
            }}
          />
          <MetricCard
            metric={{
              id: "fee-rec",
              label: "Official Receipts",
              value: String(data.receipts.length),
              delta: data.payee?.name ? "Payee Configured" : "Payee Unset",
              deltaType: "positive",
            }}
          />
          {role === "academy-admin" ? (
            <MetricCard
              metric={{
                id: "fee-pend",
                label: "UPI Queue & Approvals",
                value: `${data.pending.length} UPI`,
                delta: pendingRegCount > 0 ? `${pendingRegCount} Registrations` : "Registrations Clear",
                deltaType: data.pending.length > 0 || pendingRegCount > 0 ? "negative" : "positive",
              }}
            />
          ) : (
            <MetricCard
              metric={{
                id: "fee-sub",
                label: "UPI Submissions",
                value: String(data.submissions.length),
                delta: "Manual Review",
                deltaType: "neutral",
              }}
            />
          )}
        </div>
      )}

      {role === "academy-admin" && pendingRegCount > 0 && (
        <div
          style={{
            backgroundColor: "var(--color-warning-bg)",
            border: "1px solid var(--color-warning-border)",
            borderRadius: "var(--radius-md)",
            padding: "var(--space-3) var(--space-4)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "var(--space-3)",
          }}
          role="alert"
        >
          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
            <Clock size={20} aria-hidden="true" />
            <div>
              <div style={{ fontWeight: 600, fontSize: "var(--text-xs)", color: "var(--color-primary)" }}>
                {pendingRegCount} Registration Application{pendingRegCount > 1 ? "s" : ""} Awaiting Review
              </div>
              <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                New student and parent accounts cannot sign in until authorized by an administrator.
              </div>
            </div>
          </div>
          {onNavigateTab && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => onNavigateTab("Registration Approvals")}
              style={{ fontSize: "11px", padding: "4px 12px" }}
            >
              Review Applications →
            </Button>
          )}
        </div>
      )}

      {(error || notice || !data) && (
        <Card padding="md">
          {error && (
            <p role="alert" style={{ margin: 0, color: "var(--color-danger)" }}>
              {error}{" "}
              <Button size="sm" variant="secondary" onClick={() => { void load(); }}>
                Retry
              </Button>
            </p>
          )}
          {notice && (
            <p role="status" style={{ margin: 0, color: "var(--color-success)" }}>
              {notice}
            </p>
          )}
          {!data && !error && (
            <p role="status" style={{ margin: 0 }}>
              Loading fee ledger and receipts...
            </p>
          )}
        </Card>
      )}

      {data &&
        (role === "academy-admin" ? (
          <ServerFeeAdmin data={data} busy={busy} send={send} onRefresh={() => { void load(); }} />
        ) : (
          <ServerFeePayer data={data} busy={busy} studentId={studentId} send={send} page={page} />
        ))}

      {data && role === "academy-admin" && (
        <Card padding="md">
          <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "var(--space-4)" }}>
            <div style={{ display: "flex", gap: "var(--space-2)", alignItems: "center", flexWrap: "wrap" }}>
              <strong style={{ fontSize: "var(--text-xs)" }}>Enrollment choices:</strong>
              <Button variant="secondary" size="sm" disabled={busy || enrollmentPage === 0} onClick={() => setEnrollmentPage(enrollmentPage - 1)}>
                Previous
              </Button>
              <span style={{ fontSize: "var(--text-xs)" }}>Page {enrollmentPage + 1}</span>
              <Button variant="secondary" size="sm" disabled={busy || !data.enrollmentHasMore} onClick={() => setEnrollmentPage(enrollmentPage + 1)}>
                Next
              </Button>
            </div>
            <div style={{ display: "flex", gap: "var(--space-2)", alignItems: "center", flexWrap: "wrap" }}>
              <strong style={{ fontSize: "var(--text-xs)" }}>UPI review queue:</strong>
              <Button variant="secondary" size="sm" disabled={busy || pendingPage === 0} onClick={() => setPendingPage(pendingPage - 1)}>
                Previous
              </Button>
              <span style={{ fontSize: "var(--text-xs)" }}>Page {pendingPage + 1}</span>
              <Button variant="secondary" size="sm" disabled={busy || !data.pendingHasMore} onClick={() => setPendingPage(pendingPage + 1)}>
                Next
              </Button>
            </div>
          </div>
        </Card>
      )}

      {data && (
        <Card padding="md">
          <div style={{ display: "flex", gap: "var(--space-3)", alignItems: "center" }}>
            <Button variant="secondary" size="sm" disabled={busy || page === 0} onClick={() => { setData(null); setPage(page - 1); }}>
              Previous ledger page
            </Button>
            <span style={{ fontSize: "var(--text-xs)" }}>Page {page + 1}</span>
            <Button variant="secondary" size="sm" disabled={busy || !data.hasMore} onClick={() => { setData(null); setPage(page + 1); }}>
              Next ledger page
            </Button>
          </div>
        </Card>
      )}
    </section>
  );
}
