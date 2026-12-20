import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getCurrentUser } from "@/lib/auth/guard";
import { isServerAuthMode } from "@/lib/auth/mode";

export const metadata = {
  title: "Workspace - ArousH Academy",
  description: "Academy account workspace.",
  robots: { index: false, follow: false },
};

async function ProtectedDashboard() {
  await connection();
  if (process.env.NODE_ENV === "production" || isServerAuthMode()) {
    let user;
    try {
      user = await getCurrentUser();
    } catch {
      return <main role="alert" style={{ padding: "var(--space-6)" }}>Your workspace could not be loaded. Please try again later.</main>;
    }
    if (!user) redirect("/login");
    if (user.role === "developer") redirect("/developer");
    const { DashboardShell } = await import("@/components/dashboard/DashboardShell");
    return <DashboardShell />;
  }
  const { DashboardShell } = await import("@/components/dashboard/DashboardShell");
  return <DashboardShell />;
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div style={{ padding: "var(--space-12)", textAlign: "center", color: "var(--color-neutral-dark)" }}>
          Loading role workspace...
        </div>
      }
    >
      <ProtectedDashboard />
    </Suspense>
  );
}
