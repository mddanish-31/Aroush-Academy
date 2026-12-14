import React from "react";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  interactive?: boolean;
  className?: string;
  padding?: "none" | "sm" | "md" | "lg";
}

export function Card({
  children,
  interactive = false,
  className = "",
  padding = "md",
  style,
  ...props
}: CardProps) {
  const paddingMap = {
    none: "0",
    sm: "var(--space-4)",
    md: "var(--space-6)",
    lg: "var(--space-8)",
  };

  const cardStyle: React.CSSProperties = {
    padding: paddingMap[padding],
    ...(interactive
      ? {
          cursor: "pointer",
        }
      : {}),
    ...style,
  };

  return (
    <div
      style={cardStyle}
      className={`surface-card ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
