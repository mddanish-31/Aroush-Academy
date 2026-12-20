"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  WorkspaceAcademicCatalog,
  WorkspaceAcademicSnapshot,
  WorkspaceBatchSummary,
  WorkspaceDataProvider,
  WorkspaceFailureReason,
  WorkspacePostItem,
} from "./types";

const MAX_POSTS_PAGE_LIMIT = 100;

export function mergeUniquePosts(
  existing: WorkspacePostItem[],
  incoming: WorkspacePostItem[]
): WorkspacePostItem[] {
  const map = new Map<string, WorkspacePostItem>();
  for (const item of existing) map.set(item.id, item);
  for (const item of incoming) map.set(item.id, item);
  return Array.from(map.values());
}

function mergeBatches(
  existing: WorkspaceBatchSummary[],
  incoming: WorkspaceBatchSummary[]
): WorkspaceBatchSummary[] {
  const map = new Map<string, WorkspaceBatchSummary>();
  for (const b of existing) map.set(b.id, b);
  for (const b of incoming) map.set(b.id, b);
  return Array.from(map.values());
}

function mergeCatalogs(
  prev: WorkspaceAcademicCatalog | undefined,
  next: WorkspaceAcademicCatalog | undefined
): WorkspaceAcademicCatalog | undefined {
  if (!prev) return next;
  if (!next) return prev;
  const mergeNamed = <T extends { name: string }>(a: T[], b: T[]): T[] => {
    const map = new Map<string, T>();
    for (const item of a) map.set(item.name, item);
    for (const item of b) map.set(item.name, item);
    return Array.from(map.values());
  };
  return {
    subjects: mergeNamed(prev.subjects, next.subjects),
    classes: mergeNamed(prev.classes, next.classes),
    boards: mergeNamed(prev.boards, next.boards),
    teachers: mergeNamed(prev.teachers, next.teachers),
    resourceTypes: Array.from(new Set([...prev.resourceTypes, ...next.resourceTypes])),
    student: next.student ?? prev.student ?? null,
  };
}

function extractKindPage(
  snapshot: WorkspaceAcademicSnapshot,
  kind: "notice" | "material"
): { hasMore: boolean; nextCursor: string | null } {
  const byKind = snapshot.postsPage?.byKind?.[kind];
  if (byKind) {
    return {
      hasMore: Boolean(byKind.hasMore && byKind.nextCursor),
      nextCursor: byKind.hasMore ? (byKind.nextCursor ?? null) : null,
    };
  }
  if (snapshot.postsPage?.kind === kind) {
    return {
      hasMore: Boolean(snapshot.postsPage.hasMore && snapshot.postsPage.nextCursor),
      nextCursor: snapshot.postsPage.hasMore ? (snapshot.postsPage.nextCursor ?? null) : null,
    };
  }
  return { hasMore: false, nextCursor: null };
}

interface UseAcademicKindPaginationOptions {
  workspace: WorkspaceDataProvider;
  kind: "notice" | "material";
  studentId?: string;
  teacherScopeKey?: string;
  revision: number;
  disabled?: boolean;
  defaultError?: string;
  defaultLoadMoreError?: string;
  formatError?: (res: { reason: WorkspaceFailureReason; error: string }) => string;
}

export function useAcademicKindPagination({
  workspace,
  kind,
  studentId,
  teacherScopeKey,
  revision,
  disabled = false,
  defaultError = "Records could not be loaded. Please try again.",
  defaultLoadMoreError = "Additional records could not be loaded. Please try again.",
  formatError,
}: UseAcademicKindPaginationOptions) {
  const [posts, setPosts] = useState<WorkspacePostItem[]>([]);
  const [batches, setBatches] = useState<WorkspaceBatchSummary[]>([]);
  const [catalog, setCatalog] = useState<WorkspaceAcademicCatalog | undefined>(undefined);
  const [loading, setLoading] = useState(!disabled);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);

  const epochRef = useRef(0);
  const loadingRef = useRef(!disabled);
  const loadingMoreRef = useRef(false);
  const loadMoreAbortRef = useRef<AbortController | null>(null);
  const formatErrorRef = useRef(formatError);
  const defaultErrorRef = useRef(defaultError);
  const defaultLoadMoreErrorRef = useRef(defaultLoadMoreError);

  useEffect(() => {
    formatErrorRef.current = formatError;
    defaultErrorRef.current = defaultError;
    defaultLoadMoreErrorRef.current = defaultLoadMoreError;
  }, [formatError, defaultError, defaultLoadMoreError]);

  useEffect(() => {
    if (disabled) {
      const epoch = epochRef.current + 1;
      epochRef.current = epoch;
      if (loadMoreAbortRef.current) {
        loadMoreAbortRef.current.abort();
        loadMoreAbortRef.current = null;
      }
      loadingRef.current = false;
      loadingMoreRef.current = false;
      let active = true;
      queueMicrotask(() => {
        if (active && epochRef.current === epoch) {
          setLoadingMore(false);
          setLoading(false);
        }
      });
      return () => {
        active = false;
        epochRef.current += 1;
      };
    }
    const epoch = epochRef.current + 1;
    epochRef.current = epoch;
    if (loadMoreAbortRef.current) {
      loadMoreAbortRef.current.abort();
      loadMoreAbortRef.current = null;
    }
    loadingRef.current = true;
    loadingMoreRef.current = false;

    const controller = new AbortController();
    let active = true;
    queueMicrotask(() => {
      if (active && !controller.signal.aborted && epochRef.current === epoch) {
        setLoadingMore(false);
        setLoadMoreError(null);
        setLoading(true);
        setLoadError(null);
      }
    });

    void workspace
      .readAcademic({
        studentId,
        postKind: kind,
        postsLimit: MAX_POSTS_PAGE_LIMIT,
        signal: controller.signal,
      })
      .then((res) => {
        if (!active || controller.signal.aborted || epochRef.current !== epoch) return;
        if (!res.ok) {
          setPosts([]);
          setBatches([]);
          setCatalog(undefined);
          setHasMore(false);
          setNextCursor(null);
          setLoadError(formatErrorRef.current ? formatErrorRef.current(res) : res.error || defaultErrorRef.current);
          return;
        }
        const onlyKind = res.data.posts.filter((p) => p.kind === kind);
        const pageMeta = extractKindPage(res.data, kind);
        setLoadError(null);
        setPosts(onlyKind);
        setBatches(res.data.batches);
        setCatalog(res.data.catalog);
        setHasMore(pageMeta.hasMore);
        setNextCursor(pageMeta.nextCursor);
      })
      .catch(() => {
        if (!active || controller.signal.aborted || epochRef.current !== epoch) return;
        setPosts([]);
        setBatches([]);
        setCatalog(undefined);
        setHasMore(false);
        setNextCursor(null);
        setLoadError(defaultErrorRef.current);
      })
      .finally(() => {
        if (active && !controller.signal.aborted && epochRef.current === epoch) {
          loadingRef.current = false;
          setLoading(false);
        }
      });

    return () => {
      active = false;
      epochRef.current += 1;
      controller.abort();
      if (loadMoreAbortRef.current) {
        loadMoreAbortRef.current.abort();
        loadMoreAbortRef.current = null;
      }
    };
  }, [workspace, kind, studentId, teacherScopeKey, revision, disabled]);

  const loadMore = useCallback(async () => {
    if (disabled || loadingRef.current || loadingMoreRef.current || !hasMore || !nextCursor) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    setLoadMoreError(null);

    const epoch = epochRef.current;
    const cursorForRequest = nextCursor;
    const controller = new AbortController();
    loadMoreAbortRef.current = controller;

    try {
      const res = await workspace.readAcademic({
        studentId,
        postKind: kind,
        postsCursor: cursorForRequest,
        postsLimit: MAX_POSTS_PAGE_LIMIT,
        signal: controller.signal,
      });
      if (controller.signal.aborted || epochRef.current !== epoch) return;
      if (!res.ok) {
        setLoadMoreError(
          formatErrorRef.current ? formatErrorRef.current(res) : res.error || defaultLoadMoreErrorRef.current
        );
        return;
      }
      const incoming = res.data.posts.filter((p) => p.kind === kind);
      const pageMeta = extractKindPage(res.data, kind);
      setPosts((prev) => mergeUniquePosts(prev, incoming));
      setBatches((prev) => mergeBatches(prev, res.data.batches));
      setCatalog((prev) => mergeCatalogs(prev, res.data.catalog));
      setHasMore(pageMeta.hasMore);
      setNextCursor(pageMeta.nextCursor);
    } catch {
      if (controller.signal.aborted || epochRef.current !== epoch) return;
      setLoadMoreError(defaultLoadMoreErrorRef.current);
    } finally {
      if (loadMoreAbortRef.current === controller) {
        loadMoreAbortRef.current = null;
      }
      if (epochRef.current === epoch) {
        loadingMoreRef.current = false;
        setLoadingMore(false);
      }
    }
  }, [workspace, kind, studentId, hasMore, nextCursor, disabled]);

  return {
    posts,
    batches,
    catalog,
    loading,
    loadError,
    loadingMore,
    loadMoreError,
    hasMore,
    nextCursor,
    loadMore,
  };
}
