"use client";

import dynamic from "next/dynamic";
import { useWorkspaceCapabilities } from "@/lib/workspace";

export interface AcademicSetupModuleProps {
  onNavigateTab?: (tab: string) => void;
}

const ServerAcademicSetupView = dynamic(() =>
  import("./ServerAcademicSetupView").then((m) => m.ServerAcademicSetupView)
);

const DemoAcademicSetupModule =
  process.env.NODE_ENV === "production" ||
  process.env.NEXT_PUBLIC_AUTH_MODE === "server"
    ? null
    : dynamic(() =>
        import("./DemoAcademicSetupModule").then((m) => m.DemoAcademicSetupModule)
      );

export function AcademicSetupModule(props: AcademicSetupModuleProps) {
  const caps = useWorkspaceCapabilities();
  if (caps.mode === "server" || !DemoAcademicSetupModule) {
    return <ServerAcademicSetupView onNavigateTab={props.onNavigateTab} />;
  }
  return <DemoAcademicSetupModule />;
}
