"use client";

import React, { useState } from "react";
import { usePrefersReducedMotion } from "@/lib/motion/usePrefersReducedMotion";

interface WorkspaceSectionTransitionProps {
  transitionKey: string;
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}

export function WorkspaceSectionTransition({
  transitionKey,
  children,
  className,
  style,
}: WorkspaceSectionTransitionProps) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const [prevKey, setPrevKey] = useState(transitionKey);
  const [phase, setPhase] = useState<0 | 1 | 2>(0);

  if (prevKey !== transitionKey) {
    setPrevKey(transitionKey);
    setPhase((current) => (current === 1 ? 2 : 1));
  }

  const animClass =
    prefersReducedMotion || phase === 0
      ? ""
      : phase === 1
        ? "workspace-section-enter-a"
        : "workspace-section-enter-b";

  const combinedClassName = [animClass, className].filter(Boolean).join(" ") || undefined;

  return (
    <div
      className={combinedClassName}
      data-workspace-transition={transitionKey}
      style={style}
    >
      {children}
    </div>
  );
}
