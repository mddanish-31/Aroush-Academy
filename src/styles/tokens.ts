export const brand = {
  limestone: "#D8CCB8",
  limestoneLight: "#F6F2EA",
  limestoneMuted: "#EDE6D8",
  limestoneSoft: "rgba(216, 204, 184, 0.36)",
  limestoneSubtle: "rgba(216, 204, 184, 0.54)",
  limestoneStrong: "#C5B69D",
  brick: "#A0523D",
  brickHover: "#87422F",
  brickActive: "#703525",
  brickDark: "#823F2D",
  brickSoft: "rgba(160, 82, 61, 0.11)",
  brickSubtle: "rgba(160, 82, 61, 0.18)",
  sage: "#8E9382",
  sageLight: "#E7EAE1",
  sageMuted: "#DFE3D7",
  sageHover: "#4B5042",
  sageDark: "#595E4F",
  sageDeep: "#3E4337",
  sageSoft: "rgba(142, 147, 130, 0.18)",
  sageSubtle: "rgba(142, 147, 130, 0.28)",
  sageBorder: "#6E7463",
  ink: "#2C241E",
  inkMuted: "#594D43",
  stone: "#9C9283",
  surface: "#FDFBF7",
  white: "#FFFFFF",
} as const;

export const colors = {
  brand,
  background: brand.limestoneLight,
  surface: brand.surface,
  surfaceMuted: brand.limestoneMuted,
  surfaceSoft: brand.limestoneSoft,
  surfaceSelected: brand.limestone,
  primary: brand.ink,
  primaryHover: "#1E1814",
  primaryLight: "#4A3E35",
  secondary: brand.sageDark,
  secondaryHover: brand.sageHover,
  text: brand.ink,
  textSecondary: brand.inkMuted,
  neutral: brand.stone,
  neutralDark: brand.inkMuted,
  neutralLight: brand.limestone,
  accent: brand.brick,
  accentHover: brand.brickHover,
  accentSubtle: brand.limestoneSubtle,
  border: brand.limestone,
  borderStrong: brand.sageBorder,
  borderSubtle: "rgba(140, 128, 110, 0.24)",
  focusRing: "rgba(160, 82, 61, 0.36)",
  overlay: "rgba(44, 36, 30, 0.54)",
  sidebarBg: brand.sageDeep,
  sidebarSurface: "rgba(255, 255, 255, 0.08)",
  sidebarBorder: "rgba(216, 204, 184, 0.24)",
  sidebarText: brand.white,
  sidebarTextMuted: brand.limestone,
  sidebarActiveBg: brand.limestone,
  sidebarActiveText: brand.ink,
  success: "#2E664A",
  successBg: "rgba(46, 102, 74, 0.10)",
  successBorder: "rgba(46, 102, 74, 0.30)",
  warning: "#8C5319",
  warningBg: "rgba(176, 110, 38, 0.12)",
  warningBorder: "rgba(176, 110, 38, 0.34)",
  danger: "#9E2F26",
  dangerBg: "rgba(158, 47, 38, 0.09)",
  dangerBorder: "rgba(158, 47, 38, 0.30)",
} as const;

export const typography = {
  fontSans:
    'var(--font-manrope), -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  fontDisplay: 'var(--font-fraunces), Georgia, serif',
  fontMono:
    'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  sizes: {
    xs: "0.75rem",
    sm: "0.875rem",
    base: "1rem",
    lg: "1.125rem",
    xl: "1.25rem",
    "2xl": "1.5rem",
    "3xl": "1.875rem",
    "4xl": "2.25rem",
    "5xl": "3rem",
    "6xl": "3.75rem",
  },
  weights: {
    regular: "400",
    medium: "500",
    semibold: "600",
    bold: "700",
  },
  lineHeights: {
    tight: "1.1",
    snug: "1.25",
    normal: "1.5",
    relaxed: "1.65",
  },
} as const;

export const spacing = {
  1: "0.25rem",
  2: "0.5rem",
  3: "0.75rem",
  4: "1rem",
  5: "1.25rem",
  6: "1.5rem",
  8: "2rem",
  10: "2.5rem",
  12: "3rem",
  16: "4rem",
  20: "5rem",
  24: "6rem",
} as const;

export const radii = {
  sm: "6px",
  md: "10px",
  lg: "14px",
  xl: "20px",
  full: "9999px",
} as const;

export const shadows = {
  sm: "0 1px 2px rgba(44, 36, 30, 0.05)",
  md: "0 4px 12px rgba(44, 36, 30, 0.07), 0 1px 2px rgba(44, 36, 30, 0.04)",
  lg: "0 12px 28px rgba(44, 36, 30, 0.11), 0 2px 6px rgba(44, 36, 30, 0.05)",
  glow: "0 0 0 3px rgba(160, 82, 61, 0.24)",
} as const;

export const layout = {
  containerMax: "1200px",
  containerNarrow: "840px",
} as const;

export const tokens = {
  brand,
  colors,
  typography,
  spacing,
  radii,
  shadows,
  layout,
} as const;

export type Tokens = typeof tokens;
