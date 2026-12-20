"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import { Camera, Check, Copy, RotateCcw, X } from "lucide-react";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import {
  DEMO_STORAGE_KEYS,
  resetFeeDemoStorage,
  useDemoStorage,
} from "@/lib/demoStorage";
import { recordCreate, recordUpdate } from "@/lib/auditService";
import {
  SAMPLE_ENROLLMENTS,
  SAMPLE_FEE_ADJUSTMENTS,
  SAMPLE_FEE_CONFIGURATIONS,
  SAMPLE_FEE_RECEIPTS,
  SAMPLE_OBLIGATIONS,
  SAMPLE_PAYMENTS,
  SAMPLE_PAYMENT_DESTINATIONS,
  SAMPLE_PAYMENT_SUBMISSIONS,
  calculateAccountBalance,
  formatBillingMonthLabel,
  isBillDuplicate,
} from "@/data/enrollmentFeeData";
import { isValidPaise, kolkataToday, paiseToRupees, parsePaiseInput, rupeesToPaise } from "@/lib/workspace/money";
import type {
  FeeAdjustment,
  FeeConfigurationRule,
  MonthlyFeeObligation,
  PaymentDestination,
  PaymentSubmission,
  PaymentTransaction,
  SubjectEnrollment,
  UserRole,
  VerifiedFeeReceipt,
} from "@/types";

export interface DemoFeeExtrasProps {
  role: UserRole;
  studentId?: string;
  studentName?: string;
  guardianName?: string;
  onMutated: () => void;
}

export function DemoFeeExtras({
  role,
  studentId,
  studentName,
  guardianName,
  onMutated,
}: DemoFeeExtrasProps) {
  const [obligations, setObligations] = useDemoStorage<MonthlyFeeObligation[]>(
    DEMO_STORAGE_KEYS.OBLIGATIONS,
    SAMPLE_OBLIGATIONS
  );
  const [payments, setPayments] = useDemoStorage<PaymentTransaction[]>(
    DEMO_STORAGE_KEYS.PAYMENTS,
    SAMPLE_PAYMENTS
  );
  const [adjustments, setAdjustments] = useDemoStorage<FeeAdjustment[]>(
    DEMO_STORAGE_KEYS.FEE_ADJUSTMENTS,
    SAMPLE_FEE_ADJUSTMENTS
  );
  const [enrollments] = useDemoStorage<SubjectEnrollment[]>(
    DEMO_STORAGE_KEYS.ENROLLMENTS,
    SAMPLE_ENROLLMENTS
  );
  const [destinations, setDestinations] = useDemoStorage<PaymentDestination[]>(
    DEMO_STORAGE_KEYS.PAYMENT_DESTINATIONS,
    SAMPLE_PAYMENT_DESTINATIONS
  );
  const [submissions, setSubmissions] = useDemoStorage<PaymentSubmission[]>(
    DEMO_STORAGE_KEYS.PAYMENT_SUBMISSIONS,
    SAMPLE_PAYMENT_SUBMISSIONS
  );
  const [, setReceipts] = useDemoStorage<VerifiedFeeReceipt[]>(
    DEMO_STORAGE_KEYS.FEE_RECEIPTS,
    SAMPLE_FEE_RECEIPTS
  );
  const [configurations, setConfigurations] = useDemoStorage<FeeConfigurationRule[]>(
    DEMO_STORAGE_KEYS.FEE_CONFIGURATIONS,
    SAMPLE_FEE_CONFIGURATIONS
  );

  const [demoTab, setDemoTab] = useState<"config" | "destinations" | "proofs">("config");
  const [editingDestination, setEditingDestination] = useState<PaymentDestination | null>(null);
  const [destFormUpi, setDestFormUpi] = useState("");
  const [destFormHolder, setDestFormHolder] = useState("");
  const [destFormBank, setDestFormBank] = useState("");
  const [destFormAccount, setDestFormAccount] = useState("");
  const [destFormIfsc, setDestFormIfsc] = useState("");
  const [destFormBranch, setDestFormBranch] = useState("");
  const [destFormConfirmed, setDestFormConfirmed] = useState(false);
  const [destFormError, setDestFormError] = useState("");

  const [revisionModal, setRevisionModal] = useState<FeeConfigurationRule | null>(null);
  const [revisedFeeInput, setRevisedFeeInput] = useState("");
  const [revisionDateInput, setRevisionDateInput] = useState(kolkataToday());
  const [revisionReasonInput, setRevisionReasonInput] = useState("");
  const [generateMonthInput, setGenerateMonthInput] = useState("2026-11");
  const [isGenerateBillsOpen, setIsGenerateBillsOpen] = useState(false);
  const [generationFeedback, setGenerationFeedback] = useState("");
  const [showResetConfirmModal, setShowResetConfirmModal] = useState(false);
  const [resetNotification, setResetNotification] = useState("");

  const [proofObligationId, setProofObligationId] = useState("");
  const [proofAmountInput, setProofAmountInput] = useState("");
  const [proofMethod, setProofMethod] = useState<"upi" | "bank_transfer">("upi");
  const [proofRef, setProofRef] = useState("");
  const [proofDate, setProofDate] = useState(kolkataToday());
  const [proofFile, setProofFile] = useState<{ name: string; size: number; dataUrl: string } | null>(null);
  const [proofError, setProofError] = useState("");
  const [proofNotice, setProofNotice] = useState("");
  const [copiedBankId, setCopiedBankId] = useState<string | null>(null);

  useEffect(() => {
    if (!editingDestination && !revisionModal && !isGenerateBillsOpen && !showResetConfirmModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setEditingDestination(null);
        setRevisionModal(null);
        setIsGenerateBillsOpen(false);
        setShowResetConfirmModal(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editingDestination, revisionModal, isGenerateBillsOpen, showResetConfirmModal]);

  const handleOpenEditDestination = (dest: PaymentDestination) => {
    if (role !== "academy-admin") return;
    setEditingDestination(dest);
    setDestFormUpi(dest.upiId);
    setDestFormHolder(dest.accountHolderName);
    setDestFormBank(dest.bankName);
    setDestFormAccount(dest.accountNumber);
    setDestFormIfsc(dest.ifscCode);
    setDestFormBranch(dest.branchName);
    setDestFormConfirmed(false);
    setDestFormError("");
  };

  const handleSaveDestination = () => {
    if (role !== "academy-admin" || !editingDestination) return;
    if (!destFormUpi.trim() || !destFormHolder.trim() || !destFormBank.trim() || !destFormAccount.trim() || !destFormIfsc.trim()) {
      setDestFormError("Please complete all required banking and UPI destination fields.");
      return;
    }
    if (!destFormConfirmed) {
      setDestFormError("Please confirm institutional verification of these receiving details.");
      return;
    }
    const updated: PaymentDestination = {
      ...editingDestination,
      upiId: destFormUpi.trim(),
      accountHolderName: destFormHolder.trim(),
      bankName: destFormBank.trim(),
      accountNumber: destFormAccount.trim(),
      ifscCode: destFormIfsc.trim().toUpperCase(),
      branchName: destFormBranch.trim(),
      lastUpdated: kolkataToday(),
      updatedBy: "Academy Admin Office",
    };
    setDestinations((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
    recordUpdate({
      action: "Update Subject Payment Destination",
      target: `${updated.subjectName} (${updated.teacherName})`,
      details: `Updated receiving UPI ID (${updated.upiId}) and bank account for ${updated.subjectName}.`,
      performedBy: "Academy Admin Office",
      actorRole: "academy-admin",
      entityType: "payment_destination",
      entityId: updated.id,
      outcome: "SUCCESS",
      sourcePortal: "academy-admin",
    });
    setEditingDestination(null);
    onMutated();
  };

  const handleToggleDestinationActive = (dest: PaymentDestination) => {
    if (role !== "academy-admin") return;
    const nextState = !dest.isActive;
    setDestinations((prev) => prev.map((d) => (d.id === dest.id ? { ...d, isActive: nextState } : d)));
    recordUpdate({
      action: nextState ? "Activate Payment Destination" : "Deactivate Payment Destination",
      target: `${dest.subjectName} (${dest.teacherName})`,
      details: `${nextState ? "Activated" : "Deactivated"} payment destination for ${dest.subjectName}.`,
      performedBy: "Academy Admin Office",
      actorRole: "academy-admin",
      entityType: "payment_destination",
      entityId: dest.id,
      outcome: "SUCCESS",
      sourcePortal: "academy-admin",
    });
    onMutated();
  };

  const handleSaveFeeRevision = () => {
    if (role !== "academy-admin" || !revisionModal) return;
    const paise = parsePaiseInput(revisedFeeInput);
    if (!paise || !isValidPaise(paise)) return;
    const newFee = paiseToRupees(paise);
    const updated: FeeConfigurationRule = {
      ...revisionModal,
      monthlyFee: newFee,
      revisedFrom: revisionModal.monthlyFee,
      revisedAt: revisionDateInput,
      revisedBy: "Academy Admin Office",
      notes: revisionReasonInput.trim() || revisionModal.notes,
    };
    setConfigurations((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    recordUpdate({
      action: "Revise Subject Fee Rule",
      target: `${updated.classGrade} - ${updated.subjectName}`,
      details: `Revised monthly fee from ${revisionModal.monthlyFee} to ${newFee} effective ${revisionDateInput}.`,
      performedBy: "Academy Admin Office",
      actorRole: "academy-admin",
      entityType: "fee_configuration",
      entityId: updated.id,
      outcome: "SUCCESS",
      sourcePortal: "academy-admin",
    });
    setRevisionModal(null);
    setRevisedFeeInput("");
    setRevisionReasonInput("");
  };

  const handleGenerateNextMonthBills = () => {
    if (role !== "academy-admin") return;
    const month = generateMonthInput;
    const monthLabel = formatBillingMonthLabel(month);
    const dueDate = `${month}-15`;
    const newObligations: MonthlyFeeObligation[] = [];

    for (const enr of enrollments) {
      if (enr.status !== "active") continue;
      if (isBillDuplicate(enr.studentId, enr.subjectName, month, obligations)) continue;
      if (enr.enrollmentDate.slice(0, 7) > month) continue;
      newObligations.push({
        id: `ob-${enr.id}-${month}`,
        enrollmentId: enr.id,
        studentId: enr.studentId,
        studentName: enr.studentName,
        subjectName: enr.subjectName,
        teacherId: enr.teacherId,
        month,
        monthLabel,
        feeAmount: enr.monthlyFeeAmount,
        dueDate,
      });
    }

    if (newObligations.length > 0) {
      setObligations((prev) => [...newObligations, ...prev]);
      recordCreate({
        action: "Generate Monthly Fee Bills",
        target: `Billing Cycle ${monthLabel}`,
        details: `Generated ${newObligations.length} subject fee bills for cycle ${monthLabel}.`,
        performedBy: "Academy Admin Office",
        actorRole: "academy-admin",
        entityType: "fee_billing_cycle",
        outcome: "SUCCESS",
        sourcePortal: "academy-admin",
      });
      setGenerationFeedback(`Generated ${newObligations.length} fee bills for ${monthLabel}.`);
      onMutated();
    } else {
      setGenerationFeedback(`All eligible bills for ${monthLabel} already exist. No duplicates generated.`);
    }
    setIsGenerateBillsOpen(false);
  };

  const handleConfirmResetFeeDemo = () => {
    resetFeeDemoStorage();
    setPayments(SAMPLE_PAYMENTS);
    setObligations(SAMPLE_OBLIGATIONS);
    setDestinations(SAMPLE_PAYMENT_DESTINATIONS);
    setSubmissions(SAMPLE_PAYMENT_SUBMISSIONS);
    setAdjustments(SAMPLE_FEE_ADJUSTMENTS);
    setReceipts(SAMPLE_FEE_RECEIPTS);
    setConfigurations(SAMPLE_FEE_CONFIGURATIONS);
    recordUpdate({
      action: "Reset Demo Fee Data",
      target: "Tuition Fee Demo System",
      details: "Restored demo seed balances, destinations, submissions, and fee rules.",
      performedBy: role === "academy-admin" ? "Academy Administrator" : guardianName || studentName || "User",
      actorRole: role,
      entityType: "system",
      outcome: "SUCCESS",
      sourcePortal: role,
    });
    setShowResetConfirmModal(false);
    setResetNotification("Demo fee data restored to seed state.");
    onMutated();
  };

  const handleProofFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowedTypes = ["image/png", "image/jpeg", "image/jpg", "image/webp"];
    const ext = file.name.toLowerCase().slice(file.name.lastIndexOf("."));
    if (!allowedTypes.includes(file.type.toLowerCase()) && ![".png", ".jpg", ".jpeg", ".webp"].includes(ext)) {
      setProofError("Please select a valid image file (PNG, JPEG, or WebP).");
      return;
    }
    if (file.size <= 0 || file.size > 2 * 1024 * 1024) {
      setProofError("Screenshot image exceeds 2 MB limit.");
      return;
    }
    setProofError("");
    const reader = new FileReader();
    reader.onload = () => {
      setProofFile({
        name: file.name,
        size: file.size,
        dataUrl: String(reader.result || ""),
      });
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitProof = (e: React.FormEvent) => {
    e.preventDefault();
    setProofNotice("");
    const ob = obligations.find((o) => o.id === proofObligationId && (!studentId || o.studentId === studentId));
    if (!ob) {
      setProofError("Select a valid unpaid obligation.");
      return;
    }
    const paise = parsePaiseInput(proofAmountInput);
    const balancePaise = rupeesToPaise(calculateAccountBalance(ob, payments, adjustments).balance);
    if (!paise || paise > balancePaise) {
      setProofError("Enter a positive amount up to the remaining balance.");
      return;
    }
    if (!proofFile) {
      setProofError("Please attach a payment screenshot proof.");
      return;
    }
    const enr = enrollments.find((item) => item.id === ob.enrollmentId);
    const dest =
      destinations.find((d) => d.isActive && d.subjectName.toLowerCase() === ob.subjectName.toLowerCase()) ??
      destinations.find((d) => d.isActive);
    if (!dest) {
      setProofError("No active receiving destination configured.");
      return;
    }
    const newSubm: PaymentSubmission = {
      id: `subm-proof-${Date.now()}`,
      studentId: ob.studentId,
      studentName: ob.studentName,
      subjectName: ob.subjectName,
      teacherId: ob.teacherId,
      teacherName: enr?.teacherName || "Faculty",
      enrollmentId: ob.enrollmentId,
      obligationId: ob.id,
      monthLabel: ob.monthLabel,
      amount: paiseToRupees(paise),
      paymentMethod: proofMethod,
      referenceId: proofRef.trim() || undefined,
      transferDate: proofDate || kolkataToday(),
      status: "pending",
      submittedAt: new Date().toISOString(),
      submittedByRole: role === "parent" ? "parent" : "student",
      submittedByName: role === "parent" ? guardianName || "Guardian" : studentName || ob.studentName,
      proofFileName: proofFile.name,
      proofFileSize: proofFile.size,
      proofFileType: "image",
      proofFileData: proofFile.dataUrl,
      destinationSnapshot: {
        upiId: dest.upiId,
        accountHolderName: dest.accountHolderName,
        bankName: dest.bankName,
        ifscCode: dest.ifscCode,
      },
    };
    setSubmissions((prev) => [newSubm, ...prev]);
    recordCreate({
      action: "Submit Fee Payment Screenshot Proof",
      type: "financial",
      target: `${ob.monthLabel} (${ob.studentName})`,
      details: `Submitted ${proofMethod} screenshot proof (${proofFile.name}) for ${paise} paise.`,
      performedBy: newSubm.submittedByName,
      actorRole: role === "parent" ? "parent" : "student",
      entityType: "payment_submission",
      entityId: newSubm.id,
      outcome: "SUCCESS",
      sourcePortal: role === "parent" ? "parent" : "student",
    });
    setProofError("");
    setProofNotice(`Screenshot proof submitted for ${ob.monthLabel}.`);
    setProofFile(null);
    setProofRef("");
    setProofAmountInput("");
    onMutated();
  };

  if (role === "academy-admin") {
    const proofSubmissions = submissions.filter((s) => s.proofFileData || s.proofFileName);

    return (
      <Card padding="md" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-2)" }}>
          <div>
            <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>
              Demo-Only Fee Extensions
            </h3>
            <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: "2px 0 0" }}>
              Recurring rules, per-teacher destinations, screenshot proofs, and demo seed reset (unavailable in server mode).
            </p>
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={() => setShowResetConfirmModal(true)}>
            <RotateCcw size={13} aria-hidden="true" /> Reset Fee Demo Data
          </Button>
        </div>

        {resetNotification && (
          <div role="status" style={{ padding: "8px 12px", backgroundColor: "var(--brand-sage-light)", border: "1px solid var(--color-success-border)", borderRadius: "var(--radius-sm)", fontSize: "var(--text-xs)", color: "var(--color-positive)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span><Check size={14} aria-hidden="true" style={{ verticalAlign: "middle", marginRight: "4px" }} />{resetNotification}</span>
            <button type="button" aria-label="Dismiss reset notice" onClick={() => setResetNotification("")} style={{ background: "none", border: "none", cursor: "pointer", color: "inherit" }}>
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        )}

        <div role="tablist" aria-label="Demo fee extensions" style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
          <button type="button" role="tab" aria-selected={demoTab === "config"} onClick={() => setDemoTab("config")} className={`server-subtab-btn ${demoTab === "config" ? "is-active" : ""}`}>
            Fee Rules &amp; Cycle ({configurations.length})
          </button>
          <button type="button" role="tab" aria-selected={demoTab === "destinations"} onClick={() => setDemoTab("destinations")} className={`server-subtab-btn ${demoTab === "destinations" ? "is-active" : ""}`}>
            Per-Teacher Destinations ({destinations.length})
          </button>
          <button type="button" role="tab" aria-selected={demoTab === "proofs"} onClick={() => setDemoTab("proofs")} className={`server-subtab-btn ${demoTab === "proofs" ? "is-active" : ""}`}>
            Screenshot Proofs ({proofSubmissions.length})
          </button>
        </div>

        {demoTab === "config" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <Button type="button" variant="primary" size="sm" onClick={() => setIsGenerateBillsOpen(true)}>
                Generate Next Billing Cycle
              </Button>
            </div>
            {generationFeedback && (
              <div role="status" style={{ padding: "8px 12px", backgroundColor: "var(--brand-limestone-light)", border: "1px solid var(--color-border)", borderRadius: "var(--radius-sm)", fontSize: "var(--text-xs)" }}>
                {generationFeedback}
              </div>
            )}
            <div tabIndex={0} role="region" aria-label="Demo fee schedules table" style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--text-xs)", textAlign: "left", minWidth: "620px" }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid var(--color-border)", color: "var(--color-neutral-dark)" }}>
                    <th scope="col" style={{ padding: "8px 10px" }}>Rule</th>
                    <th scope="col" style={{ padding: "8px 10px" }}>Class</th>
                    <th scope="col" style={{ padding: "8px 10px" }}>Subject</th>
                    <th scope="col" style={{ padding: "8px 10px" }}>Monthly Fee</th>
                    <th scope="col" style={{ padding: "8px 10px", textAlign: "right" }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {configurations.map((cfg) => (
                    <tr key={cfg.id} style={{ borderBottom: "1px solid var(--color-border-subtle)" }}>
                      <td style={{ padding: "8px 10px", fontFamily: "monospace" }}>{cfg.id}</td>
                      <td style={{ padding: "8px 10px" }}>{cfg.classGrade}</td>
                      <td style={{ padding: "8px 10px", fontWeight: 600 }}>{cfg.subjectName}</td>
                      <td style={{ padding: "8px 10px", fontWeight: 700 }}>₹{cfg.monthlyFee.toFixed(2)}/mo</td>
                      <td style={{ padding: "8px 10px", textAlign: "right" }}>
                        <Button type="button" variant="secondary" size="sm" onClick={() => { setRevisionModal(cfg); setRevisedFeeInput(String(cfg.monthlyFee)); }}>
                          Revise Fee
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {demoTab === "destinations" && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "var(--space-3)" }}>
            {destinations.map((dest) => (
              <Card key={dest.id} padding="md">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px" }}>
                  <div>
                    <h4 style={{ margin: 0, fontSize: "var(--text-sm)", fontWeight: 700 }}>{dest.subjectName}</h4>
                    <span style={{ fontSize: "11px", color: "var(--color-neutral-dark)" }}>Faculty: {dest.teacherName}</span>
                  </div>
                  <Badge variant={dest.isActive ? "success" : "neutral"} size="sm">
                    {dest.isActive ? "ACTIVE" : "DISABLED"}
                  </Badge>
                </div>
                <div style={{ marginTop: "8px", fontSize: "11px", display: "grid", gap: "3px" }}>
                  <div>UPI: <strong>{dest.upiId || "Unset"}</strong></div>
                  <div>Holder: <strong>{dest.accountHolderName}</strong></div>
                  <div>Bank: {dest.bankName} ({dest.branchName})</div>
                  <div>Account: {dest.accountNumber} - IFSC: {dest.ifscCode}</div>
                </div>
                <div style={{ display: "flex", gap: "8px", marginTop: "10px" }}>
                  <Button type="button" variant="secondary" size="sm" onClick={() => handleOpenEditDestination(dest)}>
                    Edit Destination
                  </Button>
                  <Button type="button" variant={dest.isActive ? "secondary" : "primary"} size="sm" onClick={() => handleToggleDestinationActive(dest)}>
                    {dest.isActive ? "Deactivate" : "Activate"}
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}

        {demoTab === "proofs" && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "var(--space-3)" }}>
            {proofSubmissions.length === 0 ? (
              <p role="status" style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
                No screenshot proofs attached in this demo session.
              </p>
            ) : (
              proofSubmissions.map((subm) => (
                <Card key={subm.id} padding="md">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                    <strong style={{ fontSize: "var(--text-xs)" }}>{subm.studentName} - {subm.monthLabel}</strong>
                    <Badge variant={subm.status === "verified" ? "success" : subm.status === "rejected" ? "danger" : "warning"} size="sm">
                      {subm.status}
                    </Badge>
                  </div>
                  <div style={{ fontSize: "11px", color: "var(--color-neutral-dark)", marginTop: "4px" }}>
                    <Camera size={12} aria-hidden="true" style={{ verticalAlign: "middle", marginRight: "4px" }} />
                    {subm.proofFileName || "Attachment"}
                  </div>
                  {subm.proofFileData && (
                    <div style={{ marginTop: "8px" }}>
                      <Image
                        src={subm.proofFileData}
                        unoptimized
                        alt={`Payment proof for ${subm.studentName}`}
                        width={280}
                        height={180}
                        style={{ width: "100%", height: "auto", maxHeight: "180px", objectFit: "contain", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border)" }}
                      />
                    </div>
                  )}
                </Card>
              ))
            )}
          </div>
        )}

        {editingDestination && (
          <div role="dialog" aria-modal="true" aria-labelledby="demo-edit-dest-title" style={{ position: "fixed", inset: 0, backgroundColor: "var(--color-overlay)", display: "flex", alignItems: "center", justifyContent: "center", padding: "var(--space-4)", zIndex: 110 }}>
            <div style={{ backgroundColor: "var(--color-surface)", borderRadius: "var(--radius-lg)", maxWidth: "480px", width: "100%", maxHeight: "90vh", overflowY: "auto", padding: "var(--space-5)", border: "1px solid var(--color-border)" }}>
              <h4 id="demo-edit-dest-title" style={{ margin: "0 0 var(--space-3)", fontSize: "var(--text-base)" }}>
                Edit Destination - {editingDestination.subjectName}
              </h4>
              {destFormError && (
                <div role="alert" style={{ padding: "8px 10px", backgroundColor: "var(--brand-limestone-light)", border: "1px solid var(--color-danger-border)", color: "var(--color-danger)", fontSize: "var(--text-xs)", borderRadius: "var(--radius-sm)", marginBottom: "10px" }}>
                  {destFormError}
                </div>
              )}
              <div style={{ display: "grid", gap: "10px" }}>
                <label className="server-label">UPI ID<input className="server-field" value={destFormUpi} onChange={(e) => setDestFormUpi(e.target.value)} /></label>
                <label className="server-label">Account Holder<input className="server-field" value={destFormHolder} onChange={(e) => setDestFormHolder(e.target.value)} /></label>
                <label className="server-label">Bank Name<input className="server-field" value={destFormBank} onChange={(e) => setDestFormBank(e.target.value)} /></label>
                <label className="server-label">Account Number<input className="server-field" value={destFormAccount} onChange={(e) => setDestFormAccount(e.target.value)} /></label>
                <label className="server-label">IFSC Code<input className="server-field" value={destFormIfsc} onChange={(e) => setDestFormIfsc(e.target.value)} /></label>
                <label className="server-label">Branch<input className="server-field" value={destFormBranch} onChange={(e) => setDestFormBranch(e.target.value)} /></label>
                <label style={{ display: "flex", gap: "8px", alignItems: "center", fontSize: "var(--text-xs)" }}>
                  <input type="checkbox" checked={destFormConfirmed} onChange={(e) => setDestFormConfirmed(e.target.checked)} />
                  I confirm institutional verification of these receiving details.
                </label>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "var(--space-4)" }}>
                <Button type="button" variant="secondary" size="sm" onClick={() => setEditingDestination(null)}>Cancel</Button>
                <Button type="button" variant="primary" size="sm" onClick={handleSaveDestination}>Save Destination</Button>
              </div>
            </div>
          </div>
        )}

        {revisionModal && (
          <div role="dialog" aria-modal="true" aria-labelledby="demo-revise-fee-title" style={{ position: "fixed", inset: 0, backgroundColor: "var(--color-overlay)", display: "flex", alignItems: "center", justifyContent: "center", padding: "var(--space-4)", zIndex: 110 }}>
            <div style={{ backgroundColor: "var(--color-surface)", borderRadius: "var(--radius-lg)", maxWidth: "420px", width: "100%", padding: "var(--space-5)", border: "1px solid var(--color-border)" }}>
              <h4 id="demo-revise-fee-title" style={{ margin: "0 0 var(--space-3)", fontSize: "var(--text-base)" }}>
                Revise Fee - {revisionModal.subjectName}
              </h4>
              <div style={{ display: "grid", gap: "10px" }}>
                <label className="server-label">New Monthly Fee (INR)<input className="server-field" inputMode="decimal" value={revisedFeeInput} onChange={(e) => setRevisedFeeInput(e.target.value)} /></label>
                <label className="server-label">Effective Date<input className="server-field" type="date" value={revisionDateInput} onChange={(e) => setRevisionDateInput(e.target.value)} /></label>
                <label className="server-label">Reason<input className="server-field" value={revisionReasonInput} onChange={(e) => setRevisionReasonInput(e.target.value)} /></label>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "var(--space-4)" }}>
                <Button type="button" variant="secondary" size="sm" onClick={() => setRevisionModal(null)}>Cancel</Button>
                <Button type="button" variant="primary" size="sm" onClick={handleSaveFeeRevision}>Save Revision</Button>
              </div>
            </div>
          </div>
        )}

        {isGenerateBillsOpen && (
          <div role="dialog" aria-modal="true" aria-labelledby="demo-generate-bills-title" style={{ position: "fixed", inset: 0, backgroundColor: "var(--color-overlay)", display: "flex", alignItems: "center", justifyContent: "center", padding: "var(--space-4)", zIndex: 110 }}>
            <div style={{ backgroundColor: "var(--color-surface)", borderRadius: "var(--radius-lg)", maxWidth: "420px", width: "100%", padding: "var(--space-5)", border: "1px solid var(--color-border)" }}>
              <h4 id="demo-generate-bills-title" style={{ margin: "0 0 var(--space-3)", fontSize: "var(--text-base)" }}>
                Generate Monthly Billing Cycle
              </h4>
              <label className="server-label">
                Billing Month
                <input className="server-field" type="month" value={generateMonthInput} onChange={(e) => setGenerateMonthInput(e.target.value)} />
              </label>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "var(--space-4)" }}>
                <Button type="button" variant="secondary" size="sm" onClick={() => setIsGenerateBillsOpen(false)}>Cancel</Button>
                <Button type="button" variant="primary" size="sm" onClick={handleGenerateNextMonthBills}>Generate Bills</Button>
              </div>
            </div>
          </div>
        )}

        {showResetConfirmModal && (
          <div role="dialog" aria-modal="true" aria-labelledby="demo-reset-fee-title" style={{ position: "fixed", inset: 0, backgroundColor: "var(--color-overlay)", display: "flex", alignItems: "center", justifyContent: "center", padding: "var(--space-4)", zIndex: 110 }}>
            <div style={{ backgroundColor: "var(--color-surface)", borderRadius: "var(--radius-lg)", maxWidth: "420px", width: "100%", padding: "var(--space-5)", border: "1px solid var(--color-border)" }}>
              <h4 id="demo-reset-fee-title" style={{ margin: "0 0 var(--space-2)", fontSize: "var(--text-base)" }}>
                Reset Fee Demo Data?
              </h4>
              <p style={{ margin: "0 0 var(--space-4)", fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)" }}>
                This restores sample obligations, payments, destinations, proofs, and receipts for this demo browser session.
              </p>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
                <Button type="button" variant="secondary" size="sm" onClick={() => setShowResetConfirmModal(false)}>Cancel</Button>
                <Button type="button" variant="primary" size="sm" onClick={handleConfirmResetFeeDemo}>Confirm Reset</Button>
              </div>
            </div>
          </div>
        )}
      </Card>
    );
  }

  const scopedUnpaid = obligations.filter(
    (o) => (!studentId || o.studentId === studentId) && calculateAccountBalance(o, payments, adjustments).balance > 0
  );
  const activeDestinations = destinations.filter((d) => d.isActive);

  return (
    <Card padding="md" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
      <div>
        <h3 style={{ fontSize: "var(--text-base)", fontWeight: 700, margin: 0 }}>
          Demo Bank Transfer &amp; Screenshot Proof Upload
        </h3>
        <p style={{ fontSize: "var(--text-xs)", color: "var(--color-neutral-dark)", margin: "2px 0 0" }}>
          Demo-only features. Bank transfer instructions and proof image uploads are unavailable in server mode.
        </p>
      </div>

      {activeDestinations.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "var(--space-3)" }}>
          {activeDestinations.map((dest) => (
            <div key={dest.id} style={{ padding: "12px", backgroundColor: "var(--color-surface-muted)", borderRadius: "var(--radius-md)", border: "1px solid var(--color-border)", fontSize: "var(--text-xs)", display: "grid", gap: "4px" }}>
              <strong>{dest.subjectName} - {dest.accountHolderName}</strong>
              <span>Bank: {dest.bankName} ({dest.branchName})</span>
              <span>Account No: <strong>{dest.accountNumber}</strong></span>
              <span>IFSC: <strong>{dest.ifscCode}</strong></span>
              <div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    if (typeof navigator !== "undefined" && navigator.clipboard) {
                      void navigator.clipboard.writeText(
                        `${dest.accountHolderName}\n${dest.bankName} (${dest.branchName})\nAccount: ${dest.accountNumber}\nIFSC: ${dest.ifscCode}`
                      );
                      setCopiedBankId(dest.id);
                      setTimeout(() => setCopiedBankId(null), 2000);
                    }
                  }}
                >
                  <Copy size={12} aria-hidden="true" /> {copiedBankId === dest.id ? "Copied" : "Copy Bank Details"}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {scopedUnpaid.length > 0 && (
        <form onSubmit={handleSubmitProof} style={{ display: "grid", gap: "10px" }}>
          {proofError && (
            <div role="alert" style={{ padding: "8px 10px", backgroundColor: "var(--brand-limestone-light)", border: "1px solid var(--color-danger-border)", color: "var(--color-danger)", fontSize: "var(--text-xs)", borderRadius: "var(--radius-sm)" }}>
              {proofError}
            </div>
          )}
          {proofNotice && (
            <div role="status" style={{ padding: "8px 10px", backgroundColor: "var(--brand-sage-light)", border: "1px solid var(--color-success-border)", color: "var(--color-positive)", fontSize: "var(--text-xs)", borderRadius: "var(--radius-sm)" }}>
              {proofNotice}
            </div>
          )}
          <div className="server-form-grid">
            <label className="server-label">
              Obligation
              <select className="server-field" value={proofObligationId} onChange={(e) => setProofObligationId(e.target.value)} required>
                <option value="">Select unpaid obligation</option>
                {scopedUnpaid.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.monthLabel} - {o.subjectName}
                  </option>
                ))}
              </select>
            </label>
            <label className="server-label">
              Amount (INR)
              <input className="server-field" inputMode="decimal" value={proofAmountInput} onChange={(e) => setProofAmountInput(e.target.value)} required />
            </label>
            <label className="server-label">
              Method
              <select className="server-field" value={proofMethod} onChange={(e) => setProofMethod(e.target.value === "bank_transfer" ? "bank_transfer" : "upi")}>
                <option value="upi">UPI</option>
                <option value="bank_transfer">Bank Transfer</option>
              </select>
            </label>
            <label className="server-label">
              Transfer Date
              <input className="server-field" type="date" value={proofDate} onChange={(e) => setProofDate(e.target.value)} required />
            </label>
            <label className="server-label">
              Reference (Optional)
              <input className="server-field" value={proofRef} onChange={(e) => setProofRef(e.target.value)} />
            </label>
            <label className="server-label">
              Payment Screenshot (PNG/JPEG/WebP, max 2 MB)
              <input className="server-field" type="file" accept="image/png,image/jpeg,image/webp" onChange={handleProofFileChange} />
            </label>
          </div>
          {proofFile && (
            <div style={{ fontSize: "11px", color: "var(--color-positive)" }}>
              Attached: {proofFile.name} ({Math.round(proofFile.size / 1024)} KB)
            </div>
          )}
          <div>
            <Button type="submit" variant="primary" size="sm">Submit Proof Screenshot</Button>
          </div>
        </form>
      )}
    </Card>
  );
}
