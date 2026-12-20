"use client";

import React, { useMemo } from "react";
import { useAuth } from "@/lib/auth/AuthContext";
import { WorkspaceContext } from "./context";
import { createDemoWorkspaceAdapter } from "./demoAdapter";
import type { WorkspaceActorContext } from "./types";

export function DemoWorkspaceProvider({
  children,
  actorOverride,
}: {
  children: React.ReactNode;
  actorOverride?: WorkspaceActorContext | null;
}) {
  const { user } = useAuth();

  const resolvedActor = useMemo<WorkspaceActorContext | null>(() => {
    if (actorOverride) return actorOverride;
    if (!user) return null;
    return {
      userId: user.id,
      role: user.role,
      profileId: user.linkedStudentId ?? user.linkedTeacherId ?? user.profileId ?? null,
      allowedStudentIds:
        user.linkedStudentIds ?? (user.linkedStudentId ? [user.linkedStudentId] : undefined),
      name: user.name,
    };
  }, [actorOverride, user]);

  const provider = useMemo(
    () => createDemoWorkspaceAdapter(() => resolvedActor),
    [resolvedActor]
  );

  return <WorkspaceContext.Provider value={provider}>{children}</WorkspaceContext.Provider>;
}
