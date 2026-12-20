import type {
  AssessmentRecord,
  BatchDefinition,
  ExamAttemptResult,
  IssuedCertificateRecord,
  MockExam,
  StudentProfile,
  SubjectEnrollment,
  UserRole,
} from "@/types";
import type { AuthUser } from "@/lib/auth/authTypes";

export interface AssessmentScopeParams {
  role: UserRole;
  teacherId?: string;
  targetStudent?: StudentProfile | null;
  enrollments: SubjectEnrollment[];
  batches?: BatchDefinition[];
  allowEnrolledBatchClass?: boolean;
}

export function isStudentEnrolledForAssessment(
  exam: { subject: string; batch?: string },
  studentId: string,
  enrollments: SubjectEnrollment[],
  batches?: BatchDefinition[],
): boolean {
  if (!studentId || !exam.subject) {
    return false;
  }
  const examSubject = exam.subject.trim().toLowerCase();
  const examBatchRaw = exam.batch?.trim().toLowerCase() ?? "";
  const matchedBatch =
    batches && examBatchRaw
      ? batches.find(
          (b) =>
            b.id.trim().toLowerCase() === examBatchRaw ||
            b.name.trim().toLowerCase() === examBatchRaw,
        )
      : undefined;

  return (enrollments || []).some((e) => {
    if (e.studentId !== studentId || (e.status || "active") !== "active") {
      return false;
    }
    if (e.subjectName.trim().toLowerCase() !== examSubject) {
      return false;
    }
    if (!batches || !examBatchRaw) {
      return true;
    }
    const enrBatchId = e.batchId?.trim().toLowerCase() ?? "";
    const enrBatchName = e.batchName?.trim().toLowerCase() ?? "";
    if (matchedBatch) {
      const targetId = matchedBatch.id.trim().toLowerCase();
      const targetName = matchedBatch.name.trim().toLowerCase();
      return (enrBatchId !== "" && enrBatchId === targetId) || enrBatchName === targetName;
    }
    return enrBatchName === examBatchRaw || enrBatchId === examBatchRaw;
  });
}

export function isAssessmentVisibleToStudent(
  exam: AssessmentRecord,
  student: StudentProfile | null | undefined,
  enrollments: SubjectEnrollment[],
  batches?: BatchDefinition[],
  allowEnrolledBatchClass = false,
): boolean {
  if (!exam || !student) {
    return false;
  }
  if (exam.status !== "published") {
    return false;
  }
  if (!allowEnrolledBatchClass && exam.classGrade !== student.classGrade) {
    return false;
  }
  return isStudentEnrolledForAssessment(exam, student.id, enrollments, batches);
}

export function resolveAuthorizedStudentId(
  role: UserRole,
  requestedStudentId: string | undefined,
  authenticatedUser: AuthUser | null | undefined,
  allowedStudentIds?: string[],
): string | null {
  if (role === "student") {
    if (authenticatedUser && authenticatedUser.role === "student") {
      return authenticatedUser.linkedStudentId || authenticatedUser.profileId || null;
    }
    return requestedStudentId || null;
  }
  if (role === "parent") {
    const authLinked =
      authenticatedUser && authenticatedUser.role === "parent"
        ? authenticatedUser.linkedStudentIds && authenticatedUser.linkedStudentIds.length > 0
          ? authenticatedUser.linkedStudentIds
          : authenticatedUser.linkedStudentId
            ? [authenticatedUser.linkedStudentId]
            : authenticatedUser.profileId
              ? [authenticatedUser.profileId]
              : []
        : null;
    const pool = authLinked !== null ? authLinked : allowedStudentIds ?? null;
    if (pool !== null) {
      if (pool.length === 0) {
        return null;
      }
      if (!requestedStudentId) {
        return pool[0];
      }
      return pool.includes(requestedStudentId) ? requestedStudentId : null;
    }
    return requestedStudentId || null;
  }
  return requestedStudentId || null;
}

export function canManageAssessmentRole(role: UserRole): boolean {
  return role === "academy-admin" || role === "teacher";
}

export function canManageAssessment(
  role: UserRole,
  exam: AssessmentRecord | null | undefined,
  teacherId?: string,
): boolean {
  if (!exam) return false;
  if (role === "academy-admin") return true;
  if (role === "teacher") return Boolean(teacherId) && exam.teacherId === teacherId;
  return false;
}

export function canConfigureAssessmentCert(
  role: UserRole,
  allowTeacherCertControl: boolean,
): boolean {
  if (role === "academy-admin") return true;
  if (role === "teacher") return Boolean(allowTeacherCertControl);
  return false;
}

export function canEditAssessmentMarks(
  role: UserRole,
  exam: AssessmentRecord | null | undefined,
  teacherId?: string,
): { allowed: boolean; reason?: string } {
  if (!canManageAssessment(role, exam, teacherId)) {
    return {
      allowed: false,
      reason: "Permission denied: You can only record marks for assessments assigned to you.",
    };
  }
  if (exam?.status === "published") {
    return {
      allowed: false,
      reason: "Marks cannot be modified after an assessment is published. Unpublish to draft first.",
    };
  }
  return { allowed: true };
}

export function canIssueCertificate(
  role: UserRole,
  exam: AssessmentRecord | null | undefined,
  teacherId: string | undefined,
  allowTeacherCertControl: boolean,
): boolean {
  if (!exam || exam.status !== "published" || !exam.certificatePolicy?.enabled) {
    return false;
  }
  if (role === "academy-admin") return true;
  if (role === "teacher") {
    return Boolean(teacherId) && exam.teacherId === teacherId && Boolean(allowTeacherCertControl);
  }
  return false;
}

export function canRevokeCertificate(
  role: UserRole,
  exam: AssessmentRecord | null | undefined,
  teacherId: string | undefined,
  allowTeacherCertControl: boolean,
): boolean {
  if (role === "academy-admin") return true;
  if (role === "teacher") {
    return Boolean(exam) && Boolean(teacherId) && exam!.teacherId === teacherId && Boolean(allowTeacherCertControl);
  }
  return false;
}

export function validateAssessmentMark(marks: number, maxMarks: number): boolean {
  return (
    typeof marks === "number" &&
    Number.isFinite(marks) &&
    typeof maxMarks === "number" &&
    Number.isFinite(maxMarks) &&
    maxMarks > 0 &&
    marks >= 0 &&
    marks <= maxMarks
  );
}

export function canAccessMockExam(
  exam: MockExam | null | undefined,
  role: UserRole,
  student: StudentProfile | null | undefined,
  teacherId: string | undefined,
  enrollments: SubjectEnrollment[],
  batches?: BatchDefinition[],
): boolean {
  if (!exam) return false;
  if (role === "academy-admin") return true;
  if (role === "teacher") return Boolean(teacherId) && exam.teacherId === teacherId;
  if (role === "student") {
    if (exam.status !== "published" || !student || exam.classGrade !== student.classGrade) {
      return false;
    }
    return isStudentEnrolledForAssessment(
      { subject: exam.subject, batch: exam.batchName },
      student.id,
      enrollments,
      batches,
    );
  }
  return false;
}

export function canSubmitMockExamAttempt(
  exam: MockExam | null | undefined,
  role: UserRole,
  student: StudentProfile | null | undefined,
  enrollments: SubjectEnrollment[],
  existingAttempts: ExamAttemptResult[],
  batches?: BatchDefinition[],
): boolean {
  if (role !== "student" || !student || !exam) return false;
  if (!canAccessMockExam(exam, role, student, undefined, enrollments, batches)) return false;
  return !existingAttempts.some(
    (attempt) => attempt.examId === exam.id && attempt.studentId === student.id,
  );
}

export function filterAssessmentsForRole(
  assessments: AssessmentRecord[],
  params: AssessmentScopeParams,
): AssessmentRecord[] {
  return assessments.filter((exam) => {
    if (params.role === "academy-admin") return true;
    if (params.role === "teacher") {
      return Boolean(params.teacherId) && exam.teacherId === params.teacherId;
    }
    if (params.role === "student" || params.role === "parent") {
      return isAssessmentVisibleToStudent(
        exam,
        params.targetStudent,
        params.enrollments,
        params.batches,
        Boolean(params.allowEnrolledBatchClass),
      );
    }
    return false;
  });
}

export function scopeAssessmentScoresForRole(
  exam: AssessmentRecord,
  params: AssessmentScopeParams,
) {
  if (params.role === "academy-admin") {
    return exam.studentScores;
  }
  if (params.role === "teacher") {
    return params.teacherId && exam.teacherId === params.teacherId ? exam.studentScores : [];
  }
  if (params.role === "student" || params.role === "parent") {
    if (
      !params.targetStudent ||
      !isAssessmentVisibleToStudent(
        exam,
        params.targetStudent,
        params.enrollments,
        params.batches,
        Boolean(params.allowEnrolledBatchClass),
      )
    ) {
      return [];
    }
    return exam.studentScores.filter((score) => score.studentId === params.targetStudent!.id);
  }
  return [];
}

export function filterIssuedCertificatesForRole(
  certificates: IssuedCertificateRecord[],
  assessments: AssessmentRecord[],
  params: AssessmentScopeParams,
): IssuedCertificateRecord[] {
  return certificates.filter((cert) => {
    const exam = assessments.find((a) => a.id === cert.assessmentId);
    if (params.role === "academy-admin") return true;
    if (params.role === "teacher") {
      return Boolean(exam) && Boolean(params.teacherId) && exam!.teacherId === params.teacherId;
    }
    if (params.role === "student" || params.role === "parent") {
      if (!params.targetStudent || cert.studentId !== params.targetStudent.id || !exam) {
        return false;
      }
      return isAssessmentVisibleToStudent(
        exam,
        params.targetStudent,
        params.enrollments,
        params.batches,
        Boolean(params.allowEnrolledBatchClass),
      );
    }
    return false;
  });
}

export function buildScopedCertAuditList(
  assessment: AssessmentRecord | null | undefined,
  certificates: IssuedCertificateRecord[],
  students: StudentProfile[],
  params: AssessmentScopeParams,
) {
  if (!assessment || !assessment.certificatePolicy?.enabled) {
    return [];
  }
  const scopedScores = scopeAssessmentScoresForRole(assessment, params);
  if (scopedScores.length === 0) {
    return [];
  }

  return scopedScores.map((score) => {
    const student = students.find((s) => s.id === score.studentId) || {
      id: score.studentId,
      name: score.studentName,
      classGrade: assessment.classGrade,
      board: "ICSE",
    };
    const percentage =
      assessment.totalMarks > 0
        ? Math.round((score.marksObtained / assessment.totalMarks) * 100)
        : 0;
    const isEligible =
      score.status === "evaluated" &&
      isEligibleForCertificate(assessment, score.marksObtained);
    const issuedCert = certificates.find(
      (c) =>
        c.assessmentId === assessment.id &&
        c.studentId === score.studentId &&
        c.status === "issued",
    );
    const revokedCert = certificates.find(
      (c) =>
        c.assessmentId === assessment.id &&
        c.studentId === score.studentId &&
        c.status === "revoked",
    );

    return {
      student,
      marksObtained: score.marksObtained,
      totalMarks: assessment.totalMarks,
      percentage,
      isEligible,
      status: score.status,
      issuedCert,
      revokedCert,
    };
  });
}

export function filterMockExamsForRole(
  mockExams: MockExam[],
  params: AssessmentScopeParams,
): MockExam[] {
  return mockExams.filter((exam) =>
    canAccessMockExam(
      exam,
      params.role,
      params.targetStudent,
      params.teacherId,
      params.enrollments,
      params.batches,
    ),
  );
}

export function isEligibleForCertificate(
  exam: AssessmentRecord,
  marksObtained: number,
): boolean {
  if (!exam || exam.status !== "published" || !exam.certificatePolicy?.enabled) {
    return false;
  }
  const pct =
    exam.totalMarks > 0
      ? Math.round((marksObtained / exam.totalMarks) * 100)
      : 0;
  return pct >= exam.certificatePolicy.minPercentage;
}
