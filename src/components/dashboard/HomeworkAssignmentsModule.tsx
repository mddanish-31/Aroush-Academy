"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  BookCheck,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Eye,
  Info,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import type { UserRole } from "@/types";
import { useWorkspace } from "@/lib/workspace";
import type {
  WorkspaceAcademicSnapshot,
  WorkspaceBatchSummary,
  WorkspaceHomeworkSubmission,
  WorkspacePostItem,
} from "@/lib/workspace";
import {
  EMPTY_PROTOTYPE_OVERRIDES,
  buildTimelineForAssignment,
  computeLearnerAssignmentStatus,
  computeSubmissionWorkflowStatus,
  doesMaterialMatchHomework,
  formatDueSummary,
  isDueSoon,
  isPastDue,
  postToHomeworkViewModel,
  type HomeworkAssignmentViewModel,
  type HomeworkSubmissionViewModel,
} from "@/lib/homeworkUiTypes";
import { kolkataToday } from "@/lib/workspace/money";
import { AssignmentCard } from "./homework/AssignmentCard";
import { AssignmentDetailPanel } from "./homework/AssignmentDetailPanel";
import { AssignmentFilters } from "./homework/AssignmentFilters";
import { AssignmentFormModal } from "./homework/AssignmentFormModal";
import { AssignmentStatusBadge } from "./homework/AssignmentStatusBadge";
import { AssignmentSummaryCards, type SummaryCardMetric } from "./homework/AssignmentSummaryCards";

interface HomeworkAssignmentsModuleProps {
  role: UserRole;
  currentTeacherId?: string;
  currentStudentId?: string;
  linkedChildren?: { id: string; name: string; label?: string }[];
  onSelectStudentId?: (studentId: string) => void;
}

export function HomeworkAssignmentsModule({
  role,
  currentTeacherId,
  currentStudentId,
  linkedChildren,
  onSelectStudentId,
}: HomeworkAssignmentsModuleProps) {
  const workspace = useWorkspace();
  const persistsToServer = workspace.capabilities.persistsToDatabase;
  const supportsExtendedFields = workspace.capabilities.supportsHomeworkExtendedFields;
  const supportsMarks = workspace.capabilities.supportsHomeworkMarks;
  const supportsArchive = workspace.capabilities.supportsHomeworkArchive;
  const supportsUnderReview = workspace.capabilities.supportsHomeworkUnderReview;
  const canAuthor = role === "academy-admin" || role === "teacher";
  const isUnlinkedLearner = (role === "student" || role === "parent") && !currentStudentId;

  const [snapshot, setSnapshot] = useState<WorkspaceAcademicSnapshot | null>(null);
  const [loading, setLoading] = useState(!isUnlinkedLearner);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const [inProgressPostIds, setInProgressPostIds] = useState<Record<string, boolean>>({});
  const overrides = useMemo(
    () => ({ ...EMPTY_PROTOTYPE_OVERRIDES, inProgressPostIds }),
    [inProgressPostIds]
  );

  const [adminView, setAdminView] = useState<"table" | "cards" | "by-batch" | "by-teacher">("table");
  const [activeBucket, setActiveBucket] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("ALL");
  const [batchFilter, setBatchFilter] = useState("ALL");
  const [teacherFilter, setTeacherFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [showArchived, setShowArchived] = useState(false);

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [formModalState, setFormModalState] = useState<{
    open: boolean;
    mode: "create" | "edit";
    target?: HomeworkAssignmentViewModel | null;
  }>({ open: false, mode: "create", target: null });
  const [detailAssignmentId, setDetailAssignmentId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HomeworkAssignmentViewModel | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [paginationState, setPaginationState] = useState<{
    homeworkCursor: string | null;
    submissionsCursor: string | null;
    submissionsPostCursor: string | null;
  }>({ homeworkCursor: null, submissionsCursor: null, submissionsPostCursor: null });
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    if (!deleteTarget) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !deleteBusy) {
        setDeleteTarget(null);
        setDeleteError(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [deleteTarget, deleteBusy]);

  const refresh = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (isUnlinkedLearner) return;
    const controller = new AbortController();
    let cancelled = false;
    const scopedStudentId = role === "parent" || role === "student" ? currentStudentId : undefined;

    const loadBoundedHomework = async () => {
      queueMicrotask(() => {
        if (!cancelled && !controller.signal.aborted) {
          setLoading(true);
          setLoadError(null);
        }
      });
      const MAX_AUTO_PAGES = 10;
      const firstRes = await workspace.readAcademic({
        studentId: scopedStudentId,
        signal: controller.signal,
      });
      if (cancelled || controller.signal.aborted) return;
      if (!firstRes.ok) {
        setLoading(false);
        setSnapshot(null);
        setPaginationState({ homeworkCursor: null, submissionsCursor: null, submissionsPostCursor: null });
        setLoadError(firstRes.error);
        return;
      }

      const postMap = new Map<string, WorkspacePostItem>();
      for (const p of firstRes.data.posts) postMap.set(p.id, p);
      const subMap = new Map<string, WorkspaceHomeworkSubmission>();
      for (const s of firstRes.data.submissions) subMap.set(s.id, s);

      let pageCount = 1;
      let activeHwPostCursor: string | null = null;
      let hwHasMore = Boolean(
        firstRes.data.postsPage?.byKind?.homework?.hasMore &&
          firstRes.data.postsPage.byKind.homework.nextCursor
      );
      let nextHwCursor = hwHasMore ? firstRes.data.postsPage?.byKind?.homework?.nextCursor ?? null : null;
      let subHasMore = Boolean(
        firstRes.data.submissionsPage?.hasMore && firstRes.data.submissionsPage.nextCursor
      );
      let nextSubCursor = subHasMore ? firstRes.data.submissionsPage?.nextCursor ?? null : null;

      while (pageCount < MAX_AUTO_PAGES && ((subHasMore && nextSubCursor) || (hwHasMore && nextHwCursor))) {
        if (subHasMore && nextSubCursor) {
          const nextSubRes = await workspace.readAcademic({
            studentId: scopedStudentId,
            postKind: "homework",
            ...(activeHwPostCursor ? { postsCursor: activeHwPostCursor } : {}),
            submissionsCursor: nextSubCursor,
            signal: controller.signal,
          });
          if (cancelled || controller.signal.aborted) return;
          if (!nextSubRes.ok) {
            setLoading(false);
            setSnapshot(null);
            setLoadError(nextSubRes.error);
            return;
          }
          for (const p of nextSubRes.data.posts) postMap.set(p.id, p);
          for (const s of nextSubRes.data.submissions) subMap.set(s.id, s);
          subHasMore = Boolean(
            nextSubRes.data.submissionsPage?.hasMore && nextSubRes.data.submissionsPage.nextCursor
          );
          nextSubCursor = subHasMore ? nextSubRes.data.submissionsPage?.nextCursor ?? null : null;
          pageCount += 1;
        } else if (hwHasMore && nextHwCursor) {
          activeHwPostCursor = nextHwCursor;
          const nextHwRes = await workspace.readAcademic({
            studentId: scopedStudentId,
            postKind: "homework",
            postsCursor: activeHwPostCursor,
            signal: controller.signal,
          });
          if (cancelled || controller.signal.aborted) return;
          if (!nextHwRes.ok) {
            setLoading(false);
            setSnapshot(null);
            setLoadError(nextHwRes.error);
            return;
          }
          for (const p of nextHwRes.data.posts) postMap.set(p.id, p);
          for (const s of nextHwRes.data.submissions) subMap.set(s.id, s);
          hwHasMore = Boolean(
            nextHwRes.data.postsPage?.byKind?.homework?.hasMore &&
              nextHwRes.data.postsPage.byKind.homework.nextCursor
          );
          nextHwCursor = hwHasMore ? nextHwRes.data.postsPage?.byKind?.homework?.nextCursor ?? null : null;
          subHasMore = Boolean(
            nextHwRes.data.submissionsPage?.hasMore && nextHwRes.data.submissionsPage.nextCursor
          );
          nextSubCursor = subHasMore ? nextHwRes.data.submissionsPage?.nextCursor ?? null : null;
          pageCount += 1;
        } else {
          break;
        }
      }

      setLoadError(null);
      setPaginationState({
        homeworkCursor: hwHasMore ? nextHwCursor : null,
        submissionsCursor: subHasMore ? nextSubCursor : null,
        submissionsPostCursor: subHasMore ? activeHwPostCursor : null,
      });
      setSnapshot({
        ...firstRes.data,
        posts: Array.from(postMap.values()),
        submissions: Array.from(subMap.values()),
      });
      setLoading(false);
    };

    void loadBoundedHomework();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [
    workspace,
    role,
    currentStudentId,
    currentTeacherId,
    isUnlinkedLearner,
    refreshTick,
  ]);

  const handleLoadMore = async () => {
    if (loadingMore || !snapshot) return;
    const { homeworkCursor, submissionsCursor, submissionsPostCursor } = paginationState;
    if (!submissionsCursor && !homeworkCursor) return;
    const scopedStudentId = role === "parent" || role === "student" ? currentStudentId : undefined;
    setLoadingMore(true);
    setActionError(null);
    const res = submissionsCursor
      ? await workspace.readAcademic({
          studentId: scopedStudentId,
          postKind: "homework",
          ...(submissionsPostCursor ? { postsCursor: submissionsPostCursor } : {}),
          submissionsCursor,
        })
      : await workspace.readAcademic({
          studentId: scopedStudentId,
          postKind: "homework",
          postsCursor: homeworkCursor ?? undefined,
        });
    setLoadingMore(false);
    if (!res.ok) {
      setActionError(res.error);
      return;
    }
    setSnapshot((prev) => {
      if (!prev) return prev;
      const postMap = new Map<string, WorkspacePostItem>(prev.posts.map((p) => [p.id, p]));
      for (const p of res.data.posts) postMap.set(p.id, p);
      const subMap = new Map<string, WorkspaceHomeworkSubmission>(prev.submissions.map((s) => [s.id, s]));
      for (const s of res.data.submissions) subMap.set(s.id, s);
      return {
        ...prev,
        posts: Array.from(postMap.values()),
        submissions: Array.from(subMap.values()),
      };
    });
    if (submissionsCursor) {
      const nextSub = res.data.submissionsPage?.hasMore ? res.data.submissionsPage.nextCursor : null;
      setPaginationState((prev) => ({
        ...prev,
        submissionsCursor: nextSub,
        submissionsPostCursor: nextSub ? prev.submissionsPostCursor : null,
      }));
    } else {
      const nextHw =
        res.data.postsPage?.byKind?.homework?.hasMore
          ? res.data.postsPage.byKind.homework.nextCursor
          : null;
      const nextSub = res.data.submissionsPage?.hasMore ? res.data.submissionsPage.nextCursor : null;
      setPaginationState({
        homeworkCursor: nextHw,
        submissionsCursor: nextSub,
        submissionsPostCursor: nextSub ? homeworkCursor : null,
      });
    }
  };

  useEffect(() => {
    if (!workspace.subscribeDemoChanges) return;
    return workspace.subscribeDemoChanges(() => {
      setRefreshTick((t) => t + 1);
    });
  }, [workspace]);

  const batchById = useMemo(() => {
    const map = new Map<string, WorkspaceBatchSummary>();
    for (const b of snapshot?.batches ?? []) map.set(b.id, b);
    return map;
  }, [snapshot?.batches]);

  const activeBatches = useMemo(
    () => (snapshot?.batches ?? []).filter((b) => !b.status || b.status === "active"),
    [snapshot?.batches]
  );

  const hasUpcomingOnly = (snapshot?.batches ?? []).length > 0 && activeBatches.length === 0;

  const allAssignments = useMemo<HomeworkAssignmentViewModel[]>(() => {
    if (!snapshot) return [];
    return snapshot.posts
      .filter((p) => p.kind === "homework")
      .map((p) => postToHomeworkViewModel(p, batchById, overrides));
  }, [snapshot, batchById, overrides]);

  const assignmentById = useMemo(() => {
    const map = new Map<string, HomeworkAssignmentViewModel>();
    for (const a of allAssignments) map.set(a.id, a);
    return map;
  }, [allAssignments]);

  const allSubmissions = useMemo<HomeworkSubmissionViewModel[]>(() => {
    const realRaw: WorkspaceHomeworkSubmission[] = snapshot?.submissions ?? [];
    const mappedReal: HomeworkSubmissionViewModel[] = realRaw.map((s) => {
      const hw = assignmentById.get(s.postId);
      const workflowStatus = computeSubmissionWorkflowStatus(
        s,
        hw ?? { dueOn: null, dueTime: "23:59" },
        overrides
      );
      const subVm: HomeworkSubmissionViewModel = {
        id: s.id,
        postId: s.postId,
        studentId: s.studentId,
        studentName: s.studentName,
        admissionNumber: s.admissionNumber,
        answerText: s.answerText,
        fileName: s.fileName,
        mimeType: s.mimeType,
        fileSizeBytes: s.fileSizeBytes,
        hasFile: s.hasFile,
        downloadUrl: s.downloadUrl,
        rawStatus: s.status,
        workflowStatus,
        feedback: s.feedback,
        marksAwarded: s.marksAwarded ?? null,
        reviewedByName: s.reviewedByName ?? null,
        history: s.history,
        submittedAt: s.submittedAt,
        reviewedAt: s.reviewedAt,
        updatedAt: s.updatedAt,
        version: s.version,
        isPersisted: true,
        timeline: [],
      };
      if (hw) subVm.timeline = buildTimelineForAssignment(hw, subVm);
      return subVm;
    });
    return mappedReal;
  }, [snapshot?.submissions, assignmentById, overrides]);

  const submissionsByPost = useMemo(() => {
    const map = new Map<string, HomeworkSubmissionViewModel[]>();
    for (const s of allSubmissions) {
      const arr = map.get(s.postId) ?? [];
      arr.push(s);
      map.set(s.postId, arr);
    }
    return map;
  }, [allSubmissions]);

  const today = kolkataToday();

  const summaryItems = useMemo<SummaryCardMetric[]>(() => {
    const activeList = allAssignments.filter((a) => !a.archived);
    if (role === "academy-admin") {
      const published = activeList.filter((a) => a.publicationStatus === "published");
      const drafts = activeList.filter((a) => a.publicationStatus === "draft");
      const pendingSubs = allSubmissions.filter((s) => s.workflowStatus !== "reviewed").length;
      const reviewedSubs = allSubmissions.filter((s) => s.workflowStatus === "reviewed").length;
      const overdueCount = published.filter((a) => isPastDue(a.dueOn, a.dueTime)).length;
      return [
        { key: "ALL", label: "Total Assignments", value: activeList.length },
        { key: "published", label: "Published", value: published.length, tone: "success" },
        { key: "draft", label: "Drafts", value: drafts.length, tone: "warning" },
        { key: "pending-review", label: "Pending Submissions", value: pendingSubs, tone: "accent" },
        { key: "reviewed-subs", label: "Reviewed Submissions", value: reviewedSubs, tone: "success" },
        { key: "overdue", label: "Overdue Assignments", value: overdueCount, tone: "danger" },
      ];
    }
    if (role === "teacher") {
      const published = activeList.filter((a) => a.publicationStatus === "published");
      const pendingReviews = allSubmissions.filter((s) => s.workflowStatus !== "reviewed").length;
      const overdueCount = published.filter((a) => isPastDue(a.dueOn, a.dueTime)).length;
      return [
        { key: "published", label: "Active Assignments", value: published.length, tone: "success" },
        { key: "ALL", label: "Total Submissions", value: allSubmissions.length },
        { key: "needs-review", label: "Pending Reviews", value: pendingReviews, tone: "accent" },
        { key: "overdue", label: "Overdue Deadlines", value: overdueCount, tone: "danger" },
      ];
    }
    let upcoming = 0;
    let dueSoonCount = 0;
    let pendingCount = 0;
    let submittedCount = 0;
    let overdueCount = 0;
    let reviewedCount = 0;
    for (const a of activeList) {
      const sub = (submissionsByPost.get(a.id) ?? [])[0];
      const st = computeLearnerAssignmentStatus(a, sub, overrides);
      if (st === "reviewed") reviewedCount += 1;
      else if (st === "submitted" || st === "submitted-late" || st === "under-review") submittedCount += 1;
      else if (st === "overdue") overdueCount += 1;
      else {
        pendingCount += 1;
        upcoming += 1;
        if (isDueSoon(a.dueOn, today)) dueSoonCount += 1;
      }
    }
    if (role === "parent") {
      const completionPct =
        activeList.length > 0
          ? Math.round(((submittedCount + reviewedCount) / activeList.length) * 100)
          : 0;
      return [
        { key: "pending", label: "Pending Submissions", value: pendingCount, tone: "warning" },
        { key: "overdue", label: "Overdue Work", value: overdueCount, tone: "danger" },
        { key: "completed", label: "Completed", value: submittedCount + reviewedCount, tone: "success" },
        { key: "reviewed", label: "Reviewed", value: reviewedCount, tone: "accent" },
        { key: "ALL", label: "Completion Rate", value: `${completionPct}%`, tone: "success" },
      ];
    }
    return [
      { key: "upcoming", label: "Upcoming", value: upcoming },
      { key: "due-soon", label: "Due Soon", value: dueSoonCount, tone: "warning" },
      { key: "submitted", label: "Submitted", value: submittedCount, tone: "accent" },
      { key: "overdue", label: "Overdue", value: overdueCount, tone: "danger" },
      { key: "reviewed", label: "Reviewed", value: reviewedCount, tone: "success" },
    ];
  }, [allAssignments, allSubmissions, role, submissionsByPost, overrides, today]);

  const bucketTabs = useMemo(() => {
    if (role === "academy-admin") {
      return [
        { key: "ALL", label: "All Active" },
        { key: "published", label: "Published" },
        { key: "draft", label: "Drafts" },
        { key: "overdue", label: "Overdue" },
      ];
    }
    if (role === "teacher") {
      return [
        { key: "ALL", label: "All Active" },
        { key: "published", label: "Published" },
        { key: "needs-review", label: "Needs Review" },
        { key: "draft", label: "Drafts" },
      ];
    }
    if (role === "parent") {
      return [
        { key: "ALL", label: "All" },
        { key: "upcoming", label: "Upcoming" },
        { key: "pending", label: "Pending" },
        { key: "completed", label: "Completed" },
        { key: "overdue", label: "Overdue" },
        { key: "reviewed", label: "Reviewed" },
      ];
    }
    return [
      { key: "ALL", label: "All" },
      { key: "upcoming", label: "Upcoming" },
      { key: "due-soon", label: "Due Soon" },
      { key: "submitted", label: "Submitted" },
      { key: "overdue", label: "Overdue" },
      { key: "reviewed", label: "Reviewed" },
    ];
  }, [role]);

  const filteredAssignments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allAssignments.filter((a) => {
      if (!showArchived && a.archived) return false;
      if (showArchived && !a.archived && activeBucket === "archived") return false;
      if (subjectFilter !== "ALL" && a.subjectName !== subjectFilter) return false;
      if (batchFilter !== "ALL" && a.batchId !== batchFilter && a.batchName !== batchFilter) return false;
      if (role === "academy-admin" && teacherFilter !== "ALL" && (a.teacherId ?? a.teacherName) !== teacherFilter) return false;

      const subs = submissionsByPost.get(a.id) ?? [];
      const learnerSub = subs[0];
      const learnerStatus = computeLearnerAssignmentStatus(a, learnerSub, overrides);
      const managerStatus = a.publicationStatus === "draft" ? "draft" : isPastDue(a.dueOn, a.dueTime) ? "overdue" : "published";

      if (statusFilter !== "ALL") {
        if (canAuthor && managerStatus !== statusFilter && !subs.some((s) => s.workflowStatus === statusFilter)) return false;
        if (!canAuthor && learnerStatus !== statusFilter) return false;
      }

      if (activeBucket !== "ALL") {
        if (activeBucket === "published" && a.publicationStatus !== "published") return false;
        if (activeBucket === "draft" && a.publicationStatus !== "draft") return false;
        if (activeBucket === "overdue" && !(canAuthor ? isPastDue(a.dueOn, a.dueTime) && a.publicationStatus === "published" : learnerStatus === "overdue")) return false;
        if (activeBucket === "needs-review" && !subs.some((s) => s.workflowStatus !== "reviewed")) return false;
        if (activeBucket === "pending-review" && !subs.some((s) => s.workflowStatus !== "reviewed")) return false;
        if (activeBucket === "reviewed-subs" && !subs.some((s) => s.workflowStatus === "reviewed")) return false;
        if (activeBucket === "upcoming" && (learnerStatus === "overdue" || learnerStatus === "reviewed" || learnerStatus === "submitted" || learnerStatus === "submitted-late" || learnerStatus === "under-review")) return false;
        if (activeBucket === "pending" && (learnerStatus === "reviewed" || learnerStatus === "submitted" || learnerStatus === "submitted-late" || learnerStatus === "under-review")) return false;
        if (activeBucket === "due-soon" && (!isDueSoon(a.dueOn, today) || learnerSub !== undefined)) return false;
        if (activeBucket === "submitted" && learnerStatus !== "submitted" && learnerStatus !== "submitted-late" && learnerStatus !== "under-review") return false;
        if (activeBucket === "completed" && learnerStatus !== "submitted" && learnerStatus !== "submitted-late" && learnerStatus !== "under-review" && learnerStatus !== "reviewed") return false;
        if (activeBucket === "reviewed" && learnerStatus !== "reviewed") return false;
      }

      if (q) {
        const hay = `${a.title} ${a.subjectName} ${a.className} ${a.batchName} ${a.teacherName} ${a.instructions}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    allAssignments,
    showArchived,
    activeBucket,
    subjectFilter,
    batchFilter,
    role,
    teacherFilter,
    submissionsByPost,
    overrides,
    statusFilter,
    canAuthor,
    today,
    searchQuery,
  ]);

  const filterSubjects = useMemo(
    () => Array.from(new Set((snapshot?.batches ?? []).map((b) => b.subjectName).filter(Boolean))),
    [snapshot?.batches]
  );

  const filterBatches = useMemo(
    () => (snapshot?.batches ?? []).map((b) => ({ value: b.id, label: `${b.name} (${b.subjectName})` })),
    [snapshot?.batches]
  );

  const filterTeachers = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of allAssignments) {
      map.set(a.teacherId ?? a.teacherName, a.teacherName);
    }
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [allAssignments]);

  const statusFilterOptions = useMemo(() => {
    if (canAuthor) {
      return [
        { value: "ALL", label: "All Statuses" },
        { value: "published", label: "Published" },
        { value: "draft", label: "Draft" },
        { value: "overdue", label: "Overdue Deadline" },
        { value: "submitted-late", label: "Submitted Late" },
        { value: "under-review", label: "Under Review" },
        { value: "reviewed", label: "Reviewed" },
      ];
    }
    return [
      { value: "ALL", label: "All Statuses" },
      { value: "not-started", label: "Not Started" },
      { value: "in-progress", label: "In Progress" },
      { value: "submitted", label: "Submitted" },
      { value: "submitted-late", label: "Submitted Late" },
      { value: "under-review", label: "Under Review" },
      { value: "reviewed", label: "Reviewed" },
      { value: "overdue", label: "Overdue" },
    ];
  }, [canAuthor]);

  const detailAssignment = detailAssignmentId ? assignmentById.get(detailAssignmentId) ?? null : null;

  const handleSaveAssignment = async (input: {
    id?: string;
    version?: string;
    title: string;
    instructions: string;
    batchId: string;
    dueOn: string;
    dueTime: string;
    maxMarks: number;
    submissionType: "text_and_file" | "file_only" | "text_only";
    status: "draft" | "published";
    file: File | null;
    removeFile: boolean;
  }) => {
    setActionError(null);
    setStatusMessage(null);
    const extendedFields = supportsExtendedFields
      ? {
          dueTime: input.dueTime,
          maxMarks: input.maxMarks,
          submissionType: input.submissionType,
        }
      : {};
    const res = input.id
      ? await workspace.updateAcademicPost({
          id: input.id,
          version: input.version,
          batchId: input.batchId,
          title: input.title,
          body: input.instructions,
          status: input.status,
          dueOn: input.dueOn,
          removeFile: input.removeFile,
          file: input.file,
          ...extendedFields,
        })
      : await workspace.uploadAcademicPost({
          kind: "homework",
          batchId: input.batchId,
          title: input.title,
          body: input.instructions,
          resourceType: "Assignment",
          status: input.status,
          dueOn: input.dueOn,
          file: input.file,
          ...extendedFields,
        });
    if (!res.ok) {
      if (res.reason === "conflict") {
        setActionError(res.error);
        refresh();
        return { ok: false, error: res.error, conflict: true };
      }
      return { ok: false, error: res.error };
    }
    setStatusMessage(
      persistsToServer
        ? input.id
          ? `Updated "${input.title}" in academy server records.`
          : `Saved "${input.title}" to academy server records.`
        : input.id
          ? `Updated "${input.title}" in Demo storage.`
          : `Saved "${input.title}" to Demo storage.`
    );
    refresh();
    return { ok: true };
  };

  const handleTogglePublish = async (a: HomeworkAssignmentViewModel) => {
    setActionError(null);
    const nextStatus = a.publicationStatus === "draft" ? "published" : "draft";
    setBusyId(a.id);
    const res = await workspace.updateAcademicPost({ id: a.id, status: nextStatus, version: a.version });
    setBusyId(null);
    if (!res.ok) {
      setActionError(res.error);
      if (res.reason === "conflict") refresh();
      return;
    }
    setStatusMessage(
      nextStatus === "published"
        ? `Published "${a.title}" to assigned batch.`
        : `Moved "${a.title}" back to Draft.`
    );
    refresh();
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleteBusy) return;
    const target = deleteTarget;
    if (!canAuthor || !target.canManage) {
      setDeleteError("You do not have permission to delete this assignment.");
      return;
    }
    setDeleteBusy(true);
    setDeleteError(null);
    setActionError(null);
    setBusyId(target.id);
    const res = await workspace.deleteAcademicPost(target.id);
    setBusyId(null);
    setDeleteBusy(false);
    if (!res.ok) {
      setDeleteError(res.error);
      return;
    }
    setDeleteTarget(null);
    setDetailAssignmentId((prev) => (prev === target.id ? null : prev));
    if (res.data.storageCleanupComplete === false) {
      setStatusMessage(
        `Deleted "${target.title}" from academy server records. Some stored attachments could not be removed from object storage.`
      );
    } else {
      setStatusMessage(
        persistsToServer
          ? `Deleted "${target.title}" from academy server records.`
          : `Deleted "${target.title}" from Demo storage.`
      );
    }
    refresh();
  };

  const handleToggleArchive = async (a: HomeworkAssignmentViewModel) => {
    if (!supportsArchive) {
      setActionError("Archiving homework requires a future server database migration.");
      return;
    }
    setActionError(null);
    const nextArchived = !a.archived;
    setBusyId(a.id);
    const res = await workspace.updateAcademicPost({ id: a.id, archived: nextArchived });
    setBusyId(null);
    if (!res.ok) {
      setActionError(res.error);
      return;
    }
    setStatusMessage(`${nextArchived ? "Archived" : "Restored"} "${a.title}".`);
    refresh();
  };

  const handleSubmitStudentWork = async (payload: {
    postId: string;
    answerText: string;
    file: File | null;
  }) => {
    const res = await workspace.submitHomework(payload);
    if (!res.ok) return { ok: false, error: res.error };
    setInProgressPostIds((prev) => ({ ...prev, [payload.postId]: false }));
    refresh();
    return {
      ok: true,
      message: persistsToServer
        ? "Homework submission uploaded and persisted to server."
        : "Homework submission saved to Demo storage across reloads and tabs.",
    };
  };

  const handleMarkUnderReview = async (submissionId: string) => {
    if (!supportsUnderReview) {
      setActionError("Under-review status transition requires a future server database migration.");
      return;
    }
    setActionError(null);
    const res = await workspace.reviewHomework({
      submissionId,
      status: "under-review",
    });
    if (!res.ok) {
      setActionError(res.error);
      return;
    }
    setStatusMessage("Submission marked Under Review.");
    refresh();
  };

  const handleSaveReview = async (input: {
    submissionId: string;
    feedback: string;
    marksAwarded: number | null;
    version?: string;
  }) => {
    const res = await workspace.reviewHomework({
      submissionId: input.submissionId,
      feedback: input.feedback,
      status: "reviewed",
      version: input.version,
      ...(supportsMarks ? { marksAwarded: input.marksAwarded } : {}),
    });
    if (!res.ok) {
      if (res.reason === "conflict") refresh();
      return { ok: false, error: res.error, conflict: res.reason === "conflict" };
    }
    refresh();
    return {
      ok: true,
      message: persistsToServer
        ? "Evaluation feedback persisted to academy server."
        : "Evaluation marks and feedback saved to Demo storage.",
    };
  };

  const handleDownloadResource = async (input: {
    id: string;
    downloadUrl?: string | null;
    fileName?: string | null;
    mimeType?: string | null;
    title: string;
    inline: boolean;
    scope?: "material" | "submission";
  }) => {
    setActionError(null);
    if (!input.downloadUrl) {
      setActionError("No downloadable file is attached to this record.");
      return;
    }
    const res = await workspace.downloadAcademicResource({
      id: input.id,
      downloadUrl: input.downloadUrl,
      fileName: input.fileName,
      mimeType: input.mimeType,
      inline: input.inline,
      scope: input.scope ?? "material",
      studentId: role === "parent" || role === "student" ? currentStudentId : undefined,
    });
    if (!res.ok) {
      setActionError(res.error);
      return;
    }
    if (res.data.objectUrl && typeof window !== "undefined") {
      if (input.inline) {
        window.open(res.data.objectUrl, "_blank", "noopener,noreferrer");
      } else if (typeof document !== "undefined") {
        const a = document.createElement("a");
        a.href = res.data.objectUrl;
        a.download = res.data.fileName || input.fileName || `${input.title}.pdf`;
        a.style.display = "none";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }
      if (workspace.mode === "server") {
        setTimeout(() => URL.revokeObjectURL(res.data.objectUrl!), 1500);
      }
    }
  };

  const groupedByBatch = useMemo(() => {
    const groups = new Map<string, HomeworkAssignmentViewModel[]>();
    for (const a of filteredAssignments) {
      const key = `${a.batchName} (${a.subjectName})`;
      const arr = groups.get(key) ?? [];
      arr.push(a);
      groups.set(key, arr);
    }
    return Array.from(groups.entries());
  }, [filteredAssignments]);

  const groupedByTeacher = useMemo(() => {
    const groups = new Map<string, HomeworkAssignmentViewModel[]>();
    for (const a of filteredAssignments) {
      const arr = groups.get(a.teacherName) ?? [];
      arr.push(a);
      groups.set(a.teacherName, arr);
    }
    return Array.from(groups.entries());
  }, [filteredAssignments]);

  const renderStatus = (a: HomeworkAssignmentViewModel) => {
    const subs = submissionsByPost.get(a.id) ?? [];
    if (canAuthor) {
      if (a.publicationStatus === "draft") return "draft" as const;
      if (isPastDue(a.dueOn, a.dueTime)) return "overdue" as const;
      return "published" as const;
    }
    return computeLearnerAssignmentStatus(a, subs[0], overrides);
  };

  if (isUnlinkedLearner) {
    return (
      <Card padding="lg" style={{ textAlign: "center", border: "1px solid var(--color-border)" }}>
        <ClipboardList size={32} style={{ margin: "0 auto 8px", color: "var(--color-neutral-dark)" }} aria-hidden="true" />
        <h2 style={{ margin: "0 0 6px", fontSize: "var(--text-base)", color: "var(--color-primary)" }}>
          {role === "parent" ? "No Linked Student Profile Found" : "Student Profile Setup Required"}
        </h2>
        <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
          {role === "parent"
            ? "Homework and assignment oversight becomes available once your guardian account is linked to a student record."
            : "Your enrollment setup is pending active batch linking before assignments can be displayed."}
        </p>
      </Card>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "var(--space-3)" }}>
        <div>
          <h2 style={{ margin: "0 0 4px", fontSize: "var(--text-xl)", fontWeight: 700, color: "var(--color-primary)", display: "flex", alignItems: "center", gap: "8px" }}>
            <BookCheck size={20} aria-hidden="true" />
            <span>Homework &amp; Assignments</span>
          </h2>
          <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
            {role === "academy-admin"
              ? "Institutional homework oversight across teachers, batches, deadlines, and review queues."
              : role === "teacher"
                ? "Create batch assignments, review student submissions, and provide structured grading feedback."
                : role === "parent"
                  ? `Read-only homework tracker for ${snapshot?.catalog?.student?.name ?? linkedChildren?.find((c) => c.id === currentStudentId)?.name ?? "your ward"}.`
                  : "Track deadlines, upload homework solutions, and review faculty feedback."}
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <Button type="button" variant="secondary" size="sm" onClick={refresh} aria-label="Refresh homework">
            <RefreshCw size={14} style={{ marginRight: "4px" }} aria-hidden="true" />
            Refresh
          </Button>
          {canAuthor && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={activeBatches.length === 0}
              onClick={() => setFormModalState({ open: true, mode: "create", target: null })}
            >
              <Plus size={14} style={{ marginRight: "4px" }} aria-hidden="true" />
              Create Assignment
            </Button>
          )}
        </div>
      </div>

      {canAuthor && hasUpcomingOnly && (
        <div
          role="note"
          style={{
            padding: "8px 12px",
            borderRadius: "var(--radius-sm)",
            backgroundColor: "var(--color-surface-muted)",
            border: "1px solid var(--color-border)",
            fontSize: "11px",
            color: "var(--color-primary)",
          }}
        >
          Only upcoming batches are currently assigned. Activate a batch in Academic Setup before assigning or editing homework.
        </div>
      )}

      <div
        role="note"
        style={{
          padding: "8px 12px",
          borderRadius: "var(--radius-sm)",
          backgroundColor: persistsToServer ? "var(--brand-sage-light)" : "var(--brand-limestone-subtle)",
          border: "1px solid var(--color-border)",
          fontSize: "11px",
          color: "var(--color-primary)",
          display: "flex",
          alignItems: "center",
          gap: "8px",
        }}
      >
        <Info size={14} aria-hidden="true" />
        <span>
          {persistsToServer
            ? "Connected to Academy Server Homework APIs for assignment creation, submissions, feedback, and signed attachment downloads. Due time, max marks, submission mode, under-review transitions, marks, and archiving remain deferred pending a future database migration."
            : "Demo Mode Persistence Active: Homework assignments, attachments, submissions, submission history, marks, feedback, and archive states persist locally across reloads and browser tabs."}
        </span>
      </div>

      {statusMessage && (
        <div role="status" style={{ padding: "10px 14px", borderRadius: "var(--radius-sm)", backgroundColor: "var(--color-success-bg)", border: "1px solid var(--color-success-border)", color: "var(--color-success)", fontSize: "var(--text-xs)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <CheckCircle2 size={14} aria-hidden="true" />
            <span>{statusMessage}</span>
          </span>
          <button type="button" onClick={() => setStatusMessage(null)} aria-label="Dismiss status message" style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-success)", display: "inline-flex", alignItems: "center", padding: "2px" }}>
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      )}

      {actionError && (
        <div role="alert" style={{ padding: "10px 14px", borderRadius: "var(--radius-sm)", backgroundColor: "var(--color-danger-bg)", border: "1px solid var(--color-danger-border)", color: "var(--color-danger)", fontSize: "var(--text-xs)", display: "flex", alignItems: "center", gap: "6px" }}>
          <AlertCircle size={14} aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      )}

      {loading ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "var(--space-3)" }} aria-busy="true">
          {[1, 2, 3].map((slot) => (
            <Card key={slot} padding="lg" style={{ border: "1px solid var(--color-border)", opacity: 0.7 }}>
              <div style={{ height: "14px", width: "45%", backgroundColor: "var(--color-surface-muted)", borderRadius: "var(--radius-sm)", marginBottom: "10px" }} />
              <div style={{ height: "18px", width: "80%", backgroundColor: "var(--color-surface-muted)", borderRadius: "var(--radius-sm)", marginBottom: "8px" }} />
              <div style={{ height: "12px", width: "60%", backgroundColor: "var(--color-surface-muted)", borderRadius: "var(--radius-sm)" }} />
            </Card>
          ))}
        </div>
      ) : loadError ? (
        <Card padding="lg" style={{ border: "1px solid var(--color-danger-border)", backgroundColor: "var(--color-danger-bg)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
            <span style={{ fontSize: "var(--text-xs)", color: "var(--color-danger)" }}>
              <strong>Unable to load assignments:</strong> {loadError}
            </span>
            <Button type="button" variant="primary" size="sm" onClick={refresh}>Retry</Button>
          </div>
        </Card>
      ) : (
        <>
          <AssignmentSummaryCards
            items={summaryItems}
            activeKey={activeBucket}
            onSelectMetric={(key) => setActiveBucket(key)}
          />

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px" }}>
              <div role="tablist" aria-label="Assignment lifecycle tabs" style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                {bucketTabs.map((t) => {
                  const selected = activeBucket === t.key;
                  return (
                    <button
                      key={t.key}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActiveBucket(t.key)}
                      style={{
                        padding: "6px 12px",
                        borderRadius: "var(--radius-sm)",
                        border: selected ? "1px solid var(--color-primary)" : "1px solid var(--color-border)",
                        backgroundColor: selected ? "var(--color-primary)" : "var(--color-surface)",
                        color: selected ? "var(--brand-white)" : "var(--color-primary)",
                        fontSize: "var(--text-xs)",
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>
              {canAuthor && supportsArchive && (
                <button
                  type="button"
                  aria-pressed={showArchived}
                  onClick={() => setShowArchived((v) => !v)}
                  style={{
                    padding: "6px 12px",
                    borderRadius: "var(--radius-sm)",
                    border: showArchived ? "1px solid var(--color-accent)" : "1px solid var(--color-border)",
                    backgroundColor: showArchived ? "var(--brand-limestone-subtle)" : "var(--color-surface)",
                    color: "var(--color-primary)",
                    fontSize: "var(--text-xs)",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {showArchived ? "Hiding Unarchived Only: ON" : "Include Archived"}
                </button>
              )}
            </div>

            {role === "academy-admin" && (
              <div role="group" aria-label="Admin assignment views" style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                {(
                  [
                    ["table", "Table View"],
                    ["cards", "Cards View"],
                    ["by-batch", "Batch-Wise"],
                    ["by-teacher", "Teacher-Wise"],
                  ] as const
                ).map(([modeKey, label]) => (
                  <button
                    key={modeKey}
                    type="button"
                    onClick={() => setAdminView(modeKey)}
                    aria-pressed={adminView === modeKey}
                    style={{
                      padding: "5px 10px",
                      borderRadius: "var(--radius-sm)",
                      border: adminView === modeKey ? "1px solid var(--color-accent)" : "1px solid var(--color-border)",
                      backgroundColor: adminView === modeKey ? "var(--brand-brick)" : "var(--color-surface)",
                      color: adminView === modeKey ? "var(--brand-white)" : "var(--color-primary)",
                      fontSize: "11px",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <AssignmentFilters
            role={role}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
            statusOptions={statusFilterOptions}
            subjectFilter={subjectFilter}
            onSubjectFilterChange={setSubjectFilter}
            subjects={filterSubjects}
            batchFilter={batchFilter}
            onBatchFilterChange={setBatchFilter}
            batches={filterBatches}
            teacherFilter={teacherFilter}
            onTeacherFilterChange={setTeacherFilter}
            teachers={filterTeachers}
            linkedChildren={linkedChildren}
            selectedStudentId={currentStudentId}
            onSelectStudentId={onSelectStudentId}
            hasActiveFilters={
              searchQuery.trim() !== "" ||
              subjectFilter !== "ALL" ||
              batchFilter !== "ALL" ||
              teacherFilter !== "ALL" ||
              statusFilter !== "ALL" ||
              activeBucket !== "ALL"
            }
            onReset={() => {
              setSearchQuery("");
              setSubjectFilter("ALL");
              setBatchFilter("ALL");
              setTeacherFilter("ALL");
              setStatusFilter("ALL");
              setActiveBucket("ALL");
            }}
          />

          {filteredAssignments.length === 0 ? (
            <Card padding="lg" style={{ textAlign: "center", border: "1px dashed var(--color-border)" }}>
              <ClipboardList size={28} style={{ margin: "0 auto 8px", color: "var(--color-neutral-dark)" }} aria-hidden="true" />
              <h3 style={{ margin: "0 0 4px", fontSize: "var(--text-sm)", color: "var(--color-primary)" }}>
                No matching homework assignments
              </h3>
              <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
                {canAuthor
                  ? "Use Create Assignment to assign new homework to an authorized batch."
                  : "Adjust your filters or check back when faculty publishes new homework."}
              </p>
            </Card>
          ) : role === "academy-admin" && adminView === "table" ? (
            <Card padding="md" style={{ border: "1px solid var(--color-border)", overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", minWidth: "880px", fontSize: "var(--text-xs)" }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid var(--color-border)", textAlign: "left", color: "var(--color-neutral-dark)" }}>
                    <th style={{ padding: "8px" }}>Assignment Title</th>
                    <th style={{ padding: "8px" }}>Subject</th>
                    <th style={{ padding: "8px" }}>Class</th>
                    <th style={{ padding: "8px" }}>Batch</th>
                    <th style={{ padding: "8px" }}>Teacher</th>
                    <th style={{ padding: "8px" }}>Due Date</th>
                    <th style={{ padding: "8px" }}>Submissions</th>
                    <th style={{ padding: "8px" }}>Pending</th>
                    <th style={{ padding: "8px" }}>Status</th>
                    <th style={{ padding: "8px" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAssignments.map((a) => {
                    const subs = submissionsByPost.get(a.id) ?? [];
                    const pending = subs.filter((s) => s.workflowStatus !== "reviewed").length;
                    return (
                      <tr key={a.id} style={{ borderBottom: "1px solid var(--color-border-subtle)" }}>
                        <td style={{ padding: "8px", fontWeight: 600, color: "var(--color-primary)" }}>
                          {a.title}
                          {a.isPrototypeOnly && <span style={{ marginLeft: "6px" }}><Badge variant="accent" size="sm">UI Preview</Badge></span>}
                        </td>
                        <td style={{ padding: "8px" }}>{a.subjectName}</td>
                        <td style={{ padding: "8px" }}>{a.className || "-"}</td>
                        <td style={{ padding: "8px" }}>{a.batchName}</td>
                        <td style={{ padding: "8px" }}>{a.teacherName}</td>
                        <td style={{ padding: "8px" }}>{formatDueSummary(a.dueOn, a.dueTime)}</td>
                        <td style={{ padding: "8px" }}>{subs.length}</td>
                        <td style={{ padding: "8px" }}>{pending}</td>
                        <td style={{ padding: "8px" }}><AssignmentStatusBadge status={renderStatus(a)} /></td>
                        <td style={{ padding: "8px" }}>
                          <div style={{ display: "flex", gap: "4px", flexWrap: "wrap" }}>
                            <Button type="button" variant="secondary" size="sm" onClick={() => setDetailAssignmentId(a.id)} aria-label={`Inspect ${a.title}`}>
                              <Eye size={12} aria-hidden="true" />
                            </Button>
                            {canAuthor && a.canManage && (
                              <>
                                <Button type="button" variant="secondary" size="sm" onClick={() => setFormModalState({ open: true, mode: "edit", target: a })} aria-label={`Edit ${a.title}`}>
                                  <Edit3 size={12} aria-hidden="true" />
                                </Button>
                                <Button type="button" variant="secondary" size="sm" disabled={busyId === a.id} onClick={() => handleTogglePublish(a)}>
                                  {a.publicationStatus === "draft" ? "Publish" : "Unpublish"}
                                </Button>
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  disabled={busyId === a.id}
                                  aria-label={`Delete ${a.title}`}
                                  onClick={() => {
                                    setDeleteError(null);
                                    setDeleteTarget(a);
                                  }}
                                  style={{ color: "var(--color-danger)", borderColor: "var(--color-danger-border)" }}
                                >
                                  <Trash2 size={12} aria-hidden="true" />
                                </Button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Card>
          ) : role === "academy-admin" && (adminView === "by-batch" || adminView === "by-teacher") ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
              {(adminView === "by-batch" ? groupedByBatch : groupedByTeacher).map(([groupName, groupItems]) => (
                <section key={groupName} style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
                  <h3 style={{ margin: 0, fontSize: "var(--text-sm)", fontWeight: 700, color: "var(--color-primary)" }}>
                    {groupName} ({groupItems.length})
                  </h3>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(290px, 1fr))", gap: "var(--space-3)" }}>
                    {groupItems.map((a) => {
                      const subs = submissionsByPost.get(a.id) ?? [];
                      return (
                        <AssignmentCard
                          key={a.id}
                          role={role}
                          assignment={a}
                          displayStatus={renderStatus(a)}
                          totalSubmissionsCount={subs.length}
                          pendingReviewsCount={subs.filter((s) => s.workflowStatus !== "reviewed").length}
                          busy={busyId === a.id}
                          showMaxMarks={supportsExtendedFields}
                          onInspect={() => setDetailAssignmentId(a.id)}
                          onEdit={() => setFormModalState({ open: true, mode: "edit", target: a })}
                          onTogglePublish={() => handleTogglePublish(a)}
                          onToggleArchive={supportsArchive ? () => handleToggleArchive(a) : undefined}
                          onDelete={
                            canAuthor && a.canManage
                              ? () => {
                                  setDeleteError(null);
                                  setDeleteTarget(a);
                                }
                              : undefined
                          }
                        />
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(290px, 1fr))", gap: "var(--space-3)" }}>
              {filteredAssignments.map((a) => {
                const subs = submissionsByPost.get(a.id) ?? [];
                return (
                  <AssignmentCard
                    key={a.id}
                    role={role}
                    assignment={a}
                    displayStatus={renderStatus(a)}
                    studentSubmission={!canAuthor ? subs[0] : undefined}
                    totalSubmissionsCount={subs.length}
                    pendingReviewsCount={subs.filter((s) => s.workflowStatus !== "reviewed").length}
                    busy={busyId === a.id}
                    showMaxMarks={supportsExtendedFields}
                    onInspect={() => setDetailAssignmentId(a.id)}
                    onEdit={a.canManage ? () => setFormModalState({ open: true, mode: "edit", target: a }) : undefined}
                    onTogglePublish={a.canManage ? () => handleTogglePublish(a) : undefined}
                    onToggleArchive={a.canManage && supportsArchive ? () => handleToggleArchive(a) : undefined}
                    onDelete={
                      canAuthor && a.canManage
                        ? () => {
                            setDeleteError(null);
                            setDeleteTarget(a);
                          }
                        : undefined
                    }
                  />
                );
              })}
            </div>
          )}
        </>
      )}

      {(paginationState.homeworkCursor || paginationState.submissionsCursor) && (
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "8px",
            padding: "10px 14px",
            borderRadius: "var(--radius-sm)",
            border: "1px solid var(--color-border)",
            backgroundColor: "var(--color-surface-muted)",
            fontSize: "var(--text-xs)",
          }}
        >
          <span>More assignments or submissions are available on the server.</span>
          <Button type="button" variant="secondary" size="sm" disabled={loadingMore} onClick={() => void handleLoadMore()}>
            {loadingMore ? "Loading..." : "Load More"}
          </Button>
        </div>
      )}

      {formModalState.open && (
        <AssignmentFormModal
          mode={formModalState.mode}
          initial={formModalState.target}
          batches={activeBatches}
          persistsToServer={persistsToServer}
          supportsExtendedFields={supportsExtendedFields}
          onClose={() => setFormModalState({ open: false, mode: "create", target: null })}
          onSave={handleSaveAssignment}
        />
      )}

      {detailAssignment && (
        <AssignmentDetailPanel
          role={role}
          assignment={detailAssignment}
          displayStatus={renderStatus(detailAssignment)}
          submissions={submissionsByPost.get(detailAssignment.id) ?? []}
          studentSubmission={!canAuthor ? (submissionsByPost.get(detailAssignment.id) ?? [])[0] : undefined}
          roster={
            snapshot?.batchRosters && detailAssignment.batchId
              ? snapshot.batchRosters.filter((r) => r.batchId === detailAssignment.batchId)
              : snapshot?.roster ?? []
          }
          linkedMaterials={(snapshot?.posts ?? []).filter((p) =>
            doesMaterialMatchHomework(p, detailAssignment)
          )}
          persistsToServer={persistsToServer}
          supportsMarks={supportsMarks}
          supportsUnderReview={supportsUnderReview}
          supportsExtendedFields={supportsExtendedFields}
          isUpcomingBatch={Boolean(detailAssignment.batchId && batchById.get(detailAssignment.batchId)?.status === "upcoming")}
          busy={busyId === detailAssignment.id}
          downloadError={actionError}
          onClose={() => {
            setDetailAssignmentId(null);
            setActionError(null);
          }}
          onEdit={
            detailAssignment.canManage
              ? () => {
                  const target = detailAssignment;
                  setDetailAssignmentId(null);
                  setFormModalState({ open: true, mode: "edit", target });
                }
              : undefined
          }
          onTogglePublish={detailAssignment.canManage ? () => handleTogglePublish(detailAssignment) : undefined}
          onToggleArchive={detailAssignment.canManage && supportsArchive ? () => handleToggleArchive(detailAssignment) : undefined}
          onDelete={
            canAuthor && detailAssignment.canManage
              ? () => {
                  setDeleteError(null);
                  setDeleteTarget(detailAssignment);
                }
              : undefined
          }
          onDownloadResource={handleDownloadResource}
          onDraftTyping={() =>
            setInProgressPostIds((prev) => ({
              ...prev,
              [detailAssignment.id]: true,
            }))
          }
          onSubmitWork={handleSubmitStudentWork}
          onMarkUnderReview={handleMarkUnderReview}
          onSaveReview={handleSaveReview}
        />
      )}

      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="hw-delete-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deleteBusy) {
              setDeleteTarget(null);
              setDeleteError(null);
            }
          }}
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "var(--color-overlay)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 220,
            padding: "var(--space-4)",
          }}
        >
          <div
            style={{
              backgroundColor: "var(--color-surface)",
              borderRadius: "var(--radius-lg)",
              maxWidth: "460px",
              width: "100%",
              padding: "var(--space-6)",
              boxShadow: "var(--shadow-lg)",
              border: "1px solid var(--color-border)",
            }}
          >
            <h3 id="hw-delete-modal-title" style={{ margin: "0 0 8px", fontSize: "var(--text-base)", fontWeight: 700, color: "var(--color-danger)" }}>
              Delete Homework Assignment?
            </h3>
            <p style={{ margin: "0 0 10px", fontSize: "var(--text-xs)", color: "var(--color-primary)", lineHeight: 1.5 }}>
              Are you sure you want to remove <strong>{deleteTarget.title}</strong> ({deleteTarget.subjectName} - {deleteTarget.batchName})?
            </p>
            <p style={{ margin: "0 0 14px", fontSize: "11px", color: "var(--color-neutral-dark)", lineHeight: 1.45 }}>
              {(submissionsByPost.get(deleteTarget.id) ?? []).length > 0
                ? `This assignment currently has ${(submissionsByPost.get(deleteTarget.id) ?? []).length} linked student submission(s). Deleting it removes it from all portals and clears stored worksheet and submission files.`
                : "This assignment and any attached worksheet file will be removed across all portals."}
            </p>
            {deleteError && (
              <div
                role="alert"
                style={{
                  padding: "8px 10px",
                  marginBottom: "12px",
                  borderRadius: "var(--radius-sm)",
                  backgroundColor: "var(--color-danger-bg)",
                  border: "1px solid var(--color-danger-border)",
                  color: "var(--color-danger)",
                  fontSize: "var(--text-xs)",
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                }}
              >
                <AlertCircle size={14} aria-hidden="true" />
                <span>{deleteError}</span>
              </div>
            )}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)" }}>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={deleteBusy}
                onClick={() => {
                  setDeleteTarget(null);
                  setDeleteError(null);
                }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={deleteBusy}
                onClick={() => {
                  void handleConfirmDelete();
                }}
                style={{ backgroundColor: "var(--color-danger)", borderColor: "var(--color-danger)", color: "var(--brand-white)" }}
              >
                <Trash2 size={13} style={{ marginRight: "4px" }} aria-hidden="true" />
                {deleteBusy ? "Deleting..." : "Confirm Delete"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
