import React, { Suspense } from "react";
import type { Metadata } from "next";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { PRIVATE_ROBOTS } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Create Account",
  description:
    "Student and Guardian account registration for ArousH Academy. Faculty and Administration accounts require institutional authorization.",
  robots: PRIVATE_ROBOTS,
};

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div style={{ padding: "var(--space-16)", textAlign: "center", color: "var(--color-neutral-dark)" }}>
          Loading registration portal...
        </div>
      }
    >
      <RegisterForm />
    </Suspense>
  );
}
