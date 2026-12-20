"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { AlertCircle, CreditCard, Video } from "lucide-react";
import { useAuth } from "@/lib/auth/AuthContext";
import { ROLE_DISPLAY_NAMES } from "@/lib/auth/authTypes";
import { getStudentAccountStatusBadge } from "@/lib/auth/profileTypes";
import { WorkspaceProvider, useWorkspace, useWorkspaceCapabilities, type WorkspaceAssignmentStudentProfile } from "@/lib/workspace";
import type { ServerIdentity } from "@/lib/auth/profileTypes";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { DashboardWorkspaceFrame, ROLE_NAV_ITEMS } from "./DashboardWorkspaceFrame";
import { AccountModule } from "./AccountModule";
import { AssignmentsModule } from "./AssignmentsModule";
import { AuditLogsModule } from "./AuditLogsModule";
import { NoticesModule } from "./NoticesModule";
import { OverviewModule } from "./OverviewModule";
import { StudentRemarksModule } from "./StudentRemarksModule";
import { StudyMaterialsModule } from "./StudyMaterialsModule";

const AcademicSetupModule = dynamic(() =>
  import("./AcademicSetupModule").then((module) => module.AcademicSetupModule)
);
const AssessmentsModule = dynamic(() =>
  import("./AssessmentsModule").then((module) => module.AssessmentsModule)
);
const AttendanceModule = dynamic(() =>
  import("./AttendanceModule").then((module) => module.AttendanceModule)
);
const DirectoryModule = dynamic(() =>
  import("./DirectoryModule").then((module) => module.DirectoryModule)
);
const FeesModule = dynamic(() =>
  import("./FeesModule").then((module) => module.FeesModule)
);
const HomeworkAssignmentsModule = dynamic(() =>
  import("./HomeworkAssignmentsModule").then((module) => module.HomeworkAssignmentsModule)
);
const RegistrationApprovalsModule = dynamic(() =>
  import("./RegistrationApprovalsModule").then((module) => module.RegistrationApprovalsModule)
);
const TimetableModule = dynamic(() =>
  import("./TimetableModule").then((module) => module.TimetableModule)
);

function CapabilityPendingCard({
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

export function ServerWorkspaceContent() {
  const { serverAuth, refreshIdentity, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<string | null>(null);
  const [selectedChildId, setSelectedChildId] = useState<string>("");

  const tabs = useMemo(() => {
    if (serverAuth.status !== "authenticated") return [];
    const user = serverAuth.user;
    const base = [...(ROLE_NAV_ITEMS[user.role] ?? [])];
    if (user.role !== "developer" && !base.includes("Student Remarks")) base.push("Student Remarks");
    if (!base.includes("Account")) base.push("Account");
    return base;
  }, [serverAuth]);

  if (serverAuth.status === "loading") {
    return (
      <div style={{ maxWidth: 960, margin: "var(--space-8) auto", padding: "var(--space-4)" }}>
        <Card>
          <p role="status" style={{ margin: 0 }}>Loading your workspace...</p>
        </Card>
      </div>
    );
  }

  if (serverAuth.status === "unauthenticated") {
    return (
      <div style={{ maxWidth: 560, margin: "var(--space-8) auto", padding: "var(--space-4)" }}>
        <Card>
          <h1>Sign in required</h1>
          <p>Sign in with your account to view this workspace.</p>
          <Button href="/login">Go to Sign In</Button>
        </Card>
      </div>
    );
  }

  if (serverAuth.status === "error") {
    return (
      <div style={{ maxWidth: 560, margin: "var(--space-8) auto", padding: "var(--space-4)" }}>
        <Card>
          <h1>Workspace temporarily unavailable</h1>
          <p>Your account session could not be verified. Check your connection and try again.</p>
          <div style={{ display: "flex", gap: "var(--space-3)" }}>
            <Button onClick={() => { void refreshIdentity(); }}>Retry</Button>
            <Button variant="secondary" href="/login">Go to Sign In</Button>
          </div>
        </Card>
      </div>
    );
  }

  const { user } = serverAuth;
  if (!user.role) {
    return (
      <div style={{ maxWidth: 560, margin: "var(--space-8) auto", padding: "var(--space-4)" }}>
        <Card>
          <h1>Role configuration required</h1>
          <p>Your account does not have an assigned role yet. Contact the Academy Administrator.</p>
        </Card>
      </div>
    );
  }

  const tab = activeTab && tabs.includes(activeTab) ? activeTab : tabs[0] ?? "Overview";
  const child = user.children.find((item) => item.id === selectedChildId) ?? user.children[0] ?? null;
  const profile =
    user.role === "parent"
      ? child
        ? {
            id: child.id,
            name: child.name,
            admissionNumber: child.admissionNumber,
            status: child.status,
          }
        : null
      : user.profile
        ? {
            id: user.profile.id,
            name: user.profile.name,
            admissionNumber: user.profile.admissionNumber,
            status: user.profile.status,
          }
        : null;

  const roleLabel = ROLE_DISPLAY_NAMES[user.role];

  const contextCard = (
    <div
      style={{
        marginTop: "var(--space-3)",
        padding: "var(--space-3)",
        backgroundColor: "var(--sidebar-surface)",
        borderRadius: "var(--radius-md)",
        border: "1px solid var(--sidebar-border)",
      }}
    >
      <span style={{ fontSize: "10px", fontWeight: 700, color: "var(--sidebar-text-muted)", textTransform: "uppercase" }}>
        Signed in account
      </span>
      <strong style={{ fontSize: "var(--text-xs)", color: "var(--sidebar-text)", display: "block", marginTop: "2px" }}>
        {user.name}
      </strong>
      <span style={{ fontSize: "10px", color: "var(--sidebar-text-muted)", display: "block", marginTop: "2px" }}>
        {user.identifier}
      </span>

      {user.role === "parent" && user.children.length > 0 && (
        <label style={{ display: "grid", gap: "4px", marginTop: "var(--space-2)", fontSize: "10px", color: "var(--sidebar-text-muted)" }}>
          Active child
          <select
            aria-label="Select ward"
            value={child?.id ?? ""}
            onChange={(event) => setSelectedChildId(event.target.value)}
            style={{
              width: "100%",
              fontSize: "var(--text-xs)",
              padding: "4px 6px",
              borderRadius: "var(--radius-sm)",
              border: "1px solid var(--color-border)",
              backgroundColor: "var(--color-surface)",
              color: "var(--color-primary)",
            }}
          >
            {user.children.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} ({item.admissionNumber})
              </option>
            ))}
          </select>
        </label>
      )}

      {user.role === "student" && user.profile && (
        <span style={{ fontSize: "10px", color: "var(--sidebar-text-muted)", display: "block", marginTop: "4px" }}>
          {user.profile.admissionNumber ?? user.profile.name}
        </span>
      )}

      {((user.role === "student" && !user.profile) || (user.role === "parent" && user.children.length === 0)) && (
        <span style={{ fontSize: "10px", color: "var(--sidebar-text-muted)", display: "block", marginTop: "4px" }}>
          Waiting for admission linking
        </span>
      )}

      {user.role === "teacher" && !user.profile && (
        <span style={{ fontSize: "10px", color: "var(--sidebar-text-muted)", display: "block", marginTop: "4px" }}>
          Waiting for teacher profile setup
        </span>
      )}
    </div>
  );

  const mobileContextBar = (
    <>
      <span style={{ fontSize: "11px", fontWeight: 600, color: "var(--color-neutral-dark)" }}>
        {roleLabel}: {user.name}
      </span>
      {user.role === "parent" && user.children.length > 1 && (
        <select
          aria-label="Select linked child"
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
          {user.children.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name} ({item.admissionNumber})
            </option>
          ))}
        </select>
      )}
    </>
  );

  const sidebarFooter = (
    <>
      <button
        type="button"
        onClick={() => {
          void logout();
        }}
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
        Back to Public Website
      </Link>
    </>
  );

  return (
    <WorkspaceProvider>
      <ServerWorkspaceInner
        user={user}
        tabs={tabs}
        tab={tab}
        setActiveTab={setActiveTab}
        selectedChildId={selectedChildId}
        setSelectedChildId={setSelectedChildId}
        child={child}
        profile={profile}
        roleLabel={roleLabel}
        contextCard={contextCard}
        mobileContextBar={mobileContextBar}
        sidebarFooter={sidebarFooter}
      />
    </WorkspaceProvider>
  );
}

function UnlinkedAccountCard({ role }: { role: "student" | "parent" }) {
  const isParent = role === "parent";
  return (
    <Card padding="lg" style={{ borderLeft: "4px solid var(--color-warning)" }}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: "var(--space-3)" }}>
        <AlertCircle size={24} style={{ color: "var(--color-warning)", flexShrink: 0, marginTop: "2px" }} aria-hidden="true" />
        <div>
          <h2 style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: "0 0 6px", color: "var(--color-primary)" }}>
            {isParent ? "Unresolved Guardian-to-Ward Association" : "Unlinked Student Portal Account"}
          </h2>
          <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: "0 0 12px", lineHeight: 1.5 }}>
            {isParent
              ? "Your parent account is authenticated, but no student profile is linked to this login yet. Contact the Academy Office so an administrator can link your ward's record."
              : "Your student login is authenticated, but it has not been linked to an active academy admission record yet. Contact the Academy Office to complete profile linking."}
          </p>
          <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap", alignItems: "center" }}>
            <Badge variant="warning" size="sm">Profile Link Required</Badge>
            <Button href="/contact" variant="secondary" size="sm">
              Contact Academy Office
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
}

interface ServerWorkspaceInnerProps {
  user: ServerIdentity;
  tabs: string[];
  tab: string;
  setActiveTab: (tab: string) => void;
  selectedChildId: string;
  setSelectedChildId: (id: string) => void;
  child: ServerIdentity["children"][number] | null;
  profile: {
    id: string;
    name: string;
    admissionNumber?: string;
    status?: string;
  } | null;
  roleLabel: string;
  contextCard: React.ReactNode;
  mobileContextBar: React.ReactNode;
  sidebarFooter: React.ReactNode;
}

function ServerWorkspaceInner({
  user,
  tabs,
  tab,
  setActiveTab,
  setSelectedChildId,
  child,
  profile,
  roleLabel,
  contextCard,
  mobileContextBar,
  sidebarFooter,
}: ServerWorkspaceInnerProps) {
  const workspace = useWorkspace();
  const caps = useWorkspaceCapabilities();
  const [pendingRegistrations, setPendingRegistrations] = useState<number>(0);
  const [teacherMeta, setTeacherMeta] = useState<string | undefined>(undefined);
  const [learnerProfile, setLearnerProfile] = useState<WorkspaceAssignmentStudentProfile | null>(null);

  const visibleTabs = useMemo(() => {
    if (user.role === "developer") return tabs;
    if (!caps.supportsStudentRemarks) return tabs.filter((item) => item !== "Student Remarks");
    if (tabs.includes("Student Remarks")) return tabs;
    const next = [...tabs];
    const accountIndex = next.indexOf("Account");
    if (accountIndex >= 0) next.splice(accountIndex, 0, "Student Remarks");
    else next.push("Student Remarks");
    return next;
  }, [caps.supportsStudentRemarks, tabs, user.role]);

  const effectiveTab = visibleTabs.includes(tab) ? tab : visibleTabs[0] ?? "Overview";

  React.useEffect(() => {
    if (user.role !== "academy-admin") return;
    let active = true;
    const controller = new AbortController();

    const loadPending = () => {
      void workspace
        .listRegistrations(controller.signal)
        .then((res) => {
          if (!active || controller.signal.aborted || !res.ok) return;
          const count = res.data.registrations.filter((row) => row.status === "pending").length;
          setPendingRegistrations(count);
        })
        .catch(() => {});
    };

    loadPending();
    window.addEventListener("aroush-registration-updated", loadPending);
    return () => {
      active = false;
      controller.abort();
      window.removeEventListener("aroush-registration-updated", loadPending);
    };
  }, [user.role, workspace]);

  React.useEffect(() => {
    if (user.role !== "teacher") return;
    let active = true;
    const controller = new AbortController();
    void workspace
      .readAssignments({ signal: controller.signal })
      .then((res) => {
        if (!active || controller.signal.aborted || !res.ok) return;
        const subjects = Array.from(new Set(res.data.batches.map((b) => b.subjectName).filter(Boolean)));
        const batchNames = res.data.batches.map((b) => b.name).filter(Boolean);
        const parts: string[] = [];
        if (subjects.length > 0) parts.push(`Subjects: ${subjects.join(", ")}`);
        if (batchNames.length > 0) parts.push(`Batches: ${batchNames.join(", ")}`);
        setTeacherMeta(parts.length > 0 ? parts.join(" • ") : undefined);
      })
      .catch(() => {});
    return () => {
      active = false;
      controller.abort();
    };
  }, [user.role, workspace]);

  React.useEffect(() => {
    if (user.role !== "student" && user.role !== "parent") {
      queueMicrotask(() => setLearnerProfile(null));
      return;
    }
    if (!profile?.id) {
      queueMicrotask(() => setLearnerProfile(null));
      return;
    }
    let active = true;
    const controller = new AbortController();
    void workspace
      .readAssignments({
        studentId: user.role === "parent" ? profile.id : undefined,
        signal: controller.signal,
      })
      .then((res) => {
        if (!active || controller.signal.aborted || !res.ok) return;
        setLearnerProfile(res.data.studentProfile ?? null);
      })
      .catch(() => {});
    return () => {
      active = false;
      controller.abort();
    };
  }, [user.role, profile?.id, workspace]);

  const title =
    user.role === "academy-admin"
      ? `Academy Admin • ${effectiveTab}`
      : user.role === "teacher"
        ? `${user.profile?.name ?? user.name} • ${effectiveTab}`
        : effectiveTab;

  const subtitle =
    user.role === "parent" && child
      ? `Linked Ward: ${child.name}${child.admissionNumber ? ` • ${child.admissionNumber}` : ""}`
      : user.role === "student" && user.profile?.admissionNumber
        ? `Admission No: ${user.profile.admissionNumber}`
        : user.role === "teacher"
          ? teacherMeta
          : undefined;

  const moduleKind: "classroom" | "id-card" | "other" =
    effectiveTab === "Online Classrooms" || effectiveTab === "Online Classroom"
      ? "classroom"
      : effectiveTab === "Digital Student IDs" || effectiveTab === "Digital Student ID"
        ? "id-card"
        : "other";

  const isUnlinkedLearner = (user.role === "student" || user.role === "parent") && !profile;
  const allowWhileUnlinked =
    effectiveTab === "Overview" ||
    effectiveTab === "Notices & Circulars" ||
    effectiveTab === "Notices" ||
    effectiveTab === "Account";

  const enrichedProfile = profile
    ? {
        ...profile,
        className: learnerProfile?.className,
        boardName: learnerProfile?.boardName,
        joiningDate: learnerProfile?.joiningDate,
        guardianName: learnerProfile?.guardianName,
        guardianPhone: learnerProfile?.guardianPhone,
      }
    : null;

  const statusBadge = enrichedProfile
    ? getStudentAccountStatusBadge(enrichedProfile.status, user.role === "parent" ? "ward" : "student")
    : null;

  return (
    <DashboardWorkspaceFrame
      roleLabel={roleLabel}
      workspaceEyebrow="Active Workspace"
      authenticated={true}
      contextCard={contextCard}
      mobileContextBar={mobileContextBar}
      navItems={visibleTabs}
      activeTab={effectiveTab}
      onSelectTab={setActiveTab}
      navBadge={(item) =>
        user.role === "academy-admin" &&
        (item === "Registration Approvals" || item === "Registrations") &&
        pendingRegistrations > 0
          ? pendingRegistrations
          : undefined
      }
      sidebarFooter={sidebarFooter}
      breadcrumb={`Portals / ${roleLabel} / ${effectiveTab}`}
      title={title}
      subtitle={subtitle}
      headerBadge={user.role === "teacher" ? "Teaching Workspace Mode" : "Subject-Wise Architecture Mode"}
    >
      {(user.role === "student" || user.role === "parent") &&
        enrichedProfile &&
        effectiveTab !== "Overview" &&
        effectiveTab !== "Account" && (
          user.role === "parent" ? (
            <Card padding="md" style={{ marginBottom: "var(--space-4)", borderLeft: "4px solid var(--color-accent)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-3)" }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                    <Badge variant="accent" size="sm">Guardian Account</Badge>
                    {statusBadge && (
                      <Badge variant={statusBadge.variant} size="sm">{statusBadge.label}</Badge>
                    )}
                    <span style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
                      Verified Parent-to-Student Association
                    </span>
                  </div>
                  <h2 style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: "4px 0 2px" }}>
                    {user.name} &bull; Guardian of {enrichedProfile.name}
                  </h2>
                  <div style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
                    Linked Student ID:{" "}
                    <strong style={{ color: "var(--color-primary)" }}>
                      {enrichedProfile.admissionNumber || enrichedProfile.id}
                    </strong>
                    {enrichedProfile.className ? ` • ${enrichedProfile.className}` : ""}
                    {enrichedProfile.boardName ? ` (${enrichedProfile.boardName})` : ""}
                    {enrichedProfile.guardianPhone ? ` • Contact: ${enrichedProfile.guardianPhone}` : ""}
                  </div>
                </div>
                <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                  <Button type="button" variant="secondary" size="sm" onClick={() => setActiveTab("Attendance Record")}>
                    Attendance
                  </Button>
                  <Button type="button" variant="secondary" size="sm" onClick={() => setActiveTab("Timetable & Schedule")}>
                    Timetable
                  </Button>
                  <Button type="button" variant="secondary" size="sm" onClick={() => setActiveTab("Fee Receipts & Ledger")}>
                    Fee Receipts &amp; Ledger
                  </Button>
                </div>
              </div>
            </Card>
          ) : (
            <Card padding="md" style={{ marginBottom: "var(--space-4)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-3)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
                  <div
                    style={{
                      width: "48px",
                      height: "48px",
                      borderRadius: "var(--radius-full)",
                      backgroundColor: "var(--color-surface-muted)",
                      color: "var(--color-primary)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontWeight: 700,
                      fontSize: "18px",
                      flexShrink: 0,
                    }}
                  >
                    {enrichedProfile.name
                      .split(" ")
                      .map((n) => n[0])
                      .join("")
                      .slice(0, 2)}
                  </div>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                      <h2 style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: 0 }}>{enrichedProfile.name}</h2>
                      {statusBadge && (
                        <Badge variant={statusBadge.variant} size="sm">{statusBadge.label}</Badge>
                      )}
                    </div>
                    <div style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", marginTop: "2px" }}>
                      ID:{" "}
                      <strong style={{ color: "var(--color-primary)" }}>
                        {enrichedProfile.admissionNumber || enrichedProfile.id}
                      </strong>
                      {enrichedProfile.className ? ` • ${enrichedProfile.className}` : ""}
                      {enrichedProfile.boardName ? ` (${enrichedProfile.boardName})` : ""}
                      {enrichedProfile.joiningDate ? ` • Enrolled since ${enrichedProfile.joiningDate}` : ""}
                    </div>
                  </div>
                </div>
                <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap" }}>
                  <Button type="button" variant="primary" size="sm" onClick={() => setActiveTab("Tests & Marks")}>
                    Tests &amp; Marks
                  </Button>
                  <Button type="button" variant="secondary" size="sm" onClick={() => setActiveTab("Fee Receipts & History")}>
                    Fees &amp; Receipts
                  </Button>
                  <Button type="button" variant="secondary" size="sm" disabled>
                    ID Pending (Schema)
                  </Button>
                </div>
              </div>
            </Card>
          )
        )}

      {isUnlinkedLearner && !allowWhileUnlinked ? (
        <UnlinkedAccountCard role={user.role as "student" | "parent"} />
      ) : effectiveTab === "Account" ? (
        <AccountModule role={user.role} onNavigateTab={setActiveTab} />
      ) : user.role === "academy-admin" && effectiveTab === "Audit Logs" ? (
        <AuditLogsModule role={user.role} />
      ) : user.role !== "developer" && (effectiveTab === "Notices & Circulars" || effectiveTab === "Notices") ? (
        <NoticesModule
          key={profile?.id ?? user.id}
          role={user.role}
          studentId={user.role === "parent" ? profile?.id : undefined}
          currentTeacherName={user.profile?.name ?? user.name}
        />
      ) : user.role === "academy-admin" && effectiveTab === "Overview & Fee Ledger" ? (
        <>
          <OverviewModule
            role="academy-admin"
            userName={user.name}
            userIdentifier={user.identifier}
            profile={profile}
            onNavigateTab={setActiveTab}
          />
          <FeesModule role="academy-admin" />
        </>
      ) : user.role !== "developer" && user.role !== "academy-admin" && effectiveTab === "Overview" ? (
        <OverviewModule
          key={profile?.id ?? user.id}
          role={user.role}
          userName={user.name}
          userIdentifier={user.identifier}
          profile={profile}
          onNavigateTab={setActiveTab}
        />
      ) : user.role === "academy-admin" && (effectiveTab === "Website Content" || effectiveTab === "Website CMS") ? (
        <Card padding="lg">
          <h2 style={{ fontSize: "var(--text-xl)", marginBottom: "var(--space-2)" }}>Website CMS</h2>
          <p style={{ marginBottom: "var(--space-4)" }}>
            Manage website sections, pages, classes, faculty, enquiries, media library, SEO, footer, and design settings.
          </p>
          <Button href="/cms">Open Website CMS</Button>
        </Card>
      ) : user.role === "student" && effectiveTab === "Fee Receipts & History" && profile ? (
        <FeesModule role="student" studentId={profile.id} />
      ) : user.role === "parent" && effectiveTab === "Fee Receipts & Ledger" && profile ? (
        <FeesModule key={profile.id} role="parent" studentId={profile.id} />
      ) : user.role === "academy-admin" && effectiveTab === "Students & Faculty Directory" ? (
        <DirectoryModule onNavigateTab={setActiveTab} />
      ) : user.role === "academy-admin" && effectiveTab === "Academic Setup & Batches" ? (
        <AcademicSetupModule onNavigateTab={setActiveTab} />
      ) : user.role === "teacher" && effectiveTab === "My Students" ? (
        <AssignmentsModule role="teacher" onNavigateTab={setActiveTab} />
      ) : user.role === "student" && effectiveTab === "Enrolled Subjects" ? (
        <AssignmentsModule role="student" studentId={profile?.id} studentName={profile?.name} onNavigateTab={setActiveTab} />
      ) : user.role === "parent" && effectiveTab === "Child's Subjects" ? (
        <AssignmentsModule key={profile?.id ?? "unlinked"} role="parent" studentId={profile?.id} studentName={profile?.name} onNavigateTab={setActiveTab} />
      ) : (user.role === "student" || user.role === "parent") && effectiveTab === "Attendance Record" && profile ? (
        <AttendanceModule key={profile.id} role={user.role} currentStudentId={profile.id} />
      ) : (user.role === "teacher" && effectiveTab === "Attendance") ||
        (user.role === "academy-admin" && effectiveTab === "Attendance Tracking") ? (
        <AttendanceModule
          role={user.role}
          currentTeacherId={user.role === "teacher" ? user.profile?.id : undefined}
        />
      ) : user.role !== "developer" &&
        ((user.role === "academy-admin" && effectiveTab === "Timetable & Rooms") ||
          (user.role === "teacher" && effectiveTab === "Timetable & Batches") ||
          ((user.role === "student" || user.role === "parent") && effectiveTab === "Timetable & Schedule")) ? (
        <TimetableModule
          key={profile?.id ?? user.id}
          role={user.role}
          currentTeacherId={user.role === "teacher" ? user.profile?.id : undefined}
          currentStudentId={user.role === "student" || user.role === "parent" ? profile?.id : undefined}
        />
      ) : user.role !== "developer" && effectiveTab === "Study Materials" ? (
        <StudyMaterialsModule
          key={`server-mat-${profile?.id ?? user.profile?.id ?? user.id}`}
          role={user.role}
          currentTeacherId={user.role === "teacher" ? user.profile?.id : undefined}
          currentStudentId={user.role === "parent" || user.role === "student" ? profile?.id : undefined}
        />
      ) : user.role !== "developer" && effectiveTab === "Homework & Assignments" ? (
        <HomeworkAssignmentsModule
          key={`server-hw-${profile?.id ?? user.profile?.id ?? user.id}`}
          role={user.role}
          currentTeacherId={user.role === "teacher" ? user.profile?.id : undefined}
          currentStudentId={user.role === "parent" || user.role === "student" ? profile?.id : undefined}
          linkedChildren={
            user.role === "parent"
              ? user.children.map((item) => ({
                  id: item.id,
                  name: item.name,
                  label: item.admissionNumber || undefined,
                }))
              : undefined
          }
          onSelectStudentId={user.role === "parent" ? setSelectedChildId : undefined}
        />
      ) : user.role !== "developer" &&
        (effectiveTab === "Test Series & Marks" ||
          effectiveTab === "Tests & Marks" ||
          (user.role === "academy-admin" && effectiveTab === "Examinations")) ? (
        <AssessmentsModule
          key={`server-assess-${profile?.id ?? user.profile?.id ?? user.id}`}
          role={user.role}
          currentTeacherId={user.role === "teacher" ? user.profile?.id : undefined}
          currentTeacherName={user.role === "teacher" ? (user.profile?.name ?? user.name) : undefined}
          currentStudentId={user.role === "parent" || user.role === "student" ? (profile?.id ?? "") : ""}
          currentStudentName={user.role === "parent" || user.role === "student" ? profile?.name : undefined}
          allowedStudentIds={user.role === "parent" ? user.children.map((item) => item.id) : undefined}
        />
      ) : user.role !== "developer" && (effectiveTab === "Student Remarks" || effectiveTab === "Student remarks") ? (
        <StudentRemarksModule
          key={`server-remarks-${profile?.id ?? user.profile?.id ?? user.id}`}
          role={user.role}
          studentId={user.role === "parent" || user.role === "student" ? profile?.id : undefined}
        />
      ) : user.role === "academy-admin" && (effectiveTab === "Registrations" || effectiveTab === "Registration Approvals") ? (
        <RegistrationApprovalsModule role={user.role} />
      ) : (
        <CapabilityPendingCard tab={effectiveTab} kind={moduleKind} profile={profile} />
      )}
    </DashboardWorkspaceFrame>
  );
}
