export function isServerAuthMode(): boolean {
  return process.env.NEXT_PUBLIC_AUTH_MODE === "server" || process.env.NODE_ENV === "production";
}

export function isCmsDatabaseEnabled(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim() !== "" && isServerAuthMode());
}
