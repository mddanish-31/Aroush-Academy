import { isServerAuthMode } from "@/lib/auth/mode";
import { submitDemoEnquiry } from "@/lib/cms/demoClient";

export interface EnquiryPayload {
  studentName: string;
  contactNumber: string;
  email?: string;
  targetClass: string;
  targetBoard: string;
  notes?: string;
  honeypot?: string;
  sourcePage?: string;
  successMessageOverride?: string;
  offlineMessageOverride?: string;
}

export interface EnquiryResult {
  success: boolean;
  message: string;
  fallbackNeeded?: boolean;
}

export async function submitEnquiry(payload: EnquiryPayload): Promise<EnquiryResult> {
  if (payload.honeypot && payload.honeypot.trim() !== "") {
    return {
      success: false,
      message: "Submission could not be processed.",
    };
  }

  const successMessage =
    payload.successMessageOverride ||
    "Thank you. Your inquiry has been submitted successfully to our admissions desk.";
  const offlineMessage =
    payload.offlineMessageOverride ||
    "Unable to connect to the admissions server. Please call us directly at 098830 05641 or 82408 16226, or email aroushacademyazharsir@gmail.com.";

  if (!isServerAuthMode()) {
    submitDemoEnquiry({
      studentName: payload.studentName,
      contactNumber: payload.contactNumber,
      email: payload.email,
      targetClass: payload.targetClass,
      targetBoard: payload.targetBoard,
      notes: payload.notes,
    });
    return {
      success: true,
      message: successMessage,
    };
  }

  try {
    const res = await fetch("/api/enquiries", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        studentName: payload.studentName,
        contactNumber: payload.contactNumber,
        email: payload.email,
        targetClass: payload.targetClass,
        targetBoard: payload.targetBoard,
        notes: payload.notes,
        honeypot: payload.honeypot,
        sourcePage: payload.sourcePage ?? "/",
      }),
    });

    const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    if (!res.ok || !data?.ok) {
      return {
        success: false,
        fallbackNeeded: res.status >= 500 || res.status === 404,
        message: data?.error || offlineMessage,
      };
    }

    return {
      success: true,
      message: successMessage,
    };
  } catch {
    return {
      success: false,
      fallbackNeeded: true,
      message: offlineMessage,
    };
  }
}
