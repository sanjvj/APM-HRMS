import * as React from "react";
import { cn } from "@/lib/utils";

/** Uppercase, gold, tracked eyebrow label. */
export function Eyebrow({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "text-[10px] font-semibold tracking-[0.18em] uppercase text-gold",
        className,
      )}
      {...props}
    />
  );
}

/** Editorial card with card-2 → card gradient, gold-line border, brand shadow. */
export const EditorialCard = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn(
      "bg-gradient-card border border-line rounded-lg shadow-editorial overflow-hidden",
      className,
    )}
    {...props}
  />
));
EditorialCard.displayName = "EditorialCard";

export function EditorialCardHeader({
  title,
  sub,
  right,
  className,
}: {
  title: React.ReactNode;
  sub?: React.ReactNode;
  right?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center justify-between gap-3 px-5 py-4 border-b border-line", className)}>
      <div className="min-w-0">
        <h3 className="font-serif text-[15.5px] font-semibold leading-tight truncate">{title}</h3>
        {sub && <div className="text-[11.5px] text-muted-foreground mt-0.5">{sub}</div>}
      </div>
      {right}
    </div>
  );
}

/** Gold left-accent editorial stat card. */
export function StatCard({
  label,
  value,
  delta,
  accent = "gold",
  icon,
  className,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  delta?: React.ReactNode;
  accent?: "gold" | "oxblood" | "pos" | "neg" | "info" | "warn";
  icon?: React.ReactNode;
  className?: string;
}) {
  const accentMap: Record<string, string> = {
    gold: "hsl(var(--gold))",
    oxblood: "hsl(var(--oxblood))",
    pos: "hsl(var(--pos))",
    neg: "hsl(var(--neg))",
    info: "hsl(var(--info))",
    warn: "hsl(var(--warn))",
  };
  return (
    <div
      className={cn(
        "bg-gradient-card border border-line rounded-md p-4 shadow-editorial",
        "border-l-[3px]",
        className,
      )}
      style={{ borderLeftColor: accentMap[accent] }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          {label}
        </div>
        {icon && <span className="text-muted-foreground">{icon}</span>}
      </div>
      <div className="font-serif text-[26px] font-semibold leading-[1.05] mt-1.5 text-ink">{value}</div>
      {delta && <div className="text-[10.5px] text-ink-3 mt-1">{delta}</div>}
    </div>
  );
}

/** Colored pill chip with leading dot. */
export function Chip({
  variant = "muted",
  children,
  className,
}: {
  variant?: "pos" | "neg" | "info" | "warn" | "gold" | "muted";
  children: React.ReactNode;
  className?: string;
}) {
  const map: Record<string, string> = {
    pos: "bg-pos-bg text-pos",
    neg: "bg-neg-bg text-neg",
    info: "bg-info-bg text-info",
    warn: "bg-warn-bg text-warn",
    gold: "bg-[hsl(var(--marigold-soft))] text-gold",
    muted: "bg-[hsl(var(--faint)/0.18)] text-muted-foreground",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold",
        map[variant],
        className,
      )}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}

/** Tier gamification pill (Diamond → Grey). */
export function TierPill({ tier, className }: { tier: "diamond" | "gold" | "silver" | "bronze" | "grey"; className?: string }) {
  const map: Record<string, { bg: string; text: string; label: string }> = {
    diamond: { bg: "hsl(var(--tier-diamond) / 0.18)", text: "hsl(var(--tier-diamond))", label: "Diamond" },
    gold: { bg: "hsl(var(--tier-gold) / 0.18)", text: "hsl(var(--tier-gold))", label: "Gold" },
    silver: { bg: "hsl(var(--tier-silver) / 0.18)", text: "hsl(var(--tier-silver))", label: "Silver" },
    bronze: { bg: "hsl(var(--tier-bronze) / 0.18)", text: "hsl(var(--tier-bronze))", label: "Bronze" },
    grey: { bg: "hsl(var(--tier-grey) / 0.18)", text: "hsl(var(--tier-grey))", label: "Grey" },
  };
  const t = map[tier];
  return (
    <span
      className={cn("inline-flex items-center px-2.5 py-1 rounded-md text-[12px] font-bold font-mono", className)}
      style={{ background: t.bg, color: t.text }}
    >
      {t.label}
    </span>
  );
}

/** Numbered rank medal — top 3 get bright tier colors, rest are neutral. */
export function RankBadge({ rank, className }: { rank: number; className?: string }) {
  const styles: React.CSSProperties =
    rank === 1
      ? { background: "linear-gradient(160deg, hsl(var(--gold-bright)), hsl(var(--gold-deep)))", color: "hsl(18 42% 12%)" }
      : rank === 2
      ? { background: "linear-gradient(160deg, hsl(var(--tier-silver)), hsl(220 8% 40%))", color: "white" }
      : rank === 3
      ? { background: "linear-gradient(160deg, hsl(var(--tier-bronze)), hsl(26 55% 32%))", color: "white" }
      : { background: "hsl(var(--raise))", color: "hsl(var(--ink-2))" };
  return (
    <span
      className={cn(
        "inline-flex items-center justify-center w-7 h-7 rounded-md font-mono font-bold text-[12px] shadow-editorial",
        className,
      )}
      style={styles}
    >
      {rank}
    </span>
  );
}

/** Circular gauge ring (SVG) with Fraunces center value. */
export function GaugeRing({
  value,
  max = 100,
  label,
  size = 84,
  color,
}: {
  value: number;
  max?: number;
  label?: string;
  size?: number;
  color?: string;
}) {
  const stroke = 8;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(1, value / max));
  const dash = c * pct;
  const ringColor = color ?? "hsl(var(--gold))";
  return (
    <div className="inline-flex items-center gap-3.5">
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="hsl(var(--line-2))" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={ringColor}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${c}`}
          style={{ transition: "stroke-dasharray 0.6s ease" }}
        />
      </svg>
      <div className="-ml-[calc(50%+8px)] w-[calc(100%-16px)] text-center pointer-events-none" style={{ marginLeft: -(size + 14) + size / 2 - size / 4 }}>
        <div className="font-serif text-[21px] font-semibold leading-none">{Math.round(value)}</div>
        {label && (
          <div className="text-[8.5px] uppercase tracking-[0.08em] text-muted-foreground mt-1">{label}</div>
        )}
      </div>
    </div>
  );
}

/** 4-column KRA row: name | target | actual | achievement bar. */
export function KraRow({
  name,
  target,
  actual,
  achievement,
}: {
  name: React.ReactNode;
  target: React.ReactNode;
  actual: React.ReactNode;
  achievement: number; // 0..150 (%)
}) {
  const capped = Math.min(150, Math.max(0, achievement));
  const barPct = Math.min(100, (capped / 150) * 100);
  const color =
    capped >= 100 ? "hsl(var(--pos))" : capped >= 70 ? "hsl(var(--warn))" : "hsl(var(--neg))";
  return (
    <div className="grid grid-cols-[1fr_70px_70px_120px] gap-2.5 items-center py-2.5 border-b border-line last:border-b-0 text-[13px]">
      <div className="font-semibold text-ink truncate">{name}</div>
      <div className="text-right font-mono text-muted-foreground">{target}</div>
      <div className="text-right font-mono text-ink">{actual}</div>
      <div className="flex items-center gap-2">
        <div className="flex-1 h-1.5 rounded-full bg-[hsl(var(--line-2))] overflow-hidden">
          <div className="h-full rounded-full" style={{ width: `${barPct}%`, background: color, transition: "width 0.5s" }} />
        </div>
        <span className="font-mono text-[12px] font-semibold w-10 text-right" style={{ color }}>
          {Math.round(capped)}%
        </span>
      </div>
    </div>
  );
}

/** Horizontal mini progress bar. */
export function ProgressBar({ value, max = 100, tone = "gold", className }: { value: number; max?: number; tone?: "gold" | "pos" | "oxblood"; className?: string }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  const bg =
    tone === "pos"
      ? "hsl(var(--pos))"
      : tone === "oxblood"
      ? "hsl(var(--oxblood))"
      : "var(--gradient-gold)";
  return (
    <div className={cn("h-2 rounded-full bg-[hsl(var(--line-2))] overflow-hidden", className)}>
      <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: bg }} />
    </div>
  );
}
