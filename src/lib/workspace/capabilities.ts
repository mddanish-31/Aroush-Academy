export type WorkspaceMode = "demo" | "server";

export interface WorkspaceCapabilities {
  readonly mode: WorkspaceMode;
  readonly persistsToDatabase: boolean;
  readonly supportsGuestPreview: boolean;
  readonly supportsDemoReset: boolean;
  readonly supportsAccountSecurityTab: boolean;
  readonly supportsTeacherProvisioning: boolean;
  readonly supportsTeacherDirectoryCrud: boolean;
  readonly supportsTeacherExtendedFields: boolean;
  readonly supportsCredentialHandoff: boolean;
  readonly requiresAdminPasswordForRecovery: boolean;
  readonly requiresAdminPasswordForPayeeChange: boolean;
  readonly supportsStudentRemarks: boolean;
  readonly supportsHomeworkWorkflow: boolean;
  readonly supportsHomeworkModule: boolean;
  readonly supportsHomeworkExtendedFields: boolean;
  readonly supportsHomeworkMarks: boolean;
  readonly supportsHomeworkArchive: boolean;
  readonly supportsHomeworkUnderReview: boolean;
  readonly supportsHomeworkSubmissionHistory: boolean;
  readonly supportsDirectStudentCreation: boolean;
  readonly supportsRegistrationStudentMatching: boolean;
  readonly supportsApprovedRegistrationRelink: boolean;
  readonly supportsRegistrationsParentLinking: boolean;
  readonly supportsOnlineClassroom: boolean;
  readonly supportsDigitalStudentId: boolean;
  readonly supportsOnlineMcqExams: boolean;
  readonly supportsExamCertificates: boolean;
  readonly supportsPaymentProofUpload: boolean;
  readonly supportsBankTransferInstructions: boolean;
  readonly supportsPerTeacherPaymentDestination: boolean;
  readonly supportsCustomResourceTypeCatalog: boolean;
  readonly supportsFreeformResourceType: boolean;
  readonly supportsStudyMaterialDownloads: boolean;
  readonly supportsMultiBatchMaterials: boolean;
  readonly supportsInstitutionWideMaterials: boolean;
  readonly supportsRelationalSetupMutations: boolean;
  readonly supportsCursorPagination: boolean;
  readonly requiresOptimisticVersion: boolean;
  readonly requiresIdempotencyKey: boolean;
  readonly requiresAttendanceCorrectionReason: boolean;
  readonly requiresTimetableCancelReason: boolean;
  readonly requiresFeeVerificationConfirmation: boolean;
  readonly moneyUnit: "paise";
  readonly backingFeeStorageUnit: "rupees" | "paise";
}

export const DEMO_WORKSPACE_CAPABILITIES: WorkspaceCapabilities = Object.freeze({
  mode: "demo",
  persistsToDatabase: false,
  supportsGuestPreview: true,
  supportsDemoReset: true,
  supportsAccountSecurityTab: false,
  supportsTeacherProvisioning: false,
  supportsTeacherDirectoryCrud: true,
  supportsTeacherExtendedFields: true,
  supportsCredentialHandoff: false,
  requiresAdminPasswordForRecovery: false,
  requiresAdminPasswordForPayeeChange: false,
  supportsStudentRemarks: false,
  supportsHomeworkWorkflow: false,
  supportsHomeworkModule: true,
  supportsHomeworkExtendedFields: true,
  supportsHomeworkMarks: true,
  supportsHomeworkArchive: true,
  supportsHomeworkUnderReview: true,
  supportsHomeworkSubmissionHistory: true,
  supportsDirectStudentCreation: true,
  supportsRegistrationStudentMatching: true,
  supportsApprovedRegistrationRelink: true,
  supportsRegistrationsParentLinking: false,
  supportsOnlineClassroom: true,
  supportsDigitalStudentId: true,
  supportsOnlineMcqExams: true,
  supportsExamCertificates: true,
  supportsPaymentProofUpload: true,
  supportsBankTransferInstructions: true,
  supportsPerTeacherPaymentDestination: true,
  supportsCustomResourceTypeCatalog: true,
  supportsFreeformResourceType: true,
  supportsStudyMaterialDownloads: true,
  supportsMultiBatchMaterials: true,
  supportsInstitutionWideMaterials: true,
  supportsRelationalSetupMutations: false,
  supportsCursorPagination: false,
  requiresOptimisticVersion: false,
  requiresIdempotencyKey: false,
  requiresAttendanceCorrectionReason: true,
  requiresTimetableCancelReason: false,
  requiresFeeVerificationConfirmation: false,
  moneyUnit: "paise",
  backingFeeStorageUnit: "rupees",
});

export const SERVER_WORKSPACE_CAPABILITIES: WorkspaceCapabilities = Object.freeze({
  mode: "server",
  persistsToDatabase: true,
  supportsGuestPreview: false,
  supportsDemoReset: false,
  supportsAccountSecurityTab: true,
  supportsTeacherProvisioning: true,
  supportsTeacherDirectoryCrud: true,
  supportsTeacherExtendedFields: false,
  supportsCredentialHandoff: true,
  requiresAdminPasswordForRecovery: true,
  requiresAdminPasswordForPayeeChange: true,
  supportsStudentRemarks: true,
  supportsHomeworkWorkflow: false,
  supportsHomeworkModule: true,
  supportsHomeworkExtendedFields: false,
  supportsHomeworkMarks: false,
  supportsHomeworkArchive: false,
  supportsHomeworkUnderReview: false,
  supportsHomeworkSubmissionHistory: false,
  supportsDirectStudentCreation: false,
  supportsRegistrationStudentMatching: false,
  supportsApprovedRegistrationRelink: false,
  supportsRegistrationsParentLinking: true,
  supportsOnlineClassroom: false,
  supportsDigitalStudentId: false,
  supportsOnlineMcqExams: false,
  supportsExamCertificates: false,
  supportsPaymentProofUpload: false,
  supportsBankTransferInstructions: false,
  supportsPerTeacherPaymentDestination: false,
  supportsCustomResourceTypeCatalog: false,
  supportsFreeformResourceType: true,
  supportsStudyMaterialDownloads: true,
  supportsMultiBatchMaterials: true,
  supportsInstitutionWideMaterials: true,
  supportsRelationalSetupMutations: true,
  supportsCursorPagination: true,
  requiresOptimisticVersion: true,
  requiresIdempotencyKey: true,
  requiresAttendanceCorrectionReason: true,
  requiresTimetableCancelReason: true,
  requiresFeeVerificationConfirmation: true,
  moneyUnit: "paise",
  backingFeeStorageUnit: "paise",
});

export function resolveWorkspaceCapabilities(mode: WorkspaceMode): WorkspaceCapabilities {
  return mode === "server" ? SERVER_WORKSPACE_CAPABILITIES : DEMO_WORKSPACE_CAPABILITIES;
}
