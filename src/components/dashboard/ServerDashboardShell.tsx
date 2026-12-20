"use client";

import React, { useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { CreditCard, Video } from "lucide-react";
import { useAuth } from "@/lib/auth/AuthContext";
import { ROLE_DISPLAY_NAMES } from "@/lib/auth/authTypes";
import type { UserRole } from "@/types";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { DashboardWorkspaceFrame, ROLE_NAV_ITEMS } from "./DashboardWorkspaceFrame";
import { ServerAccount } from "./ServerAccount";
import { ServerAcademic } from "./ServerAcademic";
import { ServerAssignments } from "./ServerAssignments";
import { ServerAttendance } from "./ServerAttendance";
import { ServerAuditLogs } from "./ServerAuditLogs";
import { ServerFees } from "./ServerFees";
import { ServerOverview } from "./ServerOverview";
import { ServerSetup } from "./ServerSetup";

const RegistrationsModule = dynamic(() =>
  import("./RegistrationsModule").then((module) => module.RegistrationsModule)
);

function PendingServerModuleCard({
  tab,
  kind,
  profile,
}: {
  tab: string;
  kind: "classroom" | "id-card" | "other";
  profile: { id: string; name: string; admissionNumber?: string } | null;
}) {
  const Icon = kind === "classroom" ? Video : CreditCard;
  const heading =
    kind === "classroom"
      ? "Online Classroom database tables are not provisioned yet."
      : kind === "id-card"
        ? "Digital Student ID database tables are not provisioned yet."
        : `${tab} is not available in server mode.`;

  const detail =
    kind === "classroom"
      ? "Live classroom scheduling, session links, and recordings require server tables not yet created in the schema. No simulated classes are displayed in production."
      : kind === "id-card"
        ? "Official digital identity cards and QR verification tokens require server tables not yet created in the schema. No simulated cards are displayed in production."
        : "This module requires additional server configuration before it can be enabled.";

  return (
    <Card padding="lg">
      <div style={{ textAlign: "center", padding: "36px 20px" }}>
        <Icon size={40} style={{ margin: "0 auto 12px", color: "var(--color-primary)" }} aria-hidden="true" />
        <h2 style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: "0 0 8px", color: "var(--color-primary)" }}>
          {heading}
        </h2>
        {kind === "id-card" && profile && (
          <p style={{ fontSize: "var(--text-sm)", color: "var(--color-primary)", margin: "0 0 8px" }}>
            Verified Student: <strong>{profile.name}</strong>
            {profile.admissionNumber ? ` (${profile.admissionNumber})` : ""}
          </p>
        )}
        <p role="status" style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", maxWidth: "500px", margin: "0 auto 16px", lineHeight: 1.5 }}>
          {detail}
        </p>
        <Badge variant="warning" size="sm">Status: Schema Pending</Badge>
      </div>
    </Card>
  );
}

export function ServerDashboardShell({ navigation = ROLE_NAV_ITEMS }: { navigation?: Record<UserRole, string[]> }) {
  const { serverAuth, refreshIdentity, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<string | null>(null);
  const [selectedChildId, setSelectedChildId] = useState("");

  let message = "";
  if (serverAuth.status === "loading") message = "Loading your workspace...";
  if (serverAuth.status === "unauthenticated") message = "Sign in to access your workspace.";
  if (serverAuth.status === "error") {
    message = "Your account could not be loaded or signed out. Your session may still be active. Please try again.";
  }
  if (serverAuth.status === "authenticated" && serverAuth.user.profileStatus === "missing") {
    message = "Your account setup is incomplete. Contact the academy.";
  }

  if (message || serverAuth.status !== "authenticated") {
    return (
      <div style={{ padding: "var(--space-6)", maxWidth: "760px", margin: "0 auto" }}>
        <Card padding="lg">
          <h1 style={{ fontSize: "var(--text-2xl)", marginBottom: "var(--space-4)" }}>Your workspace</h1>
          <p role={serverAuth.status === "error" ? "alert" : "status"}>{message}</p>
          <div style={{ marginTop: "var(--space-4)", display: "flex", gap: "var(--space-3)", flexWrap: "wrap" }}>
            {serverAuth.status === "error" && (
              <Button onClick={() => { void refreshIdentity(); }}>Try again</Button>
            )}
            {serverAuth.status === "unauthenticated" && <Button href="/login">Sign in</Button>}
            {serverAuth.status === "authenticated" && (
              <Button variant="secondary" onClick={() => { void logout(); }}>Sign out</Button>
            )}
          </div>
        </Card>
      </div>
    );
  }

  const { user } = serverAuth;
  const rawTabs = [
    ...navigation[user.role].filter(
      (item) => user.role !== "teacher" || !item.toLowerCase().includes("fee")
    ),
    ...(user.role === "teacher" || user.role === "student" || user.role === "parent"
      ? ["Student Remarks"]
      : []),
    "Account",
  ];
  const tabs = Array.from(new Set(rawTabs));
  const tab = activeTab && tabs.includes(activeTab) ? activeTab : tabs[0];
  const child = user.children.find((profile) => profile.id === selectedChildId) ?? user.children[0] ?? null;
  const profile = user.role === "parent" ? child : user.profile;
  const roleLabel = ROLE_DISPLAY_NAMES[user.role];

  const contextCard = (
    <div
      style={{
        marginTop: "var(--space-3)",
        padding: "var(--space-3)",
        backgroundColor: "var(--sidebar-surface)",
        borderRadius: "var(--radius-md)",
        border: "1px solid var(--sidebar-border)",
        overflowWrap: "anywhere",
      }}
    >
      <span
        style={{
          fontSize: "10px",
          fontWeight: 700,
          color: "var(--sidebar-text-muted)",
          textTransform: "uppercase",
          letterSpacing: "0.04em",
          display: "block",
        }}
      >
        {user.role === "parent"
          ? "Linked Ward Account"
          : user.role === "teacher"
            ? "Authenticated Faculty"
            : user.role === "student"
              ? "Authenticated Student Record"
              : "Authenticated Administrator"}
      </span>
      {user.role === "parent" ? (
        user.children.length > 1 ? (
          <div style={{ marginTop: "4px" }}>
            <label htmlFor="workspace-child" style={{ fontSize: "10px", color: "var(--sidebar-text-muted)", display: "block", marginBottom: "4px" }}>
              Select child
            </label>
            <select
              id="workspace-child"
              value={child?.id ?? ""}
              onChange={(event) => setSelectedChildId(event.target.value)}
              style={{
                width: "100%",
                fontSize: "var(--text-xs)",
                padding: "6px 8px",
                borderRadius: "var(--radius-sm)",
                border: "1px solid var(--color-border)",
                backgroundColor: "var(--color-surface)",
                color: "var(--color-primary)",
                fontWeight: 500,
              }}
            >
              {user.children.map((linkedChild) => (
                <option key={linkedChild.id} value={linkedChild.id}>
                  {linkedChild.name}
                </option>
              ))}
            </select>
            {child?.admissionNumber && (
              <span style={{ fontSize: "10px", color: "var(--sidebar-text-muted)", display: "block", marginTop: "4px" }}>
                Admission No: {child.admissionNumber}
              </span>
            )}
          </div>
        ) : (
          <>
            <strong style={{ fontSize: "var(--text-xs)", color: "var(--sidebar-text)", display: "block", marginTop: "2px" }}>
              {child?.name ?? "No linked student"}
            </strong>
            {child?.admissionNumber && (
              <span style={{ fontSize: "10px", color: "var(--sidebar-text-muted)", display: "block", marginTop: "2px" }}>
                ID: {child.admissionNumber}
              </span>
            )}
          </>
        )
      ) : (
        <>
          <strong style={{ fontSize: "var(--text-xs)", color: "var(--sidebar-text)", display: "block", marginTop: "2px" }}>
            {user.profile?.name ?? user.name}
          </strong>
          {user.profile?.admissionNumber ? (
            <span style={{ fontSize: "10px", color: "var(--sidebar-text-muted)", display: "block", marginTop: "2px" }}>
              ID: {user.profile.admissionNumber}
            </span>
          ) : (
            <span style={{ fontSize: "10px", color: "var(--sidebar-text-muted)", display: "block", marginTop: "2px" }}>
              {user.identifier}
            </span>
          )}
        </>
      )}
    </div>
  );

  const mobileContextBar = (
    <>
      <span style={{ fontSize: "11px", fontWeight: 600, color: "var(--color-neutral-dark)" }}>
        {roleLabel}: <strong style={{ color: "var(--color-primary)" }}>{user.profile?.name ?? user.name}</strong>
      </span>
      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
        {user.role === "parent" &&
          (user.children.length > 1 ? (
            <select
              aria-label="Select child"
              value={child?.id ?? ""}
              onChange={(event) => setSelectedChildId(event.target.value)}
              style={{
                fontSize: "var(--text-xs)",
                padding: "4px 8px",
                borderRadius: "var(--radius-sm)",
                border: "1px solid var(--color-border)",
                backgroundColor: "var(--color-surface)",
                color: "var(--color-primary)",
                fontWeight: 600,
              }}
            >
              {user.children.map((linkedChild) => (
                <option key={linkedChild.id} value={linkedChild.id}>
                  Ward: {linkedChild.name}
                </option>
              ))}
            </select>
          ) : child ? (
            <span style={{ fontSize: "11px", color: "var(--color-primary)", fontWeight: 600 }}>
              Ward: {child.name}
            </span>
          ) : null)}
        <button
          type="button"
          onClick={() => { void logout(); }}
          style={{
            fontSize: "11px",
            fontWeight: 600,
            color: "var(--color-danger)",
            background: "none",
            border: "none",
            padding: 0,
            cursor: "pointer",
          }}
        >
          Sign out
        </button>
      </div>
    </>
  );

  const sidebarFooter = (
    <>
      <button
        type="button"
        onClick={() => { void logout(); }}
        style={{
          fontSize: "var(--text-xs)",
          color: "var(--sidebar-danger)",
          display: "flex",
          alignItems: "center",
          gap: "4px",
          cursor: "pointer",
          textAlign: "left",
          padding: 0,
          background: "none",
          border: "none",
        }}
      >
        Sign out
      </button>
      <Link
        href="/"
        style={{
          fontSize: "var(--text-xs)",
          color: "var(--sidebar-text-muted)",
          display: "flex",
          alignItems: "center",
          gap: "4px",
        }}
      >
        ← Back to Public Website
      </Link>
    </>
  );

  const title =
    user.role === "academy-admin"
      ? `Academy Admin • ${tab}`
      : user.role === "teacher"
        ? `${user.profile?.name ?? user.name} • ${tab}`
        : tab;

  const subtitle =
    user.role === "parent" && child
      ? `Linked Ward: ${child.name}${child.admissionNumber ? ` • ${child.admissionNumber}` : ""}`
      : user.role === "student" && user.profile?.admissionNumber
        ? `Admission No: ${user.profile.admissionNumber}`
        : undefined;

  const moduleKind: "classroom" | "id-card" | "other" =
    tab === "Online Classrooms" || tab === "Online Classroom"
      ? "classroom"
      : tab === "Digital Student IDs" || tab === "Digital Student ID"
        ? "id-card"
        : "other";

  return (
    <DashboardWorkspaceFrame
      roleLabel={roleLabel}
      workspaceEyebrow="Active Workspace"
      authenticated={true}
      contextCard={contextCard}
      mobileContextBar={mobileContextBar}
      navItems={tabs}
      activeTab={tab}
      onSelectTab={setActiveTab}
      sidebarFooter={sidebarFooter}
      breadcrumb={`Portals / ${roleLabel} / ${tab}`}
      title={title}
      subtitle={subtitle}
      headerBadge={user.role === "teacher" ? "Teaching Workspace Mode" : "Subject-Wise Architecture Mode"}
    >
      {tab === "Account" ? (
        <ServerAccount admin={user.role === "academy-admin"} />
      ) : user.role === "academy-admin" && (tab === "Website Content" || tab === "Website CMS") ? (
        <Card padding="lg">
          <h2 style={{ fontSize: "var(--text-xl)", marginBottom: "var(--space-2)" }}>Website CMS</h2>
          <p style={{ marginBottom: "var(--space-4)" }}>
            Manage website sections, pages, classes, faculty, enquiries, media library, SEO, footer, and design settings.
          </p>
          <Button href="/cms">Open Website CMS</Button>
        </Card>
      ) : user.role === "academy-admin" && tab === "Overview & Fee Ledger" ? (
        <ServerFees role="academy-admin" onNavigateTab={setActiveTab} />
      ) : user.role === "academy-admin" && tab === "Audit Logs" ? (
        <ServerAuditLogs />
      ) : user.role === "student" && tab === "Fee Receipts & History" && profile ? (
        <ServerFees role="student" studentId={profile.id} />
      ) : user.role === "parent" && tab === "Fee Receipts & Ledger" && profile ? (
        <ServerFees key={profile.id} role="parent" studentId={profile.id} />
      ) : user.role === "academy-admin" && tab === "Students & Faculty Directory" ? (
        <ServerSetup view="directory" />
      ) : user.role === "academy-admin" && tab === "Academic Setup & Batches" ? (
        <ServerSetup view="setup" />
      ) : user.role === "teacher" && tab === "My Students" ? (
        <ServerAssignments role="teacher" />
      ) : user.role === "student" && tab === "Enrolled Subjects" ? (
        <ServerAssignments role="student" />
      ) : user.role === "parent" && tab === "Child's Subjects" && profile ? (
        <ServerAssignments key={profile.id} role="parent" studentId={profile.id} />
      ) : (user.role === "student" || user.role === "parent") && tab === "Attendance Record" && profile ? (
        <ServerAttendance key={profile.id} studentId={profile.id} />
      ) : (user.role === "teacher" && tab === "Attendance") || (user.role === "academy-admin" && tab === "Attendance Tracking") ? (
        <ServerAcademic role={user.role} view="attendance" />
      ) : user.role !== "developer" &&
        ((user.role === "academy-admin" && tab === "Timetable & Rooms") ||
          (user.role === "teacher" && tab === "Timetable & Batches") ||
          ((user.role === "student" || user.role === "parent") && tab === "Timetable & Schedule")) ? (
        <ServerAcademic
          key={profile?.id ?? user.id}
          role={user.role}
          studentId={user.role === "parent" ? profile?.id : undefined}
          view="timetable"
        />
      ) : user.role !== "developer" && tab === "Study Materials" ? (
        <ServerAcademic
          key={profile?.id ?? user.id}
          role={user.role}
          studentId={user.role === "parent" ? profile?.id : undefined}
          view="materials"
        />
      ) : user.role !== "developer" && (tab === "Notices & Circulars" || tab === "Notices") ? (
        <ServerAcademic
          key={profile?.id ?? user.id}
          role={user.role}
          studentId={user.role === "parent" ? profile?.id : undefined}
          view="notices"
        />
      ) : user.role !== "developer" &&
        (tab === "Test Series & Marks" ||
          tab === "Tests & Marks" ||
          (user.role === "academy-admin" && tab === "Examinations")) ? (
        <ServerAcademic
          key={profile?.id ?? user.id}
          role={user.role}
          studentId={user.role === "parent" ? profile?.id : undefined}
          view="results"
        />
      ) : user.role !== "developer" && (tab === "Student Remarks" || tab === "Student remarks") ? (
        <ServerAcademic
          key={profile?.id ?? user.id}
          role={user.role}
          studentId={user.role === "parent" ? profile?.id : undefined}
          view="remarks"
        />
      ) : user.role !== "developer" && user.role !== "academy-admin" && tab === "Overview" ? (
        <ServerOverview
          key={profile?.id ?? user.id}
          role={user.role}
          userName={user.name}
          profile={profile}
          onNavigateTab={setActiveTab}
        />
      ) : user.role === "academy-admin" && (tab === "Registrations" || tab === "Registration Approvals") ? (
        <RegistrationsModule />
      ) : (
        <PendingServerModuleCard tab={tab} kind={moduleKind} profile={profile} />
      )}
    </DashboardWorkspaceFrame>
  );
}
