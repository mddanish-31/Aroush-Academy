export function resolveConfiguredStorageOrigin(
  env: Record<string, string | undefined> = process.env
): string | null {
  const provider = env.PRIVATE_STORAGE_PROVIDER?.trim().toLowerCase() ?? "";
  if (provider === "local") return null;

  const rawEndpoint =
    env.PRIVATE_STORAGE_ENDPOINT?.trim() ||
    env.S3_ENDPOINT?.trim() ||
    env.R2_ENDPOINT?.trim() ||
    "";
  if (!rawEndpoint || /[*;\s\r\n]/.test(rawEndpoint)) return null;

  let parsed: URL;
  try {
    parsed = new URL(rawEndpoint);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  if (!parsed.hostname || parsed.username || parsed.password) return null;
  if (!parsed.origin || parsed.origin === "null" || parsed.origin.includes("*")) return null;
  return parsed.origin;
}

export function buildProductionCspHeader(
  env: Record<string, string | undefined> = process.env
): string {
  const storageOrigin = resolveConfiguredStorageOrigin(env);
  const connectSrc = storageOrigin ? `'self' ${storageOrigin}` : "'self'";
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' https://images.unsplash.com https: data: blob:",
    "font-src 'self'",
    "frame-src 'self' blob:",
    `connect-src ${connectSrc}`,
    "upgrade-insecure-requests",
  ].join("; ");
}
