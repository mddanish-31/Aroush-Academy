import {
  AuthProvider,
  AuthUser,
  LoginCredentials,
  RegisterData,
  AuthResult,
  RegisterResult,
  RegistrationRequest,
  AccountInvitation,
  PasswordResetRequest,
  PasswordResetResult,
} from "./authTypes";
import { DEMO_ACCOUNTS_LIST } from "./demoAccounts";
import { isValidAuthUser, parseStoredAuthUser } from "./authGuard";

const STORAGE_KEY_USER = "aroush_demo_auth_user";
const STORAGE_KEY_REGISTRATIONS = "aroush_demo_registration_requests_v1";
const STORAGE_KEY_INVITATIONS = "aroush_demo_account_invitations_v1";
const STORAGE_KEY_FACULTY = "aroush_demo_faculty_v1";
const STORAGE_KEY_TEACHER_CREDS = "aroush_demo_teacher_credentials_v1";

interface DemoTeacherCredentialRecord {
  teacherId: string;
  userId: string;
  identifier: string;
  passwordHash: string;
}

async function hashDemoCredentialSecret(secret: string): Promise<string> {
  if (typeof globalThis.crypto !== "undefined" && globalThis.crypto.subtle) {
    const encoded = new TextEncoder().encode(secret);
    const buf = await globalThis.crypto.subtle.digest("SHA-256", encoded);
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  let acc = 2166136261;
  for (let i = 0; i < secret.length; i += 1) {
    acc ^= secret.charCodeAt(i);
    acc = Math.imul(acc, 16777619);
  }
  return `fnv-${(acc >>> 0).toString(16)}`;
}

export const INITIAL_REGISTRATION_REQUESTS: RegistrationRequest[] = [
  {
    id: "reg-demo-101",
    name: "Zoya Akhtar",
    identifier: "zoya.akhtar@student.aroush.in",
    password: "student2026",
    role: "student",
    classGrade: "Class XI",
    status: "pending",
    linkStatus: "unlinked",
    submittedAt: "2026-10-11 14:30",
  },
  {
    id: "reg-demo-102",
    name: "Bilal Siddiqui",
    identifier: "bilal.siddiqui@parent.aroush.in",
    password: "parent2026",
    role: "parent",
    wardName: "Sara Siddiqui",
    status: "approved",
    linkStatus: "linked",
    linkedStudentId: "std-103",
    linkedStudentIds: ["std-103"],
    submittedAt: "2026-10-09 10:15",
    reviewedAt: "2026-10-10 11:00",
    reviewedBy: "Academy Admin Office",
  },
  {
    id: "reg-demo-103",
    name: "Kabir Sen",
    identifier: "kabir.sen@external.in",
    password: "student2026",
    role: "student",
    classGrade: "Class IX",
    status: "rejected",
    linkStatus: "unlinked",
    submittedAt: "2026-10-08 09:20",
    reviewedAt: "2026-10-08 16:45",
    reviewedBy: "Academy Admin Office",
    rejectionReason: "Incomplete guardian verification details. Please re-apply with contact number.",
  },
];

export const INITIAL_ACCOUNT_INVITATIONS: AccountInvitation[] = [
  {
    id: "inv-demo-106",
    studentId: "std-106",
    studentName: "Zayan Sheikh",
    targetRole: "student",
    recipientIdentifier: "zayan.sheikh@student.aroush.in",
    invitationCode: "AA-ACTIVATE-7842",
    activationStatus: "activation_pending",
    createdAt: "2026-10-10 11:30",
  },
];


export class DemoAuthAdapter implements AuthProvider {
  private isBrowser(): boolean {
    return typeof window !== "undefined" && typeof localStorage !== "undefined";
  }

  getCurrentUser(): AuthUser | null {
    if (!this.isBrowser()) return null;
    try {
      const stored = localStorage.getItem(STORAGE_KEY_USER);
      if (!stored) return null;
      const parsed = parseStoredAuthUser(stored);
      if (!parsed) {
        localStorage.removeItem(STORAGE_KEY_USER);
        return null;
      }
      if (parsed.role === "teacher") {
        const facultyList = this.getDemoTeacherRecords();
        const tid = parsed.linkedTeacherId || parsed.profileId;
        if (facultyList && tid) {
          const rec = facultyList.find((t) => t.id === tid);
          if (!rec || (rec.status || "active") === "inactive") {
            localStorage.removeItem(STORAGE_KEY_USER);
            return null;
          }
        }
      }
      return parsed;
    } catch {
      return null;
    }
  }

  private setCurrentUser(user: AuthUser | null): void {
    if (!this.isBrowser()) return;
    try {
      if (user && isValidAuthUser(user)) {
        localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(user));
      } else {
        localStorage.removeItem(STORAGE_KEY_USER);
      }
    } catch {
    }
  }

  getRegistrationRequests(): RegistrationRequest[] {
    if (!this.isBrowser()) return INITIAL_REGISTRATION_REQUESTS;
    try {
      const stored = localStorage.getItem(STORAGE_KEY_REGISTRATIONS);
      if (!stored) {
        localStorage.setItem(
          STORAGE_KEY_REGISTRATIONS,
          JSON.stringify(INITIAL_REGISTRATION_REQUESTS)
        );
        return INITIAL_REGISTRATION_REQUESTS;
      }
      const parsed = JSON.parse(stored);
      if (Array.isArray(parsed)) {
        return parsed as RegistrationRequest[];
      }
      return INITIAL_REGISTRATION_REQUESTS;
    } catch {
      return INITIAL_REGISTRATION_REQUESTS;
    }
  }

  saveRegistrationRequests(requests: RegistrationRequest[]): void {
    if (!this.isBrowser()) return;
    try {
      localStorage.setItem(STORAGE_KEY_REGISTRATIONS, JSON.stringify(requests));
      window.dispatchEvent(new CustomEvent("aroush-registration-updated"));
    } catch {
      
    }
  }

  getAccountInvitations(): AccountInvitation[] {
    if (!this.isBrowser()) return INITIAL_ACCOUNT_INVITATIONS;
    try {
      const stored = localStorage.getItem(STORAGE_KEY_INVITATIONS);
      if (!stored) {
        localStorage.setItem(
          STORAGE_KEY_INVITATIONS,
          JSON.stringify(INITIAL_ACCOUNT_INVITATIONS)
        );
        return INITIAL_ACCOUNT_INVITATIONS;
      }
      const parsed = JSON.parse(stored);
      if (Array.isArray(parsed)) {
        return parsed as AccountInvitation[];
      }
      return INITIAL_ACCOUNT_INVITATIONS;
    } catch {
      return INITIAL_ACCOUNT_INVITATIONS;
    }
  }

  saveAccountInvitations(invitations: AccountInvitation[]): void {
    if (!this.isBrowser()) return;
    try {
      localStorage.setItem(STORAGE_KEY_INVITATIONS, JSON.stringify(invitations));
      window.dispatchEvent(new CustomEvent("aroush-invitations-updated"));
    } catch {
      
    }
  }

  private getDemoTeacherRecords(): Array<{ id: string; name: string; email: string; status?: string; userId?: string; accountLinkStatus?: string }> | null {
    if (!this.isBrowser()) return null;
    try {
      const raw =
        (typeof sessionStorage !== "undefined" ? sessionStorage.getItem(STORAGE_KEY_FACULTY) : null) ||
        localStorage.getItem(STORAGE_KEY_FACULTY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  private getTeacherCredentials(): DemoTeacherCredentialRecord[] {
    if (!this.isBrowser()) return [];
    try {
      const raw =
        (typeof sessionStorage !== "undefined" ? sessionStorage.getItem(STORAGE_KEY_TEACHER_CREDS) : null) ||
        localStorage.getItem(STORAGE_KEY_TEACHER_CREDS);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as DemoTeacherCredentialRecord[]) : [];
    } catch {
      return [];
    }
  }

  private saveTeacherCredentials(list: DemoTeacherCredentialRecord[]): void {
    if (!this.isBrowser()) return;
    try {
      const serialized = JSON.stringify(list);
      if (typeof sessionStorage !== "undefined") {
        sessionStorage.setItem(STORAGE_KEY_TEACHER_CREDS, serialized);
      }
      localStorage.setItem(STORAGE_KEY_TEACHER_CREDS, serialized);
    } catch {
    }
  }

  async createAccountInvitation(data: {
    studentId: string;
    teacherId?: string;
    studentName: string;
    targetRole: "student" | "parent" | "teacher";
    identifier: string;
  }): Promise<AccountInvitation> {
    await new Promise((resolve) => setTimeout(resolve, 200));

    const existing = this.getAccountInvitations();
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const idSeed = data.teacherId || data.studentId || "usr";
    const newInvitation: AccountInvitation = {
      id: `inv-${idSeed}-${Date.now().toString().slice(-4)}`,
      studentId: data.studentId,
      ...(data.teacherId ? { teacherId: data.teacherId } : {}),
      studentName: data.studentName,
      targetRole: data.targetRole,
      recipientIdentifier: data.identifier.trim().toLowerCase(),
      invitationCode: `AA-ACTIVATE-${randomSuffix}`,
      activationStatus: "activation_pending",
      createdAt: new Date().toISOString().replace("T", " ").slice(0, 16),
    };

    const nextList = [
      newInvitation,
      ...existing.filter((i) => {
        if (data.targetRole === "teacher") {
          return !(i.targetRole === "teacher" && (i.teacherId === data.teacherId || i.recipientIdentifier === newInvitation.recipientIdentifier));
        }
        return !(i.studentId === data.studentId && i.targetRole === data.targetRole);
      }),
    ];
    this.saveAccountInvitations(nextList);
    return newInvitation;
  }

  async activateAccountInvitation(
    invitationId: string,
    tempPassword = "student2026",
    options: { signIn?: boolean; requirePending?: boolean } = {}
  ): Promise<{ success: boolean; user?: AuthUser; error?: string }> {
    await new Promise((resolve) => setTimeout(resolve, 250));

    const cleanCode = invitationId.trim();
    if (!cleanCode) {
      return { success: false, error: "Account invitation not found or expired." };
    }
    if (!tempPassword || tempPassword.length < 6) {
      return { success: false, error: "Password must be at least 6 characters long." };
    }

    const existing = this.getAccountInvitations();
    const index = existing.findIndex(
      (i) =>
        i.id === cleanCode ||
        i.invitationCode.toLowerCase() === cleanCode.toLowerCase()
    );
    if (index === -1) {
      return { success: false, error: "Account invitation not found or expired." };
    }

    const inv = existing[index];
    if (options.requirePending && inv.activationStatus === "activated") {
      return {
        success: false,
        error: "Code invalid, expired or already used. Contact the academy for help.",
      };
    }

    if (inv.targetRole === "teacher" && inv.teacherId) {
      const facultyList = this.getDemoTeacherRecords();
      const matchedTeacher = facultyList?.find((t) => t.id === inv.teacherId);
      if (matchedTeacher && (matchedTeacher.status || "active") === "inactive") {
        return {
          success: false,
          error: "This faculty profile is currently inactive and cannot be activated.",
        };
      }
      const activated: AccountInvitation = {
        ...inv,
        activationStatus: "activated",
        activatedAt: new Date().toISOString().replace("T", " ").slice(0, 16),
      };
      const nextInvList = [...existing];
      nextInvList[index] = activated;
      this.saveAccountInvitations(nextInvList);

      const passwordHash = await hashDemoCredentialSecret(tempPassword);
      const userId = matchedTeacher?.userId || `usr-${inv.teacherId}`;
      const creds = this.getTeacherCredentials().filter(
        (c) => c.teacherId !== inv.teacherId && c.identifier !== inv.recipientIdentifier.toLowerCase(),
      );
      this.saveTeacherCredentials([
        ...creds,
        {
          teacherId: inv.teacherId,
          userId,
          identifier: inv.recipientIdentifier.toLowerCase(),
          passwordHash,
        },
      ]);

      if (facultyList && matchedTeacher && this.isBrowser()) {
        const nextFaculty = facultyList.map((t) =>
          t.id === inv.teacherId
            ? { ...t, userId, accountLinkStatus: "activated" }
            : t,
        );
        const serialized = JSON.stringify(nextFaculty);
        if (typeof sessionStorage !== "undefined") {
          sessionStorage.setItem(STORAGE_KEY_FACULTY, serialized);
        }
        localStorage.setItem(STORAGE_KEY_FACULTY, serialized);
        window.dispatchEvent(
          new CustomEvent("aroush-demo-storage-change", {
            detail: { key: STORAGE_KEY_FACULTY, value: nextFaculty },
          }),
        );
      }

      const teacherUser: AuthUser = {
        id: userId,
        name: matchedTeacher?.name || inv.studentName,
        identifier: matchedTeacher?.email?.toLowerCase() || inv.recipientIdentifier,
        role: "teacher",
        profileId: inv.teacherId,
        linkedTeacherId: inv.teacherId,
        activationStatus: "activated",
        linkStatus: "linked",
        createdAt: activated.activatedAt?.split(" ")[0] || "2026-10-12",
      };
      if (options.signIn === true) {
        this.setCurrentUser(teacherUser);
      }
      return { success: true, user: teacherUser };
    }

    if (inv.targetRole === "teacher") {
      return { success: false, error: "Teacher invitation is missing linked faculty profile." };
    }

    const activated: AccountInvitation = {
      ...inv,
      activationStatus: "activated",
      activatedAt: new Date().toISOString().replace("T", " ").slice(0, 16),
    };

    const nextList = [...existing];
    nextList[index] = activated;
    this.saveAccountInvitations(nextList);

    const user: AuthUser = {
      id: `usr-${inv.studentId}`,
      name: inv.studentName,
      identifier: inv.recipientIdentifier,
      role: inv.targetRole,
      profileId: inv.studentId,
      linkedStudentId: inv.studentId,
      linkedStudentIds: [inv.studentId],
      activationStatus: "activated",
      linkStatus: "linked",
      createdAt: activated.activatedAt?.split(" ")[0] || "2026-10-12",
    };

    if (options.signIn === true) {
      this.setCurrentUser(user);
    }

    const regList = this.getRegistrationRequests();
    const existingReq = regList.find(
      (r) => r.identifier.toLowerCase() === inv.recipientIdentifier.toLowerCase()
    );
    const synchedReq: RegistrationRequest = {
      id: existingReq?.id || `reg-inv-${inv.studentId}`,
      name: inv.studentName,
      identifier: inv.recipientIdentifier,
      password: tempPassword,
      role: inv.targetRole,
      status: "approved",
      linkStatus: "linked",
      linkedStudentId: inv.studentId,
      linkedStudentIds: [inv.studentId],
      submittedAt: existingReq?.submittedAt || activated.createdAt,
      reviewedAt: activated.activatedAt,
      reviewedBy:
        existingReq?.reviewedBy || "Academy Admin Office (Provisioned Invitation)",
    };

    const nextRegList = existingReq
      ? regList.map((r) =>
          r.identifier.toLowerCase() === inv.recipientIdentifier.toLowerCase()
            ? synchedReq
            : r
        )
      : [synchedReq, ...regList];
    this.saveRegistrationRequests(nextRegList);

    return { success: true, user };
  }

  async updateRegistrationStatus(
    id: string,
    status: "approved" | "rejected",
    reason?: string,
    linkedStudentId?: string,
    linkedStudentIds?: string[],
    reviewer = "Academy Admin Office"
  ): Promise<{ success: boolean; error?: string }> {
    await new Promise((resolve) => setTimeout(resolve, 250));

    const existing = this.getRegistrationRequests();
    const index = existing.findIndex((r) => r.id === id);
    if (index === -1) {
      return { success: false, error: "Registration request not found." };
    }

    const current = existing[index];
    const isUpdatingApprovedLink =
      current.status === "approved" && status === "approved";
    if (current.status !== "pending" && !isUpdatingApprovedLink) {
      return {
        success: false,
        error: `This application has already been marked as ${current.status}.`,
      };
    }

    const updated: RegistrationRequest = {
      ...current,
      status,
      linkStatus: status === "approved" ? (linkedStudentId ? "linked" : "requires_review") : "unlinked",
      linkedStudentId: linkedStudentId || undefined,
      linkedStudentIds: linkedStudentIds || (linkedStudentId ? [linkedStudentId] : undefined),
      reviewedAt: new Date().toISOString().replace("T", " ").slice(0, 16),
      reviewedBy: reviewer,
      rejectionReason: reason?.trim() || undefined,
    };

    const nextList = [...existing];
    nextList[index] = updated;
    this.saveRegistrationRequests(nextList);

    return { success: true };
  }

  async login(credentials: LoginCredentials): Promise<AuthResult> {
    
    await new Promise((resolve) => setTimeout(resolve, 300));

    const identifier = credentials.identifier.trim().toLowerCase();
    const password = credentials.password;

    if (!identifier || !password) {
      return {
        success: false,
        error: "Please enter both your email/phone and password.",
      };
    }

    
    const facultyForDemoCheck = this.getDemoTeacherRecords();
    const matchDemo = DEMO_ACCOUNTS_LIST.find((d) => {
      const demoId = d.user.identifier.toLowerCase();
      const customTeacherEmail =
        d.user.role === "teacher" && facultyForDemoCheck && d.user.linkedTeacherId
          ? facultyForDemoCheck
              .find((t) => t.id === d.user.linkedTeacherId)
              ?.email?.trim()
              .toLowerCase()
          : undefined;
      return (
        demoId === identifier ||
        (customTeacherEmail && customTeacherEmail === identifier) ||
        (d.user.role === "academy-admin" && identifier === "admin@aroush.in") ||
        (d.user.role === "student" && identifier === "taha.student@aroush.in")
      );
    });

    if (matchDemo) {
      if (matchDemo.user.role === "teacher") {
        const facultyList = this.getDemoTeacherRecords();
        const teacherRec = facultyList?.find(
          (t) => t.id === matchDemo.user.linkedTeacherId || t.email.trim().toLowerCase() === identifier,
        );
        if (facultyList && !teacherRec) {
          return {
            success: false,
            error: "This faculty account is no longer available. Contact Academy Administration.",
          };
        }
        if (teacherRec && (teacherRec.status || "active") === "inactive") {
          return {
            success: false,
            error: "Your faculty account has been deactivated by Academy Administration. Sign in is disabled until reactivated.",
          };
        }
      }
      if (matchDemo.demoPassword === password) {
        const facultyList = matchDemo.user.role === "teacher" ? this.getDemoTeacherRecords() : null;
        const teacherRec = facultyList?.find((t) => t.id === matchDemo.user.linkedTeacherId);
        const signedUser =
          teacherRec && matchDemo.user.role === "teacher"
            ? {
                ...matchDemo.user,
                name: teacherRec.name,
                identifier: teacherRec.email.trim().toLowerCase(),
              }
            : matchDemo.user;
        this.setCurrentUser(signedUser);
        return { success: true, user: signedUser };
      }
      return {
        success: false,
        error: "Invalid password for this demo account. Please check credentials.",
      };
    }

    const teacherCreds = this.getTeacherCredentials();
    const facultyList = this.getDemoTeacherRecords();
    const matchedCred = teacherCreds.find((cred) => {
      if (cred.identifier.toLowerCase() === identifier) return true;
      const teacherRow = facultyList?.find((t) => t.id === cred.teacherId);
      return Boolean(teacherRow && teacherRow.email.trim().toLowerCase() === identifier);
    });
    if (matchedCred) {
      const candidateHash = await hashDemoCredentialSecret(password);
      if (matchedCred.passwordHash !== candidateHash) {
        return {
          success: false,
          error: "Invalid password for this faculty account. Please check credentials.",
        };
      }
      const teacherRow = facultyList?.find((t) => t.id === matchedCred.teacherId);
      if (facultyList && !teacherRow) {
        return {
          success: false,
          error: "This faculty account has been removed from the directory.",
        };
      }
      if (teacherRow && (teacherRow.status || "active") === "inactive") {
        return {
          success: false,
          error: "Your faculty account has been deactivated by Academy Administration. Sign in is disabled until reactivated.",
        };
      }
      const signedTeacher: AuthUser = {
        id: teacherRow?.userId || matchedCred.userId,
        name: teacherRow?.name || "Faculty Member",
        identifier: teacherRow?.email?.trim().toLowerCase() || matchedCred.identifier,
        role: "teacher",
        profileId: matchedCred.teacherId,
        linkedTeacherId: matchedCred.teacherId,
        activationStatus: "activated",
        linkStatus: "linked",
        createdAt: "2026-10-12",
      };
      this.setCurrentUser(signedTeacher);
      return { success: true, user: signedTeacher };
    }

    
    const registrations = this.getRegistrationRequests();
    const matchReq = registrations.find((r) => r.identifier.toLowerCase() === identifier);

    if (matchReq) {
      if (matchReq.status === "pending") {
        return {
          success: false,
          error: "Your registration is currently pending Academy Admin approval. Please wait for an administrator to authorize your account before signing in.",
        };
      }
      if (matchReq.status === "rejected") {
        return {
          success: false,
          error: matchReq.rejectionReason
            ? `Your registration was not approved by Academy Administration. Reason: ${matchReq.rejectionReason}`
            : "Your registration was not approved by Academy Administration. Please contact the front office for further inquiries.",
        };
      }
      if (matchReq.status === "approved") {
        if (matchReq.password !== password) {
          return {
            success: false,
            error: "Invalid password for this account. Please check your credentials.",
          };
        }

        
        if (!matchReq.linkedStudentId && !matchReq.linkedStudentIds?.length) {
          return {
            success: false,
            error: "Your user account is approved, but has not yet been linked to an active academic student record. Please contact Academy Administration to complete enrollment matching.",
          };
        }

        const primaryLinkedId = matchReq.linkedStudentId || matchReq.linkedStudentIds?.[0] || "";
        const user: AuthUser = {
          id: matchReq.id,
          name: matchReq.name,
          identifier: matchReq.identifier,
          role: matchReq.role,
          profileId: primaryLinkedId,
          linkedStudentId: matchReq.linkedStudentId,
          linkedStudentIds: matchReq.linkedStudentIds || (matchReq.linkedStudentId ? [matchReq.linkedStudentId] : []),
          linkStatus: primaryLinkedId ? "linked" : "unlinked",
          activationStatus: "activated",
          createdAt: matchReq.submittedAt.split(" ")[0],
        };
        this.setCurrentUser(user);
        return { success: true, user };
      }
    }

    
    const invitations = this.getAccountInvitations();
    const matchInv = invitations.find((i) => i.recipientIdentifier.toLowerCase() === identifier);
    if (matchInv) {
      if (matchInv.activationStatus !== "activated") {
        return {
          success: false,
          error: `Your account invitation (${matchInv.invitationCode}) is awaiting activation. Please activate your account first.`,
        };
      }
    }

    
    return {
      success: false,
      error: "Account not found or invalid credentials. If you recently registered, please ensure you use your registered email address.",
    };
  }

  async register(data: RegisterData): Promise<RegisterResult> {
    await new Promise((resolve) => setTimeout(resolve, 350));

    
    if (data.role !== "student" && data.role !== "parent") {
      return {
        success: false,
        error: "Self-registration is restricted for institutional roles (Academy Admin, Teacher). Staff accounts must be provisioned directly by Academy Management.",
      };
    }

    const name = data.name.trim();
    const rawIdentifier = data.identifier.trim();
    const identifier = rawIdentifier.toLowerCase();
    const password = data.password;

    if (!name || name.length < 2) {
      return { success: false, error: "Please enter your full legal name." };
    }
    if (!rawIdentifier || rawIdentifier.length < 5) {
      return { success: false, error: "Please provide a valid email or 10-digit mobile number." };
    }
    if (!password || password.length < 6) {
      return { success: false, error: "Password must be at least 6 characters long." };
    }

    
    const isDemoAccount = DEMO_ACCOUNTS_LIST.some(
      (d) =>
        d.user.identifier.toLowerCase() === identifier ||
        (d.user.role === "academy-admin" && identifier === "admin@aroush.in") ||
        (d.user.role === "student" && identifier === "taha.student@aroush.in")
    );
    if (isDemoAccount) {
      return {
        success: false,
        error: "An account with this email/phone already exists. Please log in directly on the login page.",
      };
    }

    
    const existing = this.getRegistrationRequests();
    const existingReq = existing.find((r) => r.identifier.toLowerCase() === identifier);
    if (existingReq) {
      if (existingReq.status === "pending") {
        return {
          success: false,
          error: "A registration request with this email is already awaiting Academy Admin approval. Please wait for authorization.",
        };
      }
      if (existingReq.status === "approved") {
        return {
          success: false,
          error: "An account with this email has already been approved. Please sign in with your password.",
        };
      }
      if (existingReq.status === "rejected") {
        return {
          success: false,
          error: "A previous registration with this email was rejected. Please contact the front office for assistance.",
        };
      }
    }

    const newRequest: RegistrationRequest = {
      id: `reg-${Date.now()}`,
      name,
      identifier,
      password,
      role: data.role,
      classGrade: data.classGrade,
      wardName: data.wardName,
      status: "pending",
      linkStatus: "unlinked",
      submittedAt: new Date().toISOString().replace("T", " ").slice(0, 16),
    };

    this.saveRegistrationRequests([newRequest, ...existing]);

    
    
    return { success: true, request: newRequest };
  }

  async logout(): Promise<void> {
    this.setCurrentUser(null);
  }

  async requestPasswordReset(req: PasswordResetRequest): Promise<PasswordResetResult> {
    await new Promise((resolve) => setTimeout(resolve, 300));
    const identifier = req.identifier.trim();

    if (!identifier) {
      return {
        success: false,
        message: "Please enter a registered email address or phone number.",
        isSimulated: true,
      };
    }

    return {
      success: true,
      message: `Demo Mode Notice: In this frontend preview, no email or SMS has been dispatched to "${identifier}". You can sign in directly using the pre-configured demo account passwords shown on the login page.`,
      isSimulated: true,
    };
  }
}

export const demoAuthAdapter = new DemoAuthAdapter();
