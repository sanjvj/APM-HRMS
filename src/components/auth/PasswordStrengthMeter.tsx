import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import type { PasswordCheck } from "@/features/auth/usePasswordStrength";
import { cn } from "@/lib/utils";

interface Props {
  check: PasswordCheck;
}

const BAR_COLORS = [
  "bg-destructive",
  "bg-destructive",
  "bg-amber-500",
  "bg-amber-500",
  "bg-emerald-600",
];

export function PasswordStrengthMeter({ check }: Props) {
  if (check.status === "idle") {
    return (
      <p className="text-xs text-muted-foreground">
        Min 6 characters. Avoid common passwords — they're checked against known data breaches.
      </p>
    );
  }

  if (check.status === "too-short") {
    return (
      <p className="flex items-center gap-1.5 text-xs text-destructive">
        <AlertTriangle className="h-3 w-3" />
        Password must be at least {check.minLength} characters.
      </p>
    );
  }

  const score = check.score;
  const filled = Math.max(1, score);

  return (
    <div className="space-y-1.5">
      <div className="flex gap-1">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className={cn(
              "h-1 flex-1 rounded-full transition-colors",
              i < filled ? BAR_COLORS[score] ?? "bg-muted" : "bg-muted",
            )}
          />
        ))}
      </div>

      {check.status === "checking" && (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Loader2 className="h-3 w-3 animate-spin" />
          Checking against known breaches… ({check.label})
        </p>
      )}

      {check.status === "ok" && (
        <p className="flex items-center gap-1.5 text-xs text-emerald-700">
          <CheckCircle2 className="h-3 w-3" />
          {check.label} — not found in known breaches.
        </p>
      )}

      {check.status === "pwned" && (
        <p className="flex items-start gap-1.5 text-xs text-destructive">
          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
          <span>
            This password has appeared in {check.count.toLocaleString()} known data breaches. Please
            choose a different one.
          </span>
        </p>
      )}

      {check.status === "error" && (
        <p className="text-xs text-muted-foreground">
          Couldn't verify against breach database. Strength: {check.label}.
        </p>
      )}
    </div>
  );
}
