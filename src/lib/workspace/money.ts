export const MAX_PAISE_AMOUNT = 100_000_000;

export function isValidPaise(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value > 0 &&
    value <= MAX_PAISE_AMOUNT
  );
}

export function isValidNonNegativePaise(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= MAX_PAISE_AMOUNT
  );
}

export function parsePaiseInput(value: string): number | null {
  const trimmed = value.trim();
  if (!/^(?:0|[1-9]\d{0,6})(?:\.\d{1,2})?$/.test(trimmed)) {
    return null;
  }
  const [whole, fraction = ""] = trimmed.split(".");
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return isValidPaise(amount) ? amount : null;
}

export function rupeesToPaise(rupees: number): number {
  if (!Number.isFinite(rupees)) return 0;
  return Math.round(rupees * 100);
}

export function paiseToRupees(paise: number): number {
  if (!Number.isFinite(paise)) return 0;
  return Math.round(paise) / 100;
}

export function formatPaise(paise: number): string {
  return `₹${(paise / 100).toFixed(2)}`;
}

export function kolkataToday(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function isValidCalendarDate(
  value: unknown,
  minDate?: string,
  maxDate?: string
): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const timestamp = Date.parse(`${value}T00:00:00Z`);
  if (Number.isNaN(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== value) {
    return false;
  }
  if (minDate && value < minDate) return false;
  if (maxDate && value > maxDate) return false;
  return true;
}

export function istLocalToIso(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (/[zZ]|[+-]\d{2}:\d{2}$/.test(trimmed)) {
    const direct = new Date(trimmed);
    return Number.isNaN(direct.getTime()) ? "" : direct.toISOString();
  }
  const normalized = trimmed.length === 16 ? `${trimmed}:00+05:30` : `${trimmed}+05:30`;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? "" : parsed.toISOString();
}

export function pluralizeCount(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function formatTitleStatus(value?: string | null): string {
  const normalized = typeof value === "string" ? value.trim() : "";
  if (!normalized) return "Unknown";
  if (normalized.toLowerCase() === "upi") return "UPI";
  return normalized
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}
