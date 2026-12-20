"use client";

import React from "react";
import dynamic from "next/dynamic";
import { ServerWorkspaceProvider } from "./ServerWorkspaceProvider";
import type { WorkspaceActorContext } from "./types";

const IS_SERVER_WORKSPACE =
  process.env.NEXT_PUBLIC_AUTH_MODE === "server" ||
  process.env.NODE_ENV === "production";

const DemoWorkspaceProvider =
  process.env.NODE_ENV === "production" ||
  process.env.NEXT_PUBLIC_AUTH_MODE === "server"
    ? null
    : dynamic(() =>
        import("./DemoWorkspaceProvider").then((m) => m.DemoWorkspaceProvider)
      );

export function WorkspaceProvider({
  children,
  actorOverride,
}: {
  children: React.ReactNode;
  actorOverride?: WorkspaceActorContext | null;
}) {
  if (IS_SERVER_WORKSPACE || !DemoWorkspaceProvider) {
    return (
      <ServerWorkspaceProvider actorOverride={actorOverride}>
        {children}
      </ServerWorkspaceProvider>
    );
  }
  return (
    <DemoWorkspaceProvider actorOverride={actorOverride}>
      {children}
    </DemoWorkspaceProvider>
  );
}
