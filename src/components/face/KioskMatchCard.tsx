import { format } from "date-fns";
import type { KioskPunchResult } from "@/api/face";
import { cn } from "@/lib/utils";

export function KioskMatchCard({
  result,
  unknown,
  cooldownSecondsLeft = 0,
  cooldownTotalSeconds = 15,
}: {
  result?: KioskPunchResult | null;
  unknown?: boolean;
  cooldownSecondsLeft?: number;
  cooldownTotalSeconds?: number;
}) {
  if (unknown) {
    return (
      <div className="pointer-events-none animate-in slide-in-from-bottom-8 fade-in rounded-2xl border border-red-500/40 bg-red-950/80 px-8 py-6 text-center text-red-100 shadow-2xl backdrop-blur">
        <p className="text-xl font-semibold">Unknown face</p>
        <p className="text-sm text-red-200/80">Please contact HR if you have not yet enrolled.</p>
      </div>
    );
  }
  if (!result) return null;
  const greeting = result.punch_type === "IN" ? "Welcome" : "Goodbye";
  const colorClass = result.punch_type === "IN"
    ? "border-emerald-400/40 bg-emerald-950/85 text-emerald-50"
    : "border-amber-400/40 bg-amber-950/85 text-amber-50";
  const showCooldown = cooldownSecondsLeft > 0;
  const pct = Math.max(
    0,
    Math.min(100, ((cooldownTotalSeconds - cooldownSecondsLeft) / cooldownTotalSeconds) * 100),
  );
  return (
    <div className={cn(
      "pointer-events-none flex min-w-[280px] flex-col gap-3 rounded-2xl border px-6 py-5 shadow-2xl backdrop-blur animate-in slide-in-from-bottom-8 fade-in",
      colorClass,
    )}>
      <div className="flex items-center gap-5">
        <div className="h-20 w-20 overflow-hidden rounded-full border-2 border-white/30 bg-black/40">
          {result.employee.avatar_url ? (
            <img src={result.employee.avatar_url} alt="" className="h-full w-full object-cover" />
          ) : null}
        </div>
        <div className="text-left">
          <p className="text-xs uppercase tracking-widest opacity-80">{greeting}</p>
          <p className="text-2xl font-semibold leading-tight">{result.employee.full_name}</p>
          <p className="text-sm opacity-80">
            {result.employee.employee_code}
            {result.employee.department ? ` · ${result.employee.department}` : ""}
          </p>
          <p className="mt-1 text-sm font-medium">
            Marked {result.punch_type} at {format(new Date(result.punched_at), "h:mm a")}
          </p>
        </div>
      </div>
      {showCooldown && (
        <div className="space-y-1.5">
          <p className="text-xs opacity-90">
            Attendance logged successfully. Next scan available in {cooldownSecondsLeft}s…
          </p>
          <div className="h-1 w-full overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-white/80 transition-all duration-300 ease-linear"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
