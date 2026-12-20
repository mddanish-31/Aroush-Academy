"use client";

import dynamic from "next/dynamic";
import { isServerAuthMode } from "@/lib/auth/mode";
import type { UserRole } from "@/types";

interface DashboardShellProps {
  initialRole?: UserRole;
}

const ServerWorkspaceContent = dynamic(() =>
  import("./ServerWorkspaceContent").then((m) => m.ServerWorkspaceContent)
);

const DemoDashboardContent =
  process.env.NODE_ENV === "production" ||
  process.env.NEXT_PUBLIC_AUTH_MODE === "server"
    ? null
    : dynamic(() =>
        import("./DemoDashboardContent").then((m) => m.DemoDashboardContent)
      );

const IS_SERVER_AUTH_MODE = isServerAuthMode();

export function DashboardShell(props: DashboardShellProps) {
  if (IS_SERVER_AUTH_MODE || !DemoDashboardContent) {
    return <ServerWorkspaceContent />;
  }
  return <DemoDashboardContent {...props} />;
}
