"use client";

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth/AuthContext";
import { isServerAuthMode } from "@/lib/auth/mode";
import { DEMO_STORAGE_KEYS, getDemoStorage, setDemoStorage } from "@/lib/demoStorage";
import type { StudentProfile } from "@/types";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

const serverMode = isServerAuthMode();

export default function ActivatePage() {
  const { activateInvitation } = useAuth();
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [activatedRole, setActivatedRole] = useState<string | null>(null);

  return (
    <div style={{ maxWidth: 560, margin: "var(--space-8) auto", padding: "var(--space-4)" }}>
      <Card>
        <h1>Set up your password</h1>
        <p>
          {serverMode
            ? "Enter the one-time code given to you after identity verification. Activation codes expire after 24 hours; recovery codes expire after 30 minutes."
            : "Enter a demo invitation code (such as AA-ACTIVATE-7842) issued by Academy Administration to activate your account and choose a custom password."}
        </p>
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            setBusy(true);
            setMessage("");
            setIsError(false);
            setActivatedRole(null);
            const form = event.currentTarget;
            const formData = new FormData(form);
            const purpose = String(formData.get("purpose") || "activation");
            const token = String(formData.get("token") || "").trim();
            const password = String(formData.get("password") || "");

            try {
              if (!serverMode) {
                if (purpose !== "activation") {
                  setIsError(true);
                  setMessage(
                    "Password recovery codes are simulated in Local Demo Mode. Select New account activation with an AA-ACTIVATE code or use the Demo Accounts panel on Sign In."
                  );
                  return;
                }
                const res = await activateInvitation(token, password, {
                  signIn: false,
                  requirePending: true,
                });
                if (!res.success || !res.user) {
                  throw new Error(
                    res.error || "Code invalid, expired or already used. Contact the academy for help."
                  );
                }
                if (
                  process.env.NODE_ENV !== "production" &&
                  process.env.NEXT_PUBLIC_AUTH_MODE !== "server" &&
                  res.user.linkedStudentId
                ) {
                  const { SAMPLE_STUDENTS } = await import("@/data/enrollmentFeeData");
                  const currentStudents = getDemoStorage<StudentProfile[]>(
                    DEMO_STORAGE_KEYS.STUDENTS,
                    SAMPLE_STUDENTS
                  );
                  const updatedStudents = currentStudents.map((s) =>
                    s.id === res.user?.linkedStudentId
                      ? {
                          ...s,
                          accountLinkStatus: "linked" as const,
                          linkedUserIdentifier: res.user?.identifier,
                        }
                      : s
                  );
                  setDemoStorage(DEMO_STORAGE_KEYS.STUDENTS, updatedStudents);
                  if (typeof window !== "undefined") {
                    window.dispatchEvent(
                      new CustomEvent("aroush-demo-storage-change", {
                        detail: { key: DEMO_STORAGE_KEYS.STUDENTS, value: updatedStudents },
                      })
                    );
                  }
                }
                form.reset();
                setActivatedRole(res.user.role);
                setMessage(
                  `Password set for ${res.user.identifier}. Sign in with your account identifier and custom password.`
                );
                return;
              }

              const response = await fetch("/api/auth/credential", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                credentials: "same-origin",
                body: JSON.stringify(Object.fromEntries(formData)),
              });
              if (!response.ok) {
                throw new Error("Code invalid, expired or already used. Contact the academy for help.");
              }
              form.reset();
              setMessage("Password set. Sign in with your account identifier.");
            } catch (error) {
              setIsError(true);
              setMessage(error instanceof Error ? error.message : "Could not set password.");
            } finally {
              setBusy(false);
            }
          }}
          style={{ display: "grid", gap: "var(--space-4)", marginTop: "var(--space-5)" }}
        >
          <label>
            Code type
            <br />
            <select
              name="purpose"
              required
              style={{
                width: "100%",
                padding: "var(--space-3)",
                border: "1px solid var(--color-input-border)",
                backgroundColor: "var(--color-surface)",
                color: "var(--color-primary)",
                borderRadius: "var(--radius-md)",
              }}
            >
              <option value="activation">New account activation</option>
              <option value="recovery">Password recovery</option>
            </select>
          </label>
          <label>
            One-time code
            <br />
            <input
              name="token"
              required
              autoComplete="off"
              placeholder={serverMode ? undefined : "e.g. AA-ACTIVATE-7842"}
              style={{
                width: "100%",
                padding: "var(--space-3)",
                border: "1px solid var(--color-input-border)",
                backgroundColor: "var(--color-surface)",
                color: "var(--color-primary)",
                borderRadius: "var(--radius-md)",
              }}
            />
          </label>
          <label>
            New password (at least {serverMode ? 12 : 6} characters)
            <br />
            <input
              name="password"
              type="password"
              required
              minLength={serverMode ? 12 : 6}
              autoComplete="new-password"
              style={{
                width: "100%",
                padding: "var(--space-3)",
                border: "1px solid var(--color-input-border)",
                backgroundColor: "var(--color-surface)",
                color: "var(--color-primary)",
                borderRadius: "var(--radius-md)",
              }}
            />
          </label>
          <Button type="submit" disabled={busy}>
            {busy ? "Activating..." : "Set password"}
          </Button>
        </form>
        {message && (
          <p
            role={isError ? "alert" : "status"}
            style={{
              marginTop: "var(--space-4)",
              color: isError ? "var(--color-danger)" : "var(--color-success)",
              fontWeight: 500,
            }}
          >
            {message}
          </p>
        )}
        <p style={{ marginTop: "var(--space-4)" }}>
          <Link href={activatedRole ? `/login?role=${activatedRole}` : "/login"}>
            Return to sign in
          </Link>
        </p>
      </Card>
    </div>
  );
}
