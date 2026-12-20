import type {
  AcademicClass,
  BatchDefinition,
  DayOfWeek,
  TeacherProfile,
  TimetableSlot,
} from "@/types";
import {
  DAYS_OF_WEEK,
  checkTimetableConflict,
  formatMinutesTo12Hour,
  formatMinutesTo24Hour,
  getSlotTimeMinutes,
  parseTimeToMinutes,
} from "./timetableUtils";

function parseGradeFlags(text: string) {
  const s = " " + (text || "").toLowerCase().replace(/[^a-z0-9]/g, " ") + " ";
  return {
    is9: /\b(9|ix)\b/.test(s),
    is10: /\b(10|x)\b/.test(s),
    is11: /\b(11|xi)\b/.test(s),
    is12: /\b(12|xii)\b/.test(s),
  };
}

function stripClassPrefix(value: string): string {
  return (value || "").trim().toLowerCase().replace(/^(class|grade)\s+/i, "");
}

function normalizeSubjectToken(value: string): string {
  const cleaned = value.trim().toLowerCase();
  if (cleaned === "math" || cleaned === "maths") return "mathematics";
  if (cleaned === "cs" || cleaned === "comp sci") return "computer science";
  if (cleaned === "bio") return "biology";
  if (cleaned === "chem") return "chemistry";
  if (cleaned === "phys" || cleaned === "phy") return "physics";
  if (cleaned === "econ") return "economics";
  if (cleaned === "acc" || cleaned === "accounts") return "accountancy";
  return cleaned;
}

export function isBatchMatchingClass(batch: BatchDefinition, studentClass: string): boolean {
  if (!batch.classGrade && !batch.name) return false;
  const bGrade = (batch.classGrade || "").trim().toLowerCase();
  const sGrade = (studentClass || "").trim().toLowerCase();
  const bName = (batch.name || "").toLowerCase();

  if (bGrade && bGrade === sGrade) return true;

  const s = parseGradeFlags(studentClass);
  const b = parseGradeFlags((batch.classGrade || "") + " " + (batch.name || ""));

  const studentHasGrade = s.is9 || s.is10 || s.is11 || s.is12;
  const batchHasGrade = b.is9 || b.is10 || b.is11 || b.is12;

  if (studentHasGrade && batchHasGrade) {
    if (s.is9 && b.is9) return true;
    if (s.is10 && b.is10) return true;
    if (s.is11 && b.is11) return true;
    if (s.is12 && b.is12) return true;
    return false;
  }

  if (studentHasGrade || batchHasGrade) {
    return false;
  }

  const strippedStudent = stripClassPrefix(studentClass);
  const strippedBatch = stripClassPrefix(batch.classGrade || "");
  if (strippedBatch && strippedBatch === strippedStudent) return true;
  if (!strippedStudent) return false;
  const escaped = strippedStudent.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\b${escaped}\\b`, "i").test(bName);
}

export function isBatchMatchingSubject(batch: BatchDefinition, subjectName: string): boolean {
  const rawBatchSubject = (batch.subject || "").trim().toLowerCase();
  const sSub = normalizeSubjectToken(subjectName || "");
  if (!rawBatchSubject || !sSub) return false;
  if (normalizeSubjectToken(rawBatchSubject) === sSub) return true;
  if (rawBatchSubject.includes("english") && sSub.includes("english")) return true;

  const parts = rawBatchSubject
    .split(/[,&+/|]|\band\b/i)
    .map((part) => normalizeSubjectToken(part.replace(/\([^)]*\)/g, " ").trim()))
    .filter(Boolean);

  return parts.some((part) => {
    if (part === sSub) return true;
    if (part.includes("english") && sSub.includes("english")) return true;
    return false;
  });
}

export function getEligibleFacultyForSubject(faculty: TeacherProfile[], subjectName: string): TeacherProfile[] {
  const activeFaculty = faculty.filter((f) => (f.status || "active") === "active");
  return activeFaculty.filter((f) => {
    if (!f.assignedSubjects || f.assignedSubjects.length === 0) return true;
    return f.assignedSubjects.some((sub) => {
      const s = sub.trim().toLowerCase();
      const target = subjectName.trim().toLowerCase();
      return (
        s === target ||
        s.includes(target) ||
        target.includes(s) ||
        (s.includes("english") && target.includes("english"))
      );
    });
  });
}

export function normalizeBoardName(board?: string): string {
  const trimmed = (board ?? "").trim().toLowerCase();
  if (!trimmed) return "";
  if (trimmed === "wbbse") return "west bengal board";
  return trimmed;
}

export function getBatchBoardRestrictions(
  batch: { board?: string; boards?: string[] },
): string[] {
  const raw = [
    ...(batch.board ? [batch.board] : []),
    ...(Array.isArray(batch.boards) ? batch.boards : []),
  ];
  const out: string[] = [];
  for (const item of raw) {
    const norm = normalizeBoardName(item);
    if (!norm || norm === "all" || norm === "all boards" || norm === "all supported boards") {
      continue;
    }
    if (!out.includes(norm)) {
      out.push(norm);
    }
  }
  return out;
}

function findMatchingAcademicClass(
  studentClass: string,
  academicClasses?: readonly AcademicClass[],
): AcademicClass | undefined {
  if (!academicClasses || academicClasses.length === 0) return undefined;
  const s = (studentClass || "").trim().toLowerCase();
  const sBare = s.replace(/^(class|grade)\s+/i, "");
  return academicClasses.find((c) => {
    const cName = c.name.trim().toLowerCase();
    const cBare = cName.replace(/^(class|grade)\s+/i, "");
    return cName === s || (sBare && cBare === sBare);
  });
}

export function isClassSupportedForBoard(
  studentClass: string,
  selectedBoard?: string,
  academicClasses?: readonly AcademicClass[],
): boolean {
  const targetBoard = normalizeBoardName(selectedBoard);
  if (!targetBoard) return true;
  const classObj = findMatchingAcademicClass(studentClass, academicClasses);
  if (!classObj || !classObj.supportedBoards || classObj.supportedBoards.length === 0) {
    return true;
  }
  return classObj.supportedBoards.some((b) => normalizeBoardName(b) === targetBoard);
}

export function isBatchMatchingBoard(
  batch: { board?: string; boards?: string[] },
  selectedBoard?: string,
  academicClasses?: readonly AcademicClass[],
  studentClass?: string,
): boolean {
  const targetBoard = normalizeBoardName(selectedBoard);
  if (!targetBoard) return true;
  if (studentClass && !isClassSupportedForBoard(studentClass, selectedBoard, academicClasses)) {
    return false;
  }
  const restrictions = getBatchBoardRestrictions(batch);
  if (restrictions.length === 0) return true;
  return restrictions.includes(targetBoard);
}

export function isTeacherValidForBatchAndSubject(
  batch: { teacherId?: string },
  teacher: TeacherProfile | undefined,
  subjectName: string,
): boolean {
  if (!teacher || (teacher.status || "active") !== "active") return false;
  if (batch.teacherId && batch.teacherId !== teacher.id) return false;
  return getEligibleFacultyForSubject([teacher], subjectName).length > 0;
}

export interface EligibleBatchesResult {
  matchingBatches: BatchDefinition[];
  fullMatchingCount: number;
  boardMismatch: boolean;
}

export function getEligibleBatchesForEnrollment(params: {
  batches: readonly BatchDefinition[];
  enrollments: readonly { id?: string; batchId?: string; batchName?: string; status: string }[];
  classGrade: string;
  board?: string;
  subjectName: string;
  teacherId?: string;
  academicClasses?: readonly AcademicClass[];
  faculty?: readonly TeacherProfile[];
  excludeEnrollmentIds?: Set<string>;
}): EligibleBatchesResult {
  const {
    batches,
    enrollments,
    classGrade,
    board,
    subjectName,
    teacherId,
    academicClasses,
    faculty,
    excludeEnrollmentIds,
  } = params;

  if (!isClassSupportedForBoard(classGrade, board, academicClasses)) {
    return {
      matchingBatches: [],
      fullMatchingCount: 0,
      boardMismatch: true,
    };
  }

  const matchingBatches: BatchDefinition[] = [];
  let fullMatchingCount = 0;
  let sawPreBoardCandidate = false;
  let sawBoardMatchedCandidate = false;

  for (const batch of batches) {
    if (!isBatchMatchingClass(batch, classGrade)) continue;
    if (!isBatchMatchingSubject(batch, subjectName)) continue;
    if (teacherId && batch.teacherId !== teacherId) continue;
    if (faculty && batch.teacherId) {
      const assignedTeacher = faculty.find((t) => t.id === batch.teacherId);
      if (!isTeacherValidForBatchAndSubject(batch, assignedTeacher, subjectName)) {
        continue;
      }
    }

    sawPreBoardCandidate = true;
    if (!isBatchMatchingBoard(batch, board, academicClasses, classGrade)) continue;
    sawBoardMatchedCandidate = true;

    if (batch.status === "full") {
      fullMatchingCount += 1;
      continue;
    }
    if (batch.status !== "active") continue;

    const occupied = countBatchOccupiedSeats(batch, enrollments, excludeEnrollmentIds);
    if (occupied >= batch.capacity) {
      fullMatchingCount += 1;
      continue;
    }

    matchingBatches.push(batch);
  }

  return {
    matchingBatches,
    fullMatchingCount,
    boardMismatch: sawPreBoardCandidate && !sawBoardMatchedCandidate,
  };
}

export function getEligibleServerBatches<
  TBatch extends {
    id: string;
    name: string;
    class_id: string;
    board_id: string | null;
    subject_id: string;
    teacher_id: string;
    capacity: number;
    status?: string;
  },
>(params: {
  batches: readonly TBatch[];
  enrollments: readonly { batch_id: string; status: string }[];
  classId: string;
  boardId: string;
  subjectId?: string;
  teacherId?: string;
  activeTeacherIds?: ReadonlySet<string>;
}): {
  eligibleBatches: TBatch[];
  occupiedByBatchId: Map<string, number>;
  fullCount: number;
} {
  const occupiedByBatchId = new Map<string, number>();
  for (const row of params.enrollments) {
    if (row.status !== "active") continue;
    occupiedByBatchId.set(row.batch_id, (occupiedByBatchId.get(row.batch_id) ?? 0) + 1);
  }

  const eligibleBatches: TBatch[] = [];
  let fullCount = 0;

  for (const batch of params.batches) {
    if (batch.class_id !== params.classId || batch.board_id !== params.boardId) continue;
    if (params.subjectId && batch.subject_id !== params.subjectId) continue;
    if (params.teacherId && batch.teacher_id !== params.teacherId) continue;
    if (params.activeTeacherIds && batch.teacher_id && !params.activeTeacherIds.has(batch.teacher_id)) {
      continue;
    }

    const occupied = occupiedByBatchId.get(batch.id) ?? 0;
    if (batch.status === "full" || (batch.status === "active" && occupied >= batch.capacity)) {
      fullCount += 1;
      continue;
    }
    if (batch.status !== "active") continue;
    eligibleBatches.push(batch);
  }

  return { eligibleBatches, occupiedByBatchId, fullCount };
}

export function createUniqueBatchId(): string {
  return `btc-${Date.now().toString().slice(-6)}`;
}

const SHORT_DAY_MAP: Record<string, DayOfWeek> = {
  mon: "Monday",
  monday: "Monday",
  tue: "Tuesday",
  tues: "Tuesday",
  tuesday: "Tuesday",
  wed: "Wednesday",
  wednesday: "Wednesday",
  thu: "Thursday",
  thur: "Thursday",
  thurs: "Thursday",
  thursday: "Thursday",
  fri: "Friday",
  friday: "Friday",
  sat: "Saturday",
  saturday: "Saturday",
  sun: "Sunday",
  sunday: "Sunday",
};

const FULL_TO_SHORT_DAY: Record<DayOfWeek, string> = {
  Monday: "Mon",
  Tuesday: "Tue",
  Wednesday: "Wed",
  Thursday: "Thu",
  Friday: "Fri",
  Saturday: "Sat",
  Sunday: "Sun",
};

export function enrollmentMatchesBatch(
  enrollment: { batchId?: string; batchName?: string },
  batch: { id: string; name: string },
): boolean {
  const enrBatchId = enrollment.batchId?.trim().toLowerCase() ?? "";
  if (enrBatchId) {
    return enrBatchId === batch.id.trim().toLowerCase();
  }
  const enrBatchName = enrollment.batchName?.trim().toLowerCase() ?? "";
  return Boolean(enrBatchName && enrBatchName === batch.name.trim().toLowerCase());
}

export function countBatchOccupiedSeats(
  batch: { id: string; name: string },
  enrollments: readonly { batchId?: string; batchName?: string; status: string }[],
  excludeEnrollmentIds?: Set<string>,
): number {
  let count = 0;
  for (const enr of enrollments) {
    if (enr.status !== "active") continue;
    const maybeId = (enr as { id?: string }).id;
    if (excludeEnrollmentIds && maybeId && excludeEnrollmentIds.has(maybeId)) continue;
    if (enrollmentMatchesBatch(enr, batch)) {
      count += 1;
    }
  }
  return count;
}

export function hasBatchCapacityForEnrollments(
  batch: { id: string; name: string; capacity: number },
  enrollments: readonly { id?: string; batchId?: string; batchName?: string; status: string }[],
  incomingActiveCount = 1,
  excludeEnrollmentIds?: Set<string>,
): { allowed: boolean; occupied: number; capacity: number } {
  const occupied = countBatchOccupiedSeats(batch, enrollments, excludeEnrollmentIds);
  return {
    allowed: occupied + incomingActiveCount <= batch.capacity,
    occupied,
    capacity: batch.capacity,
  };
}

export function countBatchActiveWeeklySessions(
  batch: { id: string; name: string },
  slots: readonly TimetableSlot[],
): number {
  const normId = batch.id.trim().toLowerCase();
  const normName = batch.name.trim().toLowerCase();
  return slots.filter((slot) => {
    if (slot.status === "cancelled") return false;
    const slotId = slot.batchId?.trim().toLowerCase() ?? "";
    if (slotId) return slotId === normId;
    return slot.batch.trim().toLowerCase() === normName;
  }).length;
}

export function formatBatchWeeklyScheduleSummary(
  days: readonly DayOfWeek[],
  startTime24: string,
  endTime24: string,
): string {
  if (days.length === 0) return "";
  const ordered = DAYS_OF_WEEK.filter((d) => days.includes(d));
  const dayText = ordered.map((d) => FULL_TO_SHORT_DAY[d]).join(", ");
  const startMins = parseTimeToMinutes(startTime24);
  const endMins = parseTimeToMinutes(endTime24);
  if (startMins < 0 || endMins <= startMins) return dayText;
  return `${dayText} (${formatMinutesTo12Hour(startMins)} - ${formatMinutesTo12Hour(endMins)})`;
}

function parse12Or24HourTime(raw: string): string | null {
  const m = raw.trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!m) return null;
  let hours = Number(m[1]);
  const minutes = Number(m[2]);
  const meridiem = m[3]?.toUpperCase();
  if (!Number.isInteger(hours) || !Number.isInteger(minutes) || minutes < 0 || minutes > 59) return null;
  if (meridiem) {
    if (hours < 1 || hours > 12) return null;
    if (meridiem === "PM" && hours !== 12) hours += 12;
    if (meridiem === "AM" && hours === 12) hours = 0;
  } else if (hours < 0 || hours > 23) {
    return null;
  }
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function parseBatchScheduleSummary(
  schedule: string,
): { days: DayOfWeek[]; startTime: string; endTime: string } {
  const text = schedule || "";
  const foundDays = new Set<DayOfWeek>();
  for (const token of text.toLowerCase().split(/[^a-z]+/)) {
    const mapped = SHORT_DAY_MAP[token];
    if (mapped) foundDays.add(mapped);
  }
  const timeRange = text.match(/(\d{1,2}:\d{2}(?:\s*[AP]M)?)\s*[-\u2013\u2014]+\s*(\d{1,2}:\d{2}(?:\s*[AP]M)?)/i);
  const startTime = timeRange ? parse12Or24HourTime(timeRange[1]) ?? "16:30" : "16:30";
  const endTime = timeRange ? parse12Or24HourTime(timeRange[2]) ?? "18:00" : "18:00";
  const days = DAYS_OF_WEEK.filter((d) => foundDays.has(d));
  return {
    days: days.length > 0 ? days : ["Monday", "Wednesday", "Friday"],
    startTime,
    endTime,
  };
}

export interface BatchSchedulePreviewItem {
  dayOfWeek: DayOfWeek;
  startTime: string;
  endTime: string;
  timeLabel: string;
  status: "ready" | "duplicate" | "conflict";
  reason?: string;
}

export function previewBatchTimetableSessions(params: {
  batch: { id: string; name: string; subject: string; classGrade?: string; teacherId: string; teacherName?: string };
  days: readonly DayOfWeek[];
  startTime: string;
  endTime: string;
  teacherId: string;
  teacherName: string;
  existingSlots: readonly TimetableSlot[];
}): { valid: boolean; error?: string; items: BatchSchedulePreviewItem[] } {
  const { batch, days, startTime, endTime, teacherId, teacherName, existingSlots } = params;
  const orderedDays = DAYS_OF_WEEK.filter((d) => days.includes(d));
  if (orderedDays.length === 0) {
    return { valid: false, error: "Select at least one weekday before creating timetable sessions.", items: [] };
  }
  if (!teacherId.trim()) {
    return { valid: false, error: "Assign an active faculty member before creating timetable sessions.", items: [] };
  }
  const startMins = parseTimeToMinutes(startTime);
  const endMins = parseTimeToMinutes(endTime);
  if (startMins < 0 || endMins <= startMins) {
    return { valid: false, error: "Class start time must be earlier than end time.", items: [] };
  }
  if (endMins - startMins < 15) {
    return { valid: false, error: "Class duration must be at least 15 minutes.", items: [] };
  }

  const timeLabel = `${formatMinutesTo12Hour(startMins)} - ${formatMinutesTo12Hour(endMins)}`;
  const runningSlots: TimetableSlot[] = [...existingSlots];
  const items: BatchSchedulePreviewItem[] = [];
  let hasIssue = false;

  for (const dayOfWeek of orderedDays) {
    const duplicate = existingSlots.find((slot) => {
      if (slot.status === "cancelled") return false;
      if (slot.scheduleType === "specific_date" || slot.specificDate) return false;
      if (slot.dayOfWeek !== dayOfWeek) return false;
      const sameBatch =
        (slot.batchId && slot.batchId.trim().toLowerCase() === batch.id.trim().toLowerCase()) ||
        slot.batch.trim().toLowerCase() === batch.name.trim().toLowerCase();
      if (!sameBatch) return false;
      return slot.startTime === startTime && slot.endTime === endTime;
    });

    if (duplicate) {
      hasIssue = true;
      items.push({
        dayOfWeek,
        startTime,
        endTime,
        timeLabel,
        status: "duplicate",
        reason: `Already scheduled for ${batch.name} on ${dayOfWeek} (${timeLabel}).`,
      });
      continue;
    }

    const conflict = checkTimetableConflict(
      {
        dayOfWeek,
        startTime,
        endTime,
        teacherId,
        teacherName,
        batch: batch.name,
        batchId: batch.id,
        subject: batch.subject,
        scheduleType: "recurring",
      },
      runningSlots,
    );

    if (conflict.hasConflict) {
      hasIssue = true;
      items.push({
        dayOfWeek,
        startTime,
        endTime,
        timeLabel,
        status: "conflict",
        reason: conflict.reason || `Scheduling conflict on ${dayOfWeek}.`,
      });
      continue;
    }

    items.push({
      dayOfWeek,
      startTime,
      endTime,
      timeLabel,
      status: "ready",
    });

    runningSlots.push({
      id: `preview-${batch.id}-${dayOfWeek}`,
      dayOfWeek,
      startTime,
      endTime,
      time: timeLabel,
      teacherId,
      teacherName,
      subject: batch.subject,
      batch: batch.name,
      batchId: batch.id,
      classGrade: batch.classGrade ?? "Class X",
      scheduleType: "recurring",
      status: "active",
    });
  }

  return { valid: !hasIssue && items.length > 0, items };
}

export function reassignDemoBatchTeacher(input: {
  batchId: string;
  targetTeacherId: string;
  batches: BatchDefinition[];
  faculty: TeacherProfile[];
  timetableSlots: TimetableSlot[];
  nextSchedule?: string;
}):
  | {
      ok: true;
      batch: BatchDefinition;
      previousTeacher?: TeacherProfile;
      targetTeacher: TeacherProfile;
      batches: BatchDefinition[];
      faculty: TeacherProfile[];
      timetableSlots: TimetableSlot[];
      transferredCount: number;
    }
  | { ok: false; error: string } {
  const batch = input.batches.find((b) => b.id === input.batchId);
  const targetTeacher = input.faculty.find((t) => t.id === input.targetTeacherId);
  if (!batch || !targetTeacher) {
    return { ok: false, error: "Batch or target teacher was not found." };
  }
  if ((targetTeacher.status || "active") === "inactive") {
    return {
      ok: false,
      error: `Cannot assign batch "${batch.name}" to inactive teacher ${targetTeacher.name}.`,
    };
  }

  const normalizedBatchId = batch.id.trim().toLowerCase();
  const isSameBatchActiveSlot = (slot: TimetableSlot) =>
    slot.status !== "cancelled" &&
    Boolean(slot.batchId && slot.batchId.trim().toLowerCase() === normalizedBatchId);

  const teacherChanged = batch.teacherId !== targetTeacher.id;
  if (teacherChanged) {
    const activeBatchSlots = input.timetableSlots.filter(isSameBatchActiveSlot);
    const otherBatchSlots = input.timetableSlots.filter(
      (slot) => !slot.batchId || slot.batchId.trim().toLowerCase() !== normalizedBatchId,
    );
    for (const slot of activeBatchSlots) {
      const slotTimes = getSlotTimeMinutes(slot);
      const conflict = checkTimetableConflict(
        {
          dayOfWeek: slot.dayOfWeek,
          startTime: slot.startTime ?? formatMinutesTo24Hour(slotTimes.start),
          endTime: slot.endTime ?? formatMinutesTo24Hour(slotTimes.end),
          teacherId: targetTeacher.id,
          teacherName: targetTeacher.name,
          batch: batch.name,
          batchId: batch.id,
          subject: slot.subject || batch.subject,
          scheduleType: slot.scheduleType || "recurring",
          specificDate: slot.specificDate,
        },
        otherBatchSlots,
      );
      if (conflict.hasConflict) {
        return {
          ok: false,
          error:
            conflict.reason ||
            `${targetTeacher.name} already has a conflicting class during ${batch.name}'s scheduled timetable.`,
        };
      }
    }
  }

  const previousTeacher = input.faculty.find((t) => t.id === batch.teacherId);
  const normalizedBatchName = batch.name.trim().toLowerCase();
  const nextBatches = input.batches.map((b) =>
    b.id === batch.id
      ? {
          ...b,
          teacherId: targetTeacher.id,
          teacherName: targetTeacher.name,
          ...(input.nextSchedule ? { schedule: input.nextSchedule } : {}),
        }
      : b,
  );
  const previousStillHasSameNameBatch = Boolean(
    previousTeacher &&
      nextBatches.some(
        (b) =>
          b.id !== batch.id &&
          b.teacherId === previousTeacher.id &&
          b.name.trim().toLowerCase() === normalizedBatchName,
      ),
  );
  const nextFaculty = input.faculty.map((t) => {
    if (t.id === targetTeacher.id) {
      return {
        ...t,
        batches: Array.from(new Set([...(t.batches || []), batch.name])),
      };
    }
    if (previousTeacher && t.id === previousTeacher.id && !previousStillHasSameNameBatch) {
      return {
        ...t,
        batches: (t.batches || []).filter(
          (name) => name.trim().toLowerCase() !== normalizedBatchName,
        ),
      };
    }
    return t;
  });

  let transferredCount = 0;
  const nextTimetableSlots = input.timetableSlots.map((slot) => {
    if (teacherChanged && isSameBatchActiveSlot(slot) && slot.teacherId !== targetTeacher.id) {
      transferredCount += 1;
      return {
        ...slot,
        teacherId: targetTeacher.id,
        teacherName: targetTeacher.name,
      };
    }
    return slot;
  });

  return {
    ok: true,
    batch,
    previousTeacher,
    targetTeacher,
    batches: nextBatches,
    faculty: nextFaculty,
    timetableSlots: nextTimetableSlots,
    transferredCount,
  };
}
