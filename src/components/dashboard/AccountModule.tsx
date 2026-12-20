"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, Check, KeyRound, Lock, RefreshCw, ShieldCheck, UserPlus, Users } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useAuth } from "@/lib/auth/AuthContext";
import { ROLE_DISPLAY_NAMES } from "@/lib/auth/authTypes";
import { useWorkspace, useWorkspaceCapabilities } from "@/lib/workspace";
import type { WorkspaceAccountSummary } from "@/lib/workspace";
import type { UserRole } from "@/types";

export interface AccountModuleProps {
  role: UserRole;
  onNavigateTab?: (tab: string) => void;
}

export function AccountModule({ role, onNavigateTab }: AccountModuleProps) {
  const { user, isAuthenticated, serverAuth, invitations, logout } = useAuth();
  const workspace = useWorkspace();
  const caps = useWorkspaceCapabilities();
  const isServerMode = caps.supportsAccountSecurityTab && caps.persistsToDatabase;
  const isAdmin = role === "academy-admin";

  const [accounts, setAccounts] = useState<WorkspaceAccountSummary[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(false);
  const [accountsError, setAccountsError] = useState<string | null>(null);
  const [accountsRevision, setAccountsRevision] = useState(0);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordChanged, setPasswordChanged] = useState(false);

  const [teacherName, setTeacherName] = useState("");
  const [teacherEmail, setTeacherEmail] = useState("");
  const [teacherPhone, setTeacherPhone] = useState("");

  const [handoffPurpose, setHandoffPurpose] = useState<"recovery" | "activation">("recovery");
  const [handoffUserId, setHandoffUserId] = useState("");
  const [adminPassword, setAdminPassword] = useState("");

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [issuedCode, setIssuedCode] = useState<string | null>(null);
  const [provisionedUserId, setProvisionedUserId] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdmin) return;
    if (isServerMode && serverAuth.status !== "authenticated") return;
    if (!isServerMode && !isAuthenticated) return;

    const controller = new AbortController();
    let active = true;

    void Promise.resolve().then(async () => {
      if (!active) return;
      setAccountsLoading(true);
      setAccountsError(null);
      try {
        const res = await workspace.listAccounts(controller.signal);
        if (!active || controller.signal.aborted) return;
        if (!res.ok) {
          setAccounts([]);
          setAccountsError(
            res.reason === "forbidden"
              ? "Account directory is restricted to Academy Administrators."
              : res.error || "Could not load account directory."
          );
          return;
        }
        setAccounts(res.data);
      } catch {
        if (active && !controller.signal.aborted) {
          setAccountsError("Could not load account directory.");
        }
      } finally {
        if (active && !controller.signal.aborted) {
          setAccountsLoading(false);
        }
      }
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [workspace, isAdmin, isServerMode, serverAuth.status, isAuthenticated, accountsRevision]);

  const roleLabel = ROLE_DISPLAY_NAMES[role] ?? role;

  const activeIdentity = isServerMode
    ? serverAuth.status === "authenticated"
      ? {
          name: serverAuth.user.name,
          identifier: serverAuth.user.identifier,
          profileName: serverAuth.user.profile?.name ?? null,
          admissionNumber: serverAuth.user.profile?.admissionNumber ?? null,
          wardsCount: serverAuth.user.children.length,
        }
      : null
    : user
      ? {
          name: user.name,
          identifier: user.identifier,
          profileName: user.name,
          admissionNumber: user.linkedStudentId ?? user.linkedTeacherId ?? null,
          wardsCount: user.linkedStudentIds?.length ?? (user.linkedStudentId ? 1 : 0),
        }
      : null;

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyAction) return;
    setBusyAction("password");
    setStatusMessage(null);
    setStatusError(null);
    setIssuedCode(null);
    setProvisionedUserId(null);
    setPasswordChanged(false);

    const res = await workspace.changePassword({
      currentPassword,
      newPassword,
    });
    setBusyAction(null);

    if (!res.ok) {
      setStatusError(res.error || "Request could not be completed. Check details or try again later.");
      return;
    }

    setCurrentPassword("");
    setNewPassword("");
    setPasswordChanged(true);
    setStatusMessage("Password changed. Existing sessions were revoked. Sign in again.");
  };

  const handleProvisionTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || busyAction) return;
    setBusyAction("teacher");
    setStatusMessage(null);
    setStatusError(null);
    setIssuedCode(null);
    setProvisionedUserId(null);
    setPasswordChanged(false);

    const res = await workspace.provisionTeacher({
      name: teacherName,
      email: teacherEmail,
      phone: teacherPhone || undefined,
    });
    setBusyAction(null);

    if (!res.ok) {
      setStatusError(
        res.reason === "forbidden"
          ? "Only Academy Administrators can provision teacher accounts."
          : res.error || "Could not provision teacher account."
      );
      return;
    }

    setTeacherName("");
    setTeacherEmail("");
    setTeacherPhone("");
    setProvisionedUserId(res.data.userId ?? null);
    setIssuedCode(res.data.activationToken ?? null);
    setStatusMessage(
      "Teacher account created. Code shown once - verify the recipient's identity manually before handing it over."
    );
    setAccountsRevision((r) => r + 1);
  };

  const handleIssueHandoff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || busyAction) return;
    setBusyAction("handoff");
    setStatusMessage(null);
    setStatusError(null);
    setIssuedCode(null);
    setProvisionedUserId(null);
    setPasswordChanged(false);

    const res = await workspace.issueCredentialHandoff({
      userId: handoffUserId,
      purpose: handoffPurpose,
      adminPassword,
    });
    setBusyAction(null);

    if (!res.ok) {
      setStatusError(
        res.reason === "forbidden"
          ? "Only Academy Administrators can issue credential handoff codes."
          : res.error || "Request could not be completed. Check password or selected account."
      );
      return;
    }

    setAdminPassword("");
    setHandoffUserId("");
    setIssuedCode(res.data.token);
    setStatusMessage(
      "Code shown once. Verify the recipient's identity manually before handing it over. It is not sent automatically."
    );
  };

  const relevantDemoInvitations = isAdmin
    ? invitations
    : user
      ? invitations.filter(
          (inv) =>
            inv.recipientIdentifier.toLowerCase() === user.identifier.toLowerCase() ||
            (user.linkedStudentId && inv.studentId === user.linkedStudentId)
        )
      : [];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)", minWidth: 0 }}>
      <Card padding="md">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "var(--space-3)",
          }}
        >
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", marginBottom: "4px", flexWrap: "wrap" }}>
              <ShieldCheck size={18} style={{ color: "var(--color-primary)" }} aria-hidden="true" />
              <h2 style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: 0 }}>
                Account &amp; Security Profile
              </h2>
              <Badge variant={isServerMode ? "success" : "accent"} size="sm">
                {isServerMode ? "Server Authenticated" : isAuthenticated ? "Demo Session" : "Guest Preview"}
              </Badge>
            </div>
            <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: 0 }}>
              {activeIdentity
                ? `${activeIdentity.name} - ${roleLabel} (${activeIdentity.identifier})`
                : `Unauthenticated Guest Preview (${roleLabel})`}
            </p>
            {activeIdentity?.admissionNumber && (
              <p style={{ fontSize: "11px", color: "var(--color-neutral-dark)", margin: "4px 0 0" }}>
                Linked Record ID: <strong>{activeIdentity.admissionNumber}</strong>
              </p>
            )}
            {role === "parent" && activeIdentity && (
              <p style={{ fontSize: "11px", color: "var(--color-neutral-dark)", margin: "4px 0 0" }}>
                Linked Student Wards: <strong>{activeIdentity.wardsCount}</strong>
              </p>
            )}
          </div>

          {!isServerMode && (
            <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap" }}>
              <Button href="/activate" variant="secondary" size="sm">
                Open /activate
              </Button>
              {!isAuthenticated && (
                <Button href={`/login?role=${role}`} variant="primary" size="sm">
                  Sign In Demo Account
                </Button>
              )}
            </div>
          )}
        </div>
      </Card>

      {statusError && (
        <div
          role="alert"
          style={{
            backgroundColor: "var(--color-danger-bg)",
            border: "1px solid var(--color-danger-border)",
            borderRadius: "var(--radius-md)",
            padding: "var(--space-3) var(--space-4)",
            color: "var(--color-danger)",
            fontSize: "var(--text-xs)",
            display: "flex",
            alignItems: "center",
            gap: "8px",
          }}
        >
          <AlertCircle size={16} aria-hidden="true" />
          <span>{statusError}</span>
        </div>
      )}

      {statusMessage && (
        <Card padding="md" style={{ minWidth: 0 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
            <div role="status" style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "var(--text-sm)", color: "var(--color-primary)", fontWeight: 600 }}>
              <Check size={16} style={{ color: "var(--color-success)" }} aria-hidden="true" />
              <span>{statusMessage}</span>
            </div>
            {provisionedUserId && (
              <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
                Created User ID: <code>{provisionedUserId}</code>
              </p>
            )}
            {issuedCode && (
              <p style={{ margin: 0, fontSize: "var(--text-xs)", overflowWrap: "anywhere", color: "var(--color-primary)" }}>
                One-time code: <strong>{issuedCode}</strong>. Enter at{" "}
                <Link href="/activate" style={{ textDecoration: "underline", fontWeight: 600 }}>
                  Set up password
                </Link>
                . This code will not be shown again.
              </p>
            )}
            {passwordChanged && (
              <div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    void logout();
                  }}
                >
                  Sign in again
                </Button>
              </div>
            )}
          </div>
        </Card>
      )}

      {isServerMode ? (
        <>
          <Card padding="md">
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "var(--space-3)" }}>
              <KeyRound size={18} style={{ color: "var(--color-primary)" }} aria-hidden="true" />
              <h3 style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: 0 }}>Change password</h3>
            </div>
            <form onSubmit={(e) => { void handlePasswordChange(e); }} style={{ display: "grid", gap: "var(--space-3)" }}>
              <div className="server-form-grid">
                <label className="server-label">
                  Current password
                  <input
                    className="server-field"
                    required
                    type="password"
                    name="currentPassword"
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                  />
                </label>
                <label className="server-label">
                  New password (at least 12 characters)
                  <input
                    className="server-field"
                    required
                    minLength={12}
                    type="password"
                    name="newPassword"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                </label>
              </div>
              <div>
                <Button type="submit" disabled={busyAction !== null}>
                  {busyAction === "password" ? "Updating password..." : "Change password"}
                </Button>
              </div>
            </form>
          </Card>

          {isAdmin && (
            <>
              <Card padding="md">
                <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
                  <UserPlus size={18} style={{ color: "var(--color-primary)" }} aria-hidden="true" />
                  <h3 style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: 0 }}>Provision a teacher account</h3>
                </div>
                <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", marginBottom: "var(--space-3)" }}>
                  Creates an inactive database account and teacher profile. Assign subject qualifications under Academic Setup &amp; Batches after the account holder activates their password.
                </p>
                <form onSubmit={(e) => { void handleProvisionTeacher(e); }} style={{ display: "grid", gap: "var(--space-3)" }}>
                  <div className="server-form-grid">
                    <label className="server-label">
                      Teacher name
                      <input
                        className="server-field"
                        required
                        value={teacherName}
                        onChange={(e) => setTeacherName(e.target.value)}
                      />
                    </label>
                    <label className="server-label">
                      Email
                      <input
                        className="server-field"
                        required
                        type="email"
                        value={teacherEmail}
                        onChange={(e) => setTeacherEmail(e.target.value)}
                      />
                    </label>
                    <label className="server-label">
                      Phone (optional)
                      <input
                        className="server-field"
                        type="tel"
                        value={teacherPhone}
                        onChange={(e) => setTeacherPhone(e.target.value)}
                      />
                    </label>
                  </div>
                  <div>
                    <Button type="submit" disabled={busyAction !== null}>
                      {busyAction === "teacher" ? "Creating teacher..." : "Create teacher"}
                    </Button>
                  </div>
                </form>
              </Card>

              <Card padding="md">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-2)", marginBottom: "4px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <Users size={18} style={{ color: "var(--color-primary)" }} aria-hidden="true" />
                    <h3 style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: 0 }}>Credential handoff</h3>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setAccountsRevision((r) => r + 1)}
                    disabled={accountsLoading}
                    style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
                  >
                    <RefreshCw size={13} aria-hidden="true" /> Refresh Accounts
                  </Button>
                </div>
                <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", marginBottom: "var(--space-3)" }}>
                  First verify the account holder&apos;s identity offline. Re-enter your admin password to issue a single-use code. Recovery lasts 30 minutes; activation lasts 24 hours. No message is sent automatically.
                </p>

                {accountsLoading ? (
                  <p role="status" style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
                    Loading registered user accounts...
                  </p>
                ) : accountsError ? (
                  <div role="alert" style={{ fontSize: "var(--text-xs)", color: "var(--color-danger)", marginBottom: "var(--space-3)" }}>
                    {accountsError}
                  </div>
                ) : null}

                <form onSubmit={(e) => { void handleIssueHandoff(e); }} style={{ display: "grid", gap: "var(--space-3)" }}>
                  <div className="server-form-grid">
                    <label className="server-label">
                      Code type
                      <select
                        name="purpose"
                        className="server-field"
                        value={handoffPurpose}
                        onChange={(e) => setHandoffPurpose(e.target.value as "recovery" | "activation")}
                      >
                        <option value="recovery">Password recovery</option>
                        <option value="activation">Reissue activation</option>
                      </select>
                    </label>
                    <label className="server-label">
                      Account
                      <select
                        name="userId"
                        required
                        className="server-field"
                        value={handoffUserId}
                        onChange={(e) => setHandoffUserId(e.target.value)}
                      >
                        <option value="">
                          {accounts.length === 0 ? "No accounts available" : "Select account"}
                        </option>
                        {accounts.map((account) => (
                          <option value={account.id} key={account.id}>
                            {account.name} - {account.role} - {account.status} - {account.identifier}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="server-label">
                      Admin password
                      <input
                        className="server-field"
                        required
                        type="password"
                        name="adminPassword"
                        autoComplete="current-password"
                        value={adminPassword}
                        onChange={(e) => setAdminPassword(e.target.value)}
                      />
                    </label>
                  </div>
                  <div>
                    <Button type="submit" disabled={busyAction !== null || accounts.length === 0}>
                      {busyAction === "handoff" ? "Issuing code..." : "Issue one-time code"}
                    </Button>
                  </div>
                </form>
              </Card>
            </>
          )}
        </>
      ) : (
        <>
          <Card padding="md" style={{ minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
              <Lock size={16} style={{ color: "var(--color-primary)" }} aria-hidden="true" />
              <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>
                Demo Account Activation &amp; Credential Boundaries
              </h3>
            </div>
            <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: "0 0 var(--space-3)", lineHeight: 1.5, overflowWrap: "anywhere" }}>
              You are running in Local Demo Mode. Database password rotation, teacher provisioning, and cryptographic recovery tokens are active only in database-backed Server Mode. In Local Demo Mode, invitation activation codes (such as <code>AA-ACTIVATE-7842</code>) are simulated locally on{" "}
              <Link href="/activate" style={{ textDecoration: "underline", fontWeight: 600 }}>
                /activate
              </Link>
              .
            </p>
            {isAdmin && onNavigateTab && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => onNavigateTab("Registration Approvals")}
              >
                Manage Registration Approvals &amp; Invitations
              </Button>
            )}
          </Card>

          <Card padding="md" style={{ minWidth: 0 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-2)", marginBottom: "var(--space-3)" }}>
              <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>
                {isAdmin ? "Demo Accounts & Invitation Queue" : "Your Demo Activation Status"}
              </h3>
              {isAdmin && (
                <Badge variant="neutral" size="sm">
                  {accounts.length} Demo Accounts
                </Badge>
              )}
            </div>

            {relevantDemoInvitations.length > 0 ? (
              <div tabIndex={0} role="region" aria-label="Demo invitation codes table" className="server-table-wrap" style={{ marginBottom: isAdmin ? "var(--space-4)" : 0 }}>
                <table className="server-table">
                  <thead>
                    <tr>
                      <th scope="col">Invitation Code</th>
                      <th scope="col">Recipient</th>
                      <th scope="col">Role</th>
                      <th scope="col">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {relevantDemoInvitations.map((inv) => (
                      <tr key={inv.id}>
                        <td><code>{inv.invitationCode}</code></td>
                        <td>
                          <strong>{inv.studentName}</strong>
                          <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>{inv.recipientIdentifier}</div>
                        </td>
                        <td style={{ textTransform: "capitalize" }}>{inv.targetRole}</td>
                        <td>
                          <Badge variant={inv.activationStatus === "activated" ? "success" : "warning"} size="sm">
                            {inv.activationStatus}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: "0 0 var(--space-3)" }}>
                No pending demo activation invitations match this view.
              </p>
            )}

            {isAdmin && !accountsLoading && accounts.length > 0 && (
              <div tabIndex={0} role="region" aria-label="Demo accounts table" className="server-table-wrap">
                <table className="server-table">
                  <thead>
                    <tr>
                      <th scope="col">Name</th>
                      <th scope="col">Identifier</th>
                      <th scope="col">Role</th>
                      <th scope="col">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {accounts.map((acc) => (
                      <tr key={acc.id}>
                        <td><strong>{acc.name}</strong></td>
                        <td>{acc.identifier}</td>
                        <td style={{ textTransform: "capitalize" }}>{acc.role}</td>
                        <td>
                          <Badge variant={acc.status === "activated" || acc.status === "active" ? "success" : "neutral"} size="sm">
                            {acc.status}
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
    </div>
  );
}
