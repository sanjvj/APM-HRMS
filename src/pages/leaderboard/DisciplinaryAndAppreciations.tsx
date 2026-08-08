import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AsyncBoundary } from "@/components/common/AsyncBoundary";
import { OptionsSelect } from "@/components/common/OptionsSelect";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  useDisciplinaryLogs,
  useAppreciations,
  usePublicAppreciations,
  usePermittedDisciplinaryLevels,
  useCreateDisciplinary,
  useNominateAppreciation,
  useApproveAppreciation,
  useRejectAppreciation,
  useMarkDisciplinaryPaid,
} from "@/features/leaderboard";
import { useEmployees } from "@/features/employees";
import { useModulePermissions } from "@/features/auth";
import { paiseToRupees, formatDateIST } from "@/lib/format";
import { toast } from "sonner";
import { Plus, ShieldAlert, Award, Sparkles, Lock, AlertTriangle } from "lucide-react";
import { LeaderboardEntryDialog } from "@/components/leaderboard/LeaderboardEntryDialog";
import type { DisciplinaryLevel, AppreciationEventType } from "@/api/leaderboard";

const LEVEL_TONE: Record<string, string> = {
  L1: "bg-amber-500 text-white",
  L2: "bg-orange-600 text-white",
  L3: "bg-destructive text-destructive-foreground",
  L4: "bg-red-900 text-white",
};

const ALL_LEVELS: { value: DisciplinaryLevel; label: string; hint: string }[] = [
  { value: "L1", label: "L1 · Verbal Warning", hint: "Supervisor and above" },
  { value: "L2", label: "L2 · Written Memo", hint: "Manager and above" },
  { value: "L3", label: "L3 · Suspension", hint: "Leader and above · 200-char justification" },
  { value: "L4", label: "L4 · Termination", hint: "MD only · triggers F&F" },
];

const APPRECIATION_OPTIONS: {
  value: AppreciationEventType;
  label: string;
  dual: boolean;
  points: number;
}[] = [
  { value: "APPRECIATION", label: "Appreciation", dual: false, points: 75 },
  { value: "SAVED_LOSS", label: "Saved Loss", dual: false, points: 100 },
  { value: "CUSTOMER_FEEDBACK", label: "Customer Feedback", dual: false, points: 15 },
  { value: "COUPON_REDEMPTION", label: "Coupon Redemption", dual: false, points: 5 },
  { value: "GOOGLE_REVIEW", label: "Google Review", dual: true, points: 10 },
  { value: "OUTLET_AWARD", label: "Outlet Award", dual: true, points: 25 },
];

export default function DisciplinaryAndAppreciations() {
  const { t } = useTranslation(["leaderboard", "common"]);
  const { can, isSuperAdmin } = useModulePermissions("disciplinary");

  const empsQ = useEmployees();
  const permittedQ = usePermittedDisciplinaryLevels();
  const permittedLevels = new Set<DisciplinaryLevel>(permittedQ.data?.levels ?? []);
  const canIssueDisc = (isSuperAdmin || can("create")) && (permittedQ.data?.canLog ?? false);
  const showDiscTable = permittedLevels.size > 0 || isSuperAdmin || can("view");

  const empOptions = useMemo(
    () => (empsQ.data ?? []).map((e) => ({ value: e.id, label: `${e.first_name} ${e.last_name} (${e.employee_code})` })),
    [empsQ.data],
  );
  const empMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const e of empsQ.data ?? []) m.set(e.id, `${e.first_name} ${e.last_name}`);
    return m;
  }, [empsQ.data]);

  const discQ = useDisciplinaryLogs();
  const apprPendingQ = useAppreciations("PENDING");
  const apprApprovedQ = useAppreciations("APPROVED");
  const publicApprQ = usePublicAppreciations();

  const create = useCreateDisciplinary();
  const markPaid = useMarkDisciplinaryPaid();
  const nominate = useNominateAppreciation();
  const approve = useApproveAppreciation();
  const reject = useRejectAppreciation();

  const [discOpen, setDiscOpen] = useState(false);
  const [discEmp, setDiscEmp] = useState("");
  const [discLevel, setDiscLevel] = useState<DisciplinaryLevel>("L1");
  const [discDate, setDiscDate] = useState(new Date().toISOString().slice(0, 10));
  const [discDesc, setDiscDesc] = useState("");
  const [discRecommender, setDiscRecommender] = useState("");

  const [apprOpen, setApprOpen] = useState(false);
  const [apprEmp, setApprEmp] = useState("");
  const [apprEvent, setApprEvent] = useState<AppreciationEventType>("APPRECIATION");
  const [apprReason, setApprReason] = useState("");

  const [viewEntry, setViewEntry] = useState<{ kind: "disciplinary" | "appreciation"; id: string } | null>(null);
  const openView = (kind: "disciplinary" | "appreciation", id: string | null | undefined) => {
    if (!id) {
      toast.error(t("common:errors.couldNotOpenEntry"));
      return;
    }
    setViewEntry({ kind, id });
  };

  const requiresJustification = discLevel === "L3" || discLevel === "L4";
  const descTooShort = requiresJustification && discDesc.trim().length < 200;
  const selectedApprOption = APPRECIATION_OPTIONS.find((o) => o.value === apprEvent) ?? APPRECIATION_OPTIONS[0];

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="page-title">{t("discipline.title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("discipline.subtitle")}</p>
      </div>

      <Tabs defaultValue={showDiscTable ? "discipline" : "appreciation"} className="space-y-4">
        <TabsList>
          {showDiscTable && (
            <TabsTrigger value="discipline"><ShieldAlert className="mr-2 h-4 w-4" /> {t("discipline.tabs.discipline")}</TabsTrigger>
          )}
          <TabsTrigger value="appreciation"><Award className="mr-2 h-4 w-4" /> {t("discipline.tabs.appreciation")}</TabsTrigger>
          <TabsTrigger value="public"><Sparkles className="mr-2 h-4 w-4" /> Appreciations feed</TabsTrigger>
        </TabsList>

        {showDiscTable && (
          <TabsContent value="discipline" className="space-y-4">
            {!canIssueDisc && (
              <Alert>
                <Lock className="h-4 w-4" />
                <AlertTitle>Records are private</AlertTitle>
                <AlertDescription>
                  Disciplinary cases are only visible to your hierarchy chain. If a matter concerns you, HR or your Supervisor will reach out via Helpdesk.
                </AlertDescription>
              </Alert>
            )}
            {canIssueDisc && (
              <div className="flex justify-end">
                <Dialog open={discOpen} onOpenChange={setDiscOpen}>
                  <DialogTrigger asChild><Button><Plus className="mr-2 h-4 w-4" /> {t("discipline.issue")}</Button></DialogTrigger>
                  <DialogContent className="max-w-lg">
                    <DialogHeader><DialogTitle>{t("discipline.issueDialog.title")}</DialogTitle></DialogHeader>
                    <div className="grid gap-3 py-2">
                      <div className="space-y-1">
                        <Label>{t("discipline.issueDialog.employee")}</Label>
                        <OptionsSelect value={discEmp} onValueChange={setDiscEmp} options={empOptions} placeholder={t("discipline.issueDialog.selectEmployee")} />
                      </div>
                      <div className="space-y-1">
                        <Label>Severity Level</Label>
                        <Select value={discLevel} onValueChange={(v) => setDiscLevel(v as DisciplinaryLevel)}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {ALL_LEVELS.map((lv) => {
                              const enabled = permittedLevels.has(lv.value);
                              return (
                                <SelectItem key={lv.value} value={lv.value} disabled={!enabled}>
                                  <div className="flex flex-col">
                                    <span>{lv.label}</span>
                                    <span className={`text-xs ${enabled ? "text-muted-foreground" : "text-muted-foreground/60"}`}>
                                      {enabled ? lv.hint : `Requires: ${lv.hint}`}
                                    </span>
                                  </div>
                                </SelectItem>
                              );
                            })}
                          </SelectContent>
                        </Select>
                      </div>
                      {discLevel === "L4" && (
                        <Alert variant="destructive">
                          <AlertTriangle className="h-4 w-4" />
                          <AlertTitle>Termination</AlertTitle>
                          <AlertDescription>
                            This will terminate the employee. A salary lock and F&F workflow will be opened automatically and HR will be notified.
                          </AlertDescription>
                        </Alert>
                      )}
                      <div className="space-y-1">
                        <Label>{t("discipline.issueDialog.incidentDate")}</Label>
                        <Input type="date" value={discDate} onChange={(e) => setDiscDate(e.target.value)} />
                      </div>
                      {requiresJustification && (
                        <div className="space-y-1">
                          <Label>Recommended by <span className="text-destructive">*</span></Label>
                          <OptionsSelect value={discRecommender} onValueChange={setDiscRecommender} options={empOptions} placeholder="Who flagged this issue?" />
                          <p className="text-xs text-muted-foreground">The employee who escalated this matter before the final call was made.</p>
                        </div>
                      )}
                      <div className="space-y-1">
                        <Label>
                          {t("discipline.issueDialog.description")}
                          {requiresJustification && <span className="text-destructive"> *</span>}
                        </Label>
                        <Textarea
                          value={discDesc}
                          onChange={(e) => setDiscDesc(e.target.value)}
                          rows={requiresJustification ? 6 : 3}
                          placeholder={requiresJustification ? "Detailed written justification (min 200 characters)…" : ""}
                        />
                        {requiresJustification && (
                          <p className={`text-xs ${descTooShort ? "text-destructive" : "text-muted-foreground"}`}>
                            {discDesc.trim().length} / 200 characters
                          </p>
                        )}
                      </div>
                    </div>
                    <DialogFooter>
                      <Button
                        disabled={create.isPending}
                        onClick={async () => {
                          if (!discEmp) { toast.error(t("discipline.issueDialog.selectEmployee")); return; }
                          if (requiresJustification && descTooShort) {
                            toast.error(`${discLevel} requires a written justification of at least 200 characters`); return;
                          }
                          if (requiresJustification && !discRecommender) {
                            toast.error(`${discLevel} requires a "Recommended by" employee`); return;
                          }
                          if (!discDesc.trim()) { toast.error("Description is required"); return; }
                          try {
                            await create.mutateAsync({
                              employee_id: discEmp,
                              level: discLevel,
                              incident_date: discDate,
                              description: discDesc.trim(),
                              recommended_by: requiresJustification ? discRecommender : null,
                            });
                            toast.success(discLevel === "L4" ? "Termination logged — F&F opened, HR notified" : t("discipline.issueDialog.issued"));
                            setDiscOpen(false); setDiscEmp(""); setDiscDesc(""); setDiscLevel("L1"); setDiscRecommender("");
                          } catch (e) { toast.error((e as Error).message); }
                        }}
                      >{t("discipline.issueDialog.submit")}</Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </div>
            )}

            <Card>
              <AsyncBoundary
                isLoading={discQ.isLoading}
                isError={discQ.isError}
                data={discQ.data}
                isEmpty={(d) => d.length === 0}
                emptyFallback={<div className="p-10 text-center text-sm text-muted-foreground">{t("discipline.table.empty")}</div>}
              >
                {(rows) => (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("discipline.table.date")}</TableHead>
                        <TableHead>{t("discipline.table.employee")}</TableHead>
                        <TableHead>{t("discipline.table.level")}</TableHead>
                        <TableHead>{t("discipline.table.description")}</TableHead>
                        <TableHead className="text-right">{t("discipline.table.fine")}</TableHead>
                        <TableHead>Payment</TableHead>
                        <TableHead className="text-right">{t("discipline.table.actions")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map((r) => {
                        const hasFine = (r.fine_paise ?? 0) > 0;
                        const paid = Boolean(r.fine_paid);
                        return (
                          <TableRow key={r.id}>
                            <TableCell>{formatDateIST(r.incident_date)}</TableCell>
                            <TableCell>{empMap.get(r.employee_id) ?? "—"}</TableCell>
                            <TableCell>
                              <div className="flex flex-col gap-1">
                                <Badge className={LEVEL_TONE[r.level ?? ""] ?? "bg-muted text-muted-foreground"}>{r.level ?? r.severity}</Badge>
                                {r.fnf_settlement_id && (
                                  <Badge variant="outline" className="text-[10px]">F&F opened</Badge>
                                )}
                              </div>
                            </TableCell>
                            <TableCell className="max-w-md text-sm">{r.description}</TableCell>
                            <TableCell className="text-right">{paiseToRupees(r.fine_paise)}</TableCell>
                            <TableCell>
                              {!hasFine ? (
                                <span className="text-xs text-muted-foreground">—</span>
                              ) : paid ? (
                                <Badge className="bg-emerald-600 text-white">Paid</Badge>
                              ) : (
                                <Badge variant="outline">Unpaid</Badge>
                              )}
                            </TableCell>
                            <TableCell className="space-x-1 text-right">
                              {canIssueDisc && hasFine && (
                                <Button
                                  size="sm"
                                  variant={paid ? "ghost" : "default"}
                                  disabled={markPaid.isPending}
                                  onClick={async () => {
                                    try {
                                      await markPaid.mutateAsync({ id: r.id, paid: !paid });
                                      toast.success(paid ? "Marked as unpaid" : "Fine marked as paid — added to welfare fund");
                                    } catch (e) { toast.error((e as Error).message); }
                                  }}
                                >
                                  {paid ? "Undo paid" : "Mark as paid"}
                                </Button>
                              )}
                              <Button size="sm" variant="ghost" onClick={() => openView("disciplinary", r.id)}>{t("discipline.table.view")}</Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </AsyncBoundary>
            </Card>
          </TabsContent>
        )}

        <TabsContent value="appreciation" className="space-y-4">
          <div className="flex justify-end">
            <Dialog open={apprOpen} onOpenChange={setApprOpen}>
              <DialogTrigger asChild><Button><Plus className="mr-2 h-4 w-4" /> {t("discipline.nominate")}</Button></DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>{t("discipline.nominateDialog.title")}</DialogTitle></DialogHeader>
                <p className="text-xs text-muted-foreground">Supervisors and above can nominate their team members for public recognition.</p>
                <div className="grid gap-3 py-2">
                  <div className="space-y-1">
                    <Label>{t("discipline.nominateDialog.employee")}</Label>
                    <OptionsSelect value={apprEmp} onValueChange={setApprEmp} options={empOptions} placeholder={t("discipline.nominateDialog.selectEmployee")} />
                  </div>
                  <div className="space-y-1">
                    <Label>Event Type</Label>
                    <Select value={apprEvent} onValueChange={(v) => setApprEvent(v as AppreciationEventType)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {APPRECIATION_OPTIONS.map((o) => (
                          <SelectItem key={o.value} value={o.value}>
                            <div className="flex items-center gap-2">
                              <span>{o.label}</span>
                              <span className="text-xs text-muted-foreground">+{o.points} pts</span>
                              {o.dual && <Badge variant="outline" className="text-[10px]">Dual approval</Badge>}
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {selectedApprOption.dual && (
                      <p className="text-xs text-muted-foreground">Requires co-approval by the nominator's own Manager (or MD) before points are credited.</p>
                    )}
                  </div>
                  <div className="space-y-1">
                    <Label>{t("discipline.nominateDialog.reason")}</Label>
                    <Textarea value={apprReason} onChange={(e) => setApprReason(e.target.value)} rows={3} />
                  </div>
                </div>
                <DialogFooter>
                  <Button
                    disabled={nominate.isPending}
                    onClick={async () => {
                      if (!apprEmp) { toast.error(t("discipline.nominateDialog.selectEmployee")); return; }
                      if (apprReason.trim().length < 5) { toast.error("Please describe the reason (min 5 characters)"); return; }
                      try {
                        await nominate.mutateAsync({ employee_id: apprEmp, event_type: apprEvent, reason: apprReason.trim() });
                        toast.success(t("discipline.nominateDialog.submitted"));
                        setApprOpen(false); setApprEmp(""); setApprReason(""); setApprEvent("APPRECIATION");
                      } catch (e) { toast.error((e as Error).message); }
                    }}
                  >{t("discipline.nominateDialog.submit")}</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>

          <Card>
            <CardHeader><CardTitle>{t("discipline.pending")}</CardTitle></CardHeader>
            <AsyncBoundary
              isLoading={apprPendingQ.isLoading}
              isError={apprPendingQ.isError}
              data={apprPendingQ.data}
              isEmpty={(d) => d.length === 0}
              emptyFallback={<div className="p-8 text-center text-sm text-muted-foreground">{t("discipline.appreciationTable.emptyPending")}</div>}
            >
              {(rows) => (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("discipline.appreciationTable.employee")}</TableHead>
                      <TableHead>Event</TableHead>
                      <TableHead>{t("discipline.appreciationTable.reason")}</TableHead>
                      <TableHead>{t("discipline.appreciationTable.approvals")}</TableHead>
                      <TableHead className="text-right">{t("discipline.appreciationTable.actions")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((r) => {
                      const isDual = !!r.requires_dual_approval;
                      const approvals = (r.approver1_user_id ? 1 : 0) + (r.approver2_user_id ? 1 : 0);
                      return (
                        <TableRow key={r.id}>
                          <TableCell>{empMap.get(r.employee_id) ?? "—"}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1.5">
                              <Badge variant="outline">{r.event_type ?? r.category}</Badge>
                              {isDual && <Badge className="bg-amber-500 text-white text-[10px]">Dual</Badge>}
                            </div>
                          </TableCell>
                          <TableCell className="max-w-md text-sm">{r.reason}</TableCell>
                          <TableCell className="text-xs">
                            {isDual
                              ? approvals === 1 ? "Waiting for co-approval by nominator's manager" : `${approvals}/2`
                              : approvals === 0 ? t("discipline.approvalsCount.zero") : t("discipline.approvalsCount.one")}
                          </TableCell>
                          <TableCell className="space-x-2 text-right">
                            <Button size="sm" variant="ghost" onClick={() => openView("appreciation", r.id)}>{t("discipline.appreciationTable.view")}</Button>
                            <Button size="sm" variant="outline" disabled={approve.isPending} onClick={async () => {
                              try { await approve.mutateAsync(r.id); toast.success(t("discipline.approvalRecorded")); }
                              catch (e) { toast.error((e as Error).message); }
                            }}>{t("discipline.appreciationTable.approve")}</Button>
                            <Button size="sm" variant="ghost" disabled={reject.isPending} onClick={async () => {
                              try { await reject.mutateAsync({ id: r.id, reason: "" }); toast.success(t("discipline.rejected")); }
                              catch (e) { toast.error((e as Error).message); }
                            }}>{t("discipline.appreciationTable.reject")}</Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </AsyncBoundary>
          </Card>

          <Card>
            <CardHeader><CardTitle>{t("discipline.approved")}</CardTitle></CardHeader>
            <AsyncBoundary
              isLoading={apprApprovedQ.isLoading}
              isError={apprApprovedQ.isError}
              data={apprApprovedQ.data}
              isEmpty={(d) => d.length === 0}
              emptyFallback={<div className="p-8 text-center text-sm text-muted-foreground">{t("discipline.appreciationTable.emptyApproved")}</div>}
            >
              {(rows) => (
                <Table>
                  <TableHeader><TableRow>
                    <TableHead>{t("discipline.appreciationTable.date")}</TableHead>
                    <TableHead>{t("discipline.appreciationTable.employee")}</TableHead>
                    <TableHead>Event</TableHead>
                    <TableHead>{t("discipline.appreciationTable.reason")}</TableHead>
                    <TableHead className="text-right">{t("discipline.appreciationTable.points")}</TableHead>
                    <TableHead className="text-right">{t("discipline.appreciationTable.actions")}</TableHead>
                  </TableRow></TableHeader>
                  <TableBody>
                    {rows.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell>{formatDateIST(r.approver2_at ?? r.approver1_at ?? r.created_at)}</TableCell>
                        <TableCell>{empMap.get(r.employee_id) ?? "—"}</TableCell>
                        <TableCell><Badge variant="outline">{r.event_type ?? r.category}</Badge></TableCell>
                        <TableCell className="max-w-md text-sm">{r.reason}</TableCell>
                        <TableCell className="text-right"><Badge className="bg-emerald-600 text-white">+{r.points}</Badge></TableCell>
                        <TableCell className="text-right">
                          <Button size="sm" variant="ghost" onClick={() => openView("appreciation", r.id)}>{t("discipline.appreciationTable.view")}</Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </AsyncBoundary>
          </Card>
        </TabsContent>

        <TabsContent value="public" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-amber-500" /> Public Appreciations
              </CardTitle>
              <p className="text-sm text-muted-foreground">Recent kudos across the organisation — visible to everyone.</p>
            </CardHeader>
            <CardContent>
              <AsyncBoundary
                isLoading={publicApprQ.isLoading}
                isError={publicApprQ.isError}
                data={publicApprQ.data}
                isEmpty={(d) => d.length === 0}
                emptyFallback={<div className="p-8 text-center text-sm text-muted-foreground">No appreciations yet — be the first to nominate a teammate!</div>}
              >
                {(rows) => (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {rows.map((r) => (
                      <div key={r.id} className="rounded-lg border bg-card p-4 shadow-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-medium">{empMap.get(r.employee_id) ?? "Team member"}</p>
                            <Badge variant="outline" className="mt-1 text-[10px]">{r.event_type ?? r.category}</Badge>
                          </div>
                          <Badge className="bg-emerald-600 text-white">+{r.points}</Badge>
                        </div>
                        <p className="mt-3 text-sm text-muted-foreground line-clamp-4">{r.reason}</p>
                        <p className="mt-2 text-[11px] text-muted-foreground">{formatDateIST(r.approver2_at ?? r.approver1_at ?? r.created_at)}</p>
                      </div>
                    ))}
                  </div>
                )}
              </AsyncBoundary>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <LeaderboardEntryDialog
        open={!!viewEntry}
        onOpenChange={(o) => !o && setViewEntry(null)}
        kind={viewEntry?.kind ?? "disciplinary"}
        id={viewEntry?.id ?? null}
      />
    </div>
  );
}
