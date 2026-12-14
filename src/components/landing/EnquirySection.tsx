"use client";

import React, { useState } from "react";
import {
  MapPin,
  Phone,
  Mail,
  Clock,
  Send,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { Reveal } from "@/components/common/Reveal";
import { siteSettings as defaultSiteSettings } from "@/content";
import { submitEnquiry } from "@/content/enquiry";
import type { LandingContent, SiteSettings } from "@/content/types";
import {
  DEFAULT_ENQUIRY_FORM,
  DEFAULT_OPENING_HOURS,
  DEFAULT_SECTION_HEADERS,
} from "@/lib/cms/defaults";

function requiredLabel(label: string) {
  const trimmed = label.trim();
  return trimmed.endsWith("*") ? trimmed : `${trimmed} *`;
}

export function EnquirySection({
  siteSettings = defaultSiteSettings,
  landing,
}: {
  siteSettings?: SiteSettings;
  landing?: LandingContent;
}) {
  const enquiryHeader =
    landing?.sectionHeaders?.enquiry ?? DEFAULT_SECTION_HEADERS.enquiry;
  const formCfg = landing?.enquiryForm ?? DEFAULT_ENQUIRY_FORM;
  const hours = siteSettings.openingHours ?? DEFAULT_OPENING_HOURS;

  const [studentName, setStudentName] = useState("");
  const [contactNumber, setContactNumber] = useState("");
  const [email, setEmail] = useState("");
  const [targetClass, setTargetClass] = useState(
    formCfg.classOptions[0] ?? "Class IX-X",
  );
  const [targetBoard, setTargetBoard] = useState(
    formCfg.boardOptions[0] ?? "ICSE",
  );
  const [notes, setNotes] = useState("");
  const [honeypot, setHoneypot] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<
    "idle" | "success" | "error"
  >("idle");
  const [feedbackMessage, setFeedbackMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  function validateField(
    name: "studentName" | "contactNumber" | "email",
    value: string,
  ): string {
    if (name === "studentName") {
      if (!value.trim() || value.trim().length < 2) {
        return "Please enter the student's full name.";
      }
      return "";
    }
    if (name === "contactNumber") {
      const cleanedPhone = value.replace(/[\s\-+()]/g, "");
      if (!cleanedPhone || cleanedPhone.length < 10) {
        return "Please enter a valid 10-digit phone or WhatsApp number.";
      }
      return "";
    }
    if (name === "email") {
      if (
        (formCfg.requireEmail || value.trim() !== "") &&
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
      ) {
        return "Please enter a valid email address.";
      }
      return "";
    }
    return "";
  }

  function validateForm(): boolean {
    const errors: Record<string, string> = {};
    const nameErr = validateField("studentName", studentName);
    if (nameErr) errors.studentName = nameErr;

    const phoneErr = validateField("contactNumber", contactNumber);
    if (phoneErr) errors.contactNumber = phoneErr;

    if (formCfg.showEmailField) {
      const emailErr = validateField("email", email);
      if (emailErr) errors.email = emailErr;
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  function clearFieldError(name: string) {
    if (fieldErrors[name]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitStatus("idle");
    setFeedbackMessage("");
    if (!formCfg.enabled || !validateForm()) return;

    setSubmitting(true);
    try {
      const res = await submitEnquiry({
        studentName,
        contactNumber,
        email: email.trim() || undefined,
        targetClass,
        targetBoard,
        notes,
        honeypot,
        sourcePage: "/",
        successMessageOverride: formCfg.successMessage,
        offlineMessageOverride: formCfg.offlineMessage,
      });

      if (res.success) {
        setSubmitStatus("success");
        setFeedbackMessage(res.message);
        setStudentName("");
        setContactNumber("");
        setEmail("");
        setNotes("");
      } else {
        setSubmitStatus("error");
        setFeedbackMessage(res.message);
      }
    } catch {
      setSubmitStatus("error");
      setFeedbackMessage(formCfg.offlineMessage);
    } finally {
      setSubmitting(false);
    }
  }

  const labelStyle: React.CSSProperties = {
    display: "block",
    fontSize: "0.8125rem",
    fontWeight: 700,
    color: "var(--brand-ink)",
    marginBottom: "6px",
  };

  const controlStyle: React.CSSProperties = {
    width: "100%",
    minHeight: "48px",
    padding: "11px 14px",
    borderRadius: "var(--radius-md)",
    border: "1px solid var(--color-input-border)",
    backgroundColor: "var(--brand-limestone-light)",
    color: "var(--brand-ink)",
    fontSize: "max(16px, 1rem)",
    boxSizing: "border-box",
  };

  return (
    <section
      id="enquiry"
      style={{
        backgroundColor: "var(--color-surface)",
        padding: "clamp(64px, 7.5vw, 108px) 0",
      }}
    >
      <span
        id="contact"
        style={{
          display: "block",
          position: "relative",
          top: "-80px",
          visibility: "hidden",
        }}
      />
      <span
        id="visit"
        style={{
          display: "block",
          position: "relative",
          top: "-80px",
          visibility: "hidden",
        }}
      />

      <div style={{ maxWidth: "1200px", margin: "0 auto", padding: "0 24px" }}>
        <div
          style={{
            backgroundColor: "var(--brand-limestone-light)",
            border: "1px solid var(--color-border)",
            borderRadius: "var(--radius-lg)",
            padding: "clamp(24px, 4.5vw, 52px)",
            boxShadow: "var(--shadow-sm)",
          }}
        >
          <div className="enquiry-grid">
            <Reveal>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "20px",
                }}
              >
                <div>
                  <div
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "10px",
                      marginBottom: "12px",
                    }}
                  >
                    <span
                      aria-hidden="true"
                      style={{
                        width: "24px",
                        height: "2px",
                        backgroundColor: "var(--brand-brick)",
                        display: "inline-block",
                      }}
                    />
                    <span
                      style={{
                        fontSize: "0.75rem",
                        letterSpacing: "0.09em",
                        textTransform: "uppercase",
                        color: "var(--brand-brick-dark)",
                        fontWeight: 700,
                      }}
                    >
                      {enquiryHeader.eyebrow}
                    </span>
                  </div>
                  <h2
                    style={{
                      fontFamily: "var(--font-display)",
                      fontSize: "clamp(1.85rem, 3.8vw, 2.75rem)",
                      lineHeight: 1.12,
                      color: "var(--brand-ink)",
                      fontWeight: 700,
                      margin: "0 0 14px 0",
                    }}
                  >
                    {enquiryHeader.heading}
                  </h2>
                  <p
                    style={{
                      fontSize: "0.9375rem",
                      lineHeight: 1.65,
                      color: "var(--color-text-secondary)",
                      margin: 0,
                      maxWidth: "48ch",
                    }}
                  >
                    {enquiryHeader.introText}
                  </p>
                </div>

                <div
                  style={{
                    backgroundColor: "var(--color-surface)",
                    borderRadius: "var(--radius-lg)",
                    border: "1px solid var(--color-border)",
                    padding: "22px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "18px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      gap: "12px",
                      alignItems: "flex-start",
                    }}
                  >
                    <MapPin
                      size={18}
                      aria-hidden="true"
                      style={{
                        color: "var(--brand-brick-dark)",
                        flexShrink: 0,
                        marginTop: "2px",
                      }}
                    />
                    <div>
                      <div
                        style={{
                          fontSize: "11.5px",
                          fontWeight: 700,
                          textTransform: "uppercase",
                          letterSpacing: "0.05em",
                          color: "var(--color-text-secondary)",
                          marginBottom: "2px",
                        }}
                      >
                        Park Circus Campus
                      </div>
                      <p
                        style={{
                          fontSize: "14px",
                          color: "var(--brand-ink)",
                          lineHeight: 1.5,
                          margin: 0,
                          fontWeight: 500,
                        }}
                      >
                        {siteSettings.address}
                      </p>
                      {siteSettings.googleMapsUrl && (
                        <a
                          href={siteSettings.googleMapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            fontSize: "12.5px",
                            color: "var(--brand-brick-dark)",
                            fontWeight: 700,
                            textDecoration: "underline",
                            marginTop: "4px",
                            display: "inline-block",
                          }}
                        >
                          Open Google Maps Directions
                        </a>
                      )}
                    </div>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      gap: "12px",
                      alignItems: "flex-start",
                    }}
                  >
                    <Phone
                      size={18}
                      aria-hidden="true"
                      style={{
                        color: "var(--brand-brick-dark)",
                        flexShrink: 0,
                        marginTop: "2px",
                      }}
                    />
                    <div>
                      <div
                        style={{
                          fontSize: "11.5px",
                          fontWeight: 700,
                          textTransform: "uppercase",
                          letterSpacing: "0.05em",
                          color: "var(--color-text-secondary)",
                          marginBottom: "2px",
                        }}
                      >
                        Admissions Phone
                      </div>
                      <div
                        style={{
                          fontSize: "14px",
                          fontWeight: 700,
                          color: "var(--brand-ink)",
                        }}
                      >
                        <a
                          href={`tel:${siteSettings.phone.replace(/\s+/g, "")}`}
                          style={{ color: "inherit", textDecoration: "none" }}
                        >
                          {siteSettings.phone}
                        </a>
                        {siteSettings.phoneSecondary && (
                          <>
                            {" / "}
                            <a
                              href={`tel:${siteSettings.phoneSecondary.replace(/\s+/g, "")}`}
                              style={{
                                color: "inherit",
                                textDecoration: "none",
                              }}
                            >
                              {siteSettings.phoneSecondary}
                            </a>
                          </>
                        )}
                      </div>
                      {siteSettings.whatsappNumber && (
                        <a
                          href={`https://wa.me/${siteSettings.whatsappNumber.replace(/[^\d]/g, "")}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            fontSize: "12.5px",
                            color: "var(--brand-brick-dark)",
                            fontWeight: 700,
                            textDecoration: "underline",
                            marginTop: "4px",
                            display: "inline-block",
                          }}
                        >
                          Message Admissions on WhatsApp
                        </a>
                      )}
                    </div>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      gap: "12px",
                      alignItems: "flex-start",
                    }}
                  >
                    <Mail
                      size={18}
                      aria-hidden="true"
                      style={{
                        color: "var(--brand-brick-dark)",
                        flexShrink: 0,
                        marginTop: "2px",
                      }}
                    />
                    <div>
                      <div
                        style={{
                          fontSize: "11.5px",
                          fontWeight: 700,
                          textTransform: "uppercase",
                          letterSpacing: "0.05em",
                          color: "var(--color-text-secondary)",
                          marginBottom: "2px",
                        }}
                      >
                        Admissions Email
                      </div>
                      <a
                        href={`mailto:${siteSettings.email}`}
                        style={{
                          fontSize: "14px",
                          color: "var(--brand-brick-dark)",
                          fontWeight: 600,
                          textDecoration: "underline",
                          wordBreak: "break-word",
                        }}
                      >
                        {siteSettings.email}
                      </a>
                    </div>
                  </div>

                  {hours.enabled && hours.items.length > 0 && (
                    <div
                      style={{
                        borderTop: "1px solid var(--color-border-subtle)",
                        paddingTop: "14px",
                      }}
                    >
                      <div
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "6px",
                          fontSize: "11.5px",
                          fontWeight: 700,
                          textTransform: "uppercase",
                          letterSpacing: "0.05em",
                          color: "var(--brand-ink)",
                          marginBottom: "8px",
                        }}
                      >
                        <Clock
                          size={14}
                          aria-hidden="true"
                          style={{ color: "var(--brand-brick-dark)" }}
                        />
                        <span>{hours.heading}</span>
                      </div>
                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: "4px",
                        }}
                      >
                        {hours.items.map((row) => (
                          <div
                            key={row.id}
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              fontSize: "13px",
                              color: "var(--color-text-secondary)",
                            }}
                          >
                            <span>{row.dayLabel}</span>
                            <strong
                              style={{
                                color: row.closed
                                  ? "var(--color-danger)"
                                  : "var(--brand-ink)",
                              }}
                            >
                              {row.closed ? "Closed" : row.hours}
                            </strong>
                          </div>
                        ))}
                      </div>
                      {hours.note && (
                        <p
                          style={{
                            margin: "6px 0 0 0",
                            fontSize: "12px",
                            color: "var(--color-text-secondary)",
                          }}
                        >
                          {hours.note}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </Reveal>

            <Reveal>
              <div
                style={{
                  backgroundColor: "var(--color-surface)",
                  borderRadius: "var(--radius-lg)",
                  border: "1px solid var(--color-border)",
                  boxShadow: "var(--shadow-sm)",
                  padding: "clamp(22px, 3vw, 32px)",
                }}
              >
                {!formCfg.enabled ? (
                  <div role="status" style={{ padding: "12px 0" }}>
                    <h3
                      style={{
                        fontFamily: "var(--font-display)",
                        fontSize: "20px",
                        fontWeight: 700,
                        color: "var(--brand-ink)",
                        margin: "0 0 8px 0",
                      }}
                    >
                      Admissions Form Temporarily Paused
                    </h3>
                    <p
                      style={{
                        fontSize: "14px",
                        color: "var(--color-text-secondary)",
                        lineHeight: 1.6,
                        margin: 0,
                      }}
                    >
                      {formCfg.disabledMessage}
                    </p>
                  </div>
                ) : submitStatus === "success" ? (
                  <div
                    role="status"
                    style={{
                      padding: "28px 16px",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      textAlign: "center",
                      gap: "12px",
                    }}
                  >
                    <CheckCircle2
                      size={44}
                      style={{ color: "var(--brand-sage-dark)" }}
                      aria-hidden="true"
                    />
                    <h3
                      style={{
                        fontFamily: "var(--font-display)",
                        fontSize: "22px",
                        fontWeight: 700,
                        color: "var(--brand-ink)",
                        margin: 0,
                      }}
                    >
                      {formCfg.successTitle}
                    </h3>
                    <p
                      style={{
                        fontSize: "14.5px",
                        lineHeight: 1.6,
                        color: "var(--color-text-secondary)",
                        margin: 0,
                        maxWidth: "38ch",
                      }}
                    >
                      {feedbackMessage}
                    </p>
                    <button
                      type="button"
                      onClick={() => setSubmitStatus("idle")}
                      className="btn-outline"
                      style={{ marginTop: "8px" }}
                    >
                      Submit another inquiry
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={handleSubmit}
                    noValidate
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "18px",
                    }}
                  >
                    <div
                      aria-hidden="true"
                      style={{
                        position: "absolute",
                        left: "-9999px",
                        width: "1px",
                        height: "1px",
                        overflow: "hidden",
                      }}
                    >
                      <label htmlFor="enquiry-website">Website</label>
                      <input
                        id="enquiry-website"
                        type="text"
                        tabIndex={-1}
                        autoComplete="off"
                        value={honeypot}
                        onChange={(e) => setHoneypot(e.target.value)}
                      />
                    </div>

                    <div>
                      <label htmlFor="student-name" style={labelStyle}>
                        {requiredLabel(formCfg.studentNameLabel)}
                      </label>
                      <input
                        id="student-name"
                        type="text"
                        required
                        autoComplete="name"
                        placeholder={formCfg.studentNamePlaceholder}
                        value={studentName}
                        onChange={(e) => {
                          setStudentName(e.target.value);
                          clearFieldError("studentName");
                        }}
                        onBlur={() => {
                          const err = validateField("studentName", studentName);
                          if (err)
                            setFieldErrors((p) => ({ ...p, studentName: err }));
                        }}
                        aria-invalid={Boolean(fieldErrors.studentName)}
                        aria-describedby={
                          fieldErrors.studentName
                            ? "err-student-name"
                            : undefined
                        }
                        style={{
                          ...controlStyle,
                          borderColor: fieldErrors.studentName
                            ? "var(--color-danger)"
                            : "var(--color-input-border)",
                        }}
                      />
                      {fieldErrors.studentName && (
                        <div
                          id="err-student-name"
                          role="alert"
                          style={{
                            fontSize: "12.5px",
                            color: "#7B2518",
                            marginTop: "5px",
                            fontWeight: 600,
                          }}
                        >
                          {fieldErrors.studentName}
                        </div>
                      )}
                    </div>

                    <div>
                      <label htmlFor="contact-number" style={labelStyle}>
                        {requiredLabel(formCfg.contactNumberLabel)}
                      </label>
                      <input
                        id="contact-number"
                        type="tel"
                        required
                        autoComplete="tel"
                        placeholder={formCfg.contactNumberPlaceholder}
                        value={contactNumber}
                        onChange={(e) => {
                          setContactNumber(e.target.value);
                          clearFieldError("contactNumber");
                        }}
                        onBlur={() => {
                          const err = validateField(
                            "contactNumber",
                            contactNumber,
                          );
                          if (err)
                            setFieldErrors((p) => ({
                              ...p,
                              contactNumber: err,
                            }));
                        }}
                        aria-invalid={Boolean(fieldErrors.contactNumber)}
                        aria-describedby={
                          fieldErrors.contactNumber
                            ? "err-contact-number"
                            : undefined
                        }
                        style={{
                          ...controlStyle,
                          borderColor: fieldErrors.contactNumber
                            ? "var(--color-danger)"
                            : "var(--color-input-border)",
                        }}
                      />
                      {fieldErrors.contactNumber && (
                        <div
                          id="err-contact-number"
                          role="alert"
                          style={{
                            fontSize: "12.5px",
                            color: "#7B2518",
                            marginTop: "5px",
                            fontWeight: 600,
                          }}
                        >
                          {fieldErrors.contactNumber}
                        </div>
                      )}
                    </div>

                    {formCfg.showEmailField && (
                      <div>
                        <label htmlFor="enquiry-email" style={labelStyle}>
                          {formCfg.requireEmail
                            ? requiredLabel(formCfg.emailLabel)
                            : formCfg.emailLabel}
                        </label>
                        <input
                          id="enquiry-email"
                          type="email"
                          autoComplete="email"
                          required={formCfg.requireEmail}
                          placeholder={formCfg.emailPlaceholder}
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            clearFieldError("email");
                          }}
                          onBlur={() => {
                            const err = validateField("email", email);
                            if (err)
                              setFieldErrors((p) => ({ ...p, email: err }));
                          }}
                          aria-invalid={Boolean(fieldErrors.email)}
                          aria-describedby={
                            fieldErrors.email ? "err-enquiry-email" : undefined
                          }
                          style={{
                            ...controlStyle,
                            borderColor: fieldErrors.email
                              ? "var(--color-danger)"
                              : "var(--color-input-border)",
                          }}
                        />
                        {fieldErrors.email && (
                          <div
                            id="err-enquiry-email"
                            role="alert"
                            style={{
                              fontSize: "12.5px",
                              color: "#7B2518",
                              marginTop: "5px",
                              fontWeight: 600,
                            }}
                          >
                            {fieldErrors.email}
                          </div>
                        )}
                      </div>
                    )}

                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns:
                          "repeat(auto-fit, minmax(170px, 1fr))",
                        gap: "12px",
                      }}
                    >
                      <div>
                        <label htmlFor="target-class" style={labelStyle}>
                          {formCfg.targetClassLabel}
                        </label>
                        <select
                          id="target-class"
                          value={targetClass}
                          onChange={(e) => setTargetClass(e.target.value)}
                          style={controlStyle}
                        >
                          {formCfg.classOptions.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="target-board" style={labelStyle}>
                          {formCfg.targetBoardLabel}
                        </label>
                        <select
                          id="target-board"
                          value={targetBoard}
                          onChange={(e) => setTargetBoard(e.target.value)}
                          style={controlStyle}
                        >
                          {formCfg.boardOptions.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="enquiry-notes" style={labelStyle}>
                        {formCfg.notesLabel}
                      </label>
                      <textarea
                        id="enquiry-notes"
                        rows={3}
                        placeholder={formCfg.notesPlaceholder}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        style={{
                          ...controlStyle,
                          minHeight: "96px",
                          resize: "vertical",
                        }}
                      />
                    </div>

                    {submitStatus === "error" && (
                      <div
                        role="alert"
                        style={{
                          backgroundColor: "#FDF2F0",
                          border: "1px solid #C94D3B",
                          borderRadius: "var(--radius-md)",
                          padding: "12px 14px",
                          display: "flex",
                          alignItems: "flex-start",
                          gap: "10px",
                          fontSize: "13px",
                          color: "#7B2518",
                        }}
                      >
                        <AlertCircle
                          size={17}
                          aria-hidden="true"
                          style={{ flexShrink: 0, marginTop: "2px" }}
                        />
                        <span>{feedbackMessage}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      className="btn-primary"
                      style={{
                        width: "100%",
                        justifyContent: "center",
                        fontSize: "15px",
                        minHeight: "48px",
                        opacity: submitting ? 0.75 : 1,
                      }}
                    >
                      <Send size={16} aria-hidden="true" />
                      <span>
                        {submitting
                          ? formCfg.submittingLabel
                          : formCfg.submitButtonLabel}
                      </span>
                    </button>
                  </form>
                )}
              </div>
            </Reveal>
          </div>
        </div>
      </div>
    </section>
  );
}
