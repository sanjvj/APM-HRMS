import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import {
  Award,
  Sparkles,
  Target,
  Heart,
  Lock,
  Star,
  Flame,
  Shield,
  Zap,
  Crown,
  Flag,
  Gem,
  Clock3,
  Rocket,
  CheckCircle2,
  Info,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { paiseToRupees } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AppraisalCard, BadgeCatalogEntry } from "@/features/performance/useAppraisalGallery";
import {
  tierLabel,
  tierNext,
  tierTitle,
  nextTierOf,
  cardTierLabel,
  cardTierTitle,
} from "@/features/performance/useAppraisalGallery";

function Radial({
  pct,
  size = 96,
  stroke = 10,
  tone = "gold",
}: {
  pct: number;
  size?: number;
  stroke?: number;
  tone?: "gold" | "crimson" | "green";
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const off = c - (Math.max(0, Math.min(100, pct)) / 100) * c;
  const strokeClass =
    tone === "green"
      ? "stroke-[hsl(var(--pos))]"
      : tone === "crimson"
        ? "stroke-primary"
        : "stroke-accent";
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0">
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        strokeWidth={stroke}
        className="fill-none stroke-[hsl(var(--void-2))]"
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={off}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        className={cn("fill-none transition-all duration-500", strokeClass)}
      />
    </svg>
  );
}

function TierEmblem({ pct, tier }: { pct: number; tier: AppraisalCard["tier"] }) {
  const size = 148;
  const stroke = 10;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const off = c - (Math.max(0, Math.min(100, pct)) / 100) * c;
  const Icon =
    tier === "PLATINUM" ? Crown : tier === "GOLD" ? Award : tier === "SILVER" ? Star : tier === "BRONZE" ? Shield : Flag;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} className="fill-none stroke-[hsl(var(--void-2))]" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={off}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          className="fill-none stroke-accent transition-all duration-500"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r - 14}
          strokeWidth={1}
          strokeDasharray="1 4"
          className="fill-none stroke-accent/50"
        />
      </svg>
      <div className="absolute inset-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-brand">
        <Icon className="h-9 w-9 text-accent" />
      </div>
      <div className="absolute left-1/2 -bottom-1 h-3 w-3 -translate-x-1/2 rotate-45 bg-accent" />
    </div>
  );
}

const BADGE_ICONS: Record<string, LucideIcon> = {
  FIRST_STEPS: Flag,
  CRAFT_MASTER: Gem,
  CLARITY_CHAMP: CheckCircle2,
  CULTURE_STAR: Heart,
  TRIPLE_CROWN: Crown,
  TOP_OF_CLASS: Award,
  PUNCTUAL: Clock3,
  RISING_STAR: Rocket,
  SPOTLESS: Shield,
  MAESTRO: Sparkles,
  DIAMOND_ELITE: Zap,
  GOLD_STAR: Star,
};

function StatCol({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col">
      <span className="font-serif text-2xl font-semibold text-foreground">{value}</span>
      <span className="mt-0.5 text-[10px] uppercase tracking-[0.14em] text-muted-foreground">{label}</span>
    </div>
  );
}

function PillarCard({
  title,
  weight,
  tone,
  subtitle,
  headlinePct,
  metrics,
  masteryThreshold = 85,
}: {
  title: string;
  weight: number;
  tone: "crimson" | "gold" | "green";
  subtitle: string;
  headlinePct: number;
  metrics: { label: string; score: number }[];
  masteryThreshold?: number;
}) {
  const barClass =
    tone === "green" ? "bg-[hsl(var(--pos))]" : tone === "crimson" ? "bg-primary" : "bg-accent";
  const pts = Math.round(headlinePct * weight) / 100;
  const mastered = headlinePct >= masteryThreshold;
  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-xs">
      <div className="flex items-start justify-between gap-3">
        <h4 className="font-serif text-xl font-semibold text-foreground">{title}</h4>
        <span className="rounded-full border border-border bg-[hsl(var(--void-2))] px-2.5 py-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">
          weight {weight}%
        </span>
      </div>
      <div className="mt-4 flex items-center gap-4">
        <Radial pct={headlinePct} tone={tone} />
        <div>
          <p
            className={cn(
              "font-serif text-3xl font-semibold",
              tone === "green" ? "text-[hsl(var(--pos))]" : tone === "crimson" ? "text-primary" : "text-accent-foreground",
            )}
          >
            +{pts.toFixed(1)} pts
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
        </div>
      </div>
      <ul className="mt-5 space-y-3">
        {metrics.map((m) => (
          <li key={m.label}>
            <div className="flex items-baseline justify-between">
              <span className="text-sm text-foreground">{m.label}</span>
              <span className="font-serif text-2xl font-semibold text-foreground">{m.score}</span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[hsl(var(--void-2))]">
              <div className={cn("h-full rounded-full transition-all", barClass)} style={{ width: `${m.score}%` }} />
            </div>
          </li>
        ))}
      </ul>
      <div
        className={cn(
          "mt-5 flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs",
          mastered
            ? "border-accent/40 bg-accent/10 text-accent-foreground"
            : "border-border bg-[hsl(var(--void-2))] text-muted-foreground",
        )}
      >
        {mastered ? (
          <>
            <CheckCircle2 className="h-3.5 w-3.5 text-accent" />
            <span className="font-semibold">Pillar mastered</span>
          </>
        ) : (
          <>
            <Lock className="h-3.5 w-3.5" />
            <span>Reach {masteryThreshold}% to master</span>
          </>
        )}
      </div>
    </div>
  );
}

export function AppraisalDetailDrawer({
  card,
  open,
  onOpenChange,
  catalog,
}: {
  card: AppraisalCard | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  catalog: BadgeCatalogEntry[];
}) {
  if (!card) return null;
  const nextThreshold = tierNext(card.tier);
  const toNext = Math.max(0, nextThreshold - card.overallPct);
  const nextTier = nextTierOf(card.tier);

  const kraMetrics = [
    { label: "Goal vs actual", score: Math.round(card.kraPct) },
    { label: "Output / covers", score: Math.round(card.kraPct) },
    { label: "Quality / feedback", score: Math.round(card.kraPct) },
    { label: "Consistency", score: Math.round(card.kraPct) },
  ];
  const skillsMetrics = [
    { label: "Product knowledge", score: Math.round(card.skillsPct) },
    { label: "Process & SOP", score: Math.round(card.skillsPct) },
    { label: "Communication", score: Math.round(card.skillsPct) },
    { label: "Initiative", score: Math.round(card.skillsPct) },
  ];
  const attitudeMetrics = [
    { label: "Punctuality", score: Math.round(card.attitudePct) },
    { label: "Team spirit", score: Math.round(card.attitudePct) },
    { label: "Reliability", score: Math.round(card.attitudePct) },
    { label: "Culture fit", score: Math.round(card.attitudePct) },
  ];

  const budgetPctOfCap =
    card.hikeBudgetPaise > 0
      ? Math.min(100, Math.round((card.annualIncrementPaise / card.hikeBudgetPaise) * 100))
      : 0;
  const earnedSet = new Set(card.earnedBadgeCodes);
  const badgesList = catalog.length
    ? catalog
    : Object.keys(BADGE_ICONS).map((code, i) => ({
        code,
        name: code.replace(/_/g, " "),
        unlockRule: "Awaiting configuration",
        description: "",
        sortOrder: i,
      }));

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full overflow-y-auto bg-background p-0 sm:max-w-xl lg:max-w-2xl"
      >
        {/* Crimson header */}
        <div className="sticky top-0 z-10 bg-primary px-5 py-4 text-primary-foreground shadow-brand">
          <SheetHeader className="text-left">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[hsl(var(--oxblood-deep))] font-serif text-sm font-semibold">
                {card.initials}
              </div>
              <div className="min-w-0 flex-1">
                <SheetTitle className="font-serif text-xl leading-tight text-primary-foreground">
                  {card.name}
                </SheetTitle>
                <SheetDescription className="mt-0.5 text-[13px] text-primary-foreground/80">
                  {card.designation} · {card.code}
                </SheetDescription>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {card.intendedRole && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-foreground/10 px-2.5 py-0.5 text-[11px] font-medium">
                      <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                      {card.intendedRole.toLowerCase()}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[hsl(var(--oxblood-deep))] px-2.5 py-0.5 text-[11px] font-medium">
                    <span className="h-1.5 w-1.5 rounded-full bg-primary-foreground/70" />
                    {card.employmentType}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-foreground/10 px-2.5 py-0.5 text-[11px] font-medium">
                    <span className="h-1.5 w-1.5 rounded-full bg-[hsl(var(--pos))]" />
                    +{card.points} pts
                  </span>
                  {card.isExempt && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-foreground/10 px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-wide">
                      Exempt · {card.exemptReason}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </SheetHeader>
        </div>

        <div className="space-y-5 px-5 py-6">
          {/* Tier hero */}
          <div className="rounded-2xl border border-accent/30 bg-[hsl(var(--card-2))] p-5 shadow-xs">
            <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
              <TierEmblem pct={card.overallPct} tier={card.tier} />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">
                  {cardTierLabel(card)} tier
                </p>
                <h3 className="mt-1 font-serif text-3xl font-semibold text-foreground">
                  {cardTierTitle(card)}
                </h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {card.name} · {card.designation}
                </p>
                <div className="mt-4 grid grid-cols-3 gap-3">
                  <StatCol label="Score" value={card.points} />
                  <StatCol label="Gold stars" value={earnedSet.has("GOLD_STAR") ? 1 : 0} />
                  <StatCol label="Badges" value={`${card.badgesEarned}/${card.badgesTotal}`} />
                </div>
                <div className="mt-4">
                  <div className="mb-1 flex items-center justify-between text-[11px]">
                    <span className="text-muted-foreground">
                      {toNext > 0 ? (
                        <>
                          {toNext.toFixed(1)}% to{" "}
                          <span className="font-semibold text-primary">{tierTitle(nextTier)}</span>
                        </>
                      ) : (
                        <span className="font-semibold text-accent">Top tier</span>
                      )}
                    </span>
                    <span className="font-semibold text-foreground">{card.overallPct}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[hsl(var(--void-2))]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-accent to-[hsl(var(--gold-deep))]"
                      style={{ width: `${card.overallPct}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Increment Unlocked */}
          <div
            className={cn(
              "rounded-2xl border border-border bg-[hsl(var(--card-2))] p-5 shadow-xs",
              card.isExempt && "opacity-70",
            )}
          >
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">
              <Lock className="h-3.5 w-3.5" />
              Increment unlocked
            </div>
            <p className="mt-2 font-serif text-5xl font-semibold text-primary">
              {card.isExempt || card.annualIncrementPaise === 0
                ? "—"
                : paiseToRupees(card.monthlyIncrementPaise)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">added to salary every month</p>
            <div className="my-4 h-px bg-border" />
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Annual increment</span>
              <span className="font-serif text-lg font-semibold text-foreground">
                {card.isExempt || card.annualIncrementPaise === 0
                  ? "—"
                  : paiseToRupees(card.annualIncrementPaise)}
              </span>
            </div>
            <div className="mt-4 inline-flex items-center rounded-full border border-accent/30 bg-accent/10 px-3 py-1.5 text-xs text-foreground">
              {card.isExempt
                ? (card.exemptReason ?? "Exempt from increment")
                : card.hikeBudgetPaise > 0
                  ? `${budgetPctOfCap}% of your ${paiseToRupees(card.hikeBudgetPaise)} hike budget (${card.hikeBudgetPct}%)`
                  : "Hike budget not yet configured"}
            </div>
          </div>

          {/* Three pillars */}
          <div>
            <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">
              The three pillars
            </h3>
            <div className="grid gap-4">
              <PillarCard
                title="Results · KRA"
                weight={50}
                tone="crimson"
                headlinePct={card.kraPct}
                subtitle="Goal vs actual, output, quality & consistency"
                metrics={kraMetrics}
              />
              <PillarCard
                title="Skills & Knowledge"
                weight={30}
                tone="gold"
                headlinePct={card.skillsPct}
                subtitle="Product knowledge, SOP, comms & initiative"
                metrics={skillsMetrics}
              />
              <PillarCard
                title="Attitude & Culture"
                weight={20}
                tone="green"
                headlinePct={card.attitudePct}
                subtitle="Punctuality, spirit, reliability & fit"
                metrics={attitudeMetrics}
              />
            </div>
          </div>

          {/* Badges */}
          <div>
            <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">
              Badges
            </h3>
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
              {badgesList.map((b) => {
                const earned = earnedSet.has(b.code);
                const Icon = BADGE_ICONS[b.code] ?? Sparkles;
                return (
                  <div
                    key={b.code}
                    className={cn(
                      "relative flex flex-col items-center gap-2 rounded-2xl border p-4 text-center transition-all",
                      earned
                        ? "border-accent/30 bg-[hsl(var(--card-2))] shadow-xs"
                        : "border-border bg-[hsl(var(--void-2))] opacity-70",
                    )}
                  >
                    {!earned && (
                      <Lock className="absolute right-2 top-2 h-3 w-3 text-muted-foreground" />
                    )}
                    <div
                      className={cn(
                        "flex h-11 w-11 items-center justify-center rounded-full",
                        earned
                          ? "bg-primary text-accent shadow-brand"
                          : "bg-[hsl(var(--void))] text-muted-foreground",
                      )}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-h-[44px]">
                      <p
                        className={cn(
                          "font-serif text-sm font-semibold leading-tight",
                          earned ? "text-foreground" : "text-muted-foreground",
                        )}
                      >
                        {b.name}
                      </p>
                      <p className="mt-0.5 text-[10px] leading-snug text-muted-foreground">
                        {earned ? "Earned" : b.unlockRule}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Footnote */}
          <div className="flex items-start gap-2 rounded-xl border border-accent/30 bg-accent/10 p-4 text-[11px] leading-relaxed text-foreground/80">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
            <p>
              Live sub-scores are derived from real attendance, discipline and service signals — final
              KRA targets pending the MD's master list.
            </p>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
