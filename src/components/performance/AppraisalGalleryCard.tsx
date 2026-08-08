import { Card } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Progress } from "@/components/ui/progress";
import { paiseToRupees } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AppraisalCard, AppraisalTier } from "@/features/performance/useAppraisalGallery";
import { cardTierLabel } from "@/features/performance/useAppraisalGallery";

const TIER_PILL: Record<AppraisalTier, string> = {
  PLATINUM: "bg-primary/10 text-primary border-primary/30",
  GOLD: "bg-accent/20 text-foreground border-accent/50",
  SILVER: "bg-muted text-muted-foreground border-border",
  BRONZE: "bg-secondary text-secondary-foreground border-border",
  NEEDS_IMPROVEMENT: "bg-destructive/10 text-destructive border-destructive/30",
};

export function AppraisalGalleryCard({
  card,
  onClick,
}: {
  card: AppraisalCard;
  onClick: () => void;
}) {
  return (
    <Card
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onClick()}
      className="group cursor-pointer p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md focus:outline-hidden focus:ring-2 focus:ring-primary/40 animate-fade-in"
    >
      <div className="flex items-start gap-3">
        <Avatar className="h-14 w-14 border border-border">
          <AvatarFallback className="bg-primary/10 text-primary font-semibold">
            {card.initials}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate font-semibold text-foreground">{card.name}</p>
          </div>
          <p className="truncate text-xs text-muted-foreground">{card.designation}</p>
          <p className="mt-0.5 text-[11px] font-mono text-muted-foreground/80">{card.code}</p>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between">
        <span
          className={cn(
            "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide",
            TIER_PILL[card.tier],
          )}
        >
          {cardTierLabel(card)}
        </span>
        {card.isExempt ? (
          <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            Exempt
          </span>
        ) : card.isUnrated ? (
          <span className="rounded-full border border-dashed border-border bg-transparent px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            Unrated
          </span>
        ) : null}
      </div>

      <div className="mt-4">
        <div className="flex items-baseline justify-between">
          <span className="text-xs font-medium text-muted-foreground">Overall</span>
          <span className="text-2xl font-bold tracking-tight text-foreground">
            {card.overallPct}
            <span className="text-sm text-muted-foreground">%</span>
          </span>
        </div>
        <Progress value={card.overallPct} className="mt-2 h-1.5" />
      </div>

      <div className="mt-4 flex items-end justify-between border-t border-border pt-3">
        <div className={cn(card.isExempt && "opacity-60")}>
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Annual increment</p>
          <p className="text-base font-semibold text-primary">
            {card.isExempt || card.annualIncrementPaise === 0
              ? "—"
              : paiseToRupees(card.annualIncrementPaise)}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Badges</p>
          <p className="text-sm font-medium text-foreground">
            {card.badgesEarned}/{card.badgesTotal}
          </p>
        </div>
      </div>
    </Card>
  );
}
