"use client";

import { createContext, useContext } from "react";
import type { WorkspaceCapabilities, WorkspaceMode } from "./capabilities";
import type { WorkspaceDataProvider } from "./types";

export const WorkspaceContext = createContext<WorkspaceDataProvider | null>(null);

export function useWorkspace(): WorkspaceDataProvider {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace must be used within a WorkspaceProvider.");
  }
  return ctx;
}

export function useWorkspaceCapabilities(): WorkspaceCapabilities {
  return useWorkspace().capabilities;
}

export function useWorkspaceMode(): WorkspaceMode {
  return useWorkspace().mode;
}
