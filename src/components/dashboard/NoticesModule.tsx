"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, Check, FileText, RefreshCw, X } from "lucide-react";
import { WorkspaceSectionTransition } from "../common/WorkspaceSectionTransition";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useAcademicKindPagination, useWorkspace, useWorkspaceCapabilities } from "@/lib/workspace";
import type { WorkspaceFailureReason, WorkspacePostItem } from "@/lib/workspace";
import type { NoticeItem, UserRole } from "@/types";

interface NoticesModuleProps {
  role: UserRole;
  studentId?: string;
  currentTeacherName?: string;
}

type AudienceChoice = "all" | "teachers" | "students" | "parents";

function formatNoticeDate(value: string, serverMode: boolean): string {
  if (!value) return "-";
  try {
    if (!serverMode && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const parts = value.split("-").map(Number);
      const date = new Date(parts[0], parts[1] - 1, parts[2]);
      return date.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    }
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return value;
    if (serverMode) {
      return `${parsed.toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })} IST`;
    }
    return parsed.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return value;
  }
}

function formatAudienceLabel(audience: string): string {
  if (!audience || audience === "all") {
    return "All Roles (Admin, Faculty, Students, Parents)";
  }
  return audience
    .split(",")
    .map((part) => {
      switch (part.trim().toLowerCase()) {
        case "academy-admin":
          return "Admin";
        case "teacher":
        case "teachers":
          return "Faculty";
        case "student":
        case "students":
          return "Students";
        case "parent":
        case "parents":
          return "Parents";
        default:
          return part.trim();
      }
    })
    .filter(Boolean)
    .join(", ");
}

function isNoticeVisibleForDemoRole(post: WorkspacePostItem, role: UserRole): boolean {
  if (role === "academy-admin") return true;
  if (!post.audience || post.audience === "all") return true;
  const targets = post.audience
    .split(",")
    .map((token) => token.trim().toLowerCase())
    .filter(Boolean);
  return (
    targets.includes(role) ||
    (role === "teacher" && targets.includes("teachers")) ||
    (role === "student" && targets.includes("students")) ||
    (role === "parent" && targets.includes("parents"))
  );
}

export function NoticesModule({ role, studentId }: NoticesModuleProps) {
  const workspace = useWorkspace();
  const caps = useWorkspaceCapabilities();
  const isServerMode = caps.persistsToDatabase;

  const [revision, setRevision] = useState(0);

  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [isPublishModalOpen, setIsPublishModalOpen] = useState(false);
  const [titleInput, setTitleInput] = useState("");
  const [categoryInput, setCategoryInput] = useState<NoticeItem["category"]>("Academic");
  const [priorityInput, setPriorityInput] = useState<"normal" | "urgent">("normal");
  const [audienceInput, setAudienceInput] = useState<AudienceChoice>("all");
  const [scopeMode, setScopeMode] = useState<"global" | "batch">("global");
  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [contentInput, setContentInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [actionSuccessNotice, setActionSuccessNotice] = useState<string | null>(null);

  const formatNoticeError = useCallback(
    (res: { reason: WorkspaceFailureReason; error: string }) =>
      res.reason === "incomplete_setup"
        ? "No student record is linked to your account yet."
        : res.reason === "forbidden"
          ? "You do not have permission to view notices for this record."
          : res.reason === "unauthorized"
            ? "Sign in again to view published notices."
            : res.error || "Notices could not be loaded.",
    []
  );

  const {
    posts: notices,
    batches,
    loading,
    loadError,
    loadingMore,
    loadMoreError,
    hasMore: noticesHasMore,
    loadMore,
  } = useAcademicKindPagination({
    workspace,
    kind: "notice",
    studentId: role === "parent" ? studentId : undefined,
    revision,
    defaultError: "Notices could not be loaded. Please try again.",
    defaultLoadMoreError: "Unable to load additional notices. Previously loaded notices remain visible.",
    formatError: formatNoticeError,
  });

  const effectiveBatchId = useMemo(
    () => (selectedBatchId && batches.some((b) => b.id === selectedBatchId) ? selectedBatchId : (batches[0]?.id ?? "")),
    [selectedBatchId, batches]
  );

  useEffect(() => {
    if (!isPublishModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsPublishModalOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isPublishModalOpen]);

  useEffect(() => {
    if (isServerMode || typeof window === "undefined") return;
    const handleStorageChange = (event: Event) => {
      const detail = (event as CustomEvent<{ key?: string }>).detail;
      if (!detail?.key || detail.key === "aroush_demo_notices_v1" || detail.key === "aroush_notices") {
        setRevision((r) => r + 1);
      }
    };
    window.addEventListener("aroush-demo-storage-change", handleStorageChange);
    return () => window.removeEventListener("aroush-demo-storage-change", handleStorageChange);
  }, [isServerMode]);

  const roleScopedNotices = useMemo(() => {
    if (isServerMode) return notices;
    return notices.filter((post) => isNoticeVisibleForDemoRole(post, role));
  }, [notices, role, isServerMode]);

  const visibleNotices = useMemo(() => {
    if (isServerMode || selectedCategory === "all") return roleScopedNotices;
    return roleScopedNotices.filter((post) => post.resourceType === selectedCategory);
  }, [roleScopedNotices, selectedCategory, isServerMode]);

  const urgentCount = useMemo(() => {
    if (isServerMode) return 0;
    return roleScopedNotices.filter((post) => post.priority === "urgent").length;
  }, [roleScopedNotices, isServerMode]);

  const canPublish = role === "academy-admin" || role === "teacher";
  const teacherHasNoBatches = isServerMode && role === "teacher" && batches.length === 0;

  const openModal = () => {
    setSubmitError(null);
    if (role === "teacher" && !selectedBatchId && batches[0]) {
      setSelectedBatchId(batches[0].id);
    }
    setIsPublishModalOpen(true);
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleInput.trim() || !contentInput.trim() || submitting) return;
    if (teacherHasNoBatches) {
      setSubmitError("You need at least one assigned batch before publishing a notice.");
      return;
    }

    setSubmitting(true);
    setSubmitError(null);

    const targetBatchId = isServerMode
      ? role === "teacher"
        ? effectiveBatchId || undefined
        : scopeMode === "batch"
          ? effectiveBatchId || undefined
          : undefined
      : undefined;

    const result = await workspace.publishNotice({
      title: titleInput.trim(),
      body: contentInput.trim(),
      audience: role === "academy-admin" ? audienceInput : "all",
      batchId: targetBatchId,
      ...(isServerMode
        ? {}
        : {
            category: categoryInput,
            priority: priorityInput,
          }),
    });

    setSubmitting(false);

    if (!result.ok) {
      setSubmitError(
        result.reason === "forbidden"
          ? "Your account does not have permission to publish notices to this target."
          : result.error || "Unable to publish notice. Check inputs and try again."
      );
      return;
    }

    const publishedTitle = titleInput.trim();
    setIsPublishModalOpen(false);
    setTitleInput("");
    setContentInput("");
    setActionSuccessNotice(`Notice "${publishedTitle}" published successfully.`);
    setRevision((r) => r + 1);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      <Card padding="md">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "var(--space-4)",
          }}
        >
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", marginBottom: "4px", flexWrap: "wrap" }}>
              <h2 style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: 0 }}>
                Notices &amp; Circulars
              </h2>
              {!loading && !loadError && (
                <Badge variant="accent" size="sm">
                  {roleScopedNotices.length} {noticesHasMore ? "Loaded" : "Total"}
                </Badge>
              )}
              {urgentCount > 0 && (
                <Badge variant="danger" size="sm">
                  {urgentCount} Urgent
                </Badge>
              )}
            </div>
            <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: 0 }}>
              Official administrative advisories, examination bulletins, holiday schedules, and batch notices.
            </p>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", flexWrap: "wrap" }}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setRevision((r) => r + 1)}
              disabled={loading}
              style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
            >
              <RefreshCw size={14} aria-hidden="true" />
              <span>Refresh</span>
            </Button>
            {canPublish && (
              <Button
                type="button"
                variant="accent"
                size="sm"
                onClick={openModal}
                style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
              >
                <span>+</span>
                <span>Publish Notice</span>
              </Button>
            )}
          </div>
        </div>
      </Card>

      {actionSuccessNotice && (
        <div
          style={{
            backgroundColor: "var(--color-success-bg)",
            border: "1px solid var(--color-success-border)",
            borderRadius: "var(--radius-md)",
            padding: "10px 14px",
            fontSize: "var(--text-xs)",
            color: "var(--color-primary)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "8px",
          }}
          role="status"
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
            <span style={{ color: "var(--color-success)", fontWeight: 700 }}>
              <Check size={14} aria-hidden="true" />
            </span>
            <span>{actionSuccessNotice}</span>
          </span>
          <button
            type="button"
            onClick={() => setActionSuccessNotice(null)}
            aria-label="Dismiss notification"
            style={{ background: "transparent", border: "none", cursor: "pointer", color: "var(--color-neutral-dark)", padding: "2px" }}
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}

      {!isServerMode && (
        <div
          style={{
            display: "flex",
            gap: "4px",
            padding: "4px",
            backgroundColor: "var(--color-surface-muted)",
            borderRadius: "var(--radius-md)",
            border: "1px solid var(--color-border)",
            flexWrap: "wrap",
            width: "fit-content",
            maxWidth: "100%",
          }}
          role="tablist"
          aria-label="Filter notices by category"
        >
          {(["all", "Examination", "Academic", "Holiday", "Administration"] as const).map((cat) => {
            const count =
              cat === "all"
                ? roleScopedNotices.length
                : roleScopedNotices.filter((post) => post.resourceType === cat).length;
            const isActive = selectedCategory === cat;

            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setSelectedCategory(cat)}
                style={{
                  padding: "6px 14px",
                  borderRadius: "var(--radius-sm)",
                  fontSize: "var(--text-xs)",
                  fontWeight: isActive ? 600 : 500,
                  backgroundColor: isActive ? "var(--color-surface)" : "transparent",
                  color: isActive ? "var(--color-primary)" : "var(--color-neutral-dark)",
                  border: "none",
                  boxShadow: isActive ? "var(--shadow-sm)" : "none",
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  transition: "all var(--transition-fast)",
                }}
              >
                <span>{cat === "all" ? "All Notices" : cat}</span>
                <span
                  style={{
                    fontSize: "10px",
                    padding: "1px 6px",
                    borderRadius: "var(--radius-sm)",
                    backgroundColor: isActive ? "var(--color-surface-muted)" : "var(--brand-limestone-soft)",
                    color: isActive ? "var(--color-primary)" : "var(--color-neutral-dark)",
                    fontWeight: 600,
                  }}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <WorkspaceSectionTransition transitionKey={selectedCategory}>
      {loading ? (
        <Card padding="lg">
          <p role="status" style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-neutral-dark)" }}>
            Loading notices and circulars...
          </p>
        </Card>
      ) : loadError ? (
        <Card padding="lg">
          <div role="alert" style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)", alignItems: "flex-start" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", color: "var(--color-danger)", fontWeight: 600, fontSize: "var(--text-sm)" }}>
              <AlertCircle size={16} aria-hidden="true" />
              <span>{loadError}</span>
            </div>
            <Button type="button" variant="secondary" size="sm" onClick={() => setRevision((r) => r + 1)}>
              Retry
            </Button>
          </div>
        </Card>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
          {visibleNotices.length === 0 ? (
            <div
              style={{
                padding: "var(--space-10) var(--space-6)",
                textAlign: "center",
                backgroundColor: "var(--color-surface)",
                borderRadius: "var(--radius-lg)",
                border: "1px dashed var(--color-border)",
                color: "var(--color-neutral-dark)",
              }}
            >
              <div style={{ marginBottom: "var(--space-2)" }}>
                <FileText size={28} style={{ margin: "0 auto" }} aria-hidden="true" />
              </div>
              <h3 style={{ fontSize: "var(--text-sm)", fontWeight: 600, color: "var(--color-primary)", margin: "0 0 4px" }}>
                {noticesHasMore && !isServerMode && selectedCategory !== "all"
                  ? "No loaded notices in this category yet"
                  : isServerMode || selectedCategory === "all"
                    ? "No notices published yet"
                    : "No notices in this category"}
              </h3>
              <p role="status" style={{ fontSize: "var(--text-xs)", margin: "0 0 var(--space-4)" }}>
                {noticesHasMore && !isServerMode && selectedCategory !== "all"
                  ? `Showing matches from ${roleScopedNotices.length} loaded notices. Load more pages to search older circulars in "${selectedCategory}".`
                  : isServerMode || selectedCategory === "all"
                    ? "Academy and batch circulars will appear here once published."
                    : `There are currently no circulars published under "${selectedCategory}".`}
              </p>
              {!isServerMode && selectedCategory !== "all" && (
                <div style={{ display: "flex", justifyContent: "center", gap: "var(--space-2)", flexWrap: "wrap" }}>
                  <Button type="button" variant="secondary" size="sm" onClick={() => setSelectedCategory("all")}>
                    View All Notices
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <>
              {visibleNotices.map((post) => {
                const isUrgent = !isServerMode && post.priority === "urgent";
                return (
                  <article
                    key={post.id}
                    style={{
                      backgroundColor: "var(--color-surface)",
                      borderRadius: "var(--radius-lg)",
                      border: isUrgent
                        ? "1px solid var(--color-danger-border)"
                        : "1px solid var(--color-border)",
                      borderLeft: isUrgent
                        ? "4px solid var(--color-danger)"
                        : "1px solid var(--color-border)",
                      padding: "var(--space-5)",
                      boxShadow: "var(--shadow-sm)",
                      display: "flex",
                      flexDirection: "column",
                      gap: "var(--space-3)",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: "var(--space-2)",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                        {isUrgent && (
                          <Badge variant="danger" size="sm">
                            Urgent
                          </Badge>
                        )}
                        {isServerMode ? (
                          <Badge variant={post.batchName ? "accent" : "neutral"} size="sm">
                            {post.batchName ?? "Academy-wide"}
                          </Badge>
                        ) : (
                          <Badge variant={post.resourceType === "Examination" ? "accent" : "neutral"} size="sm">
                            {post.resourceType || "Academic"}
                          </Badge>
                        )}
                        <span style={{ fontSize: "12px", color: "var(--color-neutral-dark)", fontWeight: 400 }}>
                          {formatNoticeDate(post.publishedAt, isServerMode)}
                        </span>
                      </div>

                      <div style={{ fontSize: "12px", color: "var(--color-neutral-dark)", display: "inline-flex", alignItems: "center", gap: "5px" }}>
                        <span>Posted by:</span>
                        <strong style={{ color: "var(--color-primary)", fontWeight: 600 }}>{post.authorName}</strong>
                      </div>
                    </div>

                    <h3
                      style={{
                        fontSize: "var(--text-base)",
                        fontWeight: 700,
                        color: "var(--color-primary)",
                        margin: 0,
                        lineHeight: 1.4,
                        overflowWrap: "break-word",
                        wordBreak: "break-word",
                      }}
                    >
                      {post.title}
                    </h3>

                    <p
                      style={{
                        fontSize: "var(--text-sm)",
                        color: "var(--color-text-secondary)",
                        lineHeight: 1.6,
                        margin: 0,
                        whiteSpace: "pre-line",
                        overflowWrap: "break-word",
                        wordBreak: "break-word",
                      }}
                    >
                      {post.body}
                    </p>

                    <div
                      style={{
                        paddingTop: "var(--space-2)",
                        borderTop: "1px solid var(--color-border-subtle)",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: "var(--space-2)",
                        fontSize: "11px",
                        color: "var(--color-neutral-dark)",
                      }}
                    >
                      <span>
                        Audience: <strong>{formatAudienceLabel(post.audience)}</strong>
                      </span>
                      <span style={{ fontFamily: "var(--font-mono)", fontSize: "10px", color: "var(--color-text-secondary)" }}>
                        {post.id}
                      </span>
                    </div>
                  </article>
                );
              })}
            </>
          )}

          {loadMoreError && (
            <Card padding="md" style={{ border: "1px solid var(--color-danger-border)", backgroundColor: "var(--color-danger-bg)" }}>
              <div
                role="alert"
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "var(--space-3)",
                  fontSize: "var(--text-xs)",
                  color: "var(--color-danger)",
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontWeight: 600 }}>
                  <AlertCircle size={15} aria-hidden="true" />
                  <span>{loadMoreError}</span>
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={loadingMore}
                  onClick={() => void loadMore()}
                  aria-label="Retry loading more notices"
                >
                  {loadingMore ? "Retrying..." : "Retry Load More"}
                </Button>
              </div>
            </Card>
          )}

          {noticesHasMore ? (
            <Card padding="md" style={{ border: "1px solid var(--color-border)" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "var(--space-3)",
                }}
              >
                <span role="status" style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
                  Showing {visibleNotices.length} of {roleScopedNotices.length} loaded notices
                  {!isServerMode && selectedCategory !== "all"
                    ? " - Load more pages to search older notices in this category."
                    : " - More notices are available."}
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={loadingMore}
                  onClick={() => void loadMore()}
                  aria-label="Load more notices"
                >
                  {loadingMore ? "Loading More..." : "Load More Notices"}
                </Button>
              </div>
            </Card>
          ) : (
            roleScopedNotices.length > 0 && (
              <p
                role="status"
                style={{
                  margin: 0,
                  textAlign: "center",
                  fontSize: "var(--text-xs)",
                  color: "var(--color-neutral-dark)",
                }}
              >
                All {roleScopedNotices.length} authorized notices loaded.
              </p>
            )
          )}
        </div>
      )}
      </WorkspaceSectionTransition>

      {isPublishModalOpen && canPublish && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsPublishModalOpen(false);
          }}
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "var(--color-overlay)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 100,
            padding: "var(--space-4)",
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="publish-notice-modal-title"
        >
          <div
            style={{
              backgroundColor: "var(--color-surface)",
              borderRadius: "var(--radius-lg)",
              maxWidth: "540px",
              width: "100%",
              padding: "var(--space-6)",
              boxShadow: "var(--shadow-lg)",
              border: "1px solid var(--color-border)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "var(--space-4)",
              }}
            >
              <div>
                <h3
                  id="publish-notice-modal-title"
                  style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: "0 0 2px" }}
                >
                  Publish Academy Circular
                </h3>
                <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: 0 }}>
                  {isServerMode && role === "teacher"
                    ? "Broadcast an official notice to one of your assigned batches."
                    : "Broadcast a formal notice to faculty, students, and parents."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsPublishModalOpen(false)}
                aria-label="Close modal"
                style={{
                  background: "transparent",
                  border: "none",
                  fontSize: "18px",
                  color: "var(--color-neutral-dark)",
                  cursor: "pointer",
                  padding: "4px",
                  lineHeight: 1,
                }}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            {submitError && (
              <div
                role="alert"
                style={{
                  backgroundColor: "var(--color-danger-bg)",
                  border: "1px solid var(--color-danger-border)",
                  color: "var(--color-danger)",
                  borderRadius: "var(--radius-sm)",
                  padding: "8px 12px",
                  fontSize: "var(--text-xs)",
                  marginBottom: "var(--space-3)",
                }}
              >
                {submitError}
              </div>
            )}

            {teacherHasNoBatches && (
              <div
                role="status"
                style={{
                  backgroundColor: "var(--color-warning-bg)",
                  border: "1px solid var(--color-warning-border)",
                  color: "var(--color-primary)",
                  borderRadius: "var(--radius-sm)",
                  padding: "8px 12px",
                  fontSize: "var(--text-xs)",
                  marginBottom: "var(--space-3)",
                }}
              >
                No assigned batch is linked to this teacher account yet. Contact the Academy Administrator to assign a batch before publishing notices.
              </div>
            )}

            <form onSubmit={(event) => { void handlePublish(event); }}>
              <div style={{ marginBottom: "var(--space-3)" }}>
                <label
                  htmlFor="notice-title"
                  style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}
                >
                  Notice Title *
                </label>
                <input
                  id="notice-title"
                  type="text"
                  required
                  maxLength={160}
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  placeholder="e.g. Pre-Board Examination Schedule Released"
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: "var(--radius-sm)",
                    border: "1px solid var(--color-input-border)",
                    fontSize: "var(--text-xs)",
                    backgroundColor: "var(--color-surface)",
                    color: "var(--color-primary)",
                  }}
                />
              </div>

              {isServerMode ? (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: role === "academy-admin" ? "1fr 1fr" : "1fr",
                    gap: "var(--space-3)",
                    marginBottom: "var(--space-3)",
                  }}
                >
                  {role === "academy-admin" && (
                    <>
                      <div>
                        <label
                          htmlFor="notice-audience"
                          style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}
                        >
                          Audience
                        </label>
                        <select
                          id="notice-audience"
                          value={audienceInput}
                          onChange={(e) => setAudienceInput(e.target.value as AudienceChoice)}
                          className="server-field"
                        >
                          <option value="all">All Roles</option>
                          <option value="teachers">Teachers</option>
                          <option value="students">Students</option>
                          <option value="parents">Parents</option>
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="notice-scope"
                          style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}
                        >
                          Scope
                        </label>
                        <select
                          id="notice-scope"
                          value={scopeMode}
                          onChange={(e) => setScopeMode(e.target.value as "global" | "batch")}
                          className="server-field"
                        >
                          <option value="global">Academy-wide (Global)</option>
                          {batches.length > 0 && <option value="batch">Specific Batch</option>}
                        </select>
                      </div>
                    </>
                  )}

                  {(role === "teacher" || (role === "academy-admin" && scopeMode === "batch")) && batches.length > 0 && (
                    <div style={{ gridColumn: role === "academy-admin" ? "1 / -1" : undefined }}>
                      <label
                        htmlFor="notice-batch"
                        style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}
                      >
                        {role === "teacher" ? "Assigned Batch *" : "Select Batch"}
                      </label>
                      <select
                        id="notice-batch"
                        required={role === "teacher"}
                        value={effectiveBatchId}
                        onChange={(e) => setSelectedBatchId(e.target.value)}
                        className="server-field"
                      >
                        {batches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name} ({b.subjectName})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              ) : (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: "var(--space-3)",
                    marginBottom: "var(--space-3)",
                  }}
                >
                  <div>
                    <label
                      htmlFor="notice-category"
                      style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}
                    >
                      Category
                    </label>
                    <select
                      id="notice-category"
                      value={categoryInput}
                      onChange={(e) => setCategoryInput(e.target.value as NoticeItem["category"])}
                      style={{
                        width: "100%",
                        padding: "8px 10px",
                        borderRadius: "var(--radius-sm)",
                        border: "1px solid var(--color-input-border)",
                        fontSize: "var(--text-xs)",
                        backgroundColor: "var(--color-surface)",
                        color: "var(--color-primary)",
                      }}
                    >
                      <option value="Academic">Academic</option>
                      <option value="Examination">Examination</option>
                      <option value="Holiday">Holiday</option>
                      <option value="Administration">Administration</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="notice-priority"
                      style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}
                    >
                      Priority
                    </label>
                    <select
                      id="notice-priority"
                      value={priorityInput}
                      onChange={(e) => setPriorityInput(e.target.value as "normal" | "urgent")}
                      style={{
                        width: "100%",
                        padding: "8px 10px",
                        borderRadius: "var(--radius-sm)",
                        border: "1px solid var(--color-input-border)",
                        fontSize: "var(--text-xs)",
                        backgroundColor: "var(--color-surface)",
                        color: "var(--color-primary)",
                      }}
                    >
                      <option value="normal">Standard Notice</option>
                      <option value="urgent">Urgent Bulletin</option>
                    </select>
                  </div>
                </div>
              )}

              <div style={{ marginBottom: "var(--space-4)" }}>
                <label
                  htmlFor="notice-content"
                  style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}
                >
                  Notice Content *
                </label>
                <textarea
                  id="notice-content"
                  rows={4}
                  required
                  value={contentInput}
                  onChange={(e) => setContentInput(e.target.value)}
                  placeholder="Type official notification message and instructions..."
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: "var(--radius-sm)",
                    border: "1px solid var(--color-input-border)",
                    fontSize: "var(--text-xs)",
                    backgroundColor: "var(--color-surface)",
                    color: "var(--color-primary)",
                    lineHeight: 1.5,
                  }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)" }}>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setIsPublishModalOpen(false)}
                  disabled={submitting}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="accent"
                  size="sm"
                  disabled={submitting || teacherHasNoBatches}
                >
                  {submitting ? "Publishing..." : "Broadcast Notice"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
