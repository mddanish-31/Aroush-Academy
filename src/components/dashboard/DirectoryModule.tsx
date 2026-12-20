"use client";

import dynamic from "next/dynamic";
import { useWorkspaceCapabilities } from "@/lib/workspace";
import type { StudentProfile } from "@/types";

export interface DirectoryModuleProps {
  onOpenDigitalId?: (student: StudentProfile, autoPrint?: boolean) => void;
  onViewFeeLedger?: (studentId: string) => void;
  onNavigateTab?: (tab: string) => void;
}

const ServerDirectoryView = dynamic(() =>
  import("./ServerDirectoryView").then((m) => m.ServerDirectoryView)
);

const DemoDirectoryModule =
  process.env.NODE_ENV === "production" ||
  process.env.NEXT_PUBLIC_AUTH_MODE === "server"
    ? null
    : dynamic(() =>
        import("./DemoDirectoryModule").then((m) => m.DemoDirectoryModule)
      );

export function DirectoryModule(props: DirectoryModuleProps) {
  const capabilities = useWorkspaceCapabilities();
  if (capabilities.mode === "server" || !DemoDirectoryModule) {
    return <ServerDirectoryView onNavigateTab={props.onNavigateTab} />;
  }
  return <DemoDirectoryModule {...props} />;
}
