import React, { Suspense } from "react";
import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/LoginForm";
import { PRIVATE_ROBOTS } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Sign In",
  description:
    "Sign in to ArousH Academy for Academy Administration, Teachers, Students, and Parents.",
  robots: PRIVATE_ROBOTS,
};

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div style={{ padding: "var(--space-16)", textAlign: "center", color: "var(--color-neutral-dark)" }}>
          Loading identity gateway...
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
