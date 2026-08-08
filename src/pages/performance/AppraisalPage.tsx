import { useEffect, useMemo, useState } from "react";
import { Search, Info, Users2, PlusCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { LanguageSwitcher } from "@/components/common/LanguageSwitcher";
import { useAppraisalGallery, groupByTier, tierLabel } from "@/features/performance/useAppraisalGallery";
import type { AppraisalCard } from "@/features/performance/useAppraisalGallery";
import { AppraisalGalleryCard } from "@/components/performance/AppraisalGalleryCard";
import { AppraisalDetailDrawer } from "@/components/performance/AppraisalDetailDrawer";
import { Skeleton } from "@/components/ui/skeleton";
import { GiveAppraisalDialog } from "@/components/performance/GiveAppraisalDialog";
import { AppraisalsListTab } from "@/components/performance/AppraisalsListTab";
import { useHasRole } from "@/features/auth/useRoles";

function useLiveClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

export default function AppraisalPage() {
  const { cards, isLoading, catalog, settings } = useAppraisalGallery();
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<AppraisalCard | null>(null);
  const [giveOpen, setGiveOpen] = useState(false);
  const [view, setView] = useState<"gallery" | "appraisals">("gallery");
  const canGive = useHasRole(["MD", "HR"]);
  const now = useLiveClock();

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return cards;
    return cards.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.designation.toLowerCase().includes(q),
    );
  }, [cards, search]);

  const groups = useMemo(() => groupByTier(filtered), [filtered]);
  const exemptCount = cards.filter((c) => c.isExempt).length;

  const timeStr = now
    .toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true })
    .toLowerCase();
  const dateStr = now.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  });

  return (
    <div className="space-y-6 p-4 md:p-6">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
            Performance
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-foreground md:text-4xl">
            Appraisal
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Tier-wise gallery — every eligible teammate, ranked by their live performance score.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {view === "gallery" && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search people, IDs…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-56 pl-8 md:w-64"
              />
            </div>
          )}
          {canGive && (
            <Button onClick={() => setGiveOpen(true)}>
              <PlusCircle className="mr-2 h-4 w-4" /> Give Appraisal
            </Button>
          )}
          <LanguageSwitcher />
          <div className="flex flex-col items-end rounded-md border border-border bg-card px-3 py-1.5">
            <span className="text-sm font-semibold tabular-nums text-foreground">{timeStr}</span>
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{dateStr}</span>
          </div>
        </div>
      </div>

      <Tabs value={view} onValueChange={(v) => setView(v as "gallery" | "appraisals")}>
        <TabsList>
          <TabsTrigger value="gallery">Gallery</TabsTrigger>
          <TabsTrigger value="appraisals">
            {canGive ? "Appraisals" : "My Appraisals"}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="gallery" className="space-y-6 pt-4">

      {/* Directive banner */}
      <Alert className="border-primary/30 bg-primary/5">
        <Info className="h-4 w-4 text-primary" />
        <AlertDescription className="text-sm text-foreground">
          <span className="font-semibold">Directive:</span>{" "}
          {settings?.directiveBanner ??
            "MD & Chairman are exempt from the increment template (profit, not salary)."}
        </AlertDescription>
      </Alert>

      {/* Exemption banner */}
      <Alert className="border-accent/40 bg-accent/10">
        <Info className="h-4 w-4 text-primary" />
        <AlertDescription className="text-sm text-foreground">
          <span className="font-semibold">Exemption policy:</span> Employees on probation, notice
          period, or with tenure under 90 days are exempt from this appraisal cycle.
          {exemptCount > 0 && (
            <span className="text-muted-foreground">
              {" "}
              Currently {exemptCount} teammate{exemptCount === 1 ? "" : "s"} exempt.
            </span>
          )}
        </AlertDescription>
      </Alert>

      {/* Tier groups */}
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-56 rounded-lg" />
          ))}
        </div>
      ) : (
        <div className="space-y-8">
          {groups.map(({ key, label, items }) => (
            <section key={key} className="space-y-3">
              <div className="flex items-center justify-between border-b border-border pb-2">
                <div className="flex items-center gap-3">
                  <h2 className="text-lg font-semibold text-foreground">{label}</h2>
                  <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                    <Users2 className="h-3 w-3" />
                    {items.length}
                  </span>
                </div>
              </div>
              {items.length === 0 ? (
                <p className="rounded-md border border-dashed border-border bg-muted/30 p-6 text-center text-sm text-muted-foreground">
                  No teammates in this tier yet.
                </p>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {items.map((card) => (
                    <AppraisalGalleryCard
                      key={card.employeeId}
                      card={card}
                      onClick={() => setSelected(card)}
                    />
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
      )}
        </TabsContent>

        <TabsContent value="appraisals" className="pt-4">
          <AppraisalsListTab mineOnly={!canGive} />
        </TabsContent>
      </Tabs>

      <AppraisalDetailDrawer
        card={selected}
        open={!!selected}
        onOpenChange={(v) => !v && setSelected(null)}
        catalog={catalog}
      />

      <GiveAppraisalDialog open={giveOpen} onOpenChange={setGiveOpen} />
    </div>
  );
}
