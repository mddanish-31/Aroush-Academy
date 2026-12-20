"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, Calendar, List, Lock, RefreshCw, X } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {
  DAYS_OF_WEEK,
  checkTimetableConflict,
  computeDaySlotPositions,
  formatDateToISO,
  formatMinutesTo12Hour,
  formatMinutesTo24Hour,
  formatWeekRange,
  getDayOfWeekFromDate,
  getMondayOfWeek,
  getSlotTimeMinutes,
  getStudentTimetableSlots,
  getSubjectTheme,
  getWeekDays,
  isSlotOnDate,
  parseTimeToMinutes,
} from "@/lib/timetableUtils";
import { useWorkspace, useWorkspaceCapabilities } from "@/lib/workspace";
import type { WorkspaceTimetableEvent } from "@/lib/workspace";
import { istLocalToIso, kolkataToday } from "@/lib/workspace/money";
import type {
  BatchDefinition,
  DayOfWeek,
  SubjectEnrollment,
  TeacherProfile,
  TimetableSlot,
  UserRole,
} from "@/types";
import { TimetableEventCard } from "./TimetableEventCard";

export interface TimetableModuleProps {
  role: UserRole;
  currentTeacherId?: string;
  currentStudentId?: string;
}

interface TimetableBatchOption {
  id: string;
  name: string;
  classGrade: string;
  subject: string;
  teacherId: string;
  teacherName: string;
  status?: string;
}

interface TimetableTeacherOption {
  id: string;
  name: string;
  assignedSubjects: string[];
  batches: string[];
}

interface TimetableSubjectOption {
  id: string;
  name: string;
}

interface ServerEventMeta {
  title: string;
  version: string;
  startsAt: string;
  endsAt: string;
}

const GRID_START_HOUR = 8;
const GRID_END_HOUR = 20;

const WEEKDAY_MAP: Record<string, DayOfWeek> = {
  Mon: "Monday",
  Tue: "Tuesday",
  Wed: "Wednesday",
  Thu: "Thursday",
  Fri: "Friday",
  Sat: "Saturday",
  Sun: "Sunday",
};

function isoToIstParts(isoString: string) {
  const ms = Date.parse(isoString);
  if (!Number.isFinite(ms)) return null;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(ms));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const hour = Number(get("hour")) % 24;
  const minute = Number(get("minute"));
  const mins = hour * 60 + minute;
  return {
    dateStr: `${get("year")}-${get("month")}-${get("day")}`,
    dayOfWeek: WEEKDAY_MAP[get("weekday")] ?? "Monday",
    hhmm: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
    mins,
  };
}

function mapServerEventsToSlots(
  eventList: WorkspaceTimetableEvent[],
  batchMap: Map<string, TimetableBatchOption>,
) {
  const nextMeta: Record<string, ServerEventMeta> = {};
  const mapped: TimetableSlot[] = [];
  for (const ev of eventList) {
    const startParts = isoToIstParts(ev.startsAt);
    const endParts = isoToIstParts(ev.endsAt);
    if (!startParts || !endParts) continue;
    const batch = batchMap.get(ev.batchId);
    const endHhmm = endParts.dateStr === startParts.dateStr ? endParts.hhmm : "23:59";
    const endMins = endParts.dateStr === startParts.dateStr ? endParts.mins : 23 * 60 + 59;
    nextMeta[ev.id] = {
      title: ev.title,
      version: ev.version,
      startsAt: ev.startsAt,
      endsAt: ev.endsAt,
    };
    mapped.push({
      id: ev.id,
      dayOfWeek: startParts.dayOfWeek,
      startTime: startParts.hhmm,
      endTime: endHhmm,
      time: `${formatMinutesTo12Hour(startParts.mins)} - ${formatMinutesTo12Hour(endMins)}`,
      subject: batch?.subject || ev.title,
      batchId: ev.batchId,
      batch: batch?.name || ev.batchId,
      classGrade: batch?.classGrade || "",
      teacherId: batch?.teacherId || "",
      teacherName: batch?.teacherName || "Faculty",
      scheduleType: "specific_date",
      specificDate: startParts.dateStr,
      status: ev.status === "cancelled" ? "cancelled" : "active",
    });
  }
  return { mapped, nextMeta };
}

function formatIstDateTime(isoString: string): string {
  const ms = Date.parse(isoString);
  if (!Number.isFinite(ms)) return isoString;
  return new Date(ms).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatTimetableError(reason: string | undefined, fallback: string): string {
  switch (reason) {
    case "unauthorized":
      return "Your session expired. Sign in again to view or update the timetable.";
    case "forbidden":
      return fallback || "You do not have permission to access or modify this timetable slot.";
    case "conflict":
      return fallback || "This schedule conflicts with an existing class or the record version is outdated. Refresh and try again.";
    case "incomplete_setup":
      return fallback || "Your account is not linked to an active student record yet.";
    case "invalid_request":
      return fallback || "Check the selected date, time range, batch, and required fields.";
    default:
      return fallback || "Timetable could not be loaded or updated. Please try again.";
  }
}

const selectStyle: React.CSSProperties = {
  fontSize: "var(--text-xs)",
  padding: "4px 8px",
  borderRadius: "var(--radius-sm)",
  border: "1px solid var(--color-border)",
  backgroundColor: "var(--color-surface)",
  color: "var(--color-primary)",
};

const fieldStyle: React.CSSProperties = {
  width: "100%",
  padding: "8px",
  borderRadius: "var(--radius-sm)",
  border: "1px solid var(--color-input-border)",
  fontSize: "var(--text-xs)",
  backgroundColor: "var(--color-surface)",
  color: "var(--color-primary)",
  boxSizing: "border-box",
};

const overlayStyle: React.CSSProperties = {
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
};

export function TimetableModule({
  role,
  currentTeacherId,
  currentStudentId,
}: TimetableModuleProps) {
  const workspace = useWorkspace();
  const capabilities = useWorkspaceCapabilities();
  const isServerMode = capabilities.mode === "server";
  const isWriter = role === "teacher" || role === "academy-admin";
  const isUnlinkedLearner = (role === "student" || role === "parent") && !currentStudentId;

  const [slots, setSlots] = useState<TimetableSlot[]>([]);
  const [faculty, setFaculty] = useState<TimetableTeacherOption[]>([]);
  const [batches, setBatches] = useState<TimetableBatchOption[]>([]);
  const [subjects, setSubjects] = useState<TimetableSubjectOption[]>([]);
  const [enrollments, setEnrollments] = useState<SubjectEnrollment[]>([]);
  const [serverMetaById, setServerMetaById] = useState<Record<string, ServerEventMeta>>({});
  const [hasMoreServerEvents, setHasMoreServerEvents] = useState(false);
  const [nextServerEventsCursor, setNextServerEventsCursor] = useState<string | null>(null);
  const [serverEventsWindow, setServerEventsWindow] = useState<{ from: string; to: string | null } | null>(null);
  const [loadingMoreEvents, setLoadingMoreEvents] = useState(false);

  const [loading, setLoading] = useState(!isUnlinkedLearner);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [saving, setSaving] = useState(false);

  const [mountNowMs] = useState(() => Date.now());
  const [currentWeekMonday, setCurrentWeekMonday] = useState<Date>(() =>
    getMondayOfWeek(new Date())
  );
  const serverWindowFrom = useMemo(() => {
    if (!isServerMode) return undefined;
    const thirtyDaysAgoMs = mountNowMs - 30 * 86400000;
    if (currentWeekMonday.getTime() < thirtyDaysAgoMs) {
      const earliestAllowedMs = mountNowMs - 365 * 86400000;
      const clamped = currentWeekMonday.getTime() < earliestAllowedMs ? new Date(earliestAllowedMs) : currentWeekMonday;
      return formatDateToISO(clamped);
    }
    return undefined;
  }, [isServerMode, currentWeekMonday, mountNowMs]);
  const [viewMode, setViewMode] = useState<"calendar" | "list">("calendar");
  const [selectedDayFilter, setSelectedDayFilter] = useState<DayOfWeek | "all">("all");
  const [filterTeacher, setFilterTeacher] = useState<string>("all");
  const [filterSubject, setFilterSubject] = useState<string>("all");
  const [filterBatch, setFilterBatch] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");

  const [notification, setNotification] = useState<{
    type: "success" | "error" | "info";
    message: string;
  } | null>(null);

  const showNotification = useCallback(
    (message: string, type: "success" | "error" | "info" = "success") => {
      setNotification({ type, message });
    },
    []
  );

  const [detailsSlot, setDetailsSlot] = useState<TimetableSlot | null>(null);
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);
  const [deletingSlot, setDeletingSlot] = useState<TimetableSlot | null>(null);
  const [cancellingSlot, setCancellingSlot] = useState<TimetableSlot | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelConflict, setCancelConflict] = useState(false);

  const [formScheduleType, setFormScheduleType] = useState<"recurring" | "specific_date">(
    isServerMode ? "specific_date" : "recurring"
  );
  const [formTitle, setFormTitle] = useState("");
  const [formDay, setFormDay] = useState<DayOfWeek>("Monday");
  const [formSpecificDate, setFormSpecificDate] = useState<string>(() => kolkataToday());
  const [formStartTime, setFormStartTime] = useState<string>("16:30");
  const [formEndTime, setFormEndTime] = useState<string>("18:00");
  const [formTeacherId, setFormTeacherId] = useState<string>(currentTeacherId ?? "");
  const [formSubject, setFormSubject] = useState<string>("");
  const [formBatch, setFormBatch] = useState<string>("");
  const [formStatus, setFormStatus] = useState<"active" | "cancelled">("active");
  const [formError, setFormError] = useState<string | null>(null);

  const reload = useCallback(() => {
    setRevision((v) => v + 1);
  }, []);

  useEffect(() => {
    if (isUnlinkedLearner) {
      return;
    }

    const controller = new AbortController();
    let cancelled = false;

    queueMicrotask(() => {
      if (!cancelled) {
        setLoading(true);
        setLoadError(null);
      }
    });

    if (!isServerMode) {
      queueMicrotask(() => {
        if (cancelled) return;
        const snap = workspace.readDemoSnapshot?.();
        if (!snap || !snap.ok) {
          setSlots([]);
          setFaculty([]);
          setBatches([]);
          setSubjects([]);
          setEnrollments([]);
          setServerMetaById({});
          setLoadError(formatTimetableError(snap?.reason, snap?.error ?? "Unable to load demo timetable."));
          setLoading(false);
          return;
        }
        const data = snap.data;
        setSlots(data.timetable ?? []);
        setFaculty(
          (data.teachers ?? []).map((t: TeacherProfile) => ({
            id: t.id,
            name: t.name,
            assignedSubjects: t.assignedSubjects ?? [],
            batches: t.batches ?? [],
          }))
        );
        setBatches(
          (data.batches ?? []).map((b: BatchDefinition) => ({
            id: b.id,
            name: b.name,
            classGrade: b.classGrade,
            subject: b.subject,
            teacherId: b.teacherId,
            teacherName: b.teacherName,
            status: b.status,
          }))
        );
        setSubjects(
          (data.subjects ?? []).map((s) => ({
            id: s.id,
            name: s.name,
          }))
        );
        setEnrollments(data.enrollments ?? []);
        setServerMetaById({});
        setHasMoreServerEvents(false);
        setNextServerEventsCursor(null);
        setServerEventsWindow(null);
        setLoading(false);
      });
      return () => {
        cancelled = true;
        controller.abort();
      };
    }

    const loadAllServerPages = async () => {
      const PAGE_LIMIT = 100;
      const MAX_AUTO_PAGES = 25;
      const firstRes = await workspace.readAcademic({
        studentId: role === "parent" ? currentStudentId : undefined,
        eventsFrom: serverWindowFrom,
        eventsLimit: PAGE_LIMIT,
        signal: controller.signal,
      });
      if (cancelled || controller.signal.aborted) return;
      if (!firstRes.ok) {
        setSlots([]);
        setBatches([]);
        setFaculty([]);
        setSubjects([]);
        setServerMetaById({});
        setHasMoreServerEvents(false);
        setNextServerEventsCursor(null);
        setServerEventsWindow(null);
        setLoadError(formatTimetableError(firstRes.reason, firstRes.error ?? ""));
        setLoading(false);
        return;
      }

      const batchOptions: TimetableBatchOption[] = firstRes.data.batches.map((b) => ({
        id: b.id,
        name: b.name,
        classGrade: b.className,
        subject: b.subjectName,
        teacherId: b.teacherId ?? "",
        teacherName: b.teacherName ?? "Faculty",
        status: b.status,
      }));
      const batchMap = new Map(batchOptions.map((b) => [b.id, b]));
      const teacherMap = new Map<string, TimetableTeacherOption>();
      const subjectMap = new Map<string, TimetableSubjectOption>();
      for (const b of batchOptions) {
        if (b.teacherId) {
          if (!teacherMap.has(b.teacherId)) {
            teacherMap.set(b.teacherId, {
              id: b.teacherId,
              name: b.teacherName,
              assignedSubjects: [b.subject],
              batches: [b.name],
            });
          } else {
            const entry = teacherMap.get(b.teacherId)!;
            if (!entry.assignedSubjects.includes(b.subject)) entry.assignedSubjects.push(b.subject);
            if (!entry.batches.includes(b.name)) entry.batches.push(b.name);
          }
        }
        if (!subjectMap.has(b.subject)) {
          subjectMap.set(b.subject, { id: b.subject, name: b.subject });
        }
      }

      const eventsById = new Map<string, WorkspaceTimetableEvent>();
      for (const ev of firstRes.data.events) {
        eventsById.set(ev.id, ev);
      }

      let latestPage = firstRes.data.eventsPage;
      let pageCount = 1;
      const windowFrom = latestPage?.from ?? serverWindowFrom;
      const windowTo = latestPage?.to ?? null;

      while (pageCount < MAX_AUTO_PAGES && latestPage?.hasMore && latestPage.nextCursor) {
        const nextRes = await workspace.readAcademic({
          studentId: role === "parent" ? currentStudentId : undefined,
          eventsFrom: windowFrom,
          eventsTo: windowTo ?? undefined,
          eventsCursor: latestPage.nextCursor,
          eventsLimit: PAGE_LIMIT,
          signal: controller.signal,
        });
        if (cancelled || controller.signal.aborted) return;
        if (!nextRes.ok) {
          setLoadError(formatTimetableError(nextRes.reason, nextRes.error ?? ""));
          setLoading(false);
          return;
        }
        for (const ev of nextRes.data.events) {
          eventsById.set(ev.id, ev);
        }
        latestPage = nextRes.data.eventsPage;
        pageCount += 1;
      }

      const { mapped, nextMeta } = mapServerEventsToSlots(Array.from(eventsById.values()), batchMap);
      setBatches(batchOptions);
      setFaculty(Array.from(teacherMap.values()));
      setSubjects(Array.from(subjectMap.values()));
      setEnrollments([]);
      setServerMetaById(nextMeta);
      setSlots(mapped);
      setHasMoreServerEvents(Boolean(latestPage?.hasMore && latestPage.nextCursor));
      setNextServerEventsCursor(latestPage?.hasMore ? latestPage.nextCursor : null);
      setServerEventsWindow(windowFrom ? { from: windowFrom, to: windowTo } : null);
      setLoading(false);
    };

    void loadAllServerPages();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [workspace, isServerMode, isUnlinkedLearner, role, currentStudentId, serverWindowFrom, revision]);

  const handleLoadMoreServerEvents = async () => {
    if (!isServerMode || !nextServerEventsCursor || loadingMoreEvents) return;
    setLoadingMoreEvents(true);
    const res = await workspace.readAcademic({
      studentId: role === "parent" ? currentStudentId : undefined,
      eventsFrom: serverEventsWindow?.from ?? serverWindowFrom,
      eventsTo: serverEventsWindow?.to ?? undefined,
      eventsCursor: nextServerEventsCursor,
      eventsLimit: 100,
    });
    setLoadingMoreEvents(false);
    if (!res.ok) {
      showNotification(formatTimetableError(res.reason, res.error ?? ""), "error");
      return;
    }
    const batchMap = new Map(batches.map((b) => [b.id, b]));
    const { mapped: addedSlots, nextMeta: addedMeta } = mapServerEventsToSlots(res.data.events, batchMap);
    setServerMetaById((prev) => ({ ...prev, ...addedMeta }));
    setSlots((prev) => {
      const existing = new Set(prev.map((s) => s.id));
      return [...prev, ...addedSlots.filter((s) => !existing.has(s.id))];
    });
    setHasMoreServerEvents(Boolean(res.data.eventsPage?.hasMore && res.data.eventsPage.nextCursor));
    setNextServerEventsCursor(res.data.eventsPage?.hasMore ? res.data.eventsPage.nextCursor : null);
  };

  useEffect(() => {
    if (isServerMode || isUnlinkedLearner || !workspace.subscribeDemoChanges) {
      return;
    }
    return workspace.subscribeDemoChanges(() => {
      reload();
    });
  }, [workspace, isServerMode, isUnlinkedLearner, reload]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setCancellingSlot(null);
        setDeletingSlot(null);
        setDetailsSlot(null);
        setIsFormModalOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const weekDays = useMemo(() => getWeekDays(currentWeekMonday), [currentWeekMonday]);
  const weekRangeLabel = useMemo(() => formatWeekRange(currentWeekMonday), [currentWeekMonday]);

  const handlePrevWeek = () => {
    setCurrentWeekMonday((prev) =>
      getMondayOfWeek(new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() - 7))
    );
  };
  const handleNextWeek = () => {
    setCurrentWeekMonday((prev) =>
      getMondayOfWeek(new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() + 7))
    );
  };
  const handleTodayWeek = () => {
    setCurrentWeekMonday(getMondayOfWeek(new Date()));
  };

  const activeTeacher = useMemo(() => {
    if (role !== "teacher") return undefined;
    if (currentTeacherId) {
      return faculty.find((t) => t.id === currentTeacherId);
    }
    return faculty[0];
  }, [role, faculty, currentTeacherId]);

  const teacherEligibleSubjects = useMemo(() => {
    if (role !== "teacher" || !activeTeacher) return subjects.map((s) => s.name);
    return activeTeacher.assignedSubjects.length > 0
      ? activeTeacher.assignedSubjects
      : subjects.map((s) => s.name);
  }, [role, activeTeacher, subjects]);

  const teacherEligibleBatches = useMemo(() => {
    if (role !== "teacher" || !activeTeacher) return batches;
    if (isServerMode) return batches;
    return batches.filter(
      (b) =>
        b.teacherId === activeTeacher.id ||
        activeTeacher.assignedSubjects.some((s) =>
          b.subject.toLowerCase().includes(s.toLowerCase())
        ) ||
        activeTeacher.batches.includes(b.name)
    );
  }, [role, activeTeacher, batches, isServerMode]);

  const selectedServerBatch = useMemo(() => {
    if (!isServerMode) return undefined;
    return batches.find((b) => b.id === formBatch) ?? teacherEligibleBatches[0];
  }, [isServerMode, batches, formBatch, teacherEligibleBatches]);

  const openCreateModal = () => {
    setEditingSlotId(null);
    setFormScheduleType(isServerMode ? "specific_date" : "recurring");
    setFormTitle("");
    setFormDay("Monday");
    setFormSpecificDate(kolkataToday());
    setFormStartTime("16:30");
    setFormEndTime("18:00");
    setFormTeacherId(role === "teacher" ? currentTeacherId ?? activeTeacher?.id ?? "" : faculty[0]?.id ?? "");
    setFormSubject(teacherEligibleSubjects[0] ?? subjects[0]?.name ?? "");
    setFormBatch(
      teacherEligibleBatches[0]?.id ?? (isServerMode ? "" : batches[0]?.id ?? "")
    );
    setFormStatus("active");
    setFormError(null);
    setIsFormModalOpen(true);
  };

  const openEditModal = (slot: TimetableSlot) => {
    if (isServerMode) return;
    if (role === "teacher" && currentTeacherId && slot.teacherId !== currentTeacherId) {
      showNotification("You can only modify sessions assigned to your faculty profile.", "error");
      return;
    }
    setEditingSlotId(slot.id);
    setFormScheduleType(slot.scheduleType || "recurring");
    setFormTitle("");
    setFormDay(slot.dayOfWeek);
    setFormSpecificDate(slot.specificDate || kolkataToday());
    const { start, end } = getSlotTimeMinutes(slot);
    setFormStartTime(formatMinutesTo24Hour(start));
    setFormEndTime(formatMinutesTo24Hour(end));
    setFormTeacherId(slot.teacherId);
    setFormSubject(slot.subject);
    setFormBatch(
      slot.batchId || batches.find((b) => b.name === slot.batch)?.id || slot.batch
    );
    setFormStatus(slot.status || "active");
    setFormError(null);
    setDetailsSlot(null);
    setIsFormModalOpen(true);
  };

  const openCancelDialog = (slot: TimetableSlot) => {
    setDetailsSlot(null);
    setCancellingSlot(slot);
    setCancelReason("");
    setCancelError(null);
    setCancelConflict(false);
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setFormError(null);

    if (isServerMode) {
      const targetBatch = batches.find((b) => b.id === formBatch);
      if (!targetBatch) {
        setFormError("Select an active batch before scheduling a session.");
        return;
      }
      const cleanTitle = formTitle.trim();
      if (!cleanTitle || cleanTitle.length > 160) {
        setFormError("Enter a session title between 1 and 160 characters.");
        return;
      }
      if (!formSpecificDate || !formStartTime || !formEndTime) {
        setFormError("Select a valid session date, start time, and end time (IST).");
        return;
      }
      const startsAt = istLocalToIso(`${formSpecificDate}T${formStartTime}`);
      const endsAt = istLocalToIso(`${formSpecificDate}T${formEndTime}`);
      const startMs = Date.parse(startsAt);
      const endMs = Date.parse(endsAt);
      if (!startsAt || !endsAt || !Number.isFinite(startMs) || !Number.isFinite(endMs)) {
        setFormError("Select a valid IST date and time interval.");
        return;
      }
      if (endMs <= startMs) {
        setFormError("Class start time must be earlier than the end time.");
        return;
      }
      if (endMs - startMs < 15 * 60000) {
        setFormError("Class duration must be at least 15 minutes.");
        return;
      }
      if (endMs - startMs > 6 * 3600000) {
        setFormError("Server sessions cannot exceed 6 hours in duration.");
        return;
      }
      if (startMs < Date.now() - 86400000) {
        setFormError("Server sessions cannot be scheduled more than 24 hours in the past.");
        return;
      }

      setSaving(true);
      const res = await workspace.createTimetableEvent({
        batchId: targetBatch.id,
        title: cleanTitle,
        startsAt,
        endsAt,
      });
      setSaving(false);
      if (!res.ok) {
        setFormError(formatTimetableError(res.reason, res.error ?? ""));
        return;
      }
      setIsFormModalOpen(false);
      showNotification(`Scheduled "${cleanTitle}" for ${targetBatch.name} on ${formSpecificDate} (IST).`);
      reload();
      return;
    }

    if (role === "teacher" && currentTeacherId && formTeacherId !== currentTeacherId) {
      setFormError("Permission denied: Teachers can only schedule classes under their own profile.");
      return;
    }
    if (role === "teacher" && editingSlotId && currentTeacherId) {
      const existingSlot = slots.find((s) => s.id === editingSlotId);
      if (existingSlot && existingSlot.teacherId !== currentTeacherId) {
        setFormError("Permission denied: You cannot edit another faculty member's routine.");
        return;
      }
    }

    let resolvedDay = formDay;
    if (formScheduleType === "specific_date") {
      if (!formSpecificDate) {
        setFormError("Please select a valid date for the date-specific lecture.");
        return;
      }
      const [year, month, day] = formSpecificDate.split("-").map(Number);
      resolvedDay = getDayOfWeekFromDate(new Date(year, month - 1, day));
    }

    const teacherObj = faculty.find((t) => t.id === formTeacherId);
    const batchObj = batches.find((b) => b.id === formBatch || b.name === formBatch);
    const batchName = batchObj?.name ?? formBatch;
    const conflictResult = checkTimetableConflict(
      {
        dayOfWeek: resolvedDay,
        startTime: formStartTime,
        endTime: formEndTime,
        teacherId: formTeacherId,
        teacherName: teacherObj?.name || "Faculty",
        batch: batchName,
        batchId: batchObj?.id,
        subject: formSubject,
        scheduleType: formScheduleType,
        specificDate: formScheduleType === "specific_date" ? formSpecificDate : undefined,
      },
      slots,
      editingSlotId || undefined
    );
    if (conflictResult.hasConflict) {
      setFormError(conflictResult.reason || "Conflict detected with an existing schedule.");
      return;
    }

    if (!workspace.saveDemoTimetableSlot) {
      setFormError("Routine editing is unavailable in this workspace mode.");
      return;
    }

    setSaving(true);
    const res = await workspace.saveDemoTimetableSlot({
      id: editingSlotId || undefined,
      dayOfWeek: resolvedDay,
      startTime: formStartTime,
      endTime: formEndTime,
      teacherId: formTeacherId,
      subject: formSubject,
      batchId: batchObj?.id,
      batch: batchName,
      scheduleType: formScheduleType,
      specificDate: formScheduleType === "specific_date" ? formSpecificDate : undefined,
      status: formStatus,
    });
    setSaving(false);

    if (!res.ok) {
      setFormError(formatTimetableError(res.reason, res.error ?? ""));
      return;
    }

    const startMins = parseTimeToMinutes(formStartTime);
    const endMins = parseTimeToMinutes(formEndTime);
    const timeRangeStr = `${formatMinutesTo12Hour(startMins)} - ${formatMinutesTo12Hour(endMins)}`;
    setIsFormModalOpen(false);
    showNotification(
      editingSlotId
        ? `Updated routine for ${formSubject} (${batchName}) on ${resolvedDay}.`
        : `Added new ${formSubject} schedule on ${resolvedDay} (${timeRangeStr}).`
    );
    reload();
  };

  const handleToggleCancelSlot = async (slot: TimetableSlot) => {
    if (isServerMode) {
      openCancelDialog(slot);
      return;
    }
    if (saving || !workspace.toggleDemoTimetableSlotStatus) return;
    if (role === "teacher" && currentTeacherId && slot.teacherId !== currentTeacherId) {
      showNotification("Permission denied: You cannot change another teacher's timetable slot.", "error");
      return;
    }
    setSaving(true);
    const res = await workspace.toggleDemoTimetableSlotStatus({ id: slot.id });
    setSaving(false);
    if (!res.ok) {
      showNotification(formatTimetableError(res.reason, res.error ?? ""), "error");
      return;
    }
    const newStatus = res.data.status || "active";
    if (detailsSlot && detailsSlot.id === slot.id) {
      setDetailsSlot({ ...detailsSlot, status: newStatus });
    }
    showNotification(
      newStatus === "cancelled"
        ? `Cancelled ${slot.subject} lecture (${slot.dayOfWeek}, ${slot.time}).`
        : `Re-activated ${slot.subject} lecture (${slot.dayOfWeek}, ${slot.time}).`
    );
    reload();
  };

  const handleConfirmServerCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancellingSlot || saving) return;
    const trimmed = cancelReason.trim();
    if (trimmed.length < 3 || trimmed.length > 500) {
      setCancelError("Enter a cancellation reason between 3 and 500 characters.");
      return;
    }
    const meta = serverMetaById[cancellingSlot.id];
    if (!meta?.version) {
      setCancelError("Session version is missing. Refresh the timetable and try again.");
      setCancelConflict(true);
      return;
    }
    setSaving(true);
    setCancelError(null);
    setCancelConflict(false);
    const res = await workspace.cancelTimetableEvent({
      id: cancellingSlot.id,
      version: meta.version,
      reason: trimmed,
    });
    setSaving(false);
    if (!res.ok) {
      setCancelError(formatTimetableError(res.reason, res.error ?? ""));
      setCancelConflict(res.reason === "conflict");
      return;
    }
    const label = `${meta.title || cancellingSlot.subject} (${cancellingSlot.specificDate ?? cancellingSlot.dayOfWeek}, ${cancellingSlot.time})`;
    setCancellingSlot(null);
    setCancelReason("");
    showNotification(`Cancelled session: ${label}.`);
    reload();
  };

  const handleConfirmDelete = async () => {
    if (!deletingSlot || saving || !workspace.deleteDemoTimetableSlot) return;
    const targetId = deletingSlot.id;
    const isDateSpecific =
      deletingSlot.scheduleType === "specific_date" || Boolean(deletingSlot.specificDate);
    const label = `${deletingSlot.subject} (${deletingSlot.dayOfWeek}, ${deletingSlot.time})`;
    setSaving(true);
    const res = await workspace.deleteDemoTimetableSlot({ id: targetId });
    setSaving(false);
    if (!res.ok) {
      showNotification(formatTimetableError(res.reason, res.error ?? ""), "error");
      return;
    }
    setDeletingSlot(null);
    setDetailsSlot(null);
    if (editingSlotId === targetId) {
      setIsFormModalOpen(false);
      setEditingSlotId(null);
    }
    showNotification(
      isDateSpecific
        ? `Deleted date-specific session: ${label}.`
        : `Deleted recurring routine: ${label}.`
    );
    reload();
  };

  const roleBaseSlots = useMemo(() => {
    if (isServerMode) return slots;
    if (role === "teacher") {
      return currentTeacherId ? slots.filter((slot) => slot.teacherId === currentTeacherId) : [];
    }
    if (role === "student" || role === "parent") {
      return currentStudentId ? getStudentTimetableSlots(currentStudentId, enrollments, slots, batches) : [];
    }
    return slots;
  }, [isServerMode, role, slots, currentTeacherId, currentStudentId, enrollments, batches]);

  const learnerHasActiveEnrollments = useMemo(() => {
    if (isServerMode || (role !== "student" && role !== "parent") || !currentStudentId) {
      return true;
    }
    const normId = currentStudentId.trim().toLowerCase();
    return enrollments.some(
      (e) => e.studentId?.trim().toLowerCase() === normId && e.status === "active"
    );
  }, [isServerMode, role, currentStudentId, enrollments]);

  const visibleSlots = useMemo(() => {
    const selectedFilterBatch = filterBatch !== "all" ? batches.find((b) => b.id === filterBatch) : undefined;
    return roleBaseSlots.filter((slot) => {
      if (viewMode === "list" && selectedDayFilter !== "all" && slot.dayOfWeek !== selectedDayFilter) return false;
      if (filterTeacher !== "all" && slot.teacherId !== filterTeacher) return false;
      if (filterSubject !== "all" && slot.subject !== filterSubject) return false;
      if (filterBatch !== "all") {
        const matchesId = slot.batchId === filterBatch;
        const matchesLegacyName = !slot.batchId && (slot.batch === filterBatch || (selectedFilterBatch ? slot.batch === selectedFilterBatch.name : false));
        if (!matchesId && !matchesLegacyName) return false;
      }
      if (filterStatus !== "all" && (slot.status || "active") !== filterStatus) return false;
      return true;
    });
  }, [roleBaseSlots, viewMode, selectedDayFilter, filterTeacher, filterSubject, filterBatch, filterStatus, batches]);

  const selectedFilterBatchName = useMemo(() => {
    if (filterBatch === "all") return null;
    return batches.find((b) => b.id === filterBatch)?.name ?? filterBatch;
  }, [filterBatch, batches]);

  const currentWeekVisibleSlots = useMemo(() => {
    return visibleSlots.filter((slot) =>
      weekDays.some((dayInfo) => isSlotOnDate(slot, dayInfo.dateString, dayInfo.dayOfWeek))
    );
  }, [visibleSlots, weekDays]);

  const { gridStartHour, gridEndHour } = useMemo(() => {
    let minH = GRID_START_HOUR;
    let maxH = GRID_END_HOUR;
    for (const slot of currentWeekVisibleSlots) {
      const { start, end } = getSlotTimeMinutes(slot);
      const startH = Math.floor(start / 60);
      const endH = Math.ceil(end / 60);
      if (startH < minH) minH = Math.max(0, startH);
      if (endH > maxH) maxH = Math.min(24, endH);
    }
    return { gridStartHour: minH, gridEndHour: maxH };
  }, [currentWeekVisibleSlots]);

  const totalGridHours = gridEndHour - gridStartHour;
  const totalGridHeightPx = totalGridHours * 60;
  const totalClasses = currentWeekVisibleSlots.length;
  const activeClasses = currentWeekVisibleSlots.filter((s) => (s.status || "active") === "active").length;
  const cancelledClasses = currentWeekVisibleSlots.filter((s) => s.status === "cancelled").length;
  const uniqueSubjectsCount = new Set(currentWeekVisibleSlots.map((s) => s.subject)).size;

  if (isUnlinkedLearner) {
    return (
      <Card padding="lg">
        <div style={{ textAlign: "center", padding: "36px 20px" }}>
          <Calendar size={36} style={{ margin: "0 auto 12px", color: "var(--color-primary)" }} aria-hidden="true" />
          <h2 style={{ fontSize: "var(--text-lg)", fontWeight: 700, color: "var(--color-primary)", marginBottom: "8px" }}>
            No linked student record found
          </h2>
          <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", maxWidth: "460px", margin: "0 auto 16px" }}>
            Your account is not linked to an active student profile yet. Contact the Academy Admissions Desk to complete linking before viewing timetable schedules.
          </p>
          <Button href="/#enquiry" variant="primary" size="sm">
            Contact Admissions Desk
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <section aria-label="Timetable and Schedule" style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      {notification && (
        <div
          style={{
            padding: "10px 16px",
            backgroundColor:
              notification.type === "error"
                ? "var(--brand-limestone-light)"
                : "var(--brand-sage-light)",
            color:
              notification.type === "error"
                ? "var(--color-danger)"
                : "var(--color-primary)",
            border: `1px solid ${notification.type === "error" ? "var(--color-danger-border)" : "var(--color-success-border)"}`,
            borderRadius: "var(--radius-md)",
            fontSize: "var(--text-xs)",
            fontWeight: 600,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "var(--space-3)",
          }}
          role="status"
          aria-live="polite"
        >
          <span>{notification.message}</span>
          <button
            type="button"
            onClick={() => setNotification(null)}
            aria-label="Dismiss notice"
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              color: "inherit",
              padding: "2px",
              display: "inline-flex",
              alignItems: "center",
            }}
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}

      {isServerMode && (
        <div
          role="status"
          style={{
            padding: "10px 14px",
            backgroundColor: "var(--brand-limestone-light)",
            color: "var(--color-primary)",
            border: "1px solid var(--color-border)",
            borderRadius: "var(--radius-md)",
            fontSize: "var(--text-xs)",
            display: "flex",
            alignItems: "flex-start",
            gap: "8px",
          }}
        >
          <Lock size={14} style={{ flexShrink: 0, marginTop: "2px" }} aria-hidden="true" />
          <span>
            Server mode stores date-specific sessions (IST). Recurring weekly routines, room assignments, editing existing sessions, and permanent deletion are not provisioned in the server schema.
          </span>
        </div>
      )}

      <Card padding="md">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "var(--space-3)",
          }}
        >
          <div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "var(--space-2)",
                flexWrap: "wrap",
                marginBottom: "4px",
              }}
            >
              <h2 style={{ fontSize: "var(--text-lg)", fontWeight: 700, color: "var(--color-primary)", margin: 0 }}>
                {role === "parent"
                  ? "Ward's Academic Timetable"
                  : role === "student"
                    ? "My Weekly Class Timetable"
                    : role === "teacher"
                      ? "Faculty Routine & Schedule Builder"
                      : "Consolidated Master Timetable"}
              </h2>
              <Badge variant="accent" size="sm">
                {role === "teacher"
                  ? `Faculty: ${activeTeacher?.name || "Assigned"}`
                  : role === "student"
                    ? "Student Scope"
                    : role === "parent"
                      ? "Guardian Scope"
                      : "All Faculty & Batches"}
              </Badge>
            </div>
            <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: 0 }}>
              {role === "parent"
                ? "Personalized 7-day class schedule derived from enrolled subjects for ward (Mon-Sun)."
                : role === "student"
                  ? "Your weekly class routine across all currently enrolled subjects and batches (Mon-Sun)."
                  : role === "teacher"
                    ? isServerMode
                      ? "Schedule and cancel IST date-specific sessions for your assigned batches with overlap checks."
                      : "Create and manage your weekly lectures, inspect timing conflicts, and schedule batch routines."
                    : isServerMode
                      ? "Institutional schedule oversight and IST date-specific session scheduling across active and upcoming batches."
                      : "Central institutional schedule management, cross-faculty timetable overview, and conflict tracking."}
            </p>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", flexWrap: "wrap" }}>
            <div
              style={{
                display: "flex",
                backgroundColor: "var(--color-surface-muted)",
                padding: "3px",
                borderRadius: "var(--radius-md)",
                border: "1px solid var(--color-border)",
              }}
            >
              <button
                type="button"
                onClick={() => setViewMode("calendar")}
                aria-pressed={viewMode === "calendar"}
                style={{
                  padding: "4px 10px",
                  borderRadius: "var(--radius-sm)",
                  fontSize: "var(--text-xs)",
                  fontWeight: viewMode === "calendar" ? 700 : 500,
                  backgroundColor: viewMode === "calendar" ? "var(--color-surface)" : "transparent",
                  color: "var(--color-primary)",
                  border: "none",
                  cursor: "pointer",
                  boxShadow: viewMode === "calendar" ? "var(--shadow-sm)" : "none",
                }}
              >
                <Calendar size={14} style={{ display: "inline-block", verticalAlign: "middle", marginRight: "4px" }} aria-hidden="true" />
                Weekly Calendar
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                aria-pressed={viewMode === "list"}
                style={{
                  padding: "4px 10px",
                  borderRadius: "var(--radius-sm)",
                  fontSize: "var(--text-xs)",
                  fontWeight: viewMode === "list" ? 700 : 500,
                  backgroundColor: viewMode === "list" ? "var(--color-surface)" : "transparent",
                  color: "var(--color-primary)",
                  border: "none",
                  cursor: "pointer",
                  boxShadow: viewMode === "list" ? "var(--shadow-sm)" : "none",
                }}
              >
                <List size={14} style={{ display: "inline-block", verticalAlign: "middle", marginRight: "4px" }} aria-hidden="true" />
                List View
              </button>
            </div>

            <Button variant="secondary" size="sm" onClick={reload} disabled={loading}>
              <RefreshCw size={14} style={{ marginRight: "4px" }} aria-hidden="true" />
              Refresh
            </Button>

            {isWriter && (
              <Button
                variant="primary"
                size="sm"
                onClick={openCreateModal}
                disabled={loading || (isServerMode && batches.length === 0)}
              >
                {isServerMode ? "+ Schedule Session" : "+ Add Routine Class"}
              </Button>
            )}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "var(--space-3)",
            marginTop: "var(--space-4)",
            padding: "var(--space-3)",
            backgroundColor: "var(--color-surface-muted)",
            borderRadius: "var(--radius-md)",
            border: "1px solid var(--color-border)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", flexWrap: "wrap" }}>
            <Button variant="secondary" size="sm" onClick={handlePrevWeek}>
              &larr; Previous Week
            </Button>
            <Button variant="secondary" size="sm" onClick={handleTodayWeek}>
              Today
            </Button>
            <Button variant="secondary" size="sm" onClick={handleNextWeek}>
              Next Week &rarr;
            </Button>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", flexWrap: "wrap" }}>
            <span style={{ fontSize: "var(--text-sm)", fontWeight: 700, color: "var(--color-primary)" }}>
              <Calendar size={14} style={{ display: "inline-block", verticalAlign: "middle", marginRight: "4px" }} aria-hidden="true" />
              {weekRangeLabel}
            </span>
            <span
              style={{
                fontSize: "11px",
                padding: "2px 8px",
                borderRadius: "var(--radius-sm)",
                backgroundColor: "var(--color-surface)",
                color: "var(--color-neutral-dark)",
                border: "1px solid var(--color-border)",
                fontWeight: 600,
              }}
            >
              {isServerMode ? "7-Day Mon-Sun (IST)" : "7-Day Mon-Sun"}
            </span>
          </div>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
            gap: "var(--space-3)",
            marginTop: "var(--space-3)",
          }}
        >
          <div style={{ padding: "var(--space-3)", backgroundColor: "var(--color-surface-muted)", borderRadius: "var(--radius-md)", border: "1px solid var(--color-border)" }}>
            <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)", textTransform: "uppercase" }}>
              Week Lectures
            </span>
            <div style={{ fontSize: "var(--text-xl)", fontWeight: 700, color: "var(--color-primary)", marginTop: "2px" }}>
              {totalClasses} Classes
            </div>
            <span style={{ fontSize: "10px", color: "var(--color-neutral-dark)" }}>Scheduled in week</span>
          </div>
          <div style={{ padding: "var(--space-3)", backgroundColor: "var(--color-surface-muted)", borderRadius: "var(--radius-md)", border: "1px solid var(--color-border)" }}>
            <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)", textTransform: "uppercase" }}>
              Active Sessions
            </span>
            <div style={{ fontSize: "var(--text-xl)", fontWeight: 700, color: "var(--color-success)", marginTop: "2px" }}>
              {activeClasses} Active
            </div>
            <span style={{ fontSize: "10px", color: "var(--color-neutral-dark)" }}>Confirmed slots</span>
          </div>
          <div style={{ padding: "var(--space-3)", backgroundColor: "var(--color-surface-muted)", borderRadius: "var(--radius-md)", border: "1px solid var(--color-border)" }}>
            <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)", textTransform: "uppercase" }}>
              Cancelled
            </span>
            <div
              style={{
                fontSize: "var(--text-xl)",
                fontWeight: 700,
                color: cancelledClasses > 0 ? "var(--color-danger)" : "var(--color-neutral-dark)",
                marginTop: "2px",
              }}
            >
              {cancelledClasses} Cancelled
            </div>
            <span style={{ fontSize: "10px", color: "var(--color-neutral-dark)" }}>
              {isServerMode ? "Active feed only" : "Suspended slots"}
            </span>
          </div>
          <div style={{ padding: "var(--space-3)", backgroundColor: "var(--color-surface-muted)", borderRadius: "var(--radius-md)", border: "1px solid var(--color-border)" }}>
            <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)", textTransform: "uppercase" }}>
              Curriculum
            </span>
            <div style={{ fontSize: "var(--text-xl)", fontWeight: 700, color: "var(--color-primary)", marginTop: "2px" }}>
              {uniqueSubjectsCount} Subjects
            </div>
            <span style={{ fontSize: "10px", color: "var(--color-neutral-dark)" }}>Active this week</span>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            gap: "var(--space-3)",
            flexWrap: "wrap",
            alignItems: "center",
            marginTop: "var(--space-4)",
            paddingTop: "var(--space-3)",
            borderTop: "1px solid var(--color-border)",
          }}
        >
          {role === "academy-admin" && (
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <span style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", fontWeight: 500 }}>
                Faculty:
              </span>
              <select aria-label="Filter by faculty" value={filterTeacher} onChange={(e) => setFilterTeacher(e.target.value)} style={selectStyle}>
                <option value="all">All Teachers</option>
                {faculty.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
          )}

          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <span style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", fontWeight: 500 }}>
              Subject:
            </span>
            <select aria-label="Filter by subject" value={filterSubject} onChange={(e) => setFilterSubject(e.target.value)} style={selectStyle}>
              <option value="all">All Subjects</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.name}>{s.name}</option>
              ))}
            </select>
          </div>

          {isWriter && (
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <span style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", fontWeight: 500 }}>
                Batch:
              </span>
              <select aria-label="Filter by batch" value={filterBatch} onChange={(e) => setFilterBatch(e.target.value)} style={selectStyle}>
                <option value="all">All Batches</option>
                {(role === "teacher" ? teacherEligibleBatches : batches).map((b) => (
                  <option key={b.id} value={b.id}>{b.name}{b.status === "upcoming" ? " (Upcoming)" : ""}</option>
                ))}
              </select>
            </div>
          )}

          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <span style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", fontWeight: 500 }}>
              Status:
            </span>
            <select aria-label="Filter by status" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} style={selectStyle}>
              <option value="all">All States</option>
              <option value="active">Active Only</option>
              {!isServerMode && <option value="cancelled">Cancelled Only</option>}
            </select>
          </div>

          {viewMode === "list" && (
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <span style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", fontWeight: 500 }}>
                Weekday:
              </span>
              <select
                aria-label="Filter by weekday"
                value={selectedDayFilter}
                onChange={(e) => setSelectedDayFilter(e.target.value as DayOfWeek | "all")}
                style={selectStyle}
              >
                <option value="all">All 7 Days</option>
                {DAYS_OF_WEEK.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
          )}
        </div>
      </Card>

      {loading && (
        <Card padding="lg">
          <p role="status" style={{ margin: 0, textAlign: "center", fontSize: "var(--text-sm)", color: "var(--color-neutral-dark)" }}>
            Loading timetable schedule...
          </p>
        </Card>
      )}

      {!loading && loadError && (
        <Card padding="lg">
          <div style={{ textAlign: "center", padding: "20px" }}>
            <AlertCircle size={28} style={{ color: "var(--color-danger)", margin: "0 auto 8px" }} aria-hidden="true" />
            <p role="alert" style={{ fontSize: "var(--text-sm)", fontWeight: 600, color: "var(--color-danger)", margin: "0 0 12px" }}>
              {loadError}
            </p>
            <Button variant="secondary" size="sm" onClick={reload}>
              Retry
            </Button>
          </div>
        </Card>
      )}

      {!loading && !loadError && isServerMode && batches.length === 0 && (
        <Card padding="lg">
          <p role="status" style={{ margin: 0, textAlign: "center", fontSize: "var(--text-sm)", color: "var(--color-neutral-dark)" }}>
            No active or upcoming batches are available for timetable scheduling yet.
          </p>
        </Card>
      )}

      {!loading && !loadError && isServerMode && hasMoreServerEvents && nextServerEventsCursor && (
        <Card padding="md">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-2)" }}>
            <span style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
              Showing {slots.length} scheduled sessions. Additional sessions are available beyond this batch window.
            </span>
            <Button variant="secondary" size="sm" onClick={() => { void handleLoadMoreServerEvents(); }} disabled={loadingMoreEvents}>
              {loadingMoreEvents ? "Loading..." : "Load More Sessions"}
            </Button>
          </div>
        </Card>
      )}

      {!loading && !loadError && !isServerMode && (role === "student" || role === "parent") && !learnerHasActiveEnrollments && (
        <Card padding="md">
          <p role="status" style={{ margin: 0, textAlign: "center", fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
            No active subject enrollments were found for this student record. Contact Academy Administration to verify batch assignments.
          </p>
        </Card>
      )}

      {!loading && !loadError && filterBatch !== "all" && visibleSlots.length === 0 && (!isServerMode || batches.length > 0) && (
        <Card padding="md">
          <p role="status" style={{ margin: 0, textAlign: "center", fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
            No timetable sessions have been scheduled for {selectedFilterBatchName} yet. Creating a batch does not automatically create classes; use {isServerMode ? "+ Schedule Session" : "+ Add Routine / Class"} to schedule sessions for this batch.
          </p>
        </Card>
      )}

      {!loading && !loadError && viewMode === "calendar" && (!isServerMode || batches.length > 0) && (
        <div
          style={{
            backgroundColor: "var(--color-surface)",
            borderRadius: "var(--radius-lg)",
            border: "1px solid var(--color-border)",
            boxShadow: "var(--shadow-sm)",
            overflow: "hidden",
          }}
        >
          <div tabIndex={0} role="region" aria-label="Timetable schedule table" style={{ overflowX: "auto" }}>
            <div style={{ minWidth: "1020px", display: "grid", gridTemplateColumns: "75px repeat(7, 1fr)" }}>
              <div
                style={{
                  padding: "12px 8px",
                  textAlign: "center",
                  fontSize: "11px",
                  fontWeight: 700,
                  color: "var(--color-neutral-dark)",
                  backgroundColor: "var(--color-surface-muted)",
                  borderBottom: "1px solid var(--color-border)",
                  borderRight: "1px solid var(--color-border)",
                }}
              >
                Time
              </div>

              {weekDays.map((dayInfo) => {
                const daySlots = visibleSlots.filter((s) =>
                  isSlotOnDate(s, dayInfo.dateString, dayInfo.dayOfWeek)
                );
                return (
                  <div
                    key={dayInfo.dayOfWeek}
                    style={{
                      padding: "10px 8px",
                      textAlign: "center",
                      backgroundColor: dayInfo.isToday ? "var(--brand-limestone-subtle)" : "var(--color-surface-muted)",
                      borderBottom: "1px solid var(--color-border)",
                      borderRight: dayInfo.dayOfWeek === "Sunday" ? "none" : "1px solid var(--color-border)",
                    }}
                  >
                    <div
                      style={{
                        fontSize: "var(--text-xs)",
                        fontWeight: 700,
                        color: "var(--color-primary)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "4px",
                      }}
                    >
                      {dayInfo.dayOfWeek}
                      {dayInfo.isToday && (
                        <span
                          style={{
                            fontSize: "9px",
                            backgroundColor: "var(--color-primary)",
                            color: "var(--brand-white)",
                            padding: "1px 5px",
                            borderRadius: "4px",
                            fontWeight: 700,
                          }}
                        >
                          Today
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: "11px", fontWeight: 600, color: "var(--color-neutral-dark)", marginTop: "2px" }}>
                      {dayInfo.shortDateLabel}
                    </div>
                    <div style={{ fontSize: "10px", color: "var(--color-neutral-dark)", marginTop: "2px" }}>
                      {daySlots.length === 0 ? "No classes" : `${daySlots.length} ${daySlots.length === 1 ? "class" : "classes"}`}
                    </div>
                  </div>
                );
              })}

              <div
                style={{
                  borderRight: "1px solid var(--color-border)",
                  backgroundColor: "var(--color-surface)",
                  display: "flex",
                  flexDirection: "column",
                  height: `${totalGridHeightPx}px`,
                }}
              >
                {Array.from({ length: totalGridHours }).map((_, i) => {
                  const hour = gridStartHour + i;
                  return (
                    <div
                      key={hour}
                      style={{
                        height: "60px",
                        borderBottom: "1px dashed var(--color-border-subtle)",
                        fontSize: "10px",
                        fontWeight: 500,
                        color: "var(--color-neutral-dark)",
                        paddingTop: "2px",
                        paddingRight: "6px",
                        textAlign: "right",
                        boxSizing: "border-box",
                      }}
                    >
                      {formatMinutesTo12Hour(hour * 60)}
                    </div>
                  );
                })}
              </div>

              {weekDays.map((dayInfo) => {
                const daySlots = visibleSlots.filter((s) =>
                  isSlotOnDate(s, dayInfo.dateString, dayInfo.dayOfWeek)
                );
                const positionedSlots = computeDaySlotPositions(daySlots);
                return (
                  <div
                    key={dayInfo.dayOfWeek}
                    style={{
                      position: "relative",
                      height: `${totalGridHeightPx}px`,
                      borderRight: dayInfo.dayOfWeek === "Sunday" ? "none" : "1px solid var(--color-border)",
                      backgroundColor: dayInfo.isToday
                        ? "var(--brand-limestone-soft)"
                        : dayInfo.dayOfWeek === "Sunday"
                          ? "var(--color-surface-muted)"
                          : "var(--color-surface)",
                    }}
                  >
                    {Array.from({ length: totalGridHours }).map((_, i) => (
                      <div
                        key={gridStartHour + i}
                        style={{
                          position: "absolute",
                          top: `${i * 60}px`,
                          left: 0,
                          right: 0,
                          height: "60px",
                          borderBottom: "1px dashed var(--color-border-subtle)",
                          pointerEvents: "none",
                        }}
                      />
                    ))}

                    {daySlots.length === 0 && (
                      <div
                        style={{
                          position: "absolute",
                          top: "40%",
                          left: "8px",
                          right: "8px",
                          textAlign: "center",
                          fontSize: "11px",
                          color: "var(--color-text-secondary)",
                          userSelect: "none",
                          pointerEvents: "none",
                        }}
                      >
                        No scheduled lectures
                      </div>
                    )}

                    {positionedSlots.map(({ slot, startMinutes, endMinutes, colIndex, totalCols }) => (
                      <TimetableEventCard
                        key={slot.id}
                        slot={slot}
                        startMinutes={startMinutes}
                        endMinutes={endMinutes}
                        colIndex={colIndex}
                        totalCols={totalCols}
                        gridStartHour={gridStartHour}
                        gridEndHour={gridEndHour}
                        onClick={setDetailsSlot}
                      />
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {!loading && !loadError && viewMode === "list" && (!isServerMode || batches.length > 0) && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))",
            gap: "var(--space-4)",
          }}
        >
          {visibleSlots.length === 0 ? (
            <div
              style={{
                gridColumn: "1 / -1",
                padding: "var(--space-8)",
                textAlign: "center",
                backgroundColor: "var(--color-surface)",
                borderRadius: "var(--radius-lg)",
                border: "1px solid var(--color-border)",
                color: "var(--color-neutral-dark)",
                fontSize: "var(--text-sm)",
              }}
            >
              {filterBatch !== "all"
                ? `No timetable sessions have been scheduled for ${selectedFilterBatchName} yet. Creating a batch does not automatically create classes.`
                : "No scheduled classes match the selected filter criteria."}
            </div>
          ) : (
            visibleSlots.map((slot) => {
              const theme = getSubjectTheme(slot.subject);
              const isCancelled = slot.status === "cancelled";
              const isSpecificDate = slot.scheduleType === "specific_date";
              const meta = serverMetaById[slot.id];

              return (
                <div
                  key={slot.id}
                  style={{
                    backgroundColor: "var(--color-surface)",
                    borderRadius: "var(--radius-lg)",
                    border: `1px solid ${isCancelled ? "var(--color-danger-border)" : "var(--color-border)"}`,
                    padding: "var(--space-4)",
                    boxShadow: "var(--shadow-sm)",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    gap: "var(--space-3)",
                    borderLeft: `5px solid ${isCancelled ? "var(--color-danger)" : theme.primary}`,
                  }}
                >
                  <div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        gap: "6px",
                        flexWrap: "wrap",
                        marginBottom: "var(--space-2)",
                      }}
                    >
                      <div style={{ display: "flex", gap: "6px", alignItems: "center", flexWrap: "wrap" }}>
                        <span
                          style={{
                            fontSize: "11px",
                            fontWeight: 700,
                            padding: "2px 8px",
                            borderRadius: "var(--radius-sm)",
                            backgroundColor: theme.badgeBg,
                            color: theme.badgeText,
                          }}
                        >
                          {slot.subject}
                        </span>
                        {isCancelled && (
                          <Badge variant="danger" size="sm">Cancelled</Badge>
                        )}
                        {isSpecificDate && (
                          <span
                            style={{
                              fontSize: "10px",
                              padding: "2px 6px",
                              borderRadius: "var(--radius-sm)",
                              backgroundColor: "var(--color-surface-muted)",
                              color: "var(--color-neutral-dark)",
                              border: "1px solid var(--color-border)",
                            }}
                          >
                            Special Session
                          </span>
                        )}
                      </div>

                      <span
                        style={{
                          fontSize: "11px",
                          fontWeight: 700,
                          color: "var(--color-primary)",
                          backgroundColor: "var(--color-surface-muted)",
                          padding: "2px 8px",
                          borderRadius: "var(--radius-sm)",
                        }}
                      >
                        {slot.specificDate ? `${slot.dayOfWeek} (${slot.specificDate})` : slot.dayOfWeek}
                      </span>
                    </div>

                    {meta?.title && meta.title !== slot.subject && (
                      <div style={{ fontSize: "var(--text-sm)", fontWeight: 700, color: "var(--color-primary)", marginBottom: "2px" }}>
                        {meta.title}
                      </div>
                    )}

                    <div
                      style={{
                        fontSize: "var(--text-base)",
                        fontWeight: 700,
                        color: "var(--color-primary)",
                        textDecoration: isCancelled ? "line-through" : "none",
                      }}
                    >
                      {slot.time}
                      {isServerMode ? " IST" : ""}
                    </div>

                    <div style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", marginTop: "2px" }}>
                      {slot.batch}
                      {slot.classGrade ? ` | ${slot.classGrade}` : ""}
                      {slot.room ? ` | ${slot.room}` : ""}
                    </div>
                  </div>

                  <div>
                    <div
                      style={{
                        borderTop: "1px solid var(--color-border)",
                        paddingTop: "var(--space-2)",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: "6px",
                        fontSize: "11px",
                        marginBottom: isWriter ? "var(--space-2)" : 0,
                      }}
                    >
                      <span style={{ color: "var(--color-primary)", fontWeight: 500 }}>
                        Faculty: <strong>{slot.teacherName}</strong>
                      </span>
                      <span
                        style={{
                          color: "var(--color-neutral-dark)",
                          backgroundColor: "var(--color-surface-muted)",
                          padding: "2px 6px",
                          borderRadius: "var(--radius-sm)",
                        }}
                      >
                        {isSpecificDate ? "Date-Specific" : "Weekly Routine"}
                      </span>
                    </div>

                    {isWriter && (
                      <div style={{ display: "flex", justifyContent: "flex-end", flexWrap: "wrap", gap: "var(--space-2)", marginTop: "6px" }}>
                        {!isServerMode && role === "academy-admin" && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={saving}
                            onClick={() => setDeletingSlot(slot)}
                            style={{
                              backgroundColor: "var(--brand-limestone-light)",
                              color: "var(--color-danger)",
                              borderColor: "var(--color-danger-border)",
                            }}
                          >
                            Delete
                          </Button>
                        )}
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={saving}
                          onClick={() => {
                            void handleToggleCancelSlot(slot);
                          }}
                        >
                          {isServerMode ? "Cancel Session" : isCancelled ? "Reactivate" : "Cancel Class"}
                        </Button>
                        {!isServerMode && (
                          <Button variant="primary" size="sm" disabled={saving} onClick={() => openEditModal(slot)}>
                            Edit Routine
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {detailsSlot && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setDetailsSlot(null);
          }}
          style={overlayStyle}
          role="dialog"
          aria-modal="true"
          aria-labelledby="lecture-details-dialog-title"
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
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-4)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                <h3 id="lecture-details-dialog-title" style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>
                  Lecture Details
                </h3>
                {detailsSlot.status === "cancelled" ? (
                  <Badge variant="danger" size="sm">Cancelled</Badge>
                ) : (
                  <Badge variant="success" size="sm">Active Scheduled</Badge>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDetailsSlot(null)}
                aria-label="Close modal"
                style={{ background: "none", border: "none", color: "var(--color-neutral-dark)", cursor: "pointer", padding: "4px" }}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "var(--space-3)",
                backgroundColor: "var(--color-surface-muted)",
                padding: "var(--space-4)",
                borderRadius: "var(--radius-md)",
                fontSize: "var(--text-xs)",
              }}
            >
              {serverMetaById[detailsSlot.id]?.title && (
                <div style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}>
                  <span style={{ color: "var(--color-neutral-dark)" }}>Session Title:</span>
                  <strong style={{ color: "var(--color-primary)", textAlign: "right" }}>
                    {serverMetaById[detailsSlot.id].title}
                  </strong>
                </div>
              )}
              <div style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}>
                <span style={{ color: "var(--color-neutral-dark)" }}>Subject:</span>
                <strong style={{ color: "var(--color-primary)" }}>{detailsSlot.subject}</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}>
                <span style={{ color: "var(--color-neutral-dark)" }}>Schedule Type:</span>
                <strong>{detailsSlot.scheduleType === "specific_date" ? "Date-Specific Session" : "Recurring Weekly Routine"}</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}>
                <span style={{ color: "var(--color-neutral-dark)" }}>Day / Date:</span>
                <strong>
                  {detailsSlot.specificDate ? `${detailsSlot.dayOfWeek} (${detailsSlot.specificDate})` : detailsSlot.dayOfWeek}
                </strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}>
                <span style={{ color: "var(--color-neutral-dark)" }}>Time Interval:</span>
                <strong style={{ textAlign: "right" }}>
                  {serverMetaById[detailsSlot.id]
                    ? `${formatIstDateTime(serverMetaById[detailsSlot.id].startsAt)} to ${formatIstDateTime(serverMetaById[detailsSlot.id].endsAt)} IST`
                    : detailsSlot.time}
                </strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}>
                <span style={{ color: "var(--color-neutral-dark)" }}>Batch &amp; Grade:</span>
                <strong style={{ textAlign: "right" }}>
                  {detailsSlot.batch}
                  {detailsSlot.classGrade ? ` (${detailsSlot.classGrade})` : ""}
                </strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}>
                <span style={{ color: "var(--color-neutral-dark)" }}>Faculty Instructor:</span>
                <strong>{detailsSlot.teacherName}</strong>
              </div>
              {detailsSlot.room && (
                <div style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}>
                  <span style={{ color: "var(--color-neutral-dark)" }}>Room:</span>
                  <strong>{detailsSlot.room}</strong>
                </div>
              )}
            </div>

            {isServerMode && isWriter && (
              <p style={{ fontSize: "11px", color: "var(--color-neutral-dark)", margin: "12px 0 0", lineHeight: 1.4 }}>
                Editing and permanent deletion are not available in server mode. Cancel the session with a reason to remove it from the active schedule.
              </p>
            )}

            <div style={{ display: "flex", justifyContent: "flex-end", flexWrap: "wrap", gap: "var(--space-2)", marginTop: "var(--space-6)" }}>
              {!isServerMode && role === "academy-admin" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setDeletingSlot(detailsSlot)}
                  style={{
                    backgroundColor: "var(--brand-limestone-light)",
                    color: "var(--color-danger)",
                    borderColor: "var(--color-danger-border)",
                    marginRight: "auto",
                  }}
                >
                  Delete Session
                </Button>
              )}
              {isWriter && (
                <>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={saving}
                    onClick={() => {
                      void handleToggleCancelSlot(detailsSlot);
                    }}
                  >
                    {isServerMode ? "Cancel Session" : detailsSlot.status === "cancelled" ? "Reactivate Class" : "Cancel Class"}
                  </Button>
                  {!isServerMode && (
                    <Button variant="primary" size="sm" onClick={() => openEditModal(detailsSlot)}>
                      Edit Routine
                    </Button>
                  )}
                </>
              )}
              <Button variant="secondary" size="sm" onClick={() => setDetailsSlot(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {isFormModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsFormModalOpen(false);
          }}
          style={overlayStyle}
          role="dialog"
          aria-modal="true"
          aria-labelledby="timetable-form-dialog-title"
        >
          <div
            style={{
              backgroundColor: "var(--color-surface)",
              borderRadius: "var(--radius-lg)",
              maxWidth: "520px",
              width: "100%",
              maxHeight: "90vh",
              overflowY: "auto",
              padding: "var(--space-6)",
              boxShadow: "var(--shadow-lg)",
              border: "1px solid var(--color-border)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-4)" }}>
              <h3 id="timetable-form-dialog-title" style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>
                {isServerMode
                  ? "Schedule Session (IST)"
                  : editingSlotId
                    ? "Edit Timetable Routine"
                    : "Add Routine Lecture"}
              </h3>
              <button
                type="button"
                onClick={() => setIsFormModalOpen(false)}
                aria-label="Close modal"
                style={{ background: "none", border: "none", color: "var(--color-neutral-dark)", cursor: "pointer", padding: "4px" }}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={(e) => { void handleSaveSchedule(e); }}>
              {formError && (
                <div
                  style={{
                    marginBottom: "var(--space-4)",
                    padding: "10px 12px",
                    backgroundColor: "var(--brand-limestone-light)",
                    color: "var(--color-danger)",
                    border: "1px solid var(--color-danger-border)",
                    borderRadius: "var(--radius-sm)",
                    fontSize: "var(--text-xs)",
                    fontWeight: 600,
                  }}
                  role="alert"
                >
                  <AlertCircle size={14} style={{ display: "inline-block", verticalAlign: "middle", marginRight: "4px" }} aria-hidden="true" />
                  {formError}
                </div>
              )}

              <div style={{ marginBottom: "var(--space-3)" }}>
                <span style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
                  Schedule Type:
                </span>
                <div style={{ display: "flex", gap: "var(--space-3)", flexWrap: "wrap" }}>
                  <label
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                      fontSize: "var(--text-xs)",
                      cursor: isServerMode ? "not-allowed" : "pointer",
                      opacity: isServerMode ? 0.65 : 1,
                    }}
                  >
                    <input
                      type="radio"
                      name="scheduleType"
                      disabled={isServerMode}
                      checked={formScheduleType === "recurring"}
                      onChange={() => {
                        setFormScheduleType("recurring");
                        setFormError(null);
                      }}
                    />
                    Recurring Weekly Routine
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "var(--text-xs)", cursor: "pointer" }}>
                    <input
                      type="radio"
                      name="scheduleType"
                      checked={formScheduleType === "specific_date"}
                      onChange={() => {
                        setFormScheduleType("specific_date");
                        setFormError(null);
                      }}
                    />
                    Date-Specific Special Session
                  </label>
                </div>
                {isServerMode && (
                  <p style={{ margin: "4px 0 0", fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                    Recurring schedules require server schema support (Demo mode only).
                  </p>
                )}
              </div>

              {isServerMode && (
                <div style={{ marginBottom: "var(--space-3)" }}>
                  <label htmlFor="tt-session-title" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
                    Session Title:
                  </label>
                  <input
                    id="tt-session-title"
                    type="text"
                    required
                    maxLength={160}
                    value={formTitle}
                    onChange={(e) => {
                      setFormTitle(e.target.value);
                      setFormError(null);
                    }}
                    placeholder="e.g., Quadratic Equations Problem Solving"
                    style={fieldStyle}
                  />
                </div>
              )}

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))",
                  gap: "var(--space-3)",
                  marginBottom: "var(--space-3)",
                }}
              >
                {formScheduleType === "recurring" && !isServerMode ? (
                  <div>
                    <label htmlFor="tt-day-of-week" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
                      Day (Mon-Sun):
                    </label>
                    <select
                      id="tt-day-of-week"
                      aria-label="Day of week"
                      value={formDay}
                      onChange={(e) => {
                        setFormDay(e.target.value as DayOfWeek);
                        setFormError(null);
                      }}
                      style={fieldStyle}
                    >
                      {DAYS_OF_WEEK.map((d) => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label htmlFor="tt-specific-date" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
                      {isServerMode ? "Session Date (IST):" : "Scheduled Date:"}
                    </label>
                    <input
                      id="tt-specific-date"
                      type="date"
                      required
                      value={formSpecificDate}
                      onChange={(e) => {
                        setFormSpecificDate(e.target.value);
                        setFormError(null);
                      }}
                      style={fieldStyle}
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="tt-start-time" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
                    {isServerMode ? "Start Time (IST):" : "Start Time:"}
                  </label>
                  <input
                    id="tt-start-time"
                    type="time"
                    required
                    value={formStartTime}
                    onChange={(e) => {
                      setFormStartTime(e.target.value);
                      setFormError(null);
                    }}
                    style={fieldStyle}
                  />
                </div>

                <div>
                  <label htmlFor="tt-end-time" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
                    {isServerMode ? "End Time (IST):" : "End Time:"}
                  </label>
                  <input
                    id="tt-end-time"
                    type="time"
                    required
                    value={formEndTime}
                    onChange={(e) => {
                      setFormEndTime(e.target.value);
                      setFormError(null);
                    }}
                    style={fieldStyle}
                  />
                </div>
              </div>

              {isServerMode ? (
                <>
                  <div style={{ marginBottom: "var(--space-3)" }}>
                    <label htmlFor="tt-batch-select" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
                      Batch / Class:
                    </label>
                    <select
                      id="tt-batch-select"
                      aria-label="Batch / Class"
                      value={formBatch}
                      onChange={(e) => {
                        setFormBatch(e.target.value);
                        setFormError(null);
                      }}
                      style={fieldStyle}
                    >
                      {batches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} ({b.subject}){b.status === "upcoming" ? " - Upcoming" : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: "var(--space-3)",
                      marginBottom: "var(--space-4)",
                    }}
                  >
                    <div>
                      <span style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
                        Subject (from batch):
                      </span>
                      <input
                        type="text"
                        disabled
                        value={selectedServerBatch?.subject ?? ""}
                        style={{ ...fieldStyle, backgroundColor: "var(--color-surface-muted)", color: "var(--color-neutral-dark)" }}
                      />
                    </div>
                    <div>
                      <span style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
                        Faculty (from batch):
                      </span>
                      <input
                        type="text"
                        disabled
                        value={selectedServerBatch?.teacherName ?? ""}
                        style={{ ...fieldStyle, backgroundColor: "var(--color-surface-muted)", color: "var(--color-neutral-dark)" }}
                      />
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div style={{ marginBottom: "var(--space-3)" }}>
                    <label htmlFor="tt-teacher-select" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
                      Assigned Teacher:
                    </label>
                    {role === "academy-admin" ? (
                      <select
                        id="tt-teacher-select"
                        aria-label="Assigned Teacher"
                        value={formTeacherId}
                        onChange={(e) => {
                          setFormTeacherId(e.target.value);
                          setFormError(null);
                        }}
                        style={fieldStyle}
                      >
                        {faculty.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name} ({t.assignedSubjects.join(", ")})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        id="tt-teacher-select"
                        type="text"
                        disabled
                        value={`${activeTeacher?.name || "Assigned Faculty"} (Assigned Profile)`}
                        style={{ ...fieldStyle, backgroundColor: "var(--color-surface-muted)", color: "var(--color-neutral-dark)" }}
                      />
                    )}
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: "var(--space-3)",
                      marginBottom: "var(--space-3)",
                    }}
                  >
                    <div>
                      <label htmlFor="tt-subject-select" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
                        Subject:
                      </label>
                      <select
                        id="tt-subject-select"
                        aria-label="Subject"
                        value={formSubject}
                        onChange={(e) => {
                          setFormSubject(e.target.value);
                          setFormError(null);
                        }}
                        style={fieldStyle}
                      >
                        {teacherEligibleSubjects.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="tt-batch-select" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
                        Batch / Class:
                      </label>
                      <select
                        id="tt-batch-select"
                        aria-label="Batch / Class"
                        value={formBatch}
                        onChange={(e) => {
                          setFormBatch(e.target.value);
                          setFormError(null);
                        }}
                        style={fieldStyle}
                      >
                        {teacherEligibleBatches.map((b) => (
                          <option key={b.id} value={b.id}>{b.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </>
              )}

              <div style={{ marginBottom: "var(--space-6)" }}>
                <label htmlFor="tt-status-select" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
                  Schedule State:
                </label>
                <select
                  id="tt-status-select"
                  aria-label="Schedule State"
                  disabled={isServerMode}
                  value={isServerMode ? "active" : formStatus}
                  onChange={(e) => setFormStatus(e.target.value as "active" | "cancelled")}
                  style={{
                    ...fieldStyle,
                    backgroundColor: isServerMode ? "var(--color-surface-muted)" : "var(--color-surface)",
                  }}
                >
                  <option value="active">Active (Confirmed Lecture)</option>
                  {!isServerMode && <option value="cancelled">Cancelled (Suspended)</option>}
                </select>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", flexWrap: "wrap", gap: "var(--space-2)" }}>
                {!isServerMode && editingSlotId && role === "academy-admin" && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={saving}
                    onClick={() => {
                      const target = slots.find((s) => s.id === editingSlotId);
                      if (target) setDeletingSlot(target);
                    }}
                    style={{
                      backgroundColor: "var(--brand-limestone-light)",
                      color: "var(--color-danger)",
                      borderColor: "var(--color-danger-border)",
                      marginRight: "auto",
                    }}
                  >
                    Delete Session
                  </Button>
                )}
                <Button type="button" variant="secondary" size="sm" disabled={saving} onClick={() => setIsFormModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={saving}>
                  {saving
                    ? "Saving..."
                    : isServerMode
                      ? "Schedule Session"
                      : editingSlotId
                        ? "Save Routine Changes"
                        : "Create Routine Schedule"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {cancellingSlot && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setCancellingSlot(null);
          }}
          style={{ ...overlayStyle, zIndex: 200 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-session-dialog-title"
        >
          <div
            style={{
              backgroundColor: "var(--color-surface)",
              borderRadius: "var(--radius-lg)",
              maxWidth: "480px",
              width: "100%",
              padding: "var(--space-6)",
              boxShadow: "var(--shadow-lg)",
              border: "1px solid var(--color-border)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "var(--space-4)" }}>
              <div>
                <h3 id="cancel-session-dialog-title" style={{ fontSize: "var(--text-lg)", fontWeight: 700, color: "var(--color-danger)", margin: "0 0 4px" }}>
                  Cancel Scheduled Session
                </h3>
                <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: 0 }}>
                  Provide a reason for cancelling this IST session. Cancelled sessions cannot be reactivated in server mode.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCancellingSlot(null)}
                aria-label="Close dialog"
                style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-neutral-dark)", padding: "4px" }}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div
              style={{
                backgroundColor: "var(--color-surface-muted)",
                borderRadius: "var(--radius-md)",
                padding: "var(--space-3)",
                fontSize: "var(--text-xs)",
                marginBottom: "var(--space-4)",
                border: "1px solid var(--color-border)",
              }}
            >
              <strong>{serverMetaById[cancellingSlot.id]?.title || cancellingSlot.subject}</strong>
              <div style={{ color: "var(--color-neutral-dark)", marginTop: "2px" }}>
                {cancellingSlot.batch} | {cancellingSlot.specificDate ?? cancellingSlot.dayOfWeek} | {cancellingSlot.time} IST
              </div>
            </div>

            <form onSubmit={(e) => { void handleConfirmServerCancel(e); }}>
              {cancelError && (
                <div
                  role="alert"
                  style={{
                    marginBottom: "var(--space-3)",
                    padding: "10px 12px",
                    backgroundColor: "var(--brand-limestone-light)",
                    color: "var(--color-danger)",
                    border: "1px solid var(--color-danger-border)",
                    borderRadius: "var(--radius-sm)",
                    fontSize: "var(--text-xs)",
                    fontWeight: 600,
                  }}
                >
                  {cancelError}
                </div>
              )}

              <div style={{ marginBottom: "var(--space-4)" }}>
                <label htmlFor="tt-cancel-reason" style={{ display: "block", fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "4px" }}>
                  Cancellation Reason (3 to 500 characters):
                </label>
                <textarea
                  id="tt-cancel-reason"
                  required
                  minLength={3}
                  maxLength={500}
                  rows={3}
                  value={cancelReason}
                  onChange={(e) => {
                    setCancelReason(e.target.value);
                    setCancelError(null);
                  }}
                  placeholder="Explain why this session is being cancelled"
                  style={fieldStyle}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", flexWrap: "wrap", gap: "var(--space-2)" }}>
                {cancelConflict && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setCancellingSlot(null);
                      reload();
                    }}
                    style={{ marginRight: "auto" }}
                  >
                    Refresh Schedule
                  </Button>
                )}
                <Button type="button" variant="secondary" size="sm" disabled={saving} onClick={() => setCancellingSlot(null)}>
                  Keep Session
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={saving}
                  style={{
                    backgroundColor: "var(--color-danger)",
                    borderColor: "var(--color-danger)",
                    color: "var(--brand-white)",
                  }}
                >
                  {saving ? "Cancelling..." : "Confirm Cancel"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deletingSlot && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setDeletingSlot(null);
          }}
          style={{ ...overlayStyle, zIndex: 200 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-session-dialog-title"
        >
          <div
            style={{
              backgroundColor: "var(--color-surface)",
              borderRadius: "var(--radius-lg)",
              maxWidth: "480px",
              width: "100%",
              padding: "var(--space-6)",
              boxShadow: "var(--shadow-lg)",
              border: "1px solid var(--color-border)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "var(--space-4)" }}>
              <div>
                <h3 id="delete-session-dialog-title" style={{ fontSize: "var(--text-lg)", fontWeight: 700, color: "var(--color-danger)", margin: "0 0 4px" }}>
                  {deletingSlot.scheduleType === "specific_date" || Boolean(deletingSlot.specificDate)
                    ? "Delete Special Session"
                    : "Delete Recurring Routine"}
                </h3>
                <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: 0 }}>
                  {deletingSlot.scheduleType === "specific_date" || Boolean(deletingSlot.specificDate)
                    ? "Confirm removing this date-specific class occurrence."
                    : "Confirm removing this weekly recurring routine rule."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeletingSlot(null)}
                aria-label="Close dialog"
                style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-neutral-dark)", padding: "4px" }}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div
              style={{
                backgroundColor: "var(--color-surface-muted)",
                borderRadius: "var(--radius-md)",
                padding: "var(--space-4)",
                fontSize: "var(--text-xs)",
                display: "flex",
                flexDirection: "column",
                gap: "var(--space-2)",
                marginBottom: "var(--space-4)",
                border: "1px solid var(--color-border)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "var(--color-neutral-dark)" }}>Subject:</span>
                <strong style={{ color: "var(--color-primary)" }}>{deletingSlot.subject}</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "var(--color-neutral-dark)" }}>Schedule Type:</span>
                <strong>
                  {deletingSlot.scheduleType === "specific_date" || Boolean(deletingSlot.specificDate)
                    ? "Date-Specific Session (Single Occurrence)"
                    : "Recurring Weekly Routine (All Weeks)"}
                </strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "var(--color-neutral-dark)" }}>Day / Date:</span>
                <strong>
                  {deletingSlot.specificDate ? `${deletingSlot.dayOfWeek} (${deletingSlot.specificDate})` : `Every ${deletingSlot.dayOfWeek}`}
                </strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "var(--color-neutral-dark)" }}>Scheduled Time:</span>
                <strong>{deletingSlot.time}</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "var(--color-neutral-dark)" }}>Batch &amp; Class:</span>
                <strong>{deletingSlot.batch} ({deletingSlot.classGrade})</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "var(--color-neutral-dark)" }}>Faculty Instructor:</span>
                <strong>{deletingSlot.teacherName}</strong>
              </div>
            </div>

            <div
              style={{
                padding: "10px 12px",
                borderRadius: "var(--radius-sm)",
                backgroundColor: "var(--brand-limestone-light)",
                border: "1px solid var(--color-danger-border)",
                fontSize: "11px",
                lineHeight: "1.4",
                color: "var(--color-primary)",
                marginBottom: "var(--space-6)",
              }}
            >
              {deletingSlot.scheduleType === "specific_date" || Boolean(deletingSlot.specificDate) ? (
                <>
                  <strong>Occurrence scope:</strong> Deleting will remove only this special session on{" "}
                  <strong>{deletingSlot.specificDate}</strong>. Other classes and faculty assignments remain unaffected.
                </>
              ) : (
                <>
                  <strong>Routine rule scope:</strong> This session is stored as a weekly recurring routine rule. Deleting will remove this class from <strong>all weeks</strong> in the timetable.
                </>
              )}
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)" }}>
              <Button type="button" variant="secondary" size="sm" disabled={saving} onClick={() => setDeletingSlot(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={saving}
                onClick={() => { void handleConfirmDelete(); }}
                style={{
                  backgroundColor: "var(--color-danger)",
                  borderColor: "var(--color-danger)",
                  color: "var(--brand-white)",
                }}
              >
                {deletingSlot.scheduleType === "specific_date" || Boolean(deletingSlot.specificDate)
                  ? "Delete Special Session"
                  : "Delete Recurring Routine"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
