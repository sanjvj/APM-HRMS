// Subtle role and department badge color classes.
// Reference: HR color-coding chart, softened to pastel tones.

/** Shared badge geometry so every badge on the employee pages matches. */
export const BADGE_BASE =
  "border-transparent text-xs font-medium rounded-md px-2 py-0.5 leading-5 whitespace-nowrap";

/** Neutral badge for non-categorical meta (status, type, login, off pref). */
export const neutralBadgeClass = `${BADGE_BASE} bg-muted text-muted-foreground hover:bg-muted`;

export function roleBadgeClass(role?: string | null): string {
  const base = BADGE_BASE;
  switch ((role ?? "").toUpperCase()) {
    case "MD":
      return `${base} bg-violet-100 text-violet-800 hover:bg-violet-100 dark:bg-violet-950/40 dark:text-violet-200`;
    case "HR":
      return `${base} bg-blue-100 text-blue-800 hover:bg-blue-100 dark:bg-blue-950/40 dark:text-blue-200`;
    case "LEADER":
      return `${base} bg-green-100 text-green-800 hover:bg-green-100 dark:bg-green-950/40 dark:text-green-200`;
    case "MANAGER":
      return `${base} bg-amber-100 text-amber-900 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-200`;
    case "SUPERVISOR":
      return `${base} bg-red-100 text-red-800 hover:bg-red-100 dark:bg-red-950/40 dark:text-red-200`;
    case "IC":
      return `${base} bg-slate-200 text-slate-800 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200`;
    default:
      return `${base} bg-muted text-muted-foreground hover:bg-muted`;
  }
}

export function departmentBadgeClass(name?: string | null): string {
  const base = BADGE_BASE;
  const key = (name ?? "").trim().toLowerCase();
  if (key.includes("sales")) return `${base} bg-blue-100 text-blue-800 dark:bg-blue-950/40 dark:text-blue-200`;
  if (key.includes("finance")) return `${base} bg-green-100 text-green-800 dark:bg-green-950/40 dark:text-green-200`;
  if (key.includes("operation")) return `${base} bg-red-100 text-red-800 dark:bg-red-950/40 dark:text-red-200`;
  if (key.includes("marketing")) return `${base} bg-amber-100 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200`;
  if (key.includes("management")) return `${base} bg-violet-100 text-violet-800 dark:bg-violet-950/40 dark:text-violet-200`;
  if (key.includes("hr") || key.includes("human")) return `${base} bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-200`;
  return `${base} bg-muted text-muted-foreground`;
}

// Subtle hex colors for charts (matches badge palette).
export function roleChartColor(role?: string | null): string {
  switch ((role ?? "").toUpperCase()) {
    case "MD": return "#c4b5fd";        // violet-300
    case "HR": return "#93c5fd";        // blue-300
    case "LEADER": return "#86efac";    // green-300
    case "MANAGER": return "#fcd34d";   // amber-300
    case "SUPERVISOR": return "#fca5a5";// red-300
    case "IC": return "#cbd5e1";        // slate-300
    default: return "#e2e8f0";          // slate-200
  }
}

export function departmentChartColor(name?: string | null): string {
  const key = (name ?? "").trim().toLowerCase();
  if (key.includes("sales")) return "#93c5fd";
  if (key.includes("finance")) return "#86efac";
  if (key.includes("operation")) return "#fca5a5";
  if (key.includes("marketing")) return "#fcd34d";
  if (key.includes("management")) return "#c4b5fd";
  if (key.includes("hr") || key.includes("human")) return "#cbd5e1";
  return "#e2e8f0";
}
