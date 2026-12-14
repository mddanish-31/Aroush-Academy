import React from "react";
import Link from "next/link";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "accent"
  | "outline"
  | "soft"
  | "ghost";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: "sm" | "md" | "lg";
  href?: string;
  className?: string;
  children: React.ReactNode;
}

export function Button({
  variant = "primary",
  size = "md",
  href,
  className = "",
  children,
  disabled,
  style,
  ...props
}: ButtonProps) {
  const baseStyles: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "6px",
    fontWeight:
      variant === "primary" || variant === "accent" || variant === "soft"
        ? 600
        : 500,
    borderRadius: "var(--radius-md)",
    transition:
      "background-color var(--transition-fast), border-color var(--transition-fast), color var(--transition-fast), transform var(--transition-fast), opacity var(--transition-fast)",
    cursor: disabled ? "not-allowed" : "pointer",
    opacity: disabled ? 0.58 : 1,
    textDecoration: "none",
    letterSpacing: "-0.01em",
  };

  const sizeStyles: Record<"sm" | "md" | "lg", React.CSSProperties> = {
    sm: {
      padding: "6px 14px",
      fontSize: "var(--text-xs)",
      minHeight: "32px",
      lineHeight: 1.25,
    },
    md: {
      padding: "9px 18px",
      fontSize: "var(--text-sm)",
      minHeight: "40px",
      lineHeight: 1.25,
    },
    lg: {
      padding: "12px 26px",
      fontSize: "var(--text-base)",
      minHeight: "48px",
      lineHeight: 1.25,
    },
  };

  const hasShadow = variant === "primary" || variant === "accent" || variant === "secondary";

  const combinedStyles: React.CSSProperties = {
    ...baseStyles,
    ...sizeStyles[size],
    ...(hasShadow ? { boxShadow: "var(--shadow-sm)" } : {}),
    ...style,
  };

  if (href && !disabled) {
    return (
      <Link
        href={href}
        style={combinedStyles}
        className={`btn-${variant} ${className}`.trim()}
      >
        {children}
      </Link>
    );
  }

  return (
    <button
      style={combinedStyles}
      disabled={disabled}
      className={`btn-${variant} ${className}`.trim()}
      {...props}
    >
      {children}
    </button>
  );
}
