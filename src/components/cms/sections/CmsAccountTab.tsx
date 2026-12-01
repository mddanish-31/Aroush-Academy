"use client";

import React, { useEffect, useMemo, useState } from "react";
import { LogOut, Search } from "lucide-react";
import { useAuth } from "@/lib/auth/AuthContext";
import { readDemoCmsAudit } from "@/lib/cms/demoClient";
import { CmsCard, CmsField, cmsInputStyle } from "../CmsPrimitives";

interface AuditRow {
  id: string;
  performedByName: string;
  actorRole: string;
  action: string;
  actionType: string;
  category: string;
  target: string;
  details: string;
  timestamp: string;
}

export function CmsAccountTab({ isServerMode }: { isServerMode: boolean }) {
  const { user, logout, refreshIdentity } = useAuth();
  const [name, setName] = useState(user?.name ?? "Academy Admin");
  const [email, setEmail] = useState(user?.email ?? user?.identifier ?? "");
  const [profileMsg, setProfileMsg] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwMsg, setPwMsg] = useState("");
  const [savingPw, setSavingPw] = useState(false);

  const [serverLogs, setServerLogs] = useState<AuditRow[]>([]);
  const [logCategory, setLogCategory] = useState("all");
  const [logSearch, setLogSearch] = useState("");
  const [showAllLogs, setShowAllLogs] = useState(false);

  useEffect(() => {
    if (!isServerMode) return;
    let active = true;
    fetch("/api/admin/account", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (active && data?.ok && data.profile) {
          setName(data.profile.name ?? "");
          setEmail(data.profile.email ?? data.profile.identifier ?? "");
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isServerMode]);

  const isAdmin = user?.role === "academy-admin";

  useEffect(() => {
    if (!isServerMode || !isAdmin) return;
    let active = true;
    const qs = new URLSearchParams();
    if (logCategory !== "all") qs.set("category", logCategory);
    if (logSearch.trim()) qs.set("search", logSearch.trim());
    fetch(`/api/admin/audit-logs?${qs.toString()}`, { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (active && data?.ok && Array.isArray(data.logs)) setServerLogs(data.logs);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isServerMode, isAdmin, logCategory, logSearch]);

  const logs = useMemo(() => {
    if (isServerMode) return serverLogs;
    const all = readDemoCmsAudit();
    const q = logSearch.trim().toLowerCase();
    return all.filter((row) => {
      if (logCategory !== "all" && row.category !== logCategory) return false;
      if (!q) return true;
      return row.action.toLowerCase().includes(q) || row.details.toLowerCase().includes(q) || row.target.toLowerCase().includes(q);
    });
  }, [isServerMode, serverLogs, logCategory, logSearch]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setProfileMsg("");
    if (!isServerMode) {
      setProfileMsg("Demo mode preview: server profile updates require server authentication mode.");
      return;
    }
    setSavingProfile(true);
    try {
      const res = await fetch("/api/admin/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setProfileMsg(data?.error || "Could not update profile.");
      } else {
        setProfileMsg("Admin profile updated.");
        await refreshIdentity();
      }
    } catch {
      setProfileMsg("Profile update failed.");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handlePasswordChange(e: React.FormEvent) {
    e.preventDefault();
    setPwMsg("");
    if (newPassword !== confirmPassword) {
      setPwMsg("New password and confirmation do not match.");
      return;
    }
    if (newPassword.length < 12) {
      setPwMsg("New password must be at least 12 characters.");
      return;
    }
    if (!isServerMode) {
      setPwMsg("Password changes apply when connected to the production server database.");
      return;
    }
    setSavingPw(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setPwMsg("Current password was incorrect or password could not be changed.");
      } else {
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        setPwMsg("Password updated and existing sessions signed out. Please sign in again.");
      }
    } catch {
      setPwMsg("Password update unavailable.");
    } finally {
      setSavingPw(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "var(--space-6)" }}>
        <CmsCard title="Admin Profile" subtitle="Manage administrator display identity and contact email.">
          <form onSubmit={saveProfile} style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            <CmsField label="Display Name">
              <input required minLength={2} value={name} onChange={(e) => setName(e.target.value)} style={cmsInputStyle} />
            </CmsField>
            <CmsField label="Email Address">
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} style={cmsInputStyle} />
            </CmsField>
            <CmsField label="Assigned Role">
              <input disabled value={user?.role ?? "academy-admin"} style={{ ...cmsInputStyle, opacity: 0.65 }} />
            </CmsField>
            <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
              <button type="submit" className="btn-primary" disabled={savingProfile}>
                {savingProfile ? "Saving..." : "Save Profile"}
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => { void logout(); }}
                style={{ color: "var(--color-danger)", borderColor: "var(--color-danger-border)" }}
              >
                <LogOut size={15} />
                <span>Secure Logout</span>
              </button>
            </div>
            {profileMsg && <p role="status" style={{ margin: 0, fontSize: "13px", fontWeight: 600 }}>{profileMsg}</p>}
          </form>
        </CmsCard>

        <CmsCard title="Change Password" subtitle="Minimum 12 characters required. Changing your password revokes older sessions.">
          <form onSubmit={handlePasswordChange} style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            <CmsField label="Current Password">
              <input
                type="password"
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                style={cmsInputStyle}
              />
            </CmsField>
            <CmsField label="New Password">
              <input
                type="password"
                required
                minLength={12}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                style={cmsInputStyle}
              />
            </CmsField>
            <CmsField label="Confirm New Password">
              <input
                type="password"
                required
                minLength={12}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                style={cmsInputStyle}
              />
            </CmsField>
            <button type="submit" className="btn-primary" disabled={savingPw} style={{ alignSelf: "flex-start" }}>
              {savingPw ? "Updating..." : "Update Password"}
            </button>
            {pwMsg && <p role="status" style={{ margin: 0, fontSize: "13px", fontWeight: 600 }}>{pwMsg}</p>}
          </form>
        </CmsCard>
      </div>

      {(!isServerMode || isAdmin) && (
        <CmsCard title="CMS & Admin Activity Log" subtitle="Recent website publishes, edits, media uploads, and enquiry updates.">
        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginBottom: "var(--space-4)" }}>
          <div style={{ position: "relative", flex: 1, minWidth: "200px" }}>
            <Search size={15} style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "var(--color-text-secondary)" }} />
            <input
              aria-label="Search activity log"
              placeholder="Search actions, details, or targets..."
              value={logSearch}
              onChange={(e) => setLogSearch(e.target.value)}
              style={{ ...cmsInputStyle, paddingLeft: "32px" }}
            />
          </div>
          <select aria-label="Filter category" value={logCategory} onChange={(e) => setLogCategory(e.target.value)} style={{ ...cmsInputStyle, width: "160px" }}>
            <option value="all">All Categories</option>
            <option value="cms">Website CMS</option>
            <option value="admissions">Enquiries</option>
            <option value="auth">Account Security</option>
            <option value="academic">Academic</option>
          </select>
        </div>

        {logs.length === 0 ? (
          <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-text-secondary)" }}>
            No matching activity records found.
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {(showAllLogs ? logs : logs.slice(0, 20)).map((log) => (
              <div
                key={log.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  gap: "12px",
                  padding: "10px 12px",
                  borderRadius: "var(--radius-md)",
                  border: "1px solid var(--color-border-subtle)",
                  backgroundColor: "var(--brand-limestone-light)",
                  flexWrap: "wrap",
                  fontSize: "13px",
                }}
              >
                <div>
                  <strong>{log.action}</strong> &bull; <span>{log.details}</span>
                  <div style={{ fontSize: "11px", color: "var(--color-text-secondary)", marginTop: "2px" }}>
                    {log.performedByName} ({log.actorRole}) &bull; {log.category} &bull; {log.target}
                  </div>
                </div>
                <span style={{ fontSize: "11px", color: "var(--color-text-secondary)", whiteSpace: "nowrap" }}>
                  {new Date(log.timestamp).toLocaleString()}
                </span>
              </div>
            ))}
            {logs.length > 20 && (
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: "6px" }}>
                <span style={{ fontSize: "12px", color: "var(--color-text-secondary)" }}>
                  Showing {showAllLogs ? logs.length : Math.min(20, logs.length)} of {logs.length} log entries
                </span>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setShowAllLogs((prev) => !prev)}
                  style={{ fontSize: "12px", padding: "5px 12px" }}
                >
                  {showAllLogs ? "Show fewer" : `Show all (${logs.length})`}
                </button>
              </div>
            )}
          </div>
        )}
        </CmsCard>
      )}
    </div>
  );
}
