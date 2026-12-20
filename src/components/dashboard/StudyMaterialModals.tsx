"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  Download,
  FileText,
  Info,
  Loader2,
  Paperclip,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import type {
  MaterialAudienceRole,
  MaterialPublicationStatus,
  StudyMaterialItem,
  StudyMaterialType,
  UserRole,
} from "@/types";
import type {
  WorkspaceAcademicCatalog,
  WorkspaceBatchSummary,
} from "@/lib/workspace";
import { useWorkspace } from "@/lib/workspace";
import {
  MATERIAL_AUDIENCE_OPTIONS,
  type MaterialScopeMode,
  audienceLabel,
  formatFileSize,
  getPreviewKind,
  getScopedBatchesForMaterialForm,
  validateStudyMaterialFile,
  normalizeAudienceRole,
  resolveMaterialScopeInfo,
} from "@/lib/studyMaterialUtils";

interface ModalFrameProps {
  titleId: string;
  maxWidth?: string;
  onClose: () => void;
  children: React.ReactNode;
}

function ModalFrame({ titleId, maxWidth = "580px", onClose, children }: ModalFrameProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: "fixed",
        inset: 0,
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
      aria-labelledby={titleId}
    >
      <div
        style={{
          backgroundColor: "var(--color-surface)",
          borderRadius: "var(--radius-lg)",
          maxWidth,
          width: "100%",
          padding: "var(--space-6)",
          boxShadow: "var(--shadow-lg)",
          border: "1px solid var(--color-border)",
          maxHeight: "90vh",
          overflowY: "auto",
        }}
      >
        {children}
      </div>
    </div>
  );
}

interface InspectModalProps {
  item: StudyMaterialItem;
  currentStudentId?: string;
  onClose: () => void;
  onDownload: (item: StudyMaterialItem) => void;
  onRefresh: () => void;
}

export function StudyMaterialInspectModal({
  item,
  currentStudentId,
  onClose,
  onDownload,
  onRefresh,
}: InspectModalProps) {
  const workspace = useWorkspace();
  const [retryTick, setRetryTick] = useState(0);
  const [previewState, setPreviewState] = useState<{
    resolvedKey: string | null;
    url: string | null;
    mime?: string;
    error: string | null;
  }>({
    resolvedKey: null,
    url: null,
    mime: item.fileType,
    error: null,
  });

  const activeKey = `${item.id}:${retryTick}:${item.fileUrl ?? ""}`;
  const loadingPreview = Boolean(item.hasPhysicalFile) && previewState.resolvedKey !== activeKey;
  const previewUrl = previewState.resolvedKey === activeKey ? previewState.url : null;
  const previewError = previewState.resolvedKey === activeKey ? previewState.error : null;
  const previewMime = previewState.mime ?? item.fileType;

  const kind = getPreviewKind(item.fileName, previewMime);

  useEffect(() => {
    if (!item.hasPhysicalFile) return;
    let active = true;
    let createdBlobUrl: string | null = null;

    workspace
      .downloadAcademicResource({
        id: item.id,
        downloadUrl: item.fileUrl,
        fileName: item.fileName,
        mimeType: item.fileType,
        inline: true,
        studentId: currentStudentId,
      })
      .then((res) => {
        if (!active) return;
        if (!res.ok) {
          setPreviewState({
            resolvedKey: activeKey,
            url: null,
            mime: item.fileType,
            error: res.error,
          });
          return;
        }
        const resolvedUrl = res.data.objectUrl ?? item.fileUrl ?? null;
        if (workspace.mode === "server" && res.data.objectUrl) {
          createdBlobUrl = res.data.objectUrl;
        }
        setPreviewState({
          resolvedKey: activeKey,
          url: resolvedUrl,
          mime: res.data.mimeType ?? item.fileType,
          error: null,
        });
      });

    return () => {
      active = false;
      if (createdBlobUrl && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
        URL.revokeObjectURL(createdBlobUrl);
      }
    };
  }, [activeKey, item.id, item.fileUrl, item.fileName, item.fileType, item.hasPhysicalFile, currentStudentId, workspace]);

  return (
    <ModalFrame titleId="material-preview-modal-title" maxWidth="680px" onClose={onClose}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: "var(--space-3)",
          marginBottom: "var(--space-3)",
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap", marginBottom: "6px" }}>
            <Badge variant="accent" size="sm">{item.type}</Badge>
            <Badge variant={item.hasPhysicalFile ? "success" : "neutral"} size="sm">
              {item.hasPhysicalFile ? "Uploaded File" : "Catalog Entry"}
            </Badge>
            <Badge variant={item.status === "draft" ? "warning" : "success"} size="sm">
              {item.status === "draft" ? "Draft" : "Published"}
            </Badge>
            {resolveMaterialScopeInfo(item).mode === "institution-wide" && (
              <Badge variant="accent" size="sm">Institution-Wide</Badge>
            )}
            {resolveMaterialScopeInfo(item).mode === "all-classes-batches" && (
              <Badge variant="accent" size="sm">All Classes - All Batches</Badge>
            )}
          </div>
          <h3
            id="material-preview-modal-title"
            style={{ fontSize: "var(--text-lg)", fontWeight: 700, color: "var(--color-primary)", margin: 0 }}
          >
            {item.title}
          </h3>
          <div style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", marginTop: "4px" }}>
            <strong>{item.subject}</strong> - {item.classGrade}
            {item.batchName ? ` - ${item.batchName}` : ""}
            {item.boardName ? ` - ${item.boardName}` : ""}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close preview modal"
          style={{
            background: "transparent",
            border: "none",
            fontSize: "20px",
            color: "var(--color-neutral-dark)",
            cursor: "pointer",
            padding: "4px",
            lineHeight: 1,
          }}
        >
          &times;
        </button>
      </div>

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "var(--space-4)",
          padding: "var(--space-3)",
          backgroundColor: "var(--color-surface-muted)",
          borderRadius: "var(--radius-sm)",
          border: "1px solid var(--color-border-subtle)",
          fontSize: "var(--text-xs)",
          color: "var(--color-primary)",
          marginBottom: "var(--space-3)",
        }}
      >
        <span><strong>Author:</strong> {item.uploadedBy}</span>
        <span><strong>Date:</strong> {item.date || "Recent"}</span>
        <span><strong>Audience:</strong> {audienceLabel(item.audience)}</span>
        {item.fileName && <span><strong>File:</strong> {item.fileName} ({item.size})</span>}
      </div>

      {item.description && (
        <div
          style={{
            padding: "var(--space-3)",
            backgroundColor: "var(--brand-limestone-subtle)",
            border: "1px solid var(--color-border)",
            borderRadius: "var(--radius-sm)",
            fontSize: "var(--text-xs)",
            color: "var(--color-primary)",
            lineHeight: 1.5,
            marginBottom: "var(--space-3)",
            whiteSpace: "pre-wrap",
          }}
        >
          {item.description}
        </div>
      )}

      {item.hasPhysicalFile && (
        <div
          style={{
            border: "1px solid var(--color-border)",
            borderRadius: "var(--radius-md)",
            backgroundColor: "var(--color-surface-muted)",
            padding: "var(--space-3)",
            marginBottom: "var(--space-4)",
          }}
        >
          {loadingPreview ? (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", padding: "var(--space-6)", fontSize: "var(--text-xs)", color: "var(--color-primary)" }}>
              <Loader2 size={16} aria-hidden="true" />
              <span>Loading secure inline preview...</span>
            </div>
          ) : previewError ? (
            <div
              role="alert"
              style={{
                padding: "var(--space-3)",
                borderRadius: "var(--radius-sm)",
                backgroundColor: "var(--color-warning-bg)",
                border: "1px solid var(--color-warning)",
                fontSize: "var(--text-xs)",
                color: "var(--color-primary)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "var(--space-2)",
                flexWrap: "wrap",
              }}
            >
              <span>{previewError}</span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  onRefresh();
                  setRetryTick((t) => t + 1);
                }}
              >
                <RefreshCw size={13} style={{ marginRight: "4px" }} aria-hidden="true" />
                Retry Preview
              </Button>
            </div>
          ) : previewUrl && kind === "image" ? (
            <div style={{ textAlign: "center" }}>
              <img
                src={previewUrl}
                alt={item.title}
                style={{
                  maxWidth: "100%",
                  maxHeight: "420px",
                  objectFit: "contain",
                  borderRadius: "var(--radius-sm)",
                }}
              />
            </div>
          ) : previewUrl && kind === "pdf" ? (
            <iframe
              src={previewUrl}
              title={`Preview of ${item.title}`}
              style={{
                width: "100%",
                height: "420px",
                border: "1px solid var(--color-border)",
                borderRadius: "var(--radius-sm)",
                backgroundColor: "var(--color-surface)",
              }}
            />
          ) : (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "var(--space-2)", fontSize: "var(--text-xs)" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", color: "var(--color-primary)" }}>
                <FileText size={16} aria-hidden="true" />
                <strong>{item.fileName ?? item.title}</strong> ({item.size}) is ready to download.
              </span>
              <Button type="button" variant="accent" size="sm" onClick={() => onDownload(item)}>
                <Download size={13} style={{ marginRight: "4px" }} aria-hidden="true" />
                Download File
              </Button>
            </div>
          )}
        </div>
      )}

      <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)" }}>
        <Button type="button" variant="secondary" size="sm" onClick={onClose}>
          Close
        </Button>
        {item.hasPhysicalFile && (
          <Button type="button" variant="primary" size="sm" onClick={() => onDownload(item)}>
            <Download size={13} style={{ marginRight: "4px" }} aria-hidden="true" />
            Download ({item.size})
          </Button>
        )}
      </div>
    </ModalFrame>
  );
}

interface UploadModalProps {
  role: UserRole;
  currentTeacherId?: string;
  batches: WorkspaceBatchSummary[];
  catalog: WorkspaceAcademicCatalog | undefined;
  subjects: string[];
  classes: string[];
  boards: string[];
  resourceTypes: string[];
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export function StudyMaterialUploadModal({
  role,
  currentTeacherId,
  batches,
  catalog,
  subjects,
  classes,
  boards,
  resourceTypes,
  onClose,
  onSuccess,
}: UploadModalProps) {
  const workspace = useWorkspace();
  const isStrictBatchMode = workspace.mode === "server";

  const [titleInput, setTitleInput] = useState("");
  const [scopeMode, setScopeMode] = useState<MaterialScopeMode>("specific-batches");
  const [subjectInput, setSubjectInput] = useState(subjects[0] ?? batches[0]?.subjectName ?? "Mathematics");
  const [classInput, setClassInput] = useState(classes[0] ?? batches[0]?.className ?? "Class X");
  const [boardInput, setBoardInput] = useState("All Boards");
  const [selectedBatchIds, setSelectedBatchIds] = useState<string[]>(() =>
    batches[0]?.id ? [batches[0].id] : []
  );
  const [audienceInput, setAudienceInput] = useState<MaterialAudienceRole>("all");
  const [typeInput, setTypeInput] = useState<StudyMaterialType>(resourceTypes[0] ?? "PDF Notes");
  const [statusInput, setStatusInput] = useState<MaterialPublicationStatus>("published");
  const [facultyInput, setFacultyInput] = useState<string>(currentTeacherId ?? "");
  const [descriptionInput, setDescriptionInput] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  const isGlobalScope = scopeMode === "institution-wide" || scopeMode === "all-classes-batches";

  const availableBatches = getScopedBatchesForMaterialForm(batches, role, currentTeacherId, {
    subject: subjectInput,
    classGrade: classInput,
    boardName: boardInput,
  });

  const handleScopeChange = (nextScope: MaterialScopeMode) => {
    setScopeMode(nextScope);
    if (nextScope === "institution-wide" || nextScope === "all-classes-batches") {
      setSelectedBatchIds([]);
      setClassInput("All Classes");
      if (subjectInput !== "All Subjects") setSubjectInput("All Subjects");
      return;
    }
    const nextClass = classInput === "All Classes" ? (classes[0] ?? batches[0]?.className ?? "Class X") : classInput;
    const nextSubject = subjectInput === "All Subjects" ? (subjects[0] ?? batches[0]?.subjectName ?? "Mathematics") : subjectInput;
    setClassInput(nextClass);
    setSubjectInput(nextSubject);
    if (nextScope === "specific-class") {
      setSelectedBatchIds([]);
    } else {
      const matching = getScopedBatchesForMaterialForm(batches, role, currentTeacherId, {
        subject: nextSubject,
        classGrade: nextClass,
        boardName: boardInput,
      });
      setSelectedBatchIds(matching[0]?.id ? [matching[0].id] : []);
    }
  };

  const handleSubjectChange = (nextSubject: string) => {
    setSubjectInput(nextSubject);
    if (scopeMode !== "specific-batches") return;
    const matching = getScopedBatchesForMaterialForm(batches, role, currentTeacherId, {
      subject: nextSubject,
      classGrade: classInput,
      boardName: boardInput,
    });
    if (matching.length === 0) {
      const anyClassMatch = getScopedBatchesForMaterialForm(batches, role, currentTeacherId, {
        subject: nextSubject,
      });
      if (anyClassMatch.length > 0) {
        setClassInput(anyClassMatch[0].className);
        setSelectedBatchIds([anyClassMatch[0].id]);
        return;
      }
      setSelectedBatchIds([]);
      return;
    }
    setSelectedBatchIds([matching[0].id]);
  };

  const handleClassChange = (nextClass: string) => {
    setClassInput(nextClass);
    if (scopeMode !== "specific-batches") return;
    const matching = getScopedBatchesForMaterialForm(batches, role, currentTeacherId, {
      subject: subjectInput,
      classGrade: nextClass,
      boardName: boardInput,
    });
    setSelectedBatchIds(matching.length > 0 ? [matching[0].id] : []);
  };

  const handleToggleBatchId = (batchId: string) => {
    setSelectedBatchIds((prev) =>
      prev.includes(batchId) ? prev.filter((id) => id !== batchId) : [...prev, batchId]
    );
  };

  const handleFilePick = (file?: File | null) => {
    if (!file) return;
    const validation = validateStudyMaterialFile(file);
    if (!validation.isValid) {
      setFormError(validation.error ?? "Invalid file selection.");
      setSelectedFile(null);
      return;
    }
    setFormError(null);
    setSelectedFile(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!titleInput.trim()) {
      setFormError("Material title is required.");
      return;
    }
    if (!selectedFile && !descriptionInput.trim()) {
      setFormError("Upload a valid document or provide study notes.");
      return;
    }
    if (scopeMode === "specific-batches" && selectedBatchIds.length === 0) {
      setFormError("Select at least one active batch, or switch Target Scope.");
      return;
    }
    setIsUploading(true);
    const res = await workspace.uploadAcademicPost({
      kind: "material",
      batchId: isGlobalScope || scopeMode === "specific-class" ? null : (selectedBatchIds[0] ?? null),
      batchIds: scopeMode === "specific-batches" ? selectedBatchIds : undefined,
      title: titleInput.trim(),
      body: descriptionInput.trim(),
      resourceType: String(typeInput).trim() || "PDF Notes",
      status: statusInput,
      audience: audienceInput,
      institutionWide: scopeMode === "institution-wide",
      allClassesBatches: scopeMode === "all-classes-batches",
      subjectName: scopeMode === "institution-wide" ? "All Subjects" : subjectInput,
      classGrade: isGlobalScope ? "All Classes" : classInput,
      boardName: boardInput !== "All Boards" ? boardInput : undefined,
      teacherId: role === "academy-admin" ? facultyInput || undefined : currentTeacherId,
      file: selectedFile,
    });
    setIsUploading(false);
    if (!res.ok) {
      setFormError(res.error);
      return;
    }
    const createdCount = res.data.createdIds?.length ?? 1;
    onSuccess(
      `Saved "${titleInput.trim()}" across ${createdCount} target record${createdCount === 1 ? "" : "s"}.`
    );
  };

  return (
    <ModalFrame titleId="upload-material-modal-title" maxWidth="620px" onClose={onClose}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-4)" }}>
        <div>
          <h3 id="upload-material-modal-title" style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: "0 0 2px" }}>
            Upload Study Material
          </h3>
          <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: 0 }}>
            Upload PDF, DOCX, PPTX, JPG or PNG up to 15 MB with target batch and audience controls.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close upload modal"
          style={{ background: "transparent", border: "none", fontSize: "18px", color: "var(--color-neutral-dark)", cursor: "pointer", padding: "4px" }}
        >
          &times;
        </button>
      </div>

      <form onSubmit={handleSubmit}>
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFilePick(e.dataTransfer.files?.[0]);
          }}
          style={{
            border: `2px dashed ${isDragging ? "var(--color-accent)" : "var(--color-border)"}`,
            borderRadius: "var(--radius-md)",
            padding: "var(--space-4)",
            textAlign: "center",
            backgroundColor: isDragging ? "var(--brand-limestone-subtle)" : "var(--color-surface-muted)",
            marginBottom: "var(--space-3)",
          }}
        >
          <input
            id="upload-material-file-input"
            type="file"
            accept=".pdf,.docx,.pptx,.jpg,.jpeg,.png"
            onChange={(e) => handleFilePick(e.target.files?.[0])}
            style={{ display: "none" }}
          />
          {selectedFile ? (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-2)" }}>
              <span style={{ fontSize: "var(--text-xs)", fontWeight: 600, color: "var(--color-primary)", display: "inline-flex", alignItems: "center", gap: "6px" }}>
                <Paperclip size={14} aria-hidden="true" />
                {selectedFile.name} ({formatFileSize(selectedFile.size)})
              </span>
              <Button type="button" variant="secondary" size="sm" onClick={() => setSelectedFile(null)}>
                Remove File
              </Button>
            </div>
          ) : (
            <label htmlFor="upload-material-file-input" style={{ cursor: "pointer", display: "block", fontSize: "var(--text-xs)", color: "var(--color-primary)" }}>
              <Upload size={18} style={{ display: "block", margin: "0 auto 6px" }} aria-hidden="true" />
              <strong>Choose a document</strong> or drag and drop here (PDF, DOCX, PPTX, JPG, PNG up to 15 MB)
            </label>
          )}
        </div>

        {formError && (
          <div
            role="alert"
            style={{
              padding: "8px 12px",
              marginBottom: "var(--space-3)",
              borderRadius: "var(--radius-sm)",
              backgroundColor: "var(--color-danger-bg)",
              border: "1px solid var(--color-danger)",
              color: "var(--color-danger)",
              fontSize: "var(--text-xs)",
              display: "flex",
              alignItems: "center",
              gap: "6px",
            }}
          >
            <AlertCircle size={14} aria-hidden="true" />
            <span>{formError}</span>
          </div>
        )}

        <div style={{ marginBottom: "var(--space-3)" }}>
          <label htmlFor="upload-material-title" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
            Resource Title *
          </label>
          <input
            id="upload-material-title"
            type="text"
            required
            value={titleInput}
            onChange={(e) => setTitleInput(e.target.value)}
            placeholder="e.g. Calculus Integration Formula Compendium"
            style={{
              width: "100%",
              padding: "8px 12px",
              borderRadius: "var(--radius-sm)",
              border: "1px solid var(--color-border)",
              fontSize: "var(--text-xs)",
              backgroundColor: "var(--color-surface)",
            }}
          />
        </div>

        <div style={{ marginBottom: "var(--space-3)" }}>
          <span style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "6px" }}>
            Target Scope *
          </span>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
              gap: "8px",
            }}
          >
            <label
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: "8px",
                padding: "8px 10px",
                borderRadius: "var(--radius-sm)",
                border: scopeMode === "specific-batches" ? "1px solid var(--color-primary)" : "1px solid var(--color-border)",
                backgroundColor: scopeMode === "specific-batches" ? "var(--brand-limestone-subtle)" : "var(--color-surface-muted)",
                fontSize: "11px",
                cursor: "pointer",
              }}
            >
              <input
                type="radio"
                name="upload-target-scope"
                checked={scopeMode === "specific-batches"}
                onChange={() => handleScopeChange("specific-batches")}
              />
              <span><strong>Specific Batches</strong><br />Scoped to chosen batch enrollments</span>
            </label>
            {!isStrictBatchMode && (
              <label
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: "8px",
                  padding: "8px 10px",
                  borderRadius: "var(--radius-sm)",
                  border: scopeMode === "specific-class" ? "1px solid var(--color-primary)" : "1px solid var(--color-border)",
                  backgroundColor: scopeMode === "specific-class" ? "var(--brand-limestone-subtle)" : "var(--color-surface-muted)",
                  fontSize: "11px",
                  cursor: "pointer",
                }}
              >
                <input
                  type="radio"
                  name="upload-target-scope"
                  checked={scopeMode === "specific-class"}
                  onChange={() => handleScopeChange("specific-class")}
                />
                <span><strong>Specific Classes</strong><br />All batches matching subject in selected class</span>
              </label>
            )}
            {role === "academy-admin" && (
              <>
                <label
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "8px",
                    padding: "8px 10px",
                    borderRadius: "var(--radius-sm)",
                    border: scopeMode === "all-classes-batches" ? "1px solid var(--color-primary)" : "1px solid var(--color-border)",
                    backgroundColor: scopeMode === "all-classes-batches" ? "var(--brand-limestone-subtle)" : "var(--color-surface-muted)",
                    fontSize: "11px",
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="radio"
                    name="upload-target-scope"
                    checked={scopeMode === "all-classes-batches"}
                    onChange={() => handleScopeChange("all-classes-batches")}
                  />
                  <span><strong>All Classes - All Batches</strong><br />Visible to all enrolled cohorts permitted by audience</span>
                </label>
                {workspace.capabilities.supportsInstitutionWideMaterials && (
                  <label
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: "8px",
                      padding: "8px 10px",
                      borderRadius: "var(--radius-sm)",
                      border: scopeMode === "institution-wide" ? "1px solid var(--color-primary)" : "1px solid var(--color-border)",
                      backgroundColor: scopeMode === "institution-wide" ? "var(--brand-limestone-subtle)" : "var(--color-surface-muted)",
                      fontSize: "11px",
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="radio"
                      name="upload-target-scope"
                      checked={scopeMode === "institution-wide"}
                      onChange={() => handleScopeChange("institution-wide")}
                    />
                    <span><strong>Institution-Wide</strong><br />Academy-wide general circular or handbook</span>
                  </label>
                )}
              </>
            )}
          </div>
        </div>

        {scopeMode === "all-classes-batches" && (
          <div style={{ marginBottom: "var(--space-3)" }}>
            <label htmlFor="upload-material-subject-optional" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
              Topic / Subject Label (Optional - visible across All Classes &amp; All Batches)
            </label>
            <select
              id="upload-material-subject-optional"
              value={subjectInput}
              onChange={(e) => setSubjectInput(e.target.value)}
              style={{ width: "100%", padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", fontSize: "var(--text-xs)", backgroundColor: "var(--color-surface)" }}
            >
              <option value="All Subjects">All Subjects</option>
              {subjects.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
        )}

        {!isGlobalScope && (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "var(--space-3)", marginBottom: "var(--space-3)" }}>
              <div>
                <label htmlFor="upload-material-subject" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
                  Subject
                </label>
                <select
                  id="upload-material-subject"
                  value={subjectInput}
                  onChange={(e) => handleSubjectChange(e.target.value)}
                  style={{ width: "100%", padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", fontSize: "var(--text-xs)", backgroundColor: "var(--color-surface)" }}
                >
                  {subjects.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="upload-material-class" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
                  Class
                </label>
                <select
                  id="upload-material-class"
                  value={classInput}
                  onChange={(e) => handleClassChange(e.target.value)}
                  style={{ width: "100%", padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", fontSize: "var(--text-xs)", backgroundColor: "var(--color-surface)" }}
                >
                  {classes.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              {boards.length > 0 && (
                <div>
                  <label htmlFor="upload-material-board" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
                    Board
                  </label>
                  <select
                    id="upload-material-board"
                    value={boardInput}
                    onChange={(e) => setBoardInput(e.target.value)}
                    style={{ width: "100%", padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", fontSize: "var(--text-xs)", backgroundColor: "var(--color-surface)" }}
                  >
                    <option value="All Boards">All Boards</option>
                    {boards.map((b) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {scopeMode === "specific-batches" && (
              <div style={{ marginBottom: "var(--space-3)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
                  <span style={{ fontSize: "var(--text-xs)", fontWeight: 600 }}>
                    Target Batches *
                  </span>
                  {availableBatches.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setSelectedBatchIds(availableBatches.map((b) => b.id))}
                      style={{ background: "none", border: "none", fontSize: "11px", fontWeight: 600, color: "var(--color-accent)", cursor: "pointer" }}
                    >
                      Select All Matching ({availableBatches.length})
                    </button>
                  )}
                </div>
                {availableBatches.length === 0 ? (
                  <div style={{ padding: "8px 10px", borderRadius: "var(--radius-sm)", backgroundColor: "var(--color-surface-muted)", border: "1px solid var(--color-border-subtle)", fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                    No active batches match {subjectInput} ({classInput}). Switch Target Scope or select another subject/class.
                  </div>
                ) : (
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                      gap: "6px",
                      padding: "8px",
                      borderRadius: "var(--radius-sm)",
                      border: "1px solid var(--color-border)",
                      backgroundColor: "var(--color-surface-muted)",
                      maxHeight: "120px",
                      overflowY: "auto",
                    }}
                  >
                    {availableBatches.map((b) => (
                      <label
                        key={b.id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "6px",
                          fontSize: "11px",
                          color: "var(--color-primary)",
                          cursor: "pointer",
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={selectedBatchIds.includes(b.id)}
                          onChange={() => handleToggleBatchId(b.id)}
                        />
                        <span>{b.name} ({b.subjectName})</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "var(--space-3)", marginBottom: "var(--space-3)" }}>
          <div>
            <label htmlFor="upload-material-type" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
              Category
            </label>
            <select
              id="upload-material-type"
              value={typeInput}
              onChange={(e) => setTypeInput(e.target.value)}
              style={{ width: "100%", padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", fontSize: "var(--text-xs)", backgroundColor: "var(--color-surface)" }}
            >
              {resourceTypes.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="upload-material-audience" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
              Target Audience
            </label>
            <select
              id="upload-material-audience"
              value={audienceInput}
              onChange={(e) => setAudienceInput(e.target.value as MaterialAudienceRole)}
              style={{ width: "100%", padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", fontSize: "var(--text-xs)", backgroundColor: "var(--color-surface)" }}
            >
              {MATERIAL_AUDIENCE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
          {role === "academy-admin" && catalog && catalog.teachers.length > 0 && (
            <div>
              <label htmlFor="upload-material-faculty" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
                Author / Faculty
              </label>
              <select
                id="upload-material-faculty"
                value={facultyInput}
                onChange={(e) => setFacultyInput(e.target.value)}
                style={{ width: "100%", padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", fontSize: "var(--text-xs)", backgroundColor: "var(--color-surface)" }}
              >
                <option value="">Academy Administration</option>
                {catalog.teachers.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div style={{ marginBottom: "var(--space-3)" }}>
          <span style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "6px" }}>
            Publication Status *
          </span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-4)", fontSize: "var(--text-xs)" }}>
            <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", cursor: "pointer" }}>
              <input
                type="radio"
                name="upload-material-status"
                checked={statusInput === "published"}
                onChange={() => setStatusInput("published")}
              />
              <span><strong>Publish Now</strong> (Visible to matching audience)</span>
            </label>
            <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", cursor: "pointer" }}>
              <input
                type="radio"
                name="upload-material-status"
                checked={statusInput === "draft"}
                onChange={() => setStatusInput("draft")}
              />
              <span><strong>Save as Draft</strong> (Hidden from students &amp; parents)</span>
            </label>
          </div>
        </div>

        <div style={{ marginBottom: "var(--space-3)" }}>
          <label htmlFor="upload-material-notes" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
            Notes / Instructions {selectedFile ? "(Optional)" : "*"}
          </label>
          <textarea
            id="upload-material-notes"
            rows={3}
            value={descriptionInput}
            onChange={(e) => setDescriptionInput(e.target.value)}
            placeholder="Outline topics covered or study guidance..."
            style={{ width: "100%", padding: "8px 12px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", fontSize: "var(--text-xs)", backgroundColor: "var(--color-surface)" }}
          />
        </div>

        {isUploading && (
          <div
            role="status"
            style={{
              padding: "8px 12px",
              marginBottom: "var(--space-3)",
              borderRadius: "var(--radius-sm)",
              backgroundColor: "var(--brand-sage-light)",
              border: "1px solid var(--color-border)",
              fontSize: "var(--text-xs)",
              color: "var(--color-primary)",
              display: "flex",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <Loader2 size={14} aria-hidden="true" />
            <span>Uploading and saving study material securely...</span>
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)" }}>
          <Button type="button" variant="secondary" size="sm" disabled={isUploading} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="accent" size="sm" disabled={isUploading}>
            {isUploading ? "Saving..." : statusInput === "published" ? "Publish Material" : "Save Draft"}
          </Button>
        </div>
      </form>
    </ModalFrame>
  );
}

interface EditModalProps {
  item: StudyMaterialItem;
  role: UserRole;
  currentTeacherId?: string;
  batches: WorkspaceBatchSummary[];
  subjects: string[];
  classes: string[];
  resourceTypes: string[];
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export function StudyMaterialEditModal({
  item,
  role,
  currentTeacherId,
  batches,
  subjects,
  classes,
  resourceTypes,
  onClose,
  onSuccess,
}: EditModalProps) {
  const workspace = useWorkspace();
  const isStrictBatchMode = workspace.mode === "server";

  const initialScope = resolveMaterialScopeInfo(item).mode;
  const [titleInput, setTitleInput] = useState(item.title);
  const [scopeMode, setScopeMode] = useState<MaterialScopeMode>(initialScope);
  const [subjectInput, setSubjectInput] = useState(item.subject || subjects[0] || "Mathematics");
  const [classInput, setClassInput] = useState(item.classGrade || classes[0] || "Class X");
  const [batchIdInput, setBatchIdInput] = useState(
    item.batchId ?? batches.find((b) => b.name === item.batchName)?.id ?? ""
  );
  const [audienceInput, setAudienceInput] = useState<MaterialAudienceRole>(normalizeAudienceRole(item.audience));
  const [typeInput, setTypeInput] = useState<StudyMaterialType>(item.type);
  const [statusInput, setStatusInput] = useState<MaterialPublicationStatus>(item.status ?? "published");
  const [descriptionInput, setDescriptionInput] = useState(item.description ?? "");
  const [replacementFile, setReplacementFile] = useState<File | null>(null);
  const [removeExistingFile, setRemoveExistingFile] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const isGlobalScope = scopeMode === "institution-wide" || scopeMode === "all-classes-batches";

  const availableBatches = getScopedBatchesForMaterialForm(batches, role, currentTeacherId, {
    subject: subjectInput,
    classGrade: classInput,
  });

  const handleEditScopeChange = (nextScope: MaterialScopeMode) => {
    setScopeMode(nextScope);
    if (nextScope === "institution-wide" || nextScope === "all-classes-batches") {
      setBatchIdInput("");
      setClassInput("All Classes");
      if (nextScope === "institution-wide") setSubjectInput("All Subjects");
      return;
    }
    const nextClass = classInput === "All Classes" ? (classes[0] ?? "Class X") : classInput;
    const nextSubject = subjectInput === "All Subjects" ? (subjects[0] ?? "Mathematics") : subjectInput;
    setClassInput(nextClass);
    setSubjectInput(nextSubject);
    if (nextScope === "specific-class") {
      setBatchIdInput("");
    } else {
      const matching = getScopedBatchesForMaterialForm(batches, role, currentTeacherId, {
        subject: nextSubject,
        classGrade: nextClass,
      });
      setBatchIdInput(matching[0]?.id ?? "");
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditError(null);
    if (!titleInput.trim()) {
      setEditError("Resource title cannot be empty.");
      return;
    }
    if (scopeMode === "specific-batches" && !batchIdInput) {
      setEditError("Select an active batch or choose another Target Scope.");
      return;
    }
    setSaving(true);
    const res = await workspace.updateAcademicPost({
      id: item.id,
      title: titleInput.trim(),
      body: descriptionInput.trim(),
      batchId: scopeMode === "specific-batches" ? batchIdInput : "",
      resourceType: String(typeInput).trim() || "PDF Notes",
      status: statusInput,
      audience: audienceInput,
      institutionWide: scopeMode === "institution-wide",
      allClassesBatches: scopeMode === "all-classes-batches",
      subjectName: scopeMode === "institution-wide" ? "All Subjects" : subjectInput,
      classGrade: isGlobalScope ? "All Classes" : classInput,
      removeFile: removeExistingFile && !replacementFile,
      file: replacementFile,
    });
    setSaving(false);
    if (!res.ok) {
      setEditError(res.error);
      return;
    }
    onSuccess(`Updated "${titleInput.trim()}".`);
  };

  return (
    <ModalFrame titleId="edit-material-modal-title" maxWidth="580px" onClose={onClose}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-4)" }}>
        <div>
          <h3 id="edit-material-modal-title" style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: "0 0 2px" }}>
            Edit Study Material
          </h3>
          <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: 0 }}>
            Update title, scope, visibility, audience, or attachment safely.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close edit modal"
          style={{ background: "transparent", border: "none", fontSize: "18px", color: "var(--color-neutral-dark)", cursor: "pointer", padding: "4px" }}
        >
          &times;
        </button>
      </div>

      <form onSubmit={handleSave}>
        {editError && (
          <div
            role="alert"
            style={{
              padding: "8px 12px",
              marginBottom: "var(--space-3)",
              borderRadius: "var(--radius-sm)",
              backgroundColor: "var(--color-danger-bg)",
              border: "1px solid var(--color-danger)",
              color: "var(--color-danger)",
              fontSize: "var(--text-xs)",
            }}
          >
            {editError}
          </div>
        )}

        <div style={{ marginBottom: "var(--space-3)" }}>
          <span style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
            Attachment
          </span>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", padding: "8px 10px", backgroundColor: "var(--color-surface-muted)", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border-subtle)", fontSize: "11px" }}>
            <span>
              <FileText size={13} style={{ display: "inline", verticalAlign: "middle", marginRight: "4px" }} aria-hidden="true" />
              {replacementFile
                ? `${replacementFile.name} (${formatFileSize(replacementFile.size)})`
                : removeExistingFile
                  ? "Existing attachment will be removed on save"
                  : item.fileName
                    ? `${item.fileName} (${item.size})`
                    : "No attachment"}
            </span>
            <div style={{ display: "flex", gap: "6px" }}>
              <label style={{ cursor: "pointer", fontWeight: 600, color: "var(--color-accent)", padding: "2px 6px", border: "1px solid var(--color-border)", borderRadius: "var(--radius-sm)" }}>
                {replacementFile ? "Change File" : "Replace File"}
                <input
                  type="file"
                  accept=".pdf,.docx,.pptx,.jpg,.jpeg,.png"
                  style={{ display: "none" }}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const v = validateStudyMaterialFile(f);
                    if (!v.isValid) {
                      setEditError(v.error ?? "Invalid file.");
                      return;
                    }
                    setEditError(null);
                    setRemoveExistingFile(false);
                    setReplacementFile(f);
                  }}
                />
              </label>
              {(item.hasPhysicalFile || replacementFile) && !removeExistingFile && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setReplacementFile(null);
                    if (item.hasPhysicalFile) setRemoveExistingFile(true);
                  }}
                >
                  Remove
                </Button>
              )}
            </div>
          </div>
        </div>

        <div style={{ marginBottom: "var(--space-3)" }}>
          <label htmlFor="edit-material-title" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
            Title *
          </label>
          <input
            id="edit-material-title"
            type="text"
            required
            value={titleInput}
            onChange={(e) => setTitleInput(e.target.value)}
            style={{ width: "100%", padding: "8px 12px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", fontSize: "var(--text-xs)", backgroundColor: "var(--color-surface)" }}
          />
        </div>

        <div style={{ marginBottom: "var(--space-3)" }}>
          <span style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
            Target Scope
          </span>
          <select
            aria-label="Edit target scope"
            value={scopeMode}
            onChange={(e) => handleEditScopeChange(e.target.value as MaterialScopeMode)}
            style={{ width: "100%", padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", fontSize: "var(--text-xs)", backgroundColor: "var(--color-surface)" }}
          >
            <option value="specific-batches">Specific Batches</option>
            {!isStrictBatchMode && <option value="specific-class">Specific Classes (All Batches in Class)</option>}
            {(role === "academy-admin" || scopeMode === "all-classes-batches") && (
              <option value="all-classes-batches">All Classes - All Batches</option>
            )}
            {(role === "academy-admin" && workspace.capabilities.supportsInstitutionWideMaterials) || scopeMode === "institution-wide" ? (
              <option value="institution-wide">Institution-Wide</option>
            ) : null}
          </select>
        </div>

        {scopeMode === "all-classes-batches" && (
          <div style={{ marginBottom: "var(--space-3)" }}>
            <label htmlFor="edit-material-subject-wide" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>Subject Label (Optional)</label>
            <select
              id="edit-material-subject-wide"
              value={subjectInput}
              onChange={(e) => setSubjectInput(e.target.value)}
              style={{ width: "100%", padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", fontSize: "var(--text-xs)", backgroundColor: "var(--color-surface)" }}
            >
              <option value="All Subjects">All Subjects</option>
              {subjects.map((s) => (<option key={s} value={s}>{s}</option>))}
            </select>
          </div>
        )}

        {!isGlobalScope && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "var(--space-3)", marginBottom: "var(--space-3)" }}>
            <div>
              <label htmlFor="edit-material-subject" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>Subject</label>
              <select
                id="edit-material-subject"
                value={subjectInput}
                onChange={(e) => setSubjectInput(e.target.value)}
                style={{ width: "100%", padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", fontSize: "var(--text-xs)", backgroundColor: "var(--color-surface)" }}
              >
                {subjects.map((s) => (<option key={s} value={s}>{s}</option>))}
              </select>
            </div>
            <div>
              <label htmlFor="edit-material-class" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>Class</label>
              <select
                id="edit-material-class"
                value={classInput}
                onChange={(e) => setClassInput(e.target.value)}
                style={{ width: "100%", padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", fontSize: "var(--text-xs)", backgroundColor: "var(--color-surface)" }}
              >
                {classes.map((c) => (<option key={c} value={c}>{c}</option>))}
              </select>
            </div>
            {scopeMode === "specific-batches" && (
              <div>
                <label htmlFor="edit-material-batch" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>Batch</label>
                <select
                  id="edit-material-batch"
                  value={batchIdInput}
                  onChange={(e) => setBatchIdInput(e.target.value)}
                  style={{ width: "100%", padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", fontSize: "var(--text-xs)", backgroundColor: "var(--color-surface)" }}
                >
                  <option value="">Select active batch...</option>
                  {availableBatches.map((b) => (<option key={b.id} value={b.id}>{b.name}</option>))}
                </select>
              </div>
            )}
          </div>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-3)", marginBottom: "var(--space-3)" }}>
          <div>
            <label htmlFor="edit-material-type" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>Category</label>
            <select
              id="edit-material-type"
              value={typeInput}
              onChange={(e) => setTypeInput(e.target.value)}
              style={{ width: "100%", padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", fontSize: "var(--text-xs)", backgroundColor: "var(--color-surface)" }}
            >
              {resourceTypes.map((t) => (<option key={t} value={t}>{t}</option>))}
            </select>
          </div>
          <div>
            <label htmlFor="edit-material-audience" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>Audience</label>
            <select
              id="edit-material-audience"
              value={audienceInput}
              onChange={(e) => setAudienceInput(e.target.value as MaterialAudienceRole)}
              style={{ width: "100%", padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", fontSize: "var(--text-xs)", backgroundColor: "var(--color-surface)" }}
            >
              {MATERIAL_AUDIENCE_OPTIONS.map((opt) => (<option key={opt.value} value={opt.value}>{opt.label}</option>))}
            </select>
          </div>
        </div>

        <div style={{ display: "flex", gap: "var(--space-4)", fontSize: "var(--text-xs)", marginBottom: "var(--space-3)" }}>
          <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", cursor: "pointer" }}>
            <input type="radio" name="edit-status" checked={statusInput === "published"} onChange={() => setStatusInput("published")} />
            <span><strong>Published</strong></span>
          </label>
          <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", cursor: "pointer" }}>
            <input type="radio" name="edit-status" checked={statusInput === "draft"} onChange={() => setStatusInput("draft")} />
            <span><strong>Draft</strong></span>
          </label>
        </div>

        <div style={{ marginBottom: "var(--space-4)" }}>
          <label htmlFor="edit-material-desc" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
            Notes / Instructions
          </label>
          <textarea
            id="edit-material-desc"
            rows={3}
            value={descriptionInput}
            onChange={(e) => setDescriptionInput(e.target.value)}
            style={{ width: "100%", padding: "8px 12px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", fontSize: "var(--text-xs)", backgroundColor: "var(--color-surface)" }}
          />
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)" }}>
          <Button type="button" variant="secondary" size="sm" disabled={saving} onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="accent" size="sm" disabled={saving}>
            {saving ? "Saving..." : "Save Changes"}
          </Button>
        </div>
      </form>
    </ModalFrame>
  );
}

interface DeleteModalProps {
  item: StudyMaterialItem;
  onClose: () => void;
  onDeleted: (message: string) => void;
}

export function StudyMaterialDeleteModal({ item, onClose, onDeleted }: DeleteModalProps) {
  const workspace = useWorkspace();
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleConfirm = async () => {
    setDeleting(true);
    setError(null);
    const res = await workspace.deleteAcademicPost(item.id);
    setDeleting(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onDeleted(`Removed "${item.title}" permanently.`);
  };

  return (
    <ModalFrame titleId="delete-material-modal-title" maxWidth="440px" onClose={onClose}>
      <h3 id="delete-material-modal-title" style={{ margin: "0 0 var(--space-2)", fontSize: "var(--text-base)", fontWeight: 700, color: "var(--color-danger)" }}>
        Delete Study Material?
      </h3>
      <p style={{ margin: "0 0 var(--space-3)", fontSize: "var(--text-xs)", color: "var(--color-primary)", lineHeight: 1.5 }}>
        This will permanently remove <strong>{item.title}</strong> ({item.subject} - {item.classGrade}) and its stored attachment.
      </p>
      {error && (
        <div role="alert" style={{ padding: "8px", marginBottom: "var(--space-3)", borderRadius: "var(--radius-sm)", backgroundColor: "var(--color-danger-bg)", color: "var(--color-danger)", fontSize: "var(--text-xs)" }}>
          {error}
        </div>
      )}
      <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)" }}>
        <Button type="button" variant="secondary" size="sm" disabled={deleting} onClick={onClose}>Cancel</Button>
        <Button
          type="button"
          variant="primary"
          size="sm"
          disabled={deleting}
          onClick={handleConfirm}
          style={{ backgroundColor: "var(--color-danger)", borderColor: "var(--color-danger)", color: "var(--brand-white)" }}
        >
          <Trash2 size={13} style={{ marginRight: "4px" }} aria-hidden="true" />
          {deleting ? "Deleting..." : "Confirm Delete"}
        </Button>
      </div>
    </ModalFrame>
  );
}

interface TypesModalProps {
  resourceTypes: string[];
  onClose: () => void;
  onUpdated: (message: string) => void;
}

export function StudyMaterialTypesModal({ resourceTypes, onClose, onUpdated }: TypesModalProps) {
  const workspace = useWorkspace();
  const [items, setItems] = useState<string[]>(resourceTypes);
  const [newType, setNewType] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const persistTypes = async (next: string[], msg: string) => {
    if (!workspace.saveResourceTypes) return;
    setSaving(true);
    setError(null);
    const res = await workspace.saveResourceTypes(next);
    setSaving(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setItems(res.data);
    onUpdated(msg);
  };

  return (
    <ModalFrame titleId="type-settings-modal-title" maxWidth="460px" onClose={onClose}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-3)" }}>
        <h3 id="type-settings-modal-title" style={{ margin: 0, fontSize: "var(--text-base)", fontWeight: 700, color: "var(--color-primary)" }}>
          Manage Resource Categories
        </h3>
        <button type="button" onClick={onClose} aria-label="Close category manager" style={{ background: "transparent", border: "none", fontSize: "18px", cursor: "pointer" }}>
          &times;
        </button>
      </div>

      <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: "0 0 var(--space-3)" }}>
        <Info size={13} style={{ display: "inline", verticalAlign: "middle", marginRight: "4px" }} aria-hidden="true" />
        Configure study material category tags used across Academy Admin and Faculty upload forms.
      </p>

      {error && (
        <div role="alert" style={{ padding: "8px", marginBottom: "var(--space-2)", borderRadius: "var(--radius-sm)", backgroundColor: "var(--color-danger-bg)", color: "var(--color-danger)", fontSize: "var(--text-xs)" }}>
          {error}
        </div>
      )}

      <div style={{ display: "flex", gap: "var(--space-2)", marginBottom: "var(--space-3)" }}>
        <input
          type="text"
          value={newType}
          onChange={(e) => setNewType(e.target.value)}
          placeholder="Add category (e.g. Lab Manual)"
          style={{ flex: 1, padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", fontSize: "var(--text-xs)" }}
        />
        <Button
          type="button"
          variant="accent"
          size="sm"
          disabled={saving || !newType.trim()}
          onClick={() => {
            const clean = newType.trim();
            if (!clean) return;
            const next = Array.from(new Set([...items, clean]));
            setNewType("");
            persistTypes(next, `Added category "${clean}".`);
          }}
        >
          Add
        </Button>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "6px", maxHeight: "220px", overflowY: "auto", marginBottom: "var(--space-4)" }}>
        {items.map((t) => (
          <div
            key={t}
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "6px 10px",
              borderRadius: "var(--radius-sm)",
              border: "1px solid var(--color-border-subtle)",
              backgroundColor: "var(--color-surface-muted)",
              fontSize: "var(--text-xs)",
            }}
          >
            <span>{t}</span>
            {items.length > 1 && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={saving}
                onClick={() => persistTypes(items.filter((x) => x !== t), `Removed category "${t}".`)}
              >
                Remove
              </Button>
            )}
          </div>
        ))}
      </div>

      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <Button type="button" variant="secondary" size="sm" onClick={onClose}>Done</Button>
      </div>
    </ModalFrame>
  );
}
