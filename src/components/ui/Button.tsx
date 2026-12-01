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
    border: "1px solid transparent",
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

  const variantStyles: Record<ButtonVariant, React.CSSProperties> = {
    primary: {
      backgroundColor: "var(--brand-brick)",
      color: "var(--brand-white)",
      borderColor: "var(--brand-brick)",
      boxShadow: "var(--shadow-sm)",
    },
    accent: {
      backgroundColor: "var(--brand-sage-dark)",
      color: "var(--brand-white)",
      borderColor: "var(--brand-sage-dark)",
      boxShadow: "var(--shadow-sm)",
    },
    secondary: {
      backgroundColor: "var(--color-surface)",
      color: "var(--brand-ink)",
      borderColor: "var(--brand-sage-border)",
      boxShadow: "var(--shadow-sm)",
    },
    outline: {
      backgroundColor: "transparent",
      color: "var(--brand-brick-dark)",
      borderColor: "var(--brand-brick)",
    },
    soft: {
      backgroundColor: "var(--brand-limestone-muted)",
      color: "var(--brand-ink)",
      borderColor: "var(--brand-limestone-strong)",
    },
    ghost: {
      backgroundColor: "transparent",
      color: "var(--brand-ink)",
      borderColor: "transparent",
    },
  };

  const combinedStyles: React.CSSProperties = {
    ...baseStyles,
    ...sizeStyles[size],
    ...variantStyles[variant],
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
