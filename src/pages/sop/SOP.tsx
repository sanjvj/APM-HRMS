import { useMemo } from "react";
import { Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { useAuthProfile } from "@/features/auth";
import type { AppRole } from "@/types/domain";

type SectionKey = "admin" | "manager" | "employee";

interface SopStep {
  label: string;
  detail?: string;
}

/** Structural map only — all visible text comes from i18n (sop namespace). */
const SECTION_TOPICS: Record<SectionKey, string[]> = {
  admin: ["config", "master", "onboarding", "payroll", "advances-admin", "audit"],
  manager: ["leaves", "attendance", "discipline", "leaderboard"],
  employee: ["mark-attendance", "apply-leave", "payslips", "profile-docs", "advance-request", "password"],
};

function allowedSectionsFor(roles: AppRole[]): SectionKey[] {
  if (roles.includes("MD") || roles.includes("MANAGER")) {
    return ["admin", "manager", "employee"];
  }
  if (roles.includes("MANAGER") || roles.includes("LEADER") || roles.includes("HR")) {
    return ["manager", "employee"];
  }
  return ["employee"];
}

function TopicBody({ sectionKey, topicId }: { sectionKey: SectionKey; topicId: string }) {
  const { t } = useTranslation("sop");
  const base = `sections.${sectionKey}.topics.${topicId}`;
  const summary = t(`${base}.summary`);
  const whoCanDo = t(`${base}.whoCanDo`, { defaultValue: "" });
  const navigation = t(`${base}.navigation`, { defaultValue: "" });
  const steps = t(`${base}.steps`, { returnObjects: true, defaultValue: [] as SopStep[] }) as SopStep[];
  const notes = t(`${base}.notes`, { returnObjects: true, defaultValue: [] as string[] }) as string[];

  return (
    <div className="space-y-4 pt-2">
      <p className="text-sm text-muted-foreground">{summary}</p>

      <div className="flex flex-wrap gap-2 text-xs">
        {whoCanDo && (
          <Badge variant="secondary" className="font-normal">
            <span className="font-medium mr-1">{t("page.whoLabel")}</span> {whoCanDo}
          </Badge>
        )}
        {navigation && (
          <Badge variant="outline" className="font-normal">
            <span className="font-medium mr-1">{t("page.whereLabel")}</span> {navigation}
          </Badge>
        )}
      </div>

      <Separator />

      <div>
        <h4 className="mb-2 text-sm font-semibold text-foreground">{t("page.stepByStep")}</h4>
        <ol className="space-y-3">
          {steps.map((step, i) => (
            <li key={i} className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                {i + 1}
              </span>
              <div className="flex-1">
                <div className="text-sm font-medium text-foreground">{step.label}</div>
                {step.detail && (
                  <div className="text-sm text-muted-foreground mt-0.5">{step.detail}</div>
                )}
              </div>
            </li>
          ))}
        </ol>
      </div>

      {notes.length > 0 && (
        <>
          <Separator />
          <div>
            <h4 className="mb-2 text-sm font-semibold text-foreground">{t("page.notesTitle")}</h4>
            <ul className="space-y-1.5">
              {notes.map((n, i) => (
                <li key={i} className="text-sm text-muted-foreground flex gap-2">
                  <span className="text-accent">•</span>
                  <span>{n}</span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}

export default function SOP() {
  const { t } = useTranslation("sop");
  const profileQ = useAuthProfile();
  const roles = profileQ.data?.roles ?? [];

  const visible = useMemo<SectionKey[]>(() => allowedSectionsFor(roles), [roles]);

  const isLoading = profileQ.isLoading || (!profileQ.data && !profileQ.isError);
  const defaultTab: SectionKey = visible[0] ?? "employee";

  if (isLoading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center gap-2 text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin" />
        <span className="text-sm">{t("page.loading")}</span>
      </div>
    );
  }


  return (
    <div className="space-y-6">
      <header>
        <h1 className="page-title">{t("page.title")}</h1>
        <p className="page-subtitle">{t("page.subtitle")}</p>
      </header>

      <Tabs defaultValue={defaultTab} className="space-y-4">
        <TabsList className="flex flex-wrap h-auto">
          {visible.map((key) => (
            <TabsTrigger key={key} value={key}>
              {t(`sections.${key}.label`)}
            </TabsTrigger>
          ))}
        </TabsList>

        {visible.map((key) => (
          <TabsContent key={key} value={key}>
            <Card>
              <CardHeader>
                <CardTitle>{t(`sections.${key}.label`)}</CardTitle>
                <CardDescription>{t(`sections.${key}.description`)}</CardDescription>
              </CardHeader>
              <CardContent>
                <Accordion type="multiple" className="w-full">
                  {SECTION_TOPICS[key].map((topicId) => (
                    <AccordionItem key={topicId} value={topicId}>
                      <AccordionTrigger className="text-left">
                        <span className="font-medium">
                          {t(`sections.${key}.topics.${topicId}.title`)}
                        </span>
                      </AccordionTrigger>
                      <AccordionContent>
                        <TopicBody sectionKey={key} topicId={topicId} />
                      </AccordionContent>
                    </AccordionItem>
                  ))}
                </Accordion>
              </CardContent>
            </Card>
          </TabsContent>
        ))}

        {visible.length === 0 && (
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              {t("page.emptyState")}
            </CardContent>
          </Card>
        )}
      </Tabs>
    </div>
  );
}
