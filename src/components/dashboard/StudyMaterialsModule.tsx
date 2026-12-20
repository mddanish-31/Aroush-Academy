"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  Eye,
  FileText,
  FolderOpen,
  Info,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import type { StudyMaterialItem, UserRole } from "@/types";
import type { WorkspacePostItem } from "@/lib/workspace";
import { useAcademicKindPagination, useWorkspace } from "@/lib/workspace";
import {
  audienceLabel,
  buildCatalogOptions,
  filterMaterials,
  paginateList,
  resolveMaterialScopeInfo,
  toStudyMaterialItem,
} from "@/lib/studyMaterialUtils";
import {
  StudyMaterialDeleteModal,
  StudyMaterialEditModal,
  StudyMaterialInspectModal,
  StudyMaterialTypesModal,
  StudyMaterialUploadModal,
} from "./StudyMaterialModals";

interface StudyMaterialsModuleProps {
  role: UserRole;
  currentTeacherId?: string;
  currentStudentId?: string;
}

const PAGE_SIZE = 9;

export function StudyMaterialsModule({
  role,
  currentTeacherId,
  currentStudentId,
}: StudyMaterialsModuleProps) {
  const workspace = useWorkspace();
  const canAuthor = role === "academy-admin" || role === "teacher";

  const [refreshTick, setRefreshTick] = useState(0);

  const [searchQuery, setSearchQuery] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("ALL");
  const [classFilter, setClassFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [batchFilter, setBatchFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [page, setPage] = useState(1);

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyPostId, setBusyPostId] = useState<string | null>(null);

  const [inspectItem, setInspectItem] = useState<StudyMaterialItem | null>(null);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<StudyMaterialItem | null>(null);
  const [deletingItem, setDeletingItem] = useState<StudyMaterialItem | null>(null);
  const [isTypesOpen, setIsTypesOpen] = useState(false);

  const refresh = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  const {
    posts: materialPosts,
    batches,
    catalog,
    loading,
    loadError,
    loadingMore,
    loadMoreError,
    hasMore: materialsHasMore,
    loadMore,
  } = useAcademicKindPagination({
    workspace,
    kind: "material",
    studentId: role === "parent" || role === "student" ? currentStudentId : undefined,
    teacherScopeKey: currentTeacherId,
    revision: refreshTick,
    defaultError: "Study materials could not be loaded. Please try again.",
    defaultLoadMoreError: "Unable to load additional study materials. Previously loaded resources remain available.",
  });

  useEffect(() => {
    if (!workspace.subscribeDemoChanges) return;
    return workspace.subscribeDemoChanges(() => {
      setRefreshTick((t) => t + 1);
    });
  }, [workspace]);

  const materials = useMemo(
    () => materialPosts.map(toStudyMaterialItem),
    [materialPosts]
  );

  const postById = useMemo(() => {
    const map = new Map<string, WorkspacePostItem>();
    for (const p of materialPosts) map.set(p.id, p);
    return map;
  }, [materialPosts]);

  const catalogOptions = useMemo(
    () =>
      buildCatalogOptions(
        catalog,
        batches,
        materials,
        role,
        currentTeacherId
      ),
    [catalog, batches, materials, role, currentTeacherId]
  );

  const filteredMaterials = useMemo(
    () =>
      filterMaterials(materials, {
        searchQuery,
        subject: subjectFilter,
        classGrade: classFilter,
        type: typeFilter,
        batch: batchFilter,
        status: canAuthor ? statusFilter : "ALL",
      }),
    [materials, searchQuery, subjectFilter, classFilter, typeFilter, batchFilter, canAuthor, statusFilter]
  );

  const paginated = useMemo(
    () => paginateList(filteredMaterials, page, PAGE_SIZE),
    [filteredMaterials, page]
  );

  const resetFilters = () => {
    setSearchQuery("");
    setSubjectFilter("ALL");
    setClassFilter("ALL");
    setTypeFilter("ALL");
    setBatchFilter("ALL");
    setStatusFilter("ALL");
    setPage(1);
  };

  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    subjectFilter !== "ALL" ||
    classFilter !== "ALL" ||
    typeFilter !== "ALL" ||
    batchFilter !== "ALL" ||
    (canAuthor && statusFilter !== "ALL");

  const triggerResourceTransfer = useCallback(
    async (input: {
      id: string;
      downloadUrl?: string | null;
      fileName?: string | null;
      mimeType?: string | null;
      title: string;
      inline: boolean;
    }) => {
      setActionError(null);
      const res = await workspace.downloadAcademicResource({
        id: input.id,
        downloadUrl: input.downloadUrl,
        fileName: input.fileName,
        mimeType: input.mimeType,
        inline: input.inline,
        studentId: currentStudentId,
      });
      if (!res.ok) {
        setActionError(res.error);
        return;
      }
      if (input.inline && res.data.objectUrl && typeof window !== "undefined") {
        const mat = materials.find((m) => m.id === input.id);
        if (mat) {
          setInspectItem(mat);
          return;
        }
        window.open(res.data.objectUrl, "_blank", "noopener,noreferrer");
        return;
      }
      if (typeof document !== "undefined" && res.data.objectUrl) {
        const anchor = document.createElement("a");
        anchor.href = res.data.objectUrl;
        anchor.download = res.data.fileName || input.fileName || `${input.title}.pdf`;
        anchor.style.display = "none";
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        if (workspace.mode === "server") {
          setTimeout(() => URL.revokeObjectURL(res.data.objectUrl!), 1500);
        }
      }
    },
    [workspace, currentStudentId, materials]
  );

  const handleToggleStatus = async (mat: StudyMaterialItem) => {
    setActionError(null);
    setStatusMessage(null);
    setBusyPostId(mat.id);
    const nextStatus = mat.status === "draft" ? "published" : "draft";
    const res = await workspace.updateAcademicPost({
      id: mat.id,
      status: nextStatus,
    });
    setBusyPostId(null);
    if (!res.ok) {
      setActionError(res.error);
      return;
    }
    setStatusMessage(
      nextStatus === "published"
        ? `Published "${mat.title}" to eligible learners.`
        : `Moved "${mat.title}" back to Draft.`
    );
    refresh();
  };

  const activeBatchOptions = useMemo(
    () => batches.filter((b) => !b.status || b.status === "active"),
    [batches]
  );

  const uniqueBatchOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of batches) map.set(b.id, b.name);
    for (const m of materials) {
      if (m.batchName && !m.institutionWide && !m.batchId) {
        map.set(m.batchName, m.batchName);
      }
    }
    return Array.from(map.entries());
  }, [batches, materials]);

  const headerSubtitle =
    role === "academy-admin"
      ? "Manage all faculty uploads, batch resources, audience targeting, and institution-wide distributions."
      : role === "teacher"
        ? "Publish study materials for your assigned classes and batches, manage drafts, and review student files."
        : role === "parent"
          ? catalog?.student
            ? `Viewing verified resources and circulars scoped to ${catalog.student.name}.`
            : "No linked student record found for study materials."
          : catalog?.student
            ? `Scoped to your active batch and subject enrollments in ${catalog.student.classGrade || "your batches"}.`
            : "Your enrollment setup is pending active batch assignment.";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          flexWrap: "wrap",
          gap: "var(--space-3)",
        }}
      >
        <div>
          <h2
            style={{
              margin: "0 0 4px",
              fontSize: "var(--text-xl)",
              fontWeight: 700,
              color: "var(--color-primary)",
              display: "flex",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <BookOpen size={20} aria-hidden="true" />
            Study Materials &amp; Resources
          </h2>
          <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
            {headerSubtitle}
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", flexWrap: "wrap" }}>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={refresh}
            aria-label="Refresh study materials"
          >
            <RefreshCw size={14} style={{ marginRight: "4px" }} aria-hidden="true" />
            Refresh
          </Button>
          {role === "academy-admin" && workspace.capabilities.supportsCustomResourceTypeCatalog && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setIsTypesOpen(true)}
            >
              <Settings size={14} style={{ marginRight: "4px" }} aria-hidden="true" />
              Categories
            </Button>
          )}
          {canAuthor && (
            <Button
              type="button"
              variant="accent"
              size="sm"
              onClick={() => setIsUploadOpen(true)}
            >
              <Plus size={14} style={{ marginRight: "4px" }} aria-hidden="true" />
              Upload Study Material
            </Button>
          )}
        </div>
      </div>

      {statusMessage && (
        <div
          role="status"
          style={{
            padding: "10px 14px",
            borderRadius: "var(--radius-sm)",
            backgroundColor: "var(--color-success-bg)",
            border: "1px solid var(--color-success)",
            color: "var(--color-primary)",
            fontSize: "var(--text-xs)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "var(--space-2)",
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
            <CheckCircle2 size={15} aria-hidden="true" />
            {statusMessage}
          </span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            aria-label="Dismiss notification"
            style={{ background: "none", border: "none", cursor: "pointer", fontSize: "14px" }}
          >
            &times;
          </button>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          style={{
            padding: "10px 14px",
            borderRadius: "var(--radius-sm)",
            backgroundColor: "var(--color-danger-bg)",
            border: "1px solid var(--color-danger)",
            color: "var(--color-danger)",
            fontSize: "var(--text-xs)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "var(--space-2)",
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
            <AlertCircle size={15} aria-hidden="true" />
            {actionError}
          </span>
          <Button type="button" variant="secondary" size="sm" onClick={refresh}>
            Refresh
          </Button>
        </div>
      )}

      {loading ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "var(--space-3)" }} aria-busy="true">
          {[1, 2, 3].map((slot) => (
            <Card key={slot} padding="lg" style={{ border: "1px solid var(--color-border)", opacity: 0.7 }}>
              <div style={{ height: "14px", width: "45%", backgroundColor: "var(--color-surface-muted)", borderRadius: "var(--radius-sm)", marginBottom: "10px" }} />
              <div style={{ height: "18px", width: "80%", backgroundColor: "var(--color-surface-muted)", borderRadius: "var(--radius-sm)", marginBottom: "8px" }} />
              <div style={{ height: "12px", width: "65%", backgroundColor: "var(--color-surface-muted)", borderRadius: "var(--radius-sm)" }} />
            </Card>
          ))}
        </div>
      ) : loadError ? (
        <Card padding="lg" style={{ border: "1px solid var(--color-danger)", backgroundColor: "var(--color-danger-bg)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-3)" }}>
            <div style={{ fontSize: "var(--text-xs)", color: "var(--color-danger)" }}>
              <strong>Unable to load learning resources:</strong> {loadError}
            </div>
            <Button type="button" variant="primary" size="sm" onClick={refresh}>
              Retry
            </Button>
          </div>
        </Card>
      ) : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(155px, 1fr))", gap: "var(--space-3)" }}>
            <Card padding="md" style={{ border: "1px solid var(--color-border)" }}>
              <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                {materialsHasMore ? "Loaded Resources" : "Visible Resources"}
              </div>
              <div style={{ fontSize: "var(--text-xl)", fontWeight: 700, color: "var(--color-primary)" }}>
                {materials.length}
              </div>
            </Card>
            <Card padding="md" style={{ border: "1px solid var(--color-border)" }}>
              <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>Attached Files</div>
              <div style={{ fontSize: "var(--text-xl)", fontWeight: 700, color: "var(--color-accent)" }}>
                {materials.filter((m) => m.hasPhysicalFile).length}
              </div>
            </Card>
            <Card padding="md" style={{ border: "1px solid var(--color-border)" }}>
              <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                {canAuthor ? "Published" : "Subjects Covered"}
              </div>
              <div style={{ fontSize: "var(--text-xl)", fontWeight: 700, color: "var(--color-primary)" }}>
                {canAuthor
                  ? materials.filter((m) => m.status !== "draft").length
                  : new Set(materials.map((m) => m.subject).filter(Boolean)).size}
              </div>
            </Card>
            {canAuthor && (
              <Card padding="md" style={{ border: "1px solid var(--color-border)" }}>
                <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>Saved Drafts</div>
                <div style={{ fontSize: "var(--text-xl)", fontWeight: 700, color: "var(--color-warning)" }}>
                  {materials.filter((m) => m.status === "draft").length}
                </div>
              </Card>
            )}
          </div>

          <Card padding="md" style={{ border: "1px solid var(--color-border)" }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)", alignItems: "center" }}>
              <div style={{ position: "relative", flex: "1 1 220px" }}>
                <Search
                  size={14}
                  aria-hidden="true"
                  style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "var(--color-neutral-dark)" }}
                />
                <input
                  type="search"
                  aria-label="Search study materials"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search title, subject, teacher, batch, filename..."
                  style={{
                    width: "100%",
                    padding: "8px 10px 8px 30px",
                    borderRadius: "var(--radius-sm)",
                    border: "1px solid var(--color-border)",
                    fontSize: "var(--text-xs)",
                    backgroundColor: "var(--color-surface)",
                  }}
                />
              </div>

              <select
                aria-label="Filter by subject"
                value={subjectFilter}
                onChange={(e) => {
                  setSubjectFilter(e.target.value);
                  setPage(1);
                }}
                style={{ padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", fontSize: "var(--text-xs)", backgroundColor: "var(--color-surface)" }}
              >
                <option value="ALL">All Subjects</option>
                {catalogOptions.subjects.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>

              <select
                aria-label="Filter by class"
                value={classFilter}
                onChange={(e) => {
                  setClassFilter(e.target.value);
                  setPage(1);
                }}
                style={{ padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", fontSize: "var(--text-xs)", backgroundColor: "var(--color-surface)" }}
              >
                <option value="ALL">All Classes</option>
                {catalogOptions.classes.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>

              <select
                aria-label="Filter by resource type"
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value);
                  setPage(1);
                }}
                style={{ padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", fontSize: "var(--text-xs)", backgroundColor: "var(--color-surface)" }}
              >
                <option value="ALL">All Types</option>
                {catalogOptions.resourceTypes.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>

              <select
                aria-label="Filter by batch"
                value={batchFilter}
                onChange={(e) => {
                  setBatchFilter(e.target.value);
                  setPage(1);
                }}
                style={{ padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", fontSize: "var(--text-xs)", backgroundColor: "var(--color-surface)" }}
              >
                <option value="ALL">All Scopes &amp; Batches</option>
                <option value="ALL_CLASSES_BATCHES">All Classes - All Batches</option>
                <option value="INSTITUTION_WIDE">Institution-Wide Only</option>
                {uniqueBatchOptions.map(([id, label]) => (
                  <option key={id} value={id}>{label}</option>
                ))}
              </select>

              {canAuthor && (
                <select
                  aria-label="Filter by publication status"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  style={{ padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", fontSize: "var(--text-xs)", backgroundColor: "var(--color-surface)" }}
                >
                  <option value="ALL">All Statuses</option>
                  <option value="published">Published Only</option>
                  <option value="draft">Drafts Only</option>
                </select>
              )}

              {hasActiveFilters && (
                <Button type="button" variant="secondary" size="sm" onClick={resetFilters}>
                  Reset
                </Button>
              )}
            </div>
          </Card>

          {filteredMaterials.length === 0 ? (
            <Card padding="lg" style={{ textAlign: "center", border: "1px dashed var(--color-border)" }}>
              <FolderOpen size={28} style={{ display: "block", margin: "0 auto 8px", color: "var(--color-neutral-dark)" }} aria-hidden="true" />
              <h3 style={{ margin: "0 0 4px", fontSize: "var(--text-sm)", color: "var(--color-primary)" }}>
                {materialsHasMore && hasActiveFilters
                  ? "No loaded study materials match your current filters"
                  : "No matching study materials"}
              </h3>
              <p role="status" style={{ margin: "0 0 var(--space-3)", fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
                {materialsHasMore && hasActiveFilters
                  ? `Searched ${materials.length} loaded resources. Load more pages to inspect older authorized materials.`
                  : hasActiveFilters
                    ? "No study materials matched your selected search or filter criteria."
                    : role === "student" || role === "parent"
                      ? "Published materials for your enrolled subjects and batches will appear here once shared by faculty."
                      : "Click Upload Study Material to share notes, worksheets, or reference documents."}
              </p>
              {hasActiveFilters && (
                <div style={{ display: "flex", justifyContent: "center", gap: "var(--space-2)", flexWrap: "wrap" }}>
                  <Button type="button" variant="secondary" size="sm" onClick={resetFilters}>
                    Clear Filters
                  </Button>
                </div>
              )}
            </Card>
          ) : (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(290px, 1fr))", gap: "var(--space-3)" }}>
                {paginated.items.map((mat) => {
                  const post = postById.get(mat.id);
                  const canManage = Boolean(post?.canManage);
                  const isBusy = busyPostId === mat.id;
                  const scopeInfo = resolveMaterialScopeInfo(mat);
                  return (
                    <article
                      key={mat.id}
                      style={{
                        backgroundColor: "var(--color-surface)",
                        border: "1px solid var(--color-border)",
                        borderRadius: "var(--radius-md)",
                        padding: "var(--space-4)",
                        display: "flex",
                        flexDirection: "column",
                        justifyContent: "space-between",
                        gap: "var(--space-3)",
                        boxShadow: "var(--shadow-sm)",
                      }}
                    >
                      <div>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "6px", marginBottom: "8px" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "5px", flexWrap: "wrap" }}>
                            <Badge variant="accent" size="sm">{mat.type}</Badge>
                            {canAuthor && (
                              <Badge variant={mat.status === "draft" ? "warning" : "success"} size="sm">
                                {mat.status === "draft" ? "Draft" : "Published"}
                              </Badge>
                            )}
                            {scopeInfo.mode === "institution-wide" && (
                              <Badge variant="accent" size="sm">Institution-Wide</Badge>
                            )}
                            {scopeInfo.mode === "all-classes-batches" && (
                              <Badge variant="accent" size="sm">All Classes - All Batches</Badge>
                            )}
                            {mat.audience && mat.audience !== "all" && (
                              <Badge variant="neutral" size="sm">{audienceLabel(mat.audience)}</Badge>
                            )}
                          </div>

                          {canManage && canAuthor && (
                            <div style={{ display: "flex", alignItems: "center", gap: "4px", flexShrink: 0 }}>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleToggleStatus(mat)}
                                aria-label={mat.status === "draft" ? `Publish ${mat.title}` : `Unpublish ${mat.title}`}
                                style={{
                                  fontSize: "11px",
                                  fontWeight: 600,
                                  color: "var(--color-primary)",
                                  backgroundColor: "var(--color-surface-muted)",
                                  border: "1px solid var(--color-border)",
                                  borderRadius: "var(--radius-sm)",
                                  padding: "2px 6px",
                                  cursor: "pointer",
                                }}
                              >
                                {mat.status === "draft" ? "Publish" : "Unpublish"}
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingItem(mat)}
                                aria-label={`Edit ${mat.title}`}
                                style={{
                                  backgroundColor: "var(--color-surface-muted)",
                                  border: "1px solid var(--color-border)",
                                  borderRadius: "var(--radius-sm)",
                                  padding: "4px",
                                  cursor: "pointer",
                                  color: "var(--color-primary)",
                                }}
                              >
                                <Edit3 size={12} aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingItem(mat)}
                                aria-label={`Delete ${mat.title}`}
                                style={{
                                  backgroundColor: "var(--color-danger-bg)",
                                  border: "1px solid var(--color-danger)",
                                  borderRadius: "var(--radius-sm)",
                                  padding: "4px",
                                  cursor: "pointer",
                                  color: "var(--color-danger)",
                                }}
                              >
                                <Trash2 size={12} aria-hidden="true" />
                              </button>
                            </div>
                          )}
                        </div>

                        <h3 style={{ margin: "0 0 4px", fontSize: "var(--text-sm)", fontWeight: 700, color: "var(--color-primary)", lineHeight: 1.4, overflowWrap: "break-word" }}>
                          {mat.title}
                        </h3>

                        <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)", marginBottom: "6px" }}>
                          <strong>{mat.subject}</strong> - {mat.classGrade}
                          {mat.batchName ? ` - ${mat.batchName}` : ""}
                          {mat.boardName ? ` - ${mat.boardName}` : ""}
                        </div>

                        {mat.description && (
                          <p
                            style={{
                              margin: "0 0 8px",
                              fontSize: "11px",
                              color: "var(--color-neutral-dark)",
                              lineHeight: 1.45,
                              display: "-webkit-box",
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: "vertical",
                              overflow: "hidden",
                            }}
                          >
                            {mat.description}
                          </p>
                        )}
                      </div>

                      <div
                        style={{
                          borderTop: "1px solid var(--color-border-subtle)",
                          paddingTop: "var(--space-2)",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          flexWrap: "wrap",
                          gap: "var(--space-2)",
                        }}
                      >
                        <div style={{ fontSize: "10px", color: "var(--color-neutral-dark)" }}>
                          By {mat.uploadedBy} - {mat.date}
                          {mat.fileName && (
                            <div style={{ display: "flex", alignItems: "center", gap: "4px", marginTop: "2px", color: "var(--color-primary)" }}>
                              <FileText size={11} aria-hidden="true" />
                              <span>{mat.fileName} ({mat.size})</span>
                            </div>
                          )}
                        </div>

                        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          {mat.hasPhysicalFile ? (
                            <>
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                aria-label={`Preview ${mat.title}`}
                                onClick={() => setInspectItem(mat)}
                              >
                                <Eye size={12} style={{ marginRight: "4px" }} aria-hidden="true" />
                                Preview
                              </Button>
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                aria-label={`Download ${mat.fileName ?? mat.title}`}
                                onClick={() =>
                                  triggerResourceTransfer({
                                    id: mat.id,
                                    downloadUrl: mat.fileUrl,
                                    fileName: mat.fileName,
                                    mimeType: mat.fileType,
                                    title: mat.title,
                                    inline: false,
                                  })
                                }
                              >
                                <Download size={12} style={{ marginRight: "4px" }} aria-hidden="true" />
                                Download
                              </Button>
                            </>
                          ) : (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              aria-label={`Overview of ${mat.title}`}
                              onClick={() => setInspectItem(mat)}
                            >
                              <Info size={12} style={{ marginRight: "4px" }} aria-hidden="true" />
                              Overview
                            </Button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {paginated.totalPages > 1 && (
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-2)", paddingTop: "var(--space-2)" }}>
                  <span style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
                    Showing {paginated.items.length} of {filteredMaterials.length} resources (Page {paginated.page} of {paginated.totalPages})
                  </span>
                  <div style={{ display: "flex", gap: "var(--space-2)" }}>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={paginated.page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft size={14} aria-hidden="true" />
                      Previous
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={paginated.page >= paginated.totalPages}
                      onClick={() => setPage((p) => Math.min(paginated.totalPages, p + 1))}
                    >
                      Next
                      <ChevronRight size={14} aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              )}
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
                  aria-label="Retry loading more study materials"
                >
                  {loadingMore ? "Retrying..." : "Retry Load More"}
                </Button>
              </div>
            </Card>
          )}

          {materialsHasMore ? (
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
                  {hasActiveFilters
                    ? `Filtering ${materials.length} loaded resources (${filteredMaterials.length} matched) - Load more pages to search older authorized materials.`
                    : `Loaded ${materials.length} authorized study materials - more pages are available.`}
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={loadingMore}
                  onClick={() => void loadMore()}
                  aria-label="Load more study materials"
                >
                  {loadingMore ? "Loading More..." : "Load More Materials"}
                </Button>
              </div>
            </Card>
          ) : (
            materials.length > 0 && (
              <p
                role="status"
                style={{
                  margin: 0,
                  textAlign: "center",
                  fontSize: "var(--text-xs)",
                  color: "var(--color-neutral-dark)",
                }}
              >
                All {materials.length} authorized study materials loaded.
              </p>
            )
          )}
        </>
      )}

      {inspectItem && (
        <StudyMaterialInspectModal
          item={inspectItem}
          currentStudentId={currentStudentId}
          onClose={() => setInspectItem(null)}
          onDownload={(item) =>
            triggerResourceTransfer({
              id: item.id,
              downloadUrl: item.fileUrl,
              fileName: item.fileName,
              mimeType: item.fileType,
              title: item.title,
              inline: false,
            })
          }
          onRefresh={refresh}
        />
      )}

      {isUploadOpen && (
        <StudyMaterialUploadModal
          role={role}
          currentTeacherId={currentTeacherId}
          batches={activeBatchOptions}
          catalog={catalog}
          subjects={catalogOptions.subjects}
          classes={catalogOptions.classes}
          boards={catalogOptions.boards}
          resourceTypes={catalogOptions.resourceTypes}
          onClose={() => setIsUploadOpen(false)}
          onSuccess={(msg) => {
            setIsUploadOpen(false);
            setPage(1);
            setStatusMessage(msg);
            refresh();
          }}
        />
      )}

      {editingItem && (
        <StudyMaterialEditModal
          item={editingItem}
          role={role}
          currentTeacherId={currentTeacherId}
          batches={activeBatchOptions}
          subjects={catalogOptions.subjects}
          classes={catalogOptions.classes}
          resourceTypes={catalogOptions.resourceTypes}
          onClose={() => setEditingItem(null)}
          onSuccess={(msg) => {
            setEditingItem(null);
            setStatusMessage(msg);
            refresh();
          }}
        />
      )}

      {deletingItem && (
        <StudyMaterialDeleteModal
          item={deletingItem}
          onClose={() => setDeletingItem(null)}
          onDeleted={(msg) => {
            setDeletingItem(null);
            setStatusMessage(msg);
            refresh();
          }}
        />
      )}

      {isTypesOpen && (
        <StudyMaterialTypesModal
          resourceTypes={catalogOptions.resourceTypes}
          onClose={() => setIsTypesOpen(false)}
          onUpdated={(msg) => {
            setStatusMessage(msg);
            refresh();
          }}
        />
      )}
    </div>
  );
}
