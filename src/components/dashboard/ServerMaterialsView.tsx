"use client";

import { useRef, useState } from "react";
import { Download, FileText, Pencil, Trash2, Upload } from "lucide-react";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";

export type ServerBatch = {
  id: string;
  name: string;
  subjectName?: string;
  className?: string;
  teacherName?: string;
};

export type ServerPost = {
  id: string;
  batchId: string | null;
  kind: string;
  title: string;
  body: string;
  audience: string;
  status: string;
  resourceType: string;
  fileName: string | null;
  mimeType: string | null;
  fileSizeBytes: number | null;
  hasFile: boolean;
  canManage: boolean;
  downloadUrl: string | null;
  dueOn: string | null;
  publishedAt: string;
  batchName: string | null;
  subjectName: string | null;
  className: string | null;
  authorName: string;
};

export type ServerSubmission = {
  id: string;
  postId: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  answerText: string;
  fileName: string | null;
  fileSizeBytes: number | null;
  hasFile: boolean;
  downloadUrl: string | null;
  status: string;
  feedback: string | null;
  submittedAt: string;
  reviewedAt: string | null;
};

const RESOURCE_TYPES = [
  "PDF Notes",
  "Formula Sheet",
  "Worksheet",
  "Practice Paper",
  "Assignment",
  "Handout",
];

const MAX_BYTES = 15 * 1024 * 1024;
const ALLOWED_EXT = [".pdf", ".docx", ".pptx", ".jpg", ".jpeg", ".png"];
const fieldStyle = {
  width: "100%",
  padding: "var(--space-3)",
  border: "1px solid var(--color-input-border)",
  borderRadius: "var(--radius-md)",
  background: "var(--color-surface)",
  color: "var(--color-primary)",
};

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function validateClientFile(file: File | null): string | null {
  if (!file) return null;
  if (file.size <= 0) return "Selected file is empty.";
  if (file.size > MAX_BYTES) return "File exceeds 15 MB limit.";
  const lower = file.name.toLowerCase();
  if (!ALLOWED_EXT.some((ext) => lower.endsWith(ext))) {
    return "Allowed formats: PDF, DOCX, PPTX, JPG, JPEG, PNG.";
  }
  return null;
}

export function ServerMaterialsView({
  role,
  batches,
  posts,
  submissions,
  currentBatch,
  filterBatch,
  onReload,
}: {
  role: "academy-admin" | "teacher" | "student" | "parent";
  batches: ServerBatch[];
  posts: ServerPost[];
  submissions: ServerSubmission[];
  currentBatch: string;
  filterBatch?: string;
  onReload: () => void;
}) {
  const isWriter = role === "teacher" || role === "academy-admin";
  const items = posts.filter((p) => p.kind === "material" || p.kind === "homework");

  const [kindFilter, setKindFilter] = useState<"all" | "material" | "homework">("all");
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const [uploadKind, setUploadKind] = useState<"material" | "homework">("material");
  const [uploadBatchOverride, setUploadBatchOverride] = useState<{ baseBatch: string; chosenBatch: string } | null>(null);
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadBody, setUploadBody] = useState("");
  const [uploadType, setUploadType] = useState("PDF Notes");
  const [uploadStatus, setUploadStatus] = useState<"published" | "draft">("published");
  const [uploadDueOn, setUploadDueOn] = useState("");
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const uploadFileInputRef = useRef<HTMLInputElement | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editBody, setEditBody] = useState("");
  const [editBatch, setEditBatch] = useState("");
  const [editType, setEditType] = useState("PDF Notes");
  const [editStatus, setEditStatus] = useState<"published" | "draft">("published");
  const [editDueOn, setEditDueOn] = useState("");
  const [editFile, setEditFile] = useState<File | null>(null);
  const [editRemoveFile, setEditRemoveFile] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [subAnswer, setSubAnswer] = useState<Record<string, string>>({});
  const [subFiles, setSubFiles] = useState<Record<string, File | null>>({});
  const [reviewFeedback, setReviewFeedback] = useState<Record<string, string>>({});

  const activeFilter = filterBatch !== undefined ? filterBatch : currentBatch;
  const effectiveBatch =
    uploadBatchOverride?.baseBatch === currentBatch
      ? uploadBatchOverride.chosenBatch
      : (currentBatch || batches[0]?.id || "");
  const batchScopedItems = items.filter((item) => !activeFilter || !item.batchId || item.batchId === activeFilter);
  const visible = batchScopedItems.filter((item) => kindFilter === "all" || item.kind === kindFilter);

  async function runDownload(url: string, fallbackName: string) {
    setErrorMessage("");
    try {
      const res = await fetch(url, { credentials: "same-origin", cache: "no-store" });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setErrorMessage(body?.error ?? (res.status === 404 ? "File is missing or unavailable in storage." : "Download denied or expired. Refresh the page and try again."));
        return;
      }
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = fallbackName || "resource";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(objectUrl), 500);
    } catch {
      setErrorMessage("Unable to download file right now.");
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setErrorMessage("");
    setStatusMessage("");
    const fileErr = validateClientFile(uploadFile);
    if (fileErr) {
      setErrorMessage(fileErr);
      return;
    }
    const formData = new FormData();
    formData.set("kind", uploadKind);
    formData.set("batchId", effectiveBatch);
    formData.set("title", uploadTitle.trim());
    formData.set("body", uploadBody.trim());
    formData.set("resourceType", uploadType);
    formData.set("status", uploadStatus);
    if (uploadKind === "homework" && uploadDueOn) formData.set("dueOn", uploadDueOn);
    if (uploadFile) formData.set("file", uploadFile);

    setBusy(true);
    try {
      const res = await fetch("/api/academic/materials", { method: "POST", body: formData, credentials: "same-origin" });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setErrorMessage(data?.error ?? "Upload failed. Check fields and file format.");
        return;
      }
      setUploadTitle("");
      setUploadBody("");
      setUploadDueOn("");
      setUploadFile(null);
      if (uploadFileInputRef.current) uploadFileInputRef.current.value = "";
      setStatusMessage(uploadStatus === "draft" ? "Saved as draft (hidden from students and parents)." : "Published to enrolled students and linked parents.");
      onReload();
    } catch {
      setErrorMessage("Upload failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function startEdit(item: ServerPost) {
    setEditingId(item.id);
    setEditTitle(item.title);
    setEditBody(item.body);
    setEditBatch(item.batchId || effectiveBatch);
    setEditType(item.resourceType || "PDF Notes");
    setEditStatus(item.status === "draft" ? "draft" : "published");
    setEditDueOn(item.dueOn ?? "");
    setEditFile(null);
    setEditRemoveFile(false);
    setErrorMessage("");
  }

  async function saveEdit(e: React.FormEvent, item: ServerPost) {
    e.preventDefault();
    if (busy) return;
    const fileErr = validateClientFile(editFile);
    if (fileErr) {
      setErrorMessage(fileErr);
      return;
    }
    const formData = new FormData();
    formData.set("id", item.id);
    formData.set("title", editTitle.trim());
    formData.set("body", editBody.trim());
    formData.set("batchId", editBatch);
    formData.set("resourceType", editType);
    formData.set("status", editStatus);
    if (item.kind === "homework") formData.set("dueOn", editDueOn);
    if (editRemoveFile) formData.set("removeFile", "true");
    if (editFile) formData.set("file", editFile);

    setBusy(true);
    setErrorMessage("");
    try {
      const res = await fetch("/api/academic/materials", { method: "PATCH", body: formData, credentials: "same-origin" });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setErrorMessage(data?.error ?? "Update failed.");
        return;
      }
      setEditingId(null);
      setStatusMessage("Resource updated.");
      onReload();
    } catch {
      setErrorMessage("Update failed.");
    } finally {
      setBusy(false);
    }
  }

  async function togglePublish(item: ServerPost) {
    if (busy) return;
    setBusy(true);
    setErrorMessage("");
    try {
      const nextStatus = item.status === "draft" ? "published" : "draft";
      const res = await fetch("/api/academic/materials", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ id: item.id, status: nextStatus }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setErrorMessage(data?.error ?? "Could not change publication status.");
        return;
      }
      setStatusMessage(nextStatus === "published" ? "Published to eligible students and parents." : "Moved to draft (hidden from students and parents).");
      onReload();
    } catch {
      setErrorMessage("Status change failed.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete(id: string) {
    if (busy) return;
    setBusy(true);
    setErrorMessage("");
    try {
      const res = await fetch(`/api/academic/materials?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setErrorMessage(data?.error ?? "Delete failed.");
        return;
      }
      setConfirmDeleteId(null);
      setStatusMessage("Resource deleted.");
      onReload();
    } catch {
      setErrorMessage("Delete failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleStudentSubmitHomework(postId: string, e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const file = subFiles[postId] ?? null;
    const fileErr = validateClientFile(file);
    if (fileErr) {
      setErrorMessage(fileErr);
      return;
    }
    const formData = new FormData();
    formData.set("postId", postId);
    formData.set("answerText", (subAnswer[postId] ?? "").trim());
    if (file) formData.set("file", file);

    setBusy(true);
    setErrorMessage("");
    try {
      const res = await fetch("/api/academic/homework", { method: "POST", body: formData, credentials: "same-origin" });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setErrorMessage(data?.error ?? "Homework submission failed.");
        return;
      }
      setSubAnswer((prev) => ({ ...prev, [postId]: "" }));
      setSubFiles((prev) => ({ ...prev, [postId]: null }));
      setStatusMessage("Homework submitted.");
      onReload();
    } catch {
      setErrorMessage("Homework submission failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleReviewSubmission(submissionId: string) {
    if (busy) return;
    const fb = (reviewFeedback[submissionId] ?? "").trim();
    if (!fb) {
      setErrorMessage("Enter feedback before marking homework as reviewed.");
      return;
    }
    setBusy(true);
    setErrorMessage("");
    try {
      const res = await fetch("/api/academic/homework", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ submissionId, feedback: fb }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setErrorMessage(data?.error ?? "Review failed.");
        return;
      }
      setStatusMessage("Homework review recorded.");
      onReload();
    } catch {
      setErrorMessage("Review failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: "grid", gap: "var(--space-6)" }}>
      <Card>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-3)" }}>
          <div>
            <h3 style={{ fontSize: "var(--text-lg)", margin: 0 }}>Study materials and homework ({visible.length})</h3>
            <p style={{ margin: "4px 0 0", fontSize: "var(--text-xs)", color: "var(--color-text-secondary)" }}>
              {role === "student" || role === "parent"
                ? "Showing published resources for enrolled active batches."
                : "Upload private PDF, DOCX, PPTX, or image resources and manage drafts or homework."}
            </p>
          </div>
          <div style={{ display: "flex", gap: "var(--space-2)" }}>
            <label htmlFor="server-kind-filter" style={{ fontSize: "var(--text-xs)", alignSelf: "center" }}>Filter</label>
            <select
              id="server-kind-filter"
              value={kindFilter}
              onChange={(e) => setKindFilter(e.target.value as "all" | "material" | "homework")}
              style={{ ...fieldStyle, width: "auto" }}
            >
              <option value="all">All ({batchScopedItems.length})</option>
              <option value="material">Study Materials</option>
              <option value="homework">Homework</option>
            </select>
          </div>
        </div>
        {statusMessage && <p role="status" style={{ marginTop: "var(--space-3)", color: "var(--color-success)" }}>{statusMessage}</p>}
        {errorMessage && <p role="alert" style={{ marginTop: "var(--space-3)", color: "var(--color-danger)" }}>{errorMessage}</p>}
      </Card>

      {isWriter && batches.length > 0 && (
        <Card>
          <h4 style={{ margin: "0 0 var(--space-3)", display: "flex", alignItems: "center", gap: "var(--space-2)" }}>
            <Upload size={16} aria-hidden="true" /> Upload study material or homework
          </h4>
          <form onSubmit={handleCreate} style={{ display: "grid", gap: "var(--space-3)" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "var(--space-3)" }}>
              <label>
                Category
                <select value={uploadKind} onChange={(e) => setUploadKind(e.target.value as "material" | "homework")} style={fieldStyle}>
                  <option value="material">Study Material</option>
                  <option value="homework">Homework</option>
                </select>
              </label>
              <label>
                Batch
                <select value={effectiveBatch} onChange={(e) => setUploadBatchOverride({ baseBatch: currentBatch, chosenBatch: e.target.value })} required style={fieldStyle}>
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}{b.subjectName ? ` (${b.subjectName})` : ""}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Resource type
                <select value={uploadType} onChange={(e) => setUploadType(e.target.value)} style={fieldStyle}>
                  {RESOURCE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </label>
              <label>
                Publication status
                <select value={uploadStatus} onChange={(e) => setUploadStatus(e.target.value as "published" | "draft")} style={fieldStyle}>
                  <option value="published">Published</option>
                  <option value="draft">Draft (hidden from students)</option>
                </select>
              </label>
            </div>
            <label>
              Title
              <input value={uploadTitle} onChange={(e) => setUploadTitle(e.target.value)} required maxLength={160} style={fieldStyle} />
            </label>
            <label>
              Description / Notes {uploadFile ? "(optional when file attached)" : ""}
              <textarea value={uploadBody} onChange={(e) => setUploadBody(e.target.value)} rows={3} maxLength={10000} style={fieldStyle} />
            </label>
            {uploadKind === "homework" && (
              <label>
                Due date (optional)
                <input type="date" value={uploadDueOn} onChange={(e) => setUploadDueOn(e.target.value)} style={fieldStyle} />
              </label>
            )}
            <label>
              Attachment (PDF, DOCX, PPTX, JPG, PNG up to 15 MB)
              <input
                ref={uploadFileInputRef}
                type="file"
                accept=".pdf,.docx,.pptx,.jpg,.jpeg,.png"
                onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                style={fieldStyle}
              />
            </label>
            <div>
              <Button type="submit" disabled={busy}>Save and {uploadStatus === "draft" ? "keep as draft" : "publish"}</Button>
            </div>
          </form>
        </Card>
      )}

      {visible.length === 0 ? (
        <Card>
          <p role="status">
            {role === "student" || role === "parent"
              ? "No published study materials or homework are available for your enrolled batches."
              : "No study materials or homework recorded for this selection."}
          </p>
        </Card>
      ) : (
        visible.map((item) => {
          const itemSubs = submissions.filter((s) => s.postId === item.id);
          return (
            <Card key={item.id}>
              {editingId === item.id ? (
                <form onSubmit={(e) => { void saveEdit(e, item); }} style={{ display: "grid", gap: "var(--space-3)" }}>
                  <h4>Edit resource</h4>
                  <label>Title<input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} required maxLength={160} style={fieldStyle} /></label>
                  <label>Batch<select value={editBatch} onChange={(e) => setEditBatch(e.target.value)} style={fieldStyle}>{batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
                  <label>Resource type<select value={editType} onChange={(e) => setEditType(e.target.value)} style={fieldStyle}>{RESOURCE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}</select></label>
                  <label>Status<select value={editStatus} onChange={(e) => setEditStatus(e.target.value as "published" | "draft")} style={fieldStyle}><option value="published">Published</option><option value="draft">Draft</option></select></label>
                  {item.kind === "homework" && (
                    <label>Due date<input type="date" value={editDueOn} onChange={(e) => setEditDueOn(e.target.value)} style={fieldStyle} /></label>
                  )}
                  <label>Description<textarea value={editBody} onChange={(e) => setEditBody(e.target.value)} rows={3} maxLength={10000} style={fieldStyle} /></label>
                  <label>Replace file (optional)<input type="file" accept=".pdf,.docx,.pptx,.jpg,.jpeg,.png" onChange={(e) => setEditFile(e.target.files?.[0] ?? null)} style={fieldStyle} /></label>
                  {item.hasFile && (
                    <label style={{ display: "flex", gap: "var(--space-2)", alignItems: "center" }}>
                      <input type="checkbox" checked={editRemoveFile} onChange={(e) => setEditRemoveFile(e.target.checked)} />
                      Remove current attachment ({item.fileName})
                    </label>
                  )}
                  <div style={{ display: "flex", gap: "var(--space-2)" }}>
                    <Button type="submit" disabled={busy}>Save changes</Button>
                    <Button type="button" variant="secondary" disabled={busy} onClick={() => setEditingId(null)}>Cancel</Button>
                  </div>
                </form>
              ) : (
                <article style={{ display: "grid", gap: "var(--space-3)", overflowWrap: "anywhere" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "var(--space-2)" }}>
                    <div>
                      <strong style={{ fontSize: "var(--text-base)" }}>{item.title}</strong>
                      <p style={{ margin: "2px 0", fontSize: "var(--text-xs)", color: "var(--color-text-secondary)" }}>
                        {item.kind === "homework" ? "Homework" : item.resourceType}
                        {item.batchName ? ` | ${item.batchName}` : ""}
                        {item.subjectName ? ` | ${item.subjectName}` : ""}
                        {item.className ? ` | ${item.className}` : ""}
                        {item.dueOn ? ` | Due ${item.dueOn}` : ""}
                        {isWriter ? ` | Status: ${item.status}` : ""}
                      </p>
                      <p style={{ margin: 0, fontSize: "11px", color: "var(--color-text-secondary)" }}>By {item.authorName}</p>
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
                      {item.hasFile && item.downloadUrl && (
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => { void runDownload(item.downloadUrl!, item.fileName || item.title); }}
                        >
                          <Download size={14} aria-hidden="true" /> Download {item.fileName} ({formatBytes(item.fileSizeBytes)})
                        </Button>
                      )}
                      {item.canManage && (
                        <>
                          <Button size="sm" variant="secondary" disabled={busy} onClick={() => { void togglePublish(item); }}>
                            {item.status === "draft" ? "Publish" : "Unpublish"}
                          </Button>
                          <Button size="sm" variant="secondary" disabled={busy} onClick={() => startEdit(item)}>
                            <Pencil size={13} aria-hidden="true" /> Edit
                          </Button>
                          {confirmDeleteId === item.id ? (
                            <>
                              <Button size="sm" variant="secondary" disabled={busy} onClick={() => { void confirmDelete(item.id); }}>
                                Confirm delete
                              </Button>
                              <Button size="sm" variant="ghost" disabled={busy} onClick={() => setConfirmDeleteId(null)}>
                                Cancel
                              </Button>
                            </>
                          ) : (
                            <Button size="sm" variant="ghost" disabled={busy} aria-label={`Delete ${item.title}`} onClick={() => setConfirmDeleteId(item.id)}>
                              <Trash2 size={14} aria-hidden="true" /> Delete
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                  {item.body && <p style={{ whiteSpace: "pre-wrap", margin: 0 }}>{item.body}</p>}
                  {!item.hasFile && item.fileName && (
                    <p role="alert" style={{ fontSize: "var(--text-xs)", color: "var(--color-warning)" }}>
                      <FileText size={13} aria-hidden="true" /> Attachment metadata recorded ({item.fileName}), but file object is missing from storage.
                    </p>
                  )}

                  {item.kind === "homework" && (
                    <div style={{ borderTop: "1px solid var(--color-border)", paddingTop: "var(--space-3)", display: "grid", gap: "var(--space-2)" }}>
                      {role === "student" && (
                        <>
                          {itemSubs[0] && (
                            <div style={{ padding: "var(--space-2)", background: "var(--color-surface-muted)", borderRadius: "var(--radius-sm)" }}>
                              <strong>Your submission ({itemSubs[0].status})</strong>
                              {itemSubs[0].answerText && <p style={{ margin: "4px 0" }}>{itemSubs[0].answerText}</p>}
                              {itemSubs[0].hasFile && itemSubs[0].downloadUrl && (
                                <Button size="sm" variant="secondary" onClick={() => { void runDownload(itemSubs[0].downloadUrl!, itemSubs[0].fileName || "submission"); }}>
                                  <Download size={13} aria-hidden="true" /> {itemSubs[0].fileName}
                                </Button>
                              )}
                              {itemSubs[0].feedback && <p style={{ margin: "4px 0" }}>Teacher feedback: {itemSubs[0].feedback}</p>}
                            </div>
                          )}
                          <form onSubmit={(e) => { void handleStudentSubmitHomework(item.id, e); }} style={{ display: "grid", gap: "var(--space-2)" }}>
                            <label>
                              {itemSubs[0] ? "Update homework submission" : "Submit homework"}
                              <textarea
                                value={subAnswer[item.id] ?? ""}
                                onChange={(e) => setSubAnswer((prev) => ({ ...prev, [item.id]: e.target.value }))}
                                rows={2}
                                maxLength={5000}
                                placeholder="Write your answer or summary"
                                style={fieldStyle}
                              />
                            </label>
                            <input
                              type="file"
                              accept=".pdf,.docx,.pptx,.jpg,.jpeg,.png"
                              aria-label={`Attach homework file for ${item.title}`}
                              onChange={(e) => setSubFiles((prev) => ({ ...prev, [item.id]: e.target.files?.[0] ?? null }))}
                            />
                            <div><Button size="sm" type="submit" disabled={busy}>Submit homework</Button></div>
                          </form>
                        </>
                      )}

                      {role === "parent" && (
                        <div>
                          {itemSubs[0] ? (
                            <p style={{ margin: 0, fontSize: "var(--text-xs)" }}>
                              Child submission status: <strong>{itemSubs[0].status}</strong>
                              {itemSubs[0].fileName ? ` | File: ${itemSubs[0].fileName}` : ""}
                              {itemSubs[0].feedback ? ` | Feedback: ${itemSubs[0].feedback}` : ""}
                            </p>
                          ) : (
                            <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--color-text-secondary)" }}>No submission recorded yet.</p>
                          )}
                        </div>
                      )}

                      {isWriter && (
                        <div style={{ display: "grid", gap: "var(--space-2)" }}>
                          <strong style={{ fontSize: "var(--text-xs)" }}>Student submissions ({itemSubs.length})</strong>
                          {itemSubs.length === 0 ? (
                            <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--color-text-secondary)" }}>No student submissions yet.</p>
                          ) : itemSubs.map((sub) => (
                            <div key={sub.id} style={{ padding: "var(--space-2)", border: "1px solid var(--color-border)", borderRadius: "var(--radius-sm)", display: "grid", gap: "var(--space-2)" }}>
                              <div>
                                <strong>{sub.studentName} ({sub.admissionNumber})</strong> - {sub.status}
                                {sub.answerText && <p style={{ margin: "4px 0" }}>{sub.answerText}</p>}
                                {sub.feedback && <p style={{ margin: "4px 0", fontSize: "var(--text-xs)" }}>Saved feedback: {sub.feedback}</p>}
                              </div>
                              <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)", alignItems: "center" }}>
                                {sub.hasFile && sub.downloadUrl && (
                                  <Button size="sm" variant="secondary" onClick={() => { void runDownload(sub.downloadUrl!, sub.fileName || "submission"); }}>
                                    <Download size={13} aria-hidden="true" /> {sub.fileName}
                                  </Button>
                                )}
                                <input
                                  aria-label={`Review feedback for ${sub.studentName}`}
                                  value={reviewFeedback[sub.id] ?? sub.feedback ?? ""}
                                  onChange={(e) => setReviewFeedback((prev) => ({ ...prev, [sub.id]: e.target.value }))}
                                  placeholder="Enter review feedback"
                                  maxLength={2000}
                                  style={{ ...fieldStyle, flex: "1 1 200px" }}
                                />
                                <Button size="sm" disabled={busy} onClick={() => { void handleReviewSubmission(sub.id); }}>
                                  Mark reviewed
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              )}
            </Card>
          );
        })
      )}
    </div>
  );
}
