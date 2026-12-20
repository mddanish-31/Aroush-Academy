"use client";

import React, { useMemo } from "react";
import { useAuth } from "@/lib/auth/AuthContext";
import { WorkspaceContext } from "./context";
import { createServerWorkspaceAdapter } from "./serverAdapter";
import type { WorkspaceActorContext } from "./types";

export function ServerWorkspaceProvider({
  children,
  actorOverride,
}: {
  children: React.ReactNode;
  actorOverride?: WorkspaceActorContext | null;
}) {
  const { serverAuth } = useAuth();

  const resolvedActor = useMemo<WorkspaceActorContext | null>(() => {
    if (actorOverride) return actorOverride;
    if (serverAuth.status !== "authenticated") return null;
    const identity = serverAuth.user;
    return {
      userId: identity.id,
      role: identity.role,
      profileId: identity.profile?.id ?? null,
      allowedStudentIds: identity.children.map((child) => child.id),
      name: identity.profile?.name ?? identity.name,
    };
  }, [actorOverride, serverAuth]);

  const provider = useMemo(
    () => createServerWorkspaceAdapter(() => resolvedActor),
    [resolvedActor]
  );

  return <WorkspaceContext.Provider value={provider}>{children}</WorkspaceContext.Provider>;
}
