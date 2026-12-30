"use client";

import React, { Suspense } from "react";
import { WorkspaceSectionTransition } from "../common/WorkspaceSectionTransition";
import { Badge } from "../ui/Badge";
import type { UserRole } from "@/types";

export const ROLE_NAV_ITEMS: Record<UserRole, string[]> = {
  developer: [],
  "academy-admin": [
    "Overview & Fee Ledger",
    "Registration Approvals",
    "Students & Faculty Directory",
    "Academic Setup & Batches",
    "Attendance Tracking",
    "Timetable & Rooms",
    "Online Classrooms",
    "Examinations",
    "Study Materials",
    "Homework & Assignments",
    "Notices & Circulars",
    "Digital Student IDs",
    "Audit Logs",
    "Website CMS",
  ],
  teacher: [
    "Overview",
    "Online Classroom",
    "My Students",
    "Attendance",
    "Timetable & Batches",
    "Test Series & Marks",
    "Study Materials",
    "Homework & Assignments",
    "Notices",
  ],
  student: [
    "Overview",
    "Online Classroom",
    "Enrolled Subjects",
    "Timetable & Schedule",
    "Attendance Record",
    "Tests & Marks",
    "Study Materials",
    "Homework & Assignments",
    "Notices & Circulars",
    "Fee Receipts & History",
    "Digital Student ID",
  ],
  parent: [
    "Overview",
    "Online Classroom",
    "Child's Subjects",
    "Timetable & Schedule",
    "Attendance Record",
    "Tests & Marks",
    "Study Materials",
    "Homework & Assignments",
    "Notices & Circulars",
    "Fee Receipts & Ledger",
    "Digital Student ID",
  ],
};

export interface DashboardWorkspaceFrameProps {
  roleLabel: string;
  workspaceEyebrow: string;
  authenticated: boolean;
  contextCard?: React.ReactNode;
  mobileContextBar?: React.ReactNode;
  navItems: string[];
  activeTab: string;
  onSelectTab: (tab: string) => void;
  navBadge?: (item: string) => number | undefined;
  sidebarFooter: React.ReactNode;
  banner?: React.ReactNode;
  breadcrumb: string;
  title: string;
  subtitle?: string;
  headerBadge: string;
  kpis?: React.ReactNode;
  children: React.ReactNode;
}

export function DashboardWorkspaceFrame({
  roleLabel,
  workspaceEyebrow,
  authenticated,
  contextCard,
  mobileContextBar,
  navItems,
  activeTab,
  onSelectTab,
  navBadge,
  sidebarFooter,
  banner,
  breadcrumb,
  title,
  subtitle,
  headerBadge,
  kpis,
  children,
}: DashboardWorkspaceFrameProps) {
  return (
    <div className="dashboard-workspace">
      {mobileContextBar && (
        <div className="mobile-context-bar">
          {mobileContextBar}
        </div>
      )}

      <nav className="mobile-dashboard-nav" aria-label="Mobile dashboard module navigation">
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "var(--space-2)",
            marginBottom: "6px",
          }}
        >
          <span
            style={{
              fontSize: "11px",
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.05em",
              color: "var(--color-neutral-dark)",
            }}
          >
            Module: <strong style={{ color: "var(--color-primary)" }}>{activeTab}</strong>
          </span>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <label
              htmlFor="mobile-module-select"
              style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}
            >
              Jump to module:
            </label>
            <select
              id="mobile-module-select"
              value={activeTab}
              onChange={(e) => onSelectTab(e.target.value)}
              aria-label="Jump to module"
              style={{
                fontSize: "var(--text-xs)",
                padding: "3px 8px",
                borderRadius: "var(--radius-sm)",
                border: "1px solid var(--color-border)",
                backgroundColor: "var(--color-surface-muted)",
                color: "var(--color-primary)",
                fontWeight: 600,
                cursor: "pointer",
                maxWidth: "180px",
              }}
            >
              {navItems.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Dashboard modules tabs"
          className="mobile-nav-scroll-strip"
        >
          {navItems.map((item) => {
            const isActive = activeTab === item;
            const count = navBadge?.(item);
            return (
              <button
                key={item}
                role="tab"
                type="button"
                aria-selected={isActive}
                onClick={() => onSelectTab(item)}
                style={{
                  fontSize: "12px",
                  fontWeight: isActive ? 600 : 500,
                  padding: "5px 12px",
                  borderRadius: "var(--radius-md)",
                  backgroundColor: isActive ? "var(--brand-brick)" : "var(--color-surface)",
                  color: isActive ? "var(--brand-white)" : "var(--color-primary)",
                  border: "1px solid",
                  borderColor: isActive ? "var(--brand-brick)" : "var(--color-border)",
                  whiteSpace: "nowrap",
                  flexShrink: 0,
                  cursor: "pointer",
                  transition: "all var(--transition-fast)",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                }}
              >
                <span>{item}</span>
                {typeof count === "number" && count > 0 && (
                  <span
                    style={{
                      backgroundColor: isActive ? "var(--brand-white)" : "var(--brand-brick)",
                      color: isActive ? "var(--brand-brick-dark)" : "var(--brand-white)",
                      fontSize: "10px",
                      fontWeight: 700,
                      padding: "1px 6px",
                      borderRadius: "var(--radius-sm)",
                    }}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      <div className="dashboard-body">
        <aside className="dashboard-sidebar" aria-label="Dashboard navigation">
          <div>
            <span
              style={{
                fontSize: "11px",
                textTransform: "uppercase",
                letterSpacing: "0.08em",
                color: "var(--sidebar-text-muted)",
                fontWeight: 600,
              }}
            >
              {workspaceEyebrow}
            </span>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                marginTop: "4px",
              }}
            >
              <div
                style={{
                  width: "10px",
                  height: "10px",
                  borderRadius: "var(--radius-full)",
                  backgroundColor: authenticated ? "var(--brand-brick)" : "var(--brand-limestone)",
                  flexShrink: 0,
                }}
              />
              <span
                style={{
                  fontSize: "var(--text-sm)",
                  fontWeight: 700,
                  color: "var(--sidebar-text)",
                }}
              >
                {roleLabel}
              </span>
            </div>
            {contextCard}
          </div>

          <nav className="dashboard-sidebar-nav" aria-label="Workspace modules">
            {navItems.map((item) => {
              const isActive = activeTab === item;
              const count = navBadge?.(item);
              return (
                <button
                  key={item}
                  type="button"
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => onSelectTab(item)}
                  className={isActive ? "dashboard-nav-btn is-active" : "dashboard-nav-btn"}
                >
                  <span>{item}</span>
                  {typeof count === "number" && count > 0 && (
                    <span
                      style={{
                        backgroundColor: "var(--brand-brick)",
                        color: "var(--brand-white)",
                        fontSize: "10px",
                        fontWeight: 700,
                        padding: "1px 6px",
                        borderRadius: "var(--radius-sm)",
                        flexShrink: 0,
                      }}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="dashboard-sidebar-footer">{sidebarFooter}</div>
        </aside>

        <div className="dashboard-content-area">
          <div className="dashboard-content-inner">
            {banner}
            <div className="dashboard-page-header">
              <div style={{ minWidth: 0, overflowWrap: "anywhere" }}>
                <span style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
                  {breadcrumb}
                </span>
                <h1 style={{ fontSize: "var(--text-2xl)", marginTop: "2px" }}>{title}</h1>
                {subtitle && (
                  <span
                    style={{
                      fontSize: "var(--text-xs)",
                      color: "var(--color-text-secondary)",
                      fontWeight: 500,
                    }}
                  >
                    {subtitle}
                  </span>
                )}
              </div>
              <Badge variant="neutral" size="md">
                {headerBadge}
              </Badge>
            </div>
            <WorkspaceSectionTransition transitionKey={activeTab}>
              {kpis}
              <Suspense
                fallback={
                  <div
                    role="status"
                    style={{
                      padding: "var(--space-6)",
                      color: "var(--color-neutral-dark)",
                      fontSize: "var(--text-sm)",
                    }}
                  >
                    Loading module...
                  </div>
                }
              >
                {children}
              </Suspense>
            </WorkspaceSectionTransition>
          </div>
        </div>
      </div>
    </div>
  );
}
