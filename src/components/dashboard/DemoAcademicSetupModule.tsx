"use client";
import { Calendar, X } from "lucide-react";

import React, { useEffect, useMemo, useState } from "react";
import { useWorkspace } from "@/lib/workspace";
import {
  BatchDefinition,
  TeacherProfile,
  AcademicClass,
  AcademicBoard,
  AcademicSubject,
  SubjectEnrollment,
  TimetableSlot,
  DayOfWeek,
} from "@/types";
import { SAMPLE_BATCHES, SAMPLE_TIMETABLE } from "@/data/dashboardModulesData";
import { SAMPLE_ENROLLMENTS, SAMPLE_TEACHERS } from "@/data/enrollmentFeeData";
import {
  DEFAULT_CLASSES,
  DEFAULT_BOARDS,
  DEFAULT_SUBJECTS,
} from "@/data/academicMasterData";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useDemoStorage, DEMO_STORAGE_KEYS } from "@/lib/demoStorage";
import { recordCreate, recordUpdate } from "@/lib/auditService";
import { DAYS_OF_WEEK, parseTimeToMinutes } from "@/lib/timetableUtils";
import {
  countBatchActiveWeeklySessions,
  countBatchOccupiedSeats,
  createUniqueBatchId,
  formatBatchWeeklyScheduleSummary,
  parseBatchScheduleSummary,
  previewBatchTimetableSessions,
  reassignDemoBatchTeacher,
} from "@/lib/batchScheduleUtils";

type SetupSubTab = "classes" | "subjects" | "batches" | "faculty";

export function DemoAcademicSetupModule() {
  const workspace = useWorkspace();
  const [activeSubTab, setActiveSubTab] = useState<SetupSubTab>("batches");

  
  const [classes, setClasses] = useDemoStorage<AcademicClass[]>(
    DEMO_STORAGE_KEYS.ACADEMIC_CLASSES,
    DEFAULT_CLASSES
  );
  const [boards, setBoards] = useDemoStorage<AcademicBoard[]>(
    DEMO_STORAGE_KEYS.ACADEMIC_BOARDS,
    DEFAULT_BOARDS
  );
  const [subjects, setSubjects] = useDemoStorage<AcademicSubject[]>(
    DEMO_STORAGE_KEYS.ACADEMIC_SUBJECTS,
    DEFAULT_SUBJECTS
  );
  const [faculty, setFaculty] = useDemoStorage<TeacherProfile[]>(
    DEMO_STORAGE_KEYS.FACULTY,
    SAMPLE_TEACHERS
  );
  const [batches, setBatches] = useDemoStorage<BatchDefinition[]>(
    DEMO_STORAGE_KEYS.BATCHES,
    SAMPLE_BATCHES
  );
  const [enrollments] = useDemoStorage<SubjectEnrollment[]>(
    DEMO_STORAGE_KEYS.ENROLLMENTS,
    SAMPLE_ENROLLMENTS
  );
  const [timetableSlots, setTimetableSlots] = useDemoStorage<TimetableSlot[]>(
    DEMO_STORAGE_KEYS.TIMETABLE,
    SAMPLE_TIMETABLE
  );

  const [notification, setNotification] = useState<{ type: "success" | "error"; message: string } | null>(null);

  
  const [isAddClassModalOpen, setIsAddClassModalOpen] = useState(false);
  const [newClassName, setNewClassName] = useState("");
  const [newClassBoards, setNewClassBoards] = useState<string[]>(["ICSE", "CBSE"]);

  const [isAddSubjectModalOpen, setIsAddSubjectModalOpen] = useState(false);
  const [newSubName, setNewSubName] = useState("");
  const [newSubCode, setNewSubCode] = useState("");
  const [newSubClasses, setNewSubClasses] = useState<string[]>(["cls-9", "cls-10"]);
  const [newSubFee, setNewSubFee] = useState("1500");
  const [newSubDesc, setNewSubDesc] = useState("");

  const [isAddBatchModalOpen, setIsAddBatchModalOpen] = useState(false);
  const [batchNameInput, setBatchNameInput] = useState("");
  const [batchClassInput, setBatchClassInput] = useState(classes[0]?.name || "Class X");
  const [batchBoardInput, setBatchBoardInput] = useState("");
  const [batchSubjectInput, setBatchSubjectInput] = useState(subjects[0]?.name || "Mathematics");
  const [batchTeacherIdInput, setBatchTeacherIdInput] = useState(faculty[0]?.id || "");
  const [batchCapacityInput, setBatchCapacityInput] = useState("25");
  const [batchScheduleDays, setBatchScheduleDays] = useState<DayOfWeek[]>(["Monday", "Wednesday", "Friday"]);
  const [batchStartTimeInput, setBatchStartTimeInput] = useState("16:30");
  const [batchEndTimeInput, setBatchEndTimeInput] = useState("18:00");
  const [batchScheduleInput, setBatchScheduleInput] = useState("Mon, Wed, Fri (04:30 PM - 06:00 PM)");
  const [batchFeeInput, setBatchFeeInput] = useState("1500");
  const [openScheduleAfterCreate, setOpenScheduleAfterCreate] = useState(false);

  const [schedulingBatch, setSchedulingBatch] = useState<BatchDefinition | null>(null);
  const [scheduleDays, setScheduleDays] = useState<DayOfWeek[]>(["Monday", "Wednesday", "Friday"]);
  const [scheduleStartTime, setScheduleStartTime] = useState("16:30");
  const [scheduleEndTime, setScheduleEndTime] = useState("18:00");
  const [scheduleTeacherId, setScheduleTeacherId] = useState("");
  const [scheduleError, setScheduleError] = useState("");
  const [scheduleSaving, setScheduleSaving] = useState(false);
  const [pendingScheduleBatchId, setPendingScheduleBatchId] = useState<string | null>(null);

  useEffect(() => {
    if (!schedulingBatch) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !scheduleSaving) {
        setSchedulingBatch(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [schedulingBatch, scheduleSaving]);

  const [isAddTeacherModalOpen, setIsAddTeacherModalOpen] = useState(false);
  const [newTeacherName, setNewTeacherName] = useState("");
  const [newTeacherEmail, setNewTeacherEmail] = useState("");
  const [newTeacherSubjects, setNewTeacherSubjects] = useState<string[]>(["Mathematics"]);
  const [newTeacherBatches, setNewTeacherBatches] = useState("");

  
  const showNotice = (message: string, type: "success" | "error" = "success") => {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), 4500);
  };

  
  const handleToggleClassStatus = (clsId: string) => {
    const targetCls = classes.find((c) => c.id === clsId);
    const newStatus = !targetCls?.isActive;
    setClasses((prev) =>
      prev.map((c) => (c.id === clsId ? { ...c, isActive: !c.isActive } : c))
    );
    recordUpdate({
      action: "Toggle Class Status",
      type: "system",
      target: targetCls ? targetCls.name : clsId,
      details: `Updated class active status to: ${newStatus ? "Active" : "Inactive"}.`,
      performedBy: "Academy Administrator",
      actorRole: "academy-admin",
      entityType: "setting",
      entityId: clsId,
      outcome: "SUCCESS",
      changedFields: ["isActive"],
      diff: [{ fieldName: "isActive", before: String(targetCls?.isActive), after: String(newStatus) }],
      sourcePortal: "academy-admin",
    });
    showNotice("Class status updated.");
  };

  const handleToggleBoardStatus = (boardId: string) => {
    const targetBoard = boards.find((b) => b.id === boardId);
    const newStatus = !targetBoard?.isActive;
    setBoards((prev) =>
      prev.map((b) => (b.id === boardId ? { ...b, isActive: !b.isActive } : b))
    );
    recordUpdate({
      action: "Toggle Board Status",
      type: "system",
      target: targetBoard ? targetBoard.name : boardId,
      details: `Updated educational board active status to: ${newStatus ? "Active" : "Inactive"}.`,
      performedBy: "Academy Administrator",
      actorRole: "academy-admin",
      entityType: "setting",
      entityId: boardId,
      outcome: "SUCCESS",
      changedFields: ["isActive"],
      diff: [{ fieldName: "isActive", before: String(targetBoard?.isActive), after: String(newStatus) }],
      sourcePortal: "academy-admin",
    });
    showNotice("Board status updated.");
  };

  const handleCreateClass = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newClassName.trim();
    if (cleanName.length < 2) {
      showNotice("Class name must be at least 2 characters.", "error");
      return;
    }
    const cleanId = `cls-${cleanName.toLowerCase().replace(/[^a-z0-9]/g, "")}`;
    if (classes.some((c) => c.name.toLowerCase() === cleanName.toLowerCase() || c.id === cleanId)) {
      showNotice(`A class named "${cleanName}" already exists.`, "error");
      return;
    }
    const newRecord: AcademicClass = {
      id: cleanId,
      name: cleanName,
      supportedBoards: newClassBoards.length > 0 ? newClassBoards : ["ICSE", "CBSE"],
      isActive: true,
    };
    setClasses((prev) => [...prev, newRecord]);
    recordCreate({
      action: "Create Academic Class",
      type: "system",
      target: cleanName,
      details: `Created new academic grade tier "${cleanName}" with boards: ${newRecord.supportedBoards.join(", ")}.`,
      performedBy: "Academy Administrator",
      actorRole: "academy-admin",
      entityType: "setting",
      entityId: cleanId,
      outcome: "SUCCESS",
      changedFields: ["name", "supportedBoards", "isActive"],
      sourcePortal: "academy-admin",
    });
    setIsAddClassModalOpen(false);
    setNewClassName("");
    showNotice(`Added master record for "${cleanName}".`);
  };

  
  const handleToggleSubjectStatus = (subId: string) => {
    const targetSub = subjects.find((s) => s.id === subId);
    const newStatus = !targetSub?.isActive;
    setSubjects((prev) =>
      prev.map((s) => (s.id === subId ? { ...s, isActive: !s.isActive } : s))
    );
    recordUpdate({
      action: "Toggle Subject Status",
      type: "system",
      target: targetSub ? targetSub.name : subId,
      details: `Updated curriculum subject active status to: ${newStatus ? "Active" : "Inactive"}.`,
      performedBy: "Academy Administrator",
      actorRole: "academy-admin",
      entityType: "setting",
      entityId: subId,
      outcome: "SUCCESS",
      changedFields: ["isActive"],
      diff: [{ fieldName: "isActive", before: String(targetSub?.isActive), after: String(newStatus) }],
      sourcePortal: "academy-admin",
    });
    showNotice("Subject status updated.");
  };

  const handleCreateSubject = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newSubName.trim();
    const cleanCode = newSubCode.trim().toUpperCase();
    if (cleanName.length < 2 || cleanCode.length < 2) {
      showNotice("Subject name and code must each be at least 2 characters.", "error");
      return;
    }
    if (subjects.some((s) => s.name.toLowerCase() === cleanName.toLowerCase() || s.code.toUpperCase() === cleanCode)) {
      showNotice(`A subject named "${cleanName}" or with code "${cleanCode}" already exists.`, "error");
      return;
    }
    const cleanId = `sub-${cleanCode.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8)}`;
    const newSub: AcademicSubject = {
      id: cleanId,
      name: cleanName,
      code: newSubCode.trim().toUpperCase(),
      applicableClassIds: newSubClasses.length > 0 ? newSubClasses : classes.map((c) => c.id),
      defaultMonthlyFee: parseInt(newSubFee, 10) || 1500,
      isActive: true,
      description: newSubDesc.trim(),
    };
    setSubjects((prev) => [...prev, newSub]);
    recordCreate({
      action: "Create Curriculum Subject",
      type: "system",
      target: `${cleanName} (${newSub.code})`,
      details: `Added curriculum catalog subject ${cleanName} (${newSub.code}). Default Fee: ₹${newSub.defaultMonthlyFee}/mo.`,
      performedBy: "Academy Administrator",
      actorRole: "academy-admin",
      entityType: "setting",
      entityId: cleanId,
      outcome: "SUCCESS",
      changedFields: ["name", "code", "defaultMonthlyFee", "isActive"],
      sourcePortal: "academy-admin",
    });
    setIsAddSubjectModalOpen(false);
    setNewSubName("");
    setNewSubCode("");
    setNewSubDesc("");
    showNotice(`Added subject "${cleanName}" to the catalog.`);
  };

  
  const handleToggleBatchStatus = (batchId: string) => {
    const targetBatch = batches.find((b) => b.id === batchId);
    const newStatus = targetBatch?.status === "active" ? "upcoming" : "active";
    setBatches((prev) =>
      prev.map((b) => (b.id === batchId ? { ...b, status: b.status === "active" ? "upcoming" : "active" } : b))
    );
    recordUpdate({
      action: "Toggle Batch Status",
      type: "system",
      target: targetBatch ? targetBatch.name : batchId,
      details: `Updated batch operational status to: ${newStatus}.`,
      performedBy: "Academy Administrator",
      actorRole: "academy-admin",
      entityType: "batch",
      entityId: batchId,
      outcome: "SUCCESS",
      changedFields: ["status"],
      diff: [{ fieldName: "status", before: targetBatch?.status || "active", after: newStatus }],
      sourcePortal: "academy-admin",
    });
    showNotice("Batch status updated.");
  };

  const handleCreateBatch = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = batchNameInput.trim();
    if (cleanName.length < 2) {
      showNotice("Batch name must be at least 2 characters.", "error");
      return;
    }
    if (
      batches.some(
        (b) =>
          b.name.trim().toLowerCase() === cleanName.toLowerCase() &&
          b.classGrade === batchClassInput &&
          (b.board || "").trim().toLowerCase() === batchBoardInput.trim().toLowerCase() &&
          b.subject === batchSubjectInput
      )
    ) {
      showNotice(`A batch named "${cleanName}" already exists for ${batchClassInput} ${batchSubjectInput}.`, "error");
      return;
    }
    const parsedCapacity = Number(batchCapacityInput);
    if (!Number.isInteger(parsedCapacity) || parsedCapacity < 1 || parsedCapacity > 500) {
      showNotice("Batch capacity must be a whole number between 1 and 500.", "error");
      return;
    }
    const startMins = parseTimeToMinutes(batchStartTimeInput);
    const endMins = parseTimeToMinutes(batchEndTimeInput);
    if (batchScheduleDays.length === 0 || startMins < 0 || endMins - startMins < 15) {
      showNotice("Select at least one weekly day and a valid time range (at least 15 minutes).", "error");
      return;
    }
    const teacher = faculty.find((t) => t.id === batchTeacherIdInput && (t.status ?? "active") === "active");
    if (!teacher) {
      showNotice("Select an active faculty member before creating a batch.", "error");
      return;
    }
    const formattedSchedule =
      formatBatchWeeklyScheduleSummary(batchScheduleDays, batchStartTimeInput, batchEndTimeInput) ||
      batchScheduleInput.trim();
    const newBatch: BatchDefinition = {
      id: createUniqueBatchId(),
      name: cleanName,
      subject: batchSubjectInput,
      classGrade: batchClassInput,
      ...(batchBoardInput ? { board: batchBoardInput } : {}),
      teacherId: teacher.id,
      teacherName: teacher.name,
      capacity: parsedCapacity,
      enrolledCount: 0,
      schedule: formattedSchedule,
      monthlyFee: parseInt(batchFeeInput, 10) || 1500,
      status: "active",
    };
    setBatches((prev) => [newBatch, ...prev]);

    
    if (teacher) {
      const hasSubject = teacher.assignedSubjects.some(
        (s) => s.toLowerCase() === batchSubjectInput.toLowerCase()
      );
      const hasBatch = (teacher.batches || []).some(
        (b) => b.trim().toLowerCase() === newBatch.name.trim().toLowerCase()
      );
      if (!hasSubject || !hasBatch) {
        const updatedTeacher: TeacherProfile = {
          ...teacher,
          assignedSubjects: hasSubject
            ? teacher.assignedSubjects
            : [...teacher.assignedSubjects, batchSubjectInput],
          batches: hasBatch
            ? teacher.batches || []
            : [...(teacher.batches || []), newBatch.name],
        };
        setFaculty((prev) => prev.map((t) => (t.id === teacher.id ? updatedTeacher : t)));
      }
    }
    recordCreate({
      action: "Create Batch",
      type: "enrollment",
      target: `${newBatch.name} · ${newBatch.subject}`,
      details: `Created batch ${newBatch.name} (${newBatch.classGrade}). Teacher: ${newBatch.teacherName}, Fee: ₹${newBatch.monthlyFee}/mo.`,
      performedBy: "Academy Administrator",
      actorRole: "academy-admin",
      entityType: "batch",
      entityId: newBatch.id,
      outcome: "SUCCESS",
      changedFields: ["name", "subject", "classGrade", "teacherName", "capacity", "monthlyFee"],
      sourcePortal: "academy-admin",
    });
    setIsAddBatchModalOpen(false);
    setBatchNameInput("");
    setBatchBoardInput("");
    if (openScheduleAfterCreate) {
      setOpenScheduleAfterCreate(false);
      openScheduleModal(newBatch, {
        days: batchScheduleDays,
        startTime: batchStartTimeInput,
        endTime: batchEndTimeInput,
      });
    } else {
      setPendingScheduleBatchId(newBatch.id);
    }
    showNotice(`Created batch "${newBatch.name}" assigned to ${newBatch.teacherName}.`);
  };

  const openScheduleModal = (
    batch: BatchDefinition,
    override?: { days: DayOfWeek[]; startTime: string; endTime: string }
  ) => {
    const parsed = override ?? parseBatchScheduleSummary(batch.schedule);
    setSchedulingBatch(batch);
    setScheduleDays(parsed.days);
    setScheduleStartTime(parsed.startTime);
    setScheduleEndTime(parsed.endTime);
    setScheduleTeacherId(batch.teacherId);
    setScheduleError("");
  };

  const scheduleTeacherObj = faculty.find((t) => t.id === scheduleTeacherId);

  const scheduleTeacherChanged = Boolean(
    schedulingBatch && scheduleTeacherId && scheduleTeacherId !== schedulingBatch.teacherId
  );

  const scheduleReassignPreview = useMemo(() => {
    if (!schedulingBatch || !scheduleTeacherChanged) return null;
    return reassignDemoBatchTeacher({
      batchId: schedulingBatch.id,
      targetTeacherId: scheduleTeacherId,
      batches,
      faculty,
      timetableSlots,
    });
  }, [schedulingBatch, scheduleTeacherChanged, scheduleTeacherId, batches, faculty, timetableSlots]);

  const schedulePreview = useMemo(() => {
    if (!schedulingBatch) return null;
    return previewBatchTimetableSessions({
      batch: schedulingBatch,
      days: scheduleDays,
      startTime: scheduleStartTime,
      endTime: scheduleEndTime,
      teacherId: scheduleTeacherId,
      teacherName: scheduleTeacherObj?.name || schedulingBatch.teacherName,
      existingSlots: timetableSlots,
    });
  }, [
    schedulingBatch,
    scheduleDays,
    scheduleStartTime,
    scheduleEndTime,
    scheduleTeacherId,
    scheduleTeacherObj?.name,
    timetableSlots,
  ]);

  const handleReassignScheduleTeacher = () => {
    if (!schedulingBatch || !scheduleTeacherChanged || scheduleSaving) return;
    const res = reassignDemoBatchTeacher({
      batchId: schedulingBatch.id,
      targetTeacherId: scheduleTeacherId,
      batches,
      faculty,
      timetableSlots,
    });
    if (!res.ok) {
      setScheduleError(res.error);
      return;
    }
    setBatches(res.batches);
    setFaculty(res.faculty);
    if (res.transferredCount > 0) {
      setTimetableSlots(res.timetableSlots);
    }
    recordUpdate({
      action: "Reassign Batch Faculty",
      type: "enrollment",
      target: `${res.batch.name} (${res.batch.subject})`,
      details: `Reassigned batch ${res.batch.name} from ${res.previousTeacher?.name || res.batch.teacherName} to ${res.targetTeacher.name}. Transferred ${res.transferredCount} active timetable session${res.transferredCount === 1 ? "" : "s"}.`,
      performedBy: "Academy Administrator",
      actorRole: "academy-admin",
      entityType: "batch",
      entityId: res.batch.id,
      outcome: "SUCCESS",
      changedFields: res.transferredCount > 0 ? ["teacherId", "teacherName", "timetable"] : ["teacherId", "teacherName"],
      diff: [
        {
          fieldName: "teacherId",
          before: res.previousTeacher?.name || res.batch.teacherName,
          after: res.targetTeacher.name,
        },
      ],
      sourcePortal: "academy-admin",
    });
    const batchLabel = res.batch.name;
    const nextTeacherName = res.targetTeacher.name;
    const movedCount = res.transferredCount;
    setSchedulingBatch(null);
    showNotice(
      `Reassigned "${batchLabel}" to ${nextTeacherName}${movedCount > 0 ? ` and transferred ${movedCount} timetable session${movedCount === 1 ? "" : "s"}` : ""}.`
    );
  };

  const handleConfirmScheduleSessions = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schedulingBatch || !schedulePreview || scheduleSaving) return;
    if (!schedulePreview.valid) {
      setScheduleError(
        schedulePreview.error ||
          schedulePreview.items.find((item) => item.status !== "ready")?.reason ||
          "Resolve all schedule conflicts before creating timetable sessions."
      );
      return;
    }
    if (!workspace.saveDemoTimetableSlot) {
      setScheduleError("Timetable session creation is unavailable in this workspace mode.");
      return;
    }
    const nextSchedule = formatBatchWeeklyScheduleSummary(scheduleDays, scheduleStartTime, scheduleEndTime);
    let transferredCount = 0;
    if (scheduleTeacherChanged) {
      const reassignRes = reassignDemoBatchTeacher({
        batchId: schedulingBatch.id,
        targetTeacherId: scheduleTeacherId,
        batches,
        faculty,
        timetableSlots,
        nextSchedule: nextSchedule || undefined,
      });
      if (!reassignRes.ok) {
        setScheduleError(reassignRes.error);
        return;
      }
      transferredCount = reassignRes.transferredCount;
      setBatches(reassignRes.batches);
      setFaculty(reassignRes.faculty);
      if (reassignRes.transferredCount > 0) {
        setTimetableSlots(reassignRes.timetableSlots);
      }
    }
    setScheduleSaving(true);
    setScheduleError("");
    let createdCount = 0;
    for (const item of schedulePreview.items) {
      if (item.status !== "ready") continue;
      const res = await workspace.saveDemoTimetableSlot({
        dayOfWeek: item.dayOfWeek,
        startTime: item.startTime,
        endTime: item.endTime,
        teacherId: scheduleTeacherId,
        subject: schedulingBatch.subject,
        batchId: schedulingBatch.id,
        batch: schedulingBatch.name,
        scheduleType: "recurring",
        status: "active",
      });
      if (!res.ok) {
        setScheduleSaving(false);
        setScheduleError(res.error || `Could not create session on ${item.dayOfWeek}.`);
        return;
      }
      createdCount += 1;
    }
    if (!scheduleTeacherChanged && nextSchedule) {
      setBatches((prev) =>
        prev.map((b) =>
          b.id === schedulingBatch.id
            ? {
                ...b,
                schedule: nextSchedule,
                teacherId: scheduleTeacherId,
                teacherName: scheduleTeacherObj?.name || b.teacherName,
              }
            : b
        )
      );
    }
    setScheduleSaving(false);
    setPendingScheduleBatchId(null);
    const createdBatchName = schedulingBatch.name;
    setSchedulingBatch(null);
    showNotice(
      `Created ${createdCount} recurring timetable session${createdCount === 1 ? "" : "s"} for "${createdBatchName}"${transferredCount > 0 ? ` and transferred ${transferredCount} existing session${transferredCount === 1 ? "" : "s"}` : ""}.`
    );
  };

  
  const handleToggleTeacherStatus = (teacherId: string) => {
    const targetTeacher = faculty.find((t) => t.id === teacherId);
    const newStatus = (targetTeacher?.status || "active") === "active" ? "inactive" : "active";
    setFaculty((prev) =>
      prev.map((t) =>
        t.id === teacherId
          ? { ...t, status: (t.status || "active") === "active" ? "inactive" : "active" }
          : t
      )
    );
    recordUpdate({
      action: "Toggle Faculty Status",
      type: "system",
      target: targetTeacher ? targetTeacher.name : teacherId,
      details: `Updated faculty member status to: ${newStatus}.`,
      performedBy: "Academy Administrator",
      actorRole: "academy-admin",
      entityType: "faculty",
      entityId: teacherId,
      outcome: "SUCCESS",
      changedFields: ["status"],
      diff: [{ fieldName: "status", before: targetTeacher?.status || "active", after: newStatus }],
      sourcePortal: "academy-admin",
    });
    showNotice("Faculty member status updated.");
  };

  const handleCreateTeacher = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newTeacherName.trim();
    if (cleanName.length < 2) {
      showNotice("Faculty name must be at least 2 characters.", "error");
      return;
    }
    const cleanId = `tch-${cleanName.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8)}`;
    const cleanEmail = newTeacherEmail.trim() || `${cleanId}@aroush.academy`;
    if (faculty.some((t) => t.id === cleanId || (t.email ?? "").toLowerCase() === cleanEmail.toLowerCase())) {
      showNotice(`A faculty record matching "${cleanName}" or "${cleanEmail}" already exists.`, "error");
      return;
    }
    const parsedBatches = newTeacherBatches
      ? newTeacherBatches.split(",").map((s) => s.trim()).filter(Boolean)
      : [];
    const newProf: TeacherProfile = {
      id: cleanId,
      name: cleanName,
      assignedSubjects: newTeacherSubjects.length > 0 ? newTeacherSubjects : ["Mathematics"],
      batches: parsedBatches,
      email: cleanEmail,
      status: "active",
    };
    setFaculty((prev) => [...prev, newProf]);
    recordCreate({
      action: "Register Faculty Member",
      type: "system",
      target: `${newProf.name} (${newProf.assignedSubjects.join(", ")})`,
      details: `Registered faculty member ${newProf.name} with assigned subjects: ${newProf.assignedSubjects.join(", ")}.`,
      performedBy: "Academy Administrator",
      actorRole: "academy-admin",
      entityType: "faculty",
      entityId: cleanId,
      outcome: "SUCCESS",
      changedFields: ["name", "assignedSubjects", "batches", "status"],
      sourcePortal: "academy-admin",
    });
    setIsAddTeacherModalOpen(false);
    setNewTeacherName("");
    setNewTeacherEmail("");
    setNewTeacherBatches("");
    showNotice(`Registered faculty member "${newProf.name}".`);
  };

  
  const eligibleTeachersForBatch = faculty.filter(
    (t) => (t.status ?? "active") === "active" && (t.assignedSubjects.includes(batchSubjectInput) || t.assignedSubjects.length === 0)
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      <Card padding="md">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "var(--space-3)" }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", marginBottom: "4px" }}>
              <h2 style={{ fontSize: "var(--text-lg)", margin: 0 }}>
                Academic Setup &amp; Master Catalogs
              </h2>
              <Badge variant="accent" size="sm">
                Academy Admin Master Data
              </Badge>
            </div>
            <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: 0 }}>
              Configure master records for Grades, Boards, Subject catalogs, Faculty allocations, and Physical Classroom Batches. Changes propagate dynamically to admission forms.
            </p>
          </div>

          <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap" }}>
            {activeSubTab === "classes" && (
              <Button variant="primary" size="sm" onClick={() => setIsAddClassModalOpen(true)}>
                + Add Grade Record
              </Button>
            )}
            {activeSubTab === "subjects" && (
              <Button variant="primary" size="sm" onClick={() => setIsAddSubjectModalOpen(true)}>
                + Add Catalog Subject
              </Button>
            )}
            {activeSubTab === "faculty" && (
              <Button variant="primary" size="sm" onClick={() => setIsAddTeacherModalOpen(true)}>
                + Add Faculty Record
              </Button>
            )}
            {activeSubTab === "batches" && pendingScheduleBatchId && (() => {
        const pendingBatch = batches.find((b) => b.id === pendingScheduleBatchId);
        if (!pendingBatch) return null;
        return (
          <div
            role="status"
            style={{
              backgroundColor: "var(--brand-sage-light)",
              border: "1px solid var(--color-border)",
              borderRadius: "var(--radius-md)",
              padding: "var(--space-3) var(--space-4)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "var(--space-3)",
            }}
          >
            <span style={{ fontSize: "var(--text-xs)", color: "var(--brand-ink)", fontWeight: 500 }}>
              Batch &quot;{pendingBatch.name}&quot; is saved ({pendingBatch.schedule}). Preview and create recurring timetable sessions when ready.
            </span>
            <div style={{ display: "flex", gap: "8px" }}>
              <Button type="button" size="sm" variant="primary" onClick={() => openScheduleModal(pendingBatch)}>
                Create Timetable Sessions
              </Button>
              <Button type="button" size="sm" variant="secondary" onClick={() => setPendingScheduleBatchId(null)}>
                Dismiss
              </Button>
            </div>
          </div>
        );
      })()}

      {activeSubTab === "batches" && (
              <Button variant="primary" size="sm" onClick={() => setIsAddBatchModalOpen(true)}>
                + Create New Batch
              </Button>
            )}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            gap: "var(--space-2)",
            borderTop: "1px solid var(--color-border)",
            marginTop: "var(--space-4)",
            paddingTop: "var(--space-3)",
            overflowX: "auto",
                
          }}
          role="tablist"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === "batches"}
            onClick={() => setActiveSubTab("batches")}
            style={{
              padding: "6px 14px",
              borderRadius: "var(--radius-sm)",
              border: "none",
              fontSize: "var(--text-xs)",
              fontWeight: activeSubTab === "batches" ? 600 : 400,
              backgroundColor: activeSubTab === "batches" ? "var(--color-primary)" : "var(--color-surface-muted)",
              color: activeSubTab === "batches" ? "var(--brand-white)" : "var(--color-primary)",
              cursor: "pointer",
              transition: "all var(--transition-fast)",
            }}
          >
            Classroom Batches ({batches.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === "classes"}
            onClick={() => setActiveSubTab("classes")}
            style={{
              padding: "6px 14px",
              borderRadius: "var(--radius-sm)",
              border: "none",
              fontSize: "var(--text-xs)",
              fontWeight: activeSubTab === "classes" ? 600 : 400,
              backgroundColor: activeSubTab === "classes" ? "var(--color-primary)" : "var(--color-surface-muted)",
              color: activeSubTab === "classes" ? "var(--brand-white)" : "var(--color-primary)",
              cursor: "pointer",
              transition: "all var(--transition-fast)",
            }}
          >
            Grades &amp; Boards ({classes.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === "subjects"}
            onClick={() => setActiveSubTab("subjects")}
            style={{
              padding: "6px 14px",
              borderRadius: "var(--radius-sm)",
              border: "none",
              fontSize: "var(--text-xs)",
              fontWeight: activeSubTab === "subjects" ? 600 : 400,
              backgroundColor: activeSubTab === "subjects" ? "var(--color-primary)" : "var(--color-surface-muted)",
              color: activeSubTab === "subjects" ? "var(--brand-white)" : "var(--color-primary)",
              cursor: "pointer",
              transition: "all var(--transition-fast)",
            }}
          >
            Subjects Catalog ({subjects.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === "faculty"}
            onClick={() => setActiveSubTab("faculty")}
            style={{
              padding: "6px 14px",
              borderRadius: "var(--radius-sm)",
              border: "none",
              fontSize: "var(--text-xs)",
              fontWeight: activeSubTab === "faculty" ? 600 : 400,
              backgroundColor: activeSubTab === "faculty" ? "var(--color-primary)" : "var(--color-surface-muted)",
              color: activeSubTab === "faculty" ? "var(--brand-white)" : "var(--color-primary)",
              cursor: "pointer",
              transition: "all var(--transition-fast)",
            }}
          >
            Faculty Allocations ({faculty.length})
          </button>
        </div>
      </Card>

      {notification && (
        <div
          style={{
            backgroundColor: notification.type === "success" ? "var(--color-success-bg)" : "var(--color-danger-bg)",
            border: `1px solid ${notification.type === "success" ? "var(--color-success-border)" : "var(--color-danger-border)"}`,
            borderRadius: "var(--radius-md)",
            padding: "var(--space-3) var(--space-4)",
            fontSize: "var(--text-xs)",
            fontWeight: 500,
            color: notification.type === "success" ? "var(--color-positive)" : "var(--color-danger)",
          }}
          role="status"
        >
          {notification.message}
        </div>
      )}

      {activeSubTab === "batches" && pendingScheduleBatchId && (() => {
        const pendingBatch = batches.find((b) => b.id === pendingScheduleBatchId);
        if (!pendingBatch) return null;
        return (
          <div
            role="status"
            style={{
              backgroundColor: "var(--brand-sage-light)",
              border: "1px solid var(--color-border)",
              borderRadius: "var(--radius-md)",
              padding: "var(--space-3) var(--space-4)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "var(--space-3)",
            }}
          >
            <span style={{ fontSize: "var(--text-xs)", color: "var(--brand-ink)", fontWeight: 500 }}>
              Batch &quot;{pendingBatch.name}&quot; is saved ({pendingBatch.schedule}). Preview and create recurring timetable sessions when ready.
            </span>
            <div style={{ display: "flex", gap: "8px" }}>
              <Button type="button" size="sm" variant="primary" onClick={() => openScheduleModal(pendingBatch)}>
                Create Timetable Sessions
              </Button>
              <Button type="button" size="sm" variant="secondary" onClick={() => setPendingScheduleBatchId(null)}>
                Dismiss
              </Button>
            </div>
          </div>
        );
      })()}

      {activeSubTab === "batches" && (
        <div style={{ backgroundColor: "var(--color-surface)", borderRadius: "var(--radius-lg)", border: "1px solid var(--color-border)", overflow: "hidden" }}>
          <div tabIndex={0} role="region" aria-label="Academic setup data table" style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "var(--text-xs)" }}>
              <thead>
                <tr style={{ backgroundColor: "var(--color-surface-muted)", borderBottom: "1px solid var(--color-border)" }}>
                  <th style={{ padding: "10px 14px", fontWeight: 600 }}>Batch Name</th>
                  <th style={{ padding: "10px 14px", fontWeight: 600 }}>Subject &amp; Class</th>
                  <th style={{ padding: "10px 14px", fontWeight: 600 }}>Assigned Instructor</th>
                  <th style={{ padding: "10px 14px", fontWeight: 600 }}>Weekly Schedule</th>
                  <th style={{ padding: "10px 14px", fontWeight: 600 }}>Capacity</th>
                  <th style={{ padding: "10px 14px", fontWeight: 600 }}>Monthly Rate</th>
                  <th style={{ padding: "10px 14px", fontWeight: 600 }}>Status</th>
                  <th style={{ padding: "10px 14px", fontWeight: 600, textAlign: "right" }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {batches.map((b) => {
                  const occupied = countBatchOccupiedSeats(b, enrollments);
                  const activeSessions = countBatchActiveWeeklySessions(b, timetableSlots);
                  const isFull = occupied >= b.capacity;
                  return (
                  <tr key={b.id} style={{ borderBottom: "1px solid var(--color-border)" }}>
                    <td style={{ padding: "12px 14px", fontWeight: 600, color: "var(--color-primary)" }}>
                      {b.name}
                    </td>
                    <td style={{ padding: "12px 14px" }}>
                      <span style={{ fontWeight: 600, color: "var(--color-primary)" }}>{b.subject}</span>
                      <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                        {b.classGrade}{b.board ? ` - ${b.board}` : ""}
                      </div>
                    </td>
                    <td style={{ padding: "12px 14px", color: "var(--color-primary)" }}>
                      {b.teacherName}
                    </td>
                    <td style={{ padding: "12px 14px", color: "var(--color-neutral-dark)" }}>
                      <div>{b.schedule}</div>
                      <div style={{ fontSize: "10px", marginTop: "2px", color: activeSessions > 0 ? "var(--color-success)" : "var(--color-warning)" }}>
                        {activeSessions > 0 ? `${activeSessions} timetable session${activeSessions === 1 ? "" : "s"}` : "Not scheduled in timetable"}
                      </div>
                    </td>
                    <td style={{ padding: "12px 14px" }}>
                      <span>{occupied} / {b.capacity} seats</span>
                      {isFull && (
                        <Badge variant="danger" size="sm" style={{ marginLeft: "6px" }}>Full</Badge>
                      )}
                    </td>
                    <td style={{ padding: "12px 14px", fontWeight: 600 }}>
                      ₹{b.monthlyFee.toLocaleString()}/mo
                      {(() => {
                        const matchingSub = subjects.find(
                          (s) => s.name.toLowerCase() === b.subject.toLowerCase(),
                        );
                        if (
                          matchingSub &&
                          b.monthlyFee !== matchingSub.defaultMonthlyFee
                        ) {
                          return (
                            <div
                              style={{
                                fontSize: "10px",
                                color: "var(--color-neutral-dark)",
                                marginTop: "2px",
                              }}
                            >
                              Batch Rate (Catalog: ₹{matchingSub.defaultMonthlyFee}/mo)
                            </div>
                          );
                        }
                        return null;
                      })()}
                    </td>
                    <td style={{ padding: "12px 14px" }}>
                      <Badge variant={b.status === "active" ? "success" : "neutral"} size="sm">
                        {b.status}
                      </Badge>
                    </td>
                    <td style={{ padding: "12px 14px", textAlign: "right" }}>
                      <div style={{ display: "inline-flex", gap: "6px", flexWrap: "wrap", justifyContent: "flex-end" }}>
                        <Button
                          type="button"
                          variant="accent"
                          size="sm"
                          onClick={() => openScheduleModal(b)}
                          style={{ fontSize: "11px", padding: "3px 8px" }}
                        >
                          <Calendar size={12} style={{ marginRight: "4px" }} aria-hidden="true" />
                          {activeSessions > 0 ? "Manage Schedule" : "Schedule Timetable"}
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => handleToggleBatchStatus(b.id)}
                          style={{ fontSize: "11px", padding: "3px 8px" }}
                        >
                          {b.status === "active" ? "Mark Upcoming" : "Mark Active"}
                        </Button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeSubTab === "classes" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "var(--space-6)" }}>
          <Card padding="md">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-3)" }}>
              <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>
                Academic Grades / Classes
              </h3>
              <Badge variant="neutral" size="sm">
                {classes.filter((c) => c.isActive).length} Active
              </Badge>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
              {classes.map((cls) => (
                <div
                  key={cls.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "var(--space-3)",
                    borderRadius: "var(--radius-md)",
                    backgroundColor: "var(--color-surface-muted)",
                    border: "1px solid var(--color-border)",
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, color: "var(--color-primary)" }}>{cls.name}</div>
                    <div style={{ display: "flex", gap: "4px", marginTop: "4px" }}>
                      {cls.supportedBoards.map((b) => (
                        <Badge key={b} variant="neutral" size="sm" style={{ fontSize: "10px" }}>
                          {b}
                        </Badge>
                      ))}
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)" }}>
                    <Badge variant={cls.isActive ? "success" : "neutral"} size="sm">
                      {cls.isActive ? "Active" : "Inactive"}
                    </Badge>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => handleToggleClassStatus(cls.id)}
                      style={{ fontSize: "11px", padding: "2px 8px" }}
                    >
                      {cls.isActive ? "Deactivate" : "Activate"}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card padding="md">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-3)" }}>
              <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>
                Supported Education Boards
              </h3>
              <Badge variant="neutral" size="sm">
                {boards.length} Boards
              </Badge>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
              {boards.map((brd) => (
                <div
                  key={brd.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "var(--space-3)",
                    borderRadius: "var(--radius-md)",
                    backgroundColor: "var(--color-surface-muted)",
                    border: "1px solid var(--color-border)",
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, color: "var(--color-primary)" }}>{brd.name}</div>
                    <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)", marginTop: "2px" }}>
                      Curriculum Standard: {brd.code}
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)" }}>
                    <Badge variant={brd.isActive ? "success" : "neutral"} size="sm">
                      {brd.isActive ? "Supported" : "Inactive"}
                    </Badge>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => handleToggleBoardStatus(brd.id)}
                      style={{ fontSize: "11px", padding: "2px 8px" }}
                    >
                      {brd.isActive ? "Deactivate" : "Activate"}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {activeSubTab === "subjects" && (
        <div style={{ backgroundColor: "var(--color-surface)", borderRadius: "var(--radius-lg)", border: "1px solid var(--color-border)", overflow: "hidden" }}>
          <div tabIndex={0} role="region" aria-label="Academic setup data table" style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "var(--text-xs)" }}>
              <thead>
                <tr style={{ backgroundColor: "var(--color-surface-muted)", borderBottom: "1px solid var(--color-border)" }}>
                  <th style={{ padding: "10px 14px", fontWeight: 600 }}>Subject Name</th>
                  <th style={{ padding: "10px 14px", fontWeight: 600 }}>Code</th>
                  <th style={{ padding: "10px 14px", fontWeight: 600 }}>Applicable Grades</th>
                  <th style={{ padding: "10px 14px", fontWeight: 600 }}>Default Monthly Fee</th>
                  <th style={{ padding: "10px 14px", fontWeight: 600 }}>Status</th>
                  <th style={{ padding: "10px 14px", fontWeight: 600, textAlign: "right" }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {subjects.map((s) => (
                  <tr key={s.id} style={{ borderBottom: "1px solid var(--color-border)" }}>
                    <td style={{ padding: "12px 14px" }}>
                      <div style={{ fontWeight: 600, color: "var(--color-primary)" }}>{s.name}</div>
                      {s.description && (
                        <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)", marginTop: "2px" }}>
                          {s.description}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: "12px 14px", fontFamily: "var(--font-mono)" }}>
                      {s.code}
                    </td>
                    <td style={{ padding: "12px 14px" }}>
                      <div style={{ display: "flex", gap: "4px", flexWrap: "wrap" }}>
                        {s.applicableClassIds.map((cid) => {
                          const cls = classes.find((c) => c.id === cid);
                          return (
                            <Badge key={cid} variant="neutral" size="sm" style={{ fontSize: "10px" }}>
                              {cls?.name || cid}
                            </Badge>
                          );
                        })}
                      </div>
                    </td>
                    <td style={{ padding: "12px 14px", fontWeight: 600 }}>
                      ₹{s.defaultMonthlyFee.toLocaleString()}/mo
                    </td>
                    <td style={{ padding: "12px 14px" }}>
                      <Badge variant={s.isActive ? "success" : "neutral"} size="sm">
                        {s.isActive ? "Active" : "Deactivated"}
                      </Badge>
                    </td>
                    <td style={{ padding: "12px 14px", textAlign: "right" }}>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleToggleSubjectStatus(s.id)}
                        style={{ fontSize: "11px", padding: "3px 8px" }}
                      >
                        {s.isActive ? "Deactivate" : "Activate"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeSubTab === "faculty" && (
        <div style={{ backgroundColor: "var(--color-surface)", borderRadius: "var(--radius-lg)", border: "1px solid var(--color-border)", overflow: "hidden" }}>
          <div tabIndex={0} role="region" aria-label="Academic setup data table" style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "var(--text-xs)" }}>
              <thead>
                <tr style={{ backgroundColor: "var(--color-surface-muted)", borderBottom: "1px solid var(--color-border)" }}>
                  <th style={{ padding: "10px 14px", fontWeight: 600 }}>Faculty Member</th>
                  <th style={{ padding: "10px 14px", fontWeight: 600 }}>Assigned Subjects</th>
                  <th style={{ padding: "10px 14px", fontWeight: 600 }}>Assigned Batches</th>
                  <th style={{ padding: "10px 14px", fontWeight: 600 }}>Contact Email</th>
                  <th style={{ padding: "10px 14px", fontWeight: 600 }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {faculty.map((t) => (
                  <tr key={t.id} style={{ borderBottom: "1px solid var(--color-border)" }}>
                    <td style={{ padding: "12px 14px", fontWeight: 600, color: "var(--color-primary)" }}>
                      {t.name}
                      <div style={{ fontSize: "10px", color: "var(--color-neutral-dark)", fontFamily: "monospace" }}>
                        ID: {t.id}
                      </div>
                    </td>
                    <td style={{ padding: "12px 14px" }}>
                      <div style={{ display: "flex", gap: "4px", flexWrap: "wrap" }}>
                        {t.assignedSubjects.map((sub) => (
                          <Badge key={sub} variant="accent" size="sm">
                            {sub}
                          </Badge>
                        ))}
                      </div>
                    </td>
                    <td style={{ padding: "12px 14px", color: "var(--color-neutral-dark)" }}>
                      {t.batches && t.batches.length > 0 ? (
                        t.batches.join(" • ")
                      ) : (
                        <span style={{ fontStyle: "italic", color: "var(--color-neutral-dark)" }}>No batches assigned</span>
                      )}
                    </td>
                    <td style={{ padding: "12px 14px" }}>
                      {t.email}
                    </td>
                    <td style={{ padding: "12px 14px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)" }}>
                        <Badge variant={(t.status || "active") === "active" ? "success" : "neutral"} size="sm">
                          {(t.status || "active") === "active" ? "Active Staff" : "Inactive"}
                        </Badge>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => handleToggleTeacherStatus(t.id)}
                          style={{ fontSize: "11px", padding: "2px 8px" }}
                        >
                          {(t.status || "active") === "active" ? "Deactivate" : "Activate"}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {isAddClassModalOpen && (
        <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, backgroundColor: "var(--color-overlay)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 110, padding: "var(--space-4)" }}>
          <div style={{ backgroundColor: "var(--color-surface)", borderRadius: "var(--radius-xl)", maxWidth: "440px", width: "100%", padding: "var(--space-6)", border: "1px solid var(--color-border)", boxShadow: "var(--shadow-lg)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-4)" }}>
              <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>Add Academic Grade Record</h3>
              <button type="button" onClick={() => setIsAddClassModalOpen(false)} style={{ border: "none", background: "none", cursor: "pointer", fontSize: "18px" }}><X size={14} /></button>
            </div>
            <form onSubmit={handleCreateClass} style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
              <div>
                <label style={{ fontSize: "var(--text-xs)", fontWeight: 600, display: "block", marginBottom: "4px" }}>Grade / Class Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Class VIII"
                  value={newClassName}
                  onChange={(e) => setNewClassName(e.target.value)}
                  style={{ width: "100%", padding: "8px 12px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-sm)" }}
                />
              </div>
              <div>
                <label style={{ fontSize: "var(--text-xs)", fontWeight: 600, display: "block", marginBottom: "6px" }}>Supported Education Boards</label>
                <div style={{ display: "flex", gap: "var(--space-3)", flexWrap: "wrap" }}>
                  {boards.map((b) => (
                    <label key={b.name} style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "var(--text-xs)", cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={newClassBoards.includes(b.name)}
                        onChange={(e) => {
                          if (e.target.checked) setNewClassBoards((prev) => [...prev, b.name]);
                          else setNewClassBoards((prev) => prev.filter((name) => name !== b.name));
                        }}
                      />
                      {b.name}
                    </label>
                  ))}
                </div>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)", marginTop: "var(--space-2)" }}>
                <Button type="button" variant="secondary" size="sm" onClick={() => setIsAddClassModalOpen(false)}>Cancel</Button>
                <Button type="submit" variant="primary" size="sm">Save Grade</Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isAddSubjectModalOpen && (
        <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, backgroundColor: "var(--color-overlay)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 110, padding: "var(--space-4)" }}>
          <div style={{ backgroundColor: "var(--color-surface)", borderRadius: "var(--radius-xl)", maxWidth: "480px", width: "100%", padding: "var(--space-6)", border: "1px solid var(--color-border)", boxShadow: "var(--shadow-lg)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-4)" }}>
              <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>Add Catalog Subject</h3>
              <button type="button" onClick={() => setIsAddSubjectModalOpen(false)} style={{ border: "none", background: "none", cursor: "pointer", fontSize: "18px" }}><X size={14} /></button>
            </div>
            <form onSubmit={handleCreateSubject} style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
              <div>
                <label style={{ fontSize: "var(--text-xs)", fontWeight: 600, display: "block", marginBottom: "4px" }}>Subject Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Statistics &amp; Analytics"
                  value={newSubName}
                  onChange={(e) => setNewSubName(e.target.value)}
                  style={{ width: "100%", padding: "8px 12px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-sm)" }}
                />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-3)" }}>
                <div>
                  <label style={{ fontSize: "var(--text-xs)", fontWeight: 600, display: "block", marginBottom: "4px" }}>Short Code *</label>
                  <input
                    type="text"
                    required
                    placeholder="STAT"
                    value={newSubCode}
                    onChange={(e) => setNewSubCode(e.target.value)}
                    style={{ width: "100%", padding: "8px 12px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-sm)" }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: "var(--text-xs)", fontWeight: 600, display: "block", marginBottom: "4px" }}>Default Monthly Fee (₹) *</label>
                  <input
                    type="number"
                    required
                    min="100"
                    value={newSubFee}
                    onChange={(e) => setNewSubFee(e.target.value)}
                    style={{ width: "100%", padding: "8px 12px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-sm)" }}
                  />
                </div>
              </div>
              <div>
                <label style={{ fontSize: "var(--text-xs)", fontWeight: 600, display: "block", marginBottom: "4px" }}>Applicable Grades</label>
                <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap" }}>
                  {classes.map((c) => (
                    <label key={c.id} style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "var(--text-xs)", cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={newSubClasses.includes(c.id)}
                        onChange={(e) => {
                          if (e.target.checked) setNewSubClasses((prev) => [...prev, c.id]);
                          else setNewSubClasses((prev) => prev.filter((id) => id !== c.id));
                        }}
                      />
                      {c.name}
                    </label>
                  ))}
                </div>
              </div>
              <div>
                <label style={{ fontSize: "var(--text-xs)", fontWeight: 600, display: "block", marginBottom: "4px" }}>Description (Optional)</label>
                <input
                  type="text"
                  placeholder="Curriculum scope, focus topics..."
                  value={newSubDesc}
                  onChange={(e) => setNewSubDesc(e.target.value)}
                  style={{ width: "100%", padding: "8px 12px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-sm)" }}
                />
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)", marginTop: "var(--space-2)" }}>
                <Button type="button" variant="secondary" size="sm" onClick={() => setIsAddSubjectModalOpen(false)}>Cancel</Button>
                <Button type="submit" variant="primary" size="sm">Save Subject</Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isAddBatchModalOpen && (
        <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, backgroundColor: "var(--color-overlay)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 110, padding: "var(--space-4)" }}>
          <div style={{ backgroundColor: "var(--color-surface)", borderRadius: "var(--radius-xl)", maxWidth: "520px", width: "100%", padding: "var(--space-6)", border: "1px solid var(--color-border)", boxShadow: "var(--shadow-lg)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-4)" }}>
              <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>Create Classroom Batch</h3>
              <button type="button" onClick={() => setIsAddBatchModalOpen(false)} style={{ border: "none", background: "none", cursor: "pointer", fontSize: "18px" }}><X size={14} /></button>
            </div>
            <form onSubmit={handleCreateBatch} style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
              <div>
                <label style={{ fontSize: "var(--text-xs)", fontWeight: 600, display: "block", marginBottom: "4px" }}>Batch Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Batch Delta (Class X Weekend)"
                  value={batchNameInput}
                  onChange={(e) => setBatchNameInput(e.target.value)}
                  style={{ width: "100%", padding: "8px 12px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-sm)" }}
                />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-3)" }}>
                <div>
                  <label style={{ fontSize: "var(--text-xs)", fontWeight: 600, display: "block", marginBottom: "4px" }}>Target Grade *</label>
                  <select
                    aria-label="Target Grade *"
                    value={batchClassInput}
                    onChange={(e) => setBatchClassInput(e.target.value)}
                    style={{ width: "100%", padding: "8px 12px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-sm)" }}
                  >
                    {classes.filter((c) => c.isActive).map((c) => (
                      <option key={c.id} value={c.name}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: "var(--text-xs)", fontWeight: 600, display: "block", marginBottom: "4px" }}>Subject *</label>
                  <select
                    aria-label="Subject *"
                    value={batchSubjectInput}
                    onChange={(e) => {
                      const newSub = e.target.value;
                      setBatchSubjectInput(newSub);
                      const foundSub = subjects.find((s) => s.name === newSub);
                      if (foundSub) {
                        setBatchFeeInput(String(foundSub.defaultMonthlyFee));
                      }
                      const nextTeachers = faculty.filter(
                        (t) => (t.status ?? "active") === "active" && (t.assignedSubjects.includes(newSub) || t.assignedSubjects.length === 0)
                      );
                      if (nextTeachers.length > 0 && !nextTeachers.some((t) => t.id === batchTeacherIdInput)) {
                        setBatchTeacherIdInput(nextTeachers[0].id);
                      }
                    }}
                    style={{ width: "100%", padding: "8px 12px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-sm)" }}
                  >
                    {subjects.filter((s) => s.isActive).map((s) => (
                      <option key={s.id} value={s.name}>{s.name}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label style={{ fontSize: "var(--text-xs)", fontWeight: 600, display: "block", marginBottom: "4px" }}>Target Board (Optional)</label>
                <select
                  aria-label="Target Board"
                  value={batchBoardInput}
                  onChange={(e) => setBatchBoardInput(e.target.value)}
                  style={{ width: "100%", padding: "8px 12px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-sm)" }}
                >
                  <option value="">All Supported Boards</option>
                  {boards.filter((b) => b.isActive).map((b) => (
                    <option key={b.id} value={b.name}>{b.name} ({b.code})</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ fontSize: "var(--text-xs)", fontWeight: 600, display: "block", marginBottom: "4px" }}>Assigned Instructor *</label>
                <select
                  aria-label="Assigned Instructor *"
                  value={batchTeacherIdInput}
                  onChange={(e) => setBatchTeacherIdInput(e.target.value)}
                  style={{ width: "100%", padding: "8px 12px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-sm)" }}
                >
                  {eligibleTeachersForBatch.length > 0 ? (
                    eligibleTeachersForBatch.map((t) => (
                      <option key={t.id} value={t.id}>{t.name} ({t.assignedSubjects.join(", ")})</option>
                    ))
                  ) : (
                    faculty.map((t) => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))
                  )}
                </select>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-3)" }}>
                <div>
                  <label style={{ fontSize: "var(--text-xs)", fontWeight: 600, display: "block", marginBottom: "4px" }}>Seating Capacity</label>
                  <input
                    type="number"
                    min="5"
                    max="60"
                    value={batchCapacityInput}
                    onChange={(e) => setBatchCapacityInput(e.target.value)}
                    style={{ width: "100%", padding: "8px 12px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-sm)" }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: "var(--text-xs)", fontWeight: 600, display: "block", marginBottom: "4px" }}>Monthly Subject Rate (₹)</label>
                  <input
                    type="number"
                    min="100"
                    value={batchFeeInput}
                    onChange={(e) => setBatchFeeInput(e.target.value)}
                    style={{ width: "100%", padding: "8px 12px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-sm)" }}
                  />
                </div>
              </div>
              <div>
                <label style={{ fontSize: "var(--text-xs)", fontWeight: 600, display: "block", marginBottom: "4px" }}>Weekly Days</label>
                <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                  {DAYS_OF_WEEK.map((day) => {
                    const checked = batchScheduleDays.includes(day);
                    return (
                      <label key={day} style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "11px", padding: "4px 8px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", backgroundColor: checked ? "var(--brand-sage-light)" : "var(--color-surface)", cursor: "pointer" }}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(ev) => {
                            const nextDays = ev.target.checked
                              ? DAYS_OF_WEEK.filter((d) => batchScheduleDays.includes(d) || d === day)
                              : batchScheduleDays.filter((d) => d !== day);
                            setBatchScheduleDays(nextDays);
                            setBatchScheduleInput(formatBatchWeeklyScheduleSummary(nextDays, batchStartTimeInput, batchEndTimeInput));
                          }}
                        />
                        {day.slice(0, 3)}
                      </label>
                    );
                  })}
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-3)" }}>
                <div>
                  <label style={{ fontSize: "var(--text-xs)", fontWeight: 600, display: "block", marginBottom: "4px" }}>Start Time</label>
                  <input
                    aria-label="Start Time"
                    type="time"
                    value={batchStartTimeInput}
                    onChange={(e) => {
                      setBatchStartTimeInput(e.target.value);
                      setBatchScheduleInput(formatBatchWeeklyScheduleSummary(batchScheduleDays, e.target.value, batchEndTimeInput));
                    }}
                    style={{ width: "100%", padding: "8px 12px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-sm)", boxSizing: "border-box" }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: "var(--text-xs)", fontWeight: 600, display: "block", marginBottom: "4px" }}>End Time</label>
                  <input
                    aria-label="End Time"
                    type="time"
                    value={batchEndTimeInput}
                    onChange={(e) => {
                      setBatchEndTimeInput(e.target.value);
                      setBatchScheduleInput(formatBatchWeeklyScheduleSummary(batchScheduleDays, batchStartTimeInput, e.target.value));
                    }}
                    style={{ width: "100%", padding: "8px 12px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-sm)", boxSizing: "border-box" }}
                  />
                </div>
              </div>
              <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                Weekly Schedule Summary: <strong style={{ color: "var(--color-primary)" }}>{batchScheduleInput || "Select days and time"}</strong>
              </div>
              <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "var(--text-xs)", color: "var(--color-primary)", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={openScheduleAfterCreate}
                  onChange={(e) => setOpenScheduleAfterCreate(e.target.checked)}
                />
                Preview &amp; create recurring timetable sessions after saving batch
              </label>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)", marginTop: "var(--space-2)" }}>
                <Button type="button" variant="secondary" size="sm" onClick={() => setIsAddBatchModalOpen(false)}>Cancel</Button>
                <Button type="submit" variant="primary" size="sm">Create Batch</Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {schedulingBatch && (
        <div role="dialog" aria-modal="true" aria-labelledby="schedule-batch-title" style={{ position: "fixed", inset: 0, backgroundColor: "var(--color-overlay)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 115, padding: "var(--space-4)" }}>
          <div style={{ backgroundColor: "var(--color-surface)", borderRadius: "var(--radius-xl)", maxWidth: "600px", width: "100%", maxHeight: "90vh", overflowY: "auto", padding: "var(--space-6)", border: "1px solid var(--color-border)", boxShadow: "var(--shadow-lg)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-3)" }}>
              <div>
                <h3 id="schedule-batch-title" style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>
                  Schedule Batch Timetable - {schedulingBatch.name}
                </h3>
                <p style={{ margin: "2px 0 0", fontSize: "11px", color: "var(--color-neutral-dark)" }}>
                  {schedulingBatch.subject} ({schedulingBatch.classGrade}). Rooms are optional and not enforced by academy scheduling.
                </p>
              </div>
              <button type="button" aria-label="Close schedule dialog" disabled={scheduleSaving} onClick={() => setSchedulingBatch(null)} style={{ border: "none", background: "none", cursor: "pointer", padding: "4px" }}>
                <X size={16} />
              </button>
            </div>

            {(scheduleError || (scheduleReassignPreview && !scheduleReassignPreview.ok)) && (
              <div role="alert" style={{ marginBottom: "var(--space-3)", padding: "8px 12px", borderRadius: "var(--radius-sm)", backgroundColor: "var(--brand-limestone-light)", border: "1px solid var(--color-danger-border)", color: "var(--color-danger)", fontSize: "var(--text-xs)" }}>
                {scheduleError || (scheduleReassignPreview && !scheduleReassignPreview.ok ? scheduleReassignPreview.error : "")}
              </div>
            )}

            <form onSubmit={(e) => { void handleConfirmScheduleSessions(e); }} style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
              <div>
                <label style={{ fontSize: "var(--text-xs)", fontWeight: 600, display: "block", marginBottom: "4px" }}>Assigned Teacher</label>
                <select
                  aria-label="Schedule Assigned Teacher"
                  value={scheduleTeacherId}
                  onChange={(e) => { setScheduleTeacherId(e.target.value); setScheduleError(""); }}
                  style={{ width: "100%", padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-xs)" }}
                >
                  {faculty.filter((t) => (t.status ?? "active") === "active").map((t) => (
                    <option key={t.id} value={t.id}>{t.name} ({t.assignedSubjects.join(", ")})</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ fontSize: "var(--text-xs)", fontWeight: 600, display: "block", marginBottom: "4px" }}>Weekly Days</label>
                <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                  {DAYS_OF_WEEK.map((day) => {
                    const checked = scheduleDays.includes(day);
                    return (
                      <label key={day} style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "11px", padding: "4px 8px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)", backgroundColor: checked ? "var(--brand-sage-light)" : "var(--color-surface)", cursor: "pointer" }}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(ev) => {
                            const nextDays = ev.target.checked
                              ? DAYS_OF_WEEK.filter((d) => scheduleDays.includes(d) || d === day)
                              : scheduleDays.filter((d) => d !== day);
                            setScheduleDays(nextDays);
                            setScheduleError("");
                          }}
                        />
                        {day}
                      </label>
                    );
                  })}
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-3)" }}>
                <div>
                  <label style={{ fontSize: "var(--text-xs)", fontWeight: 600, display: "block", marginBottom: "4px" }}>Start Time</label>
                  <input
                    aria-label="Schedule Start Time"
                    type="time"
                    value={scheduleStartTime}
                    onChange={(e) => { setScheduleStartTime(e.target.value); setScheduleError(""); }}
                    style={{ width: "100%", padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-xs)", boxSizing: "border-box" }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: "var(--text-xs)", fontWeight: 600, display: "block", marginBottom: "4px" }}>End Time</label>
                  <input
                    aria-label="Schedule End Time"
                    type="time"
                    value={scheduleEndTime}
                    onChange={(e) => { setScheduleEndTime(e.target.value); setScheduleError(""); }}
                    style={{ width: "100%", padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-xs)", boxSizing: "border-box" }}
                  />
                </div>
              </div>

              <div style={{ padding: "var(--space-3)", borderRadius: "var(--radius-md)", border: "1px solid var(--color-border)", backgroundColor: "var(--color-surface-muted)" }}>
                <div style={{ fontSize: "var(--text-xs)", fontWeight: 700, color: "var(--color-primary)", marginBottom: "8px" }}>
                  Proposed Recurring Sessions Preview ({schedulePreview?.items.length ?? 0})
                </div>
                {schedulePreview?.error ? (
                  <p role="status" style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--color-danger)" }}>{schedulePreview.error}</p>
                ) : (
                  <div style={{ display: "grid", gap: "6px" }}>
                    {schedulePreview?.items.map((item) => (
                      <div key={item.dayOfWeek} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap", padding: "6px 8px", borderRadius: "var(--radius-sm)", backgroundColor: "var(--color-surface)", border: "1px solid var(--color-border-subtle)", fontSize: "11px" }}>
                        <div>
                          <strong>{item.dayOfWeek}</strong> - {item.timeLabel} ({schedulingBatch.name})
                          {item.reason && (
                            <div style={{ color: "var(--color-danger)", marginTop: "2px" }}>{item.reason}</div>
                          )}
                        </div>
                        <Badge variant={item.status === "ready" ? "success" : item.status === "duplicate" ? "warning" : "danger"} size="sm">
                          {item.status === "ready" ? "Ready" : item.status === "duplicate" ? "Already Scheduled" : "Conflict"}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)", flexWrap: "wrap", marginTop: "var(--space-2)" }}>
                <Button type="button" variant="secondary" size="sm" disabled={scheduleSaving} onClick={() => setSchedulingBatch(null)}>Cancel</Button>
                {scheduleTeacherChanged && (
                  <Button
                    type="button"
                    variant="accent"
                    size="sm"
                    disabled={scheduleSaving || !scheduleReassignPreview?.ok}
                    onClick={handleReassignScheduleTeacher}
                  >
                    Reassign Batch Teacher
                  </Button>
                )}
                <Button type="submit" variant="primary" size="sm" disabled={scheduleSaving || !schedulePreview?.valid}>
                  {scheduleSaving ? "Creating Sessions..." : "Create Timetable Sessions"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isAddTeacherModalOpen && (
        <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, backgroundColor: "var(--color-overlay)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 110, padding: "var(--space-4)" }}>
          <div style={{ backgroundColor: "var(--color-surface)", borderRadius: "var(--radius-xl)", maxWidth: "460px", width: "100%", padding: "var(--space-6)", border: "1px solid var(--color-border)", boxShadow: "var(--shadow-lg)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-4)" }}>
              <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>Register Faculty Record</h3>
              <button type="button" onClick={() => setIsAddTeacherModalOpen(false)} style={{ border: "none", background: "none", cursor: "pointer", fontSize: "18px" }}><X size={14} /></button>
            </div>
            <form onSubmit={handleCreateTeacher} style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
              <div>
                <label style={{ fontSize: "var(--text-xs)", fontWeight: 600, display: "block", marginBottom: "4px" }}>Faculty Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. S. Sen (Senior Lecturer)"
                  value={newTeacherName}
                  onChange={(e) => setNewTeacherName(e.target.value)}
                  style={{ width: "100%", padding: "8px 12px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-sm)" }}
                />
              </div>
              <div>
                <label style={{ fontSize: "var(--text-xs)", fontWeight: 600, display: "block", marginBottom: "4px" }}>Institutional Email</label>
                <input
                  type="email"
                  placeholder="e.g. s.sen@aroush.academy"
                  value={newTeacherEmail}
                  onChange={(e) => setNewTeacherEmail(e.target.value)}
                  style={{ width: "100%", padding: "8px 12px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-sm)" }}
                />
              </div>
              <div>
                <label style={{ fontSize: "var(--text-xs)", fontWeight: 600, display: "block", marginBottom: "4px" }}>Assigned Subjects</label>
                <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap" }}>
                  {subjects.map((sub) => (
                    <label key={sub.id} style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "var(--text-xs)", cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={newTeacherSubjects.includes(sub.name)}
                        onChange={(e) => {
                          if (e.target.checked) setNewTeacherSubjects((prev) => [...prev, sub.name]);
                          else setNewTeacherSubjects((prev) => prev.filter((name) => name !== sub.name));
                        }}
                      />
                      {sub.name}
                    </label>
                  ))}
                </div>
              </div>
              <div>
                <label style={{ fontSize: "var(--text-xs)", fontWeight: 600, display: "block", marginBottom: "4px" }}>Assigned Batches (Comma Separated)</label>
                <input
                  type="text"
                  placeholder="e.g. Batch Delta, Batch Alpha"
                  value={newTeacherBatches}
                  onChange={(e) => setNewTeacherBatches(e.target.value)}
                  style={{ width: "100%", padding: "8px 12px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-input-border)", fontSize: "var(--text-sm)" }}
                />
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)", marginTop: "var(--space-2)" }}>
                <Button type="button" variant="secondary" size="sm" onClick={() => setIsAddTeacherModalOpen(false)}>Cancel</Button>
                <Button type="submit" variant="primary" size="sm">Register Faculty</Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
