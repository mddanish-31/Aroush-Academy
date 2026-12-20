"use client";

import type {
  AssessmentRecord,
  BatchDefinition,
  ExamAttemptResult,
  IssuedCertificateRecord,
  MockExam,
  StudentProfile,
  SubjectEnrollment,
  TeacherProfile,
} from "@/types";
import {
  SAMPLE_ASSESSMENTS,
  SAMPLE_BATCHES,
  SAMPLE_ISSUED_CERTIFICATES,
} from "@/data/dashboardModulesData";
import { SAMPLE_EXAM_RESULTS, SAMPLE_MOCK_EXAMS } from "@/data/mockExamData";
import { DEFAULT_CLASSES, DEFAULT_SUBJECTS, type AcademicClass, type AcademicSubject } from "@/data/academicMasterData";
import {
  SAMPLE_ENROLLMENTS,
  SAMPLE_STUDENTS,
  SAMPLE_TEACHERS,
} from "@/data/enrollmentFeeData";
import {
  DEMO_STORAGE_KEYS,
  getDemoStorage,
  setDemoStorage,
  subscribeDemoStorageKeys,
} from "@/lib/demoStorage";
import {
  recordAuditEvent,
  recordCreate,
  recordUpdate,
} from "@/lib/auditService";

export const DEMO_ASSESSMENT_KEYS = {
  assessments: DEMO_STORAGE_KEYS.ASSESSMENTS,
  mockExams: DEMO_STORAGE_KEYS.MOCK_EXAMS,
  examResults: DEMO_STORAGE_KEYS.EXAM_RESULTS,
  issuedCertificates: DEMO_STORAGE_KEYS.ISSUED_CERTIFICATES,
  allowTeacherCertControl: DEMO_STORAGE_KEYS.TEACHER_CERT_PERMISSION,
  students: DEMO_STORAGE_KEYS.STUDENTS,
  faculty: DEMO_STORAGE_KEYS.FACULTY,
  batches: DEMO_STORAGE_KEYS.BATCHES,
  enrollments: DEMO_STORAGE_KEYS.ENROLLMENTS,
  subjects: DEMO_STORAGE_KEYS.ACADEMIC_SUBJECTS,
  classes: DEMO_STORAGE_KEYS.ACADEMIC_CLASSES,
} as const;

export interface DemoAssessmentBundle {
  assessments: AssessmentRecord[];
  mockExams: MockExam[];
  examResults: ExamAttemptResult[];
  issuedCertificates: IssuedCertificateRecord[];
  allowTeacherCertControl: boolean;
  students: StudentProfile[];
  faculty: TeacherProfile[];
  batches: BatchDefinition[];
  enrollments: SubjectEnrollment[];
  subjects: AcademicSubject[];
  classes: AcademicClass[];
}

export function loadDemoAssessmentBundle(): DemoAssessmentBundle {
  return {
    assessments: getDemoStorage<AssessmentRecord[]>(
      DEMO_STORAGE_KEYS.ASSESSMENTS,
      SAMPLE_ASSESSMENTS
    ),
    mockExams: getDemoStorage<MockExam[]>(
      DEMO_STORAGE_KEYS.MOCK_EXAMS,
      SAMPLE_MOCK_EXAMS
    ),
    examResults: getDemoStorage<ExamAttemptResult[]>(
      DEMO_STORAGE_KEYS.EXAM_RESULTS,
      SAMPLE_EXAM_RESULTS
    ),
    issuedCertificates: getDemoStorage<IssuedCertificateRecord[]>(
      DEMO_STORAGE_KEYS.ISSUED_CERTIFICATES,
      SAMPLE_ISSUED_CERTIFICATES
    ),
    allowTeacherCertControl: getDemoStorage<boolean>(
      DEMO_STORAGE_KEYS.TEACHER_CERT_PERMISSION,
      true
    ),
    students: getDemoStorage<StudentProfile[]>(
      DEMO_STORAGE_KEYS.STUDENTS,
      SAMPLE_STUDENTS
    ),
    faculty: getDemoStorage<TeacherProfile[]>(
      DEMO_STORAGE_KEYS.FACULTY,
      SAMPLE_TEACHERS
    ),
    batches: getDemoStorage<BatchDefinition[]>(
      DEMO_STORAGE_KEYS.BATCHES,
      SAMPLE_BATCHES
    ),
    enrollments: getDemoStorage<SubjectEnrollment[]>(
      DEMO_STORAGE_KEYS.ENROLLMENTS,
      SAMPLE_ENROLLMENTS
    ),
    subjects: getDemoStorage<AcademicSubject[]>(
      DEMO_STORAGE_KEYS.ACADEMIC_SUBJECTS,
      DEFAULT_SUBJECTS
    ),
    classes: getDemoStorage<AcademicClass[]>(
      DEMO_STORAGE_KEYS.ACADEMIC_CLASSES,
      DEFAULT_CLASSES
    ),
  };
}

export function saveDemoAssessmentKey<T>(key: string, value: T): boolean {
  return setDemoStorage<T>(key, value);
}

export function subscribeDemoAssessmentKeys(onChange: () => void): () => void {
  return subscribeDemoStorageKeys(Object.values(DEMO_ASSESSMENT_KEYS), onChange);
}

export { recordAuditEvent, recordCreate, recordUpdate };
