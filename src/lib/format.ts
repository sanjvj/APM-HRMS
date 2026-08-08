/**
 * Indian-locale formatters. All money is stored in paise (integer).
 * Display in rupees with lakh / crore grouping.
 */
const RUPEE_FMT = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

export function paiseToRupees(paise: number | null | undefined): string {
  if (paise == null) return "—";
  return RUPEE_FMT.format(paise / 100);
}

export function rupeesToPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

const IST = "Asia/Kolkata";

export function formatDateIST(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  return d.toLocaleDateString("en-IN", { timeZone: IST, day: "2-digit", month: "short", year: "numeric" });
}

export function formatDateTimeIST(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  return d.toLocaleString("en-IN", {
    timeZone: IST,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatTimeIST(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  return d.toLocaleTimeString("en-IN", {
    timeZone: IST,
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

/**
 * Returns YYYY-MM-DD in IST for a timestamp. Used to bucket punches by working day.
 */
export function istDateKey(value: string | Date): string {
  const d = typeof value === "string" ? new Date(value) : value;
  // en-CA gives YYYY-MM-DD
  return d.toLocaleDateString("en-CA", { timeZone: IST });
}

/**
 * Format a duration in minutes as "Xh Ym". Returns "—" for null/undefined.
 */
export function formatHoursFromMinutes(min: number | null | undefined): string {
  if (min == null || Number.isNaN(min)) return "—";
  const safe = Math.max(0, Math.floor(min));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}
