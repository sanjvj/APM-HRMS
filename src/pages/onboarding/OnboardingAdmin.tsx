import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { CheckCircle2, GraduationCap, Loader2, Settings, ShieldAlert, Undo2, Upload, XCircle } from "lucide-react";
import * as pdfjsLib from "pdfjs-dist";
import pdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { ConfigureOnboardingDialog } from "@/components/onboarding/ConfigureOnboardingDialog";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import {
  useAdminOnboardingConfig,
  useApproveOnboarding,
  useIssueEssential,
  useOnboardingAdminList,
  useOnboardingDocuments,
  useOnboardingEssentials,
  useOnboardingStatus,
  useRejectOnboarding,
  useReviewDocument,
  useRevokeOnboarding,
  useTrainingApprove,
  useTrainingReject,
  useTrainingUndoApproval,
  useTrainingUndoRejection,
  useTrainingForceDelete,
  useUploadDocument,
  useWaiveVideos,
  useRestoreVideos,

} from "@/features/onboarding";
import { onboardingApi } from "@/api";
import type { AdminListRow, OnboardingDoc } from "@/api/onboarding";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

const STATUS_TONE: Record<string, string> = {
  NOT_STARTED: "!bg-status-neutral !text-status-neutral-foreground",
  IN_PROGRESS: "!bg-status-pending !text-status-pending-foreground",
  PENDING_APPROVAL: "!bg-status-progress !text-status-progress-foreground",
  APPROVED: "!bg-status-approved !text-status-approved-foreground",
  REJECTED: "!bg-status-rejected !text-status-rejected-foreground",
};

const APPROVED_BADGE_CLASS = "!bg-status-approved !text-status-approved-foreground";
const APPROVED_BUTTON_CLASS =
  "!bg-none !bg-status-approved !text-status-approved-foreground hover:!bg-none hover:!bg-status-approved/90 focus-visible:!ring-status-approved disabled:!bg-none disabled:!bg-status-approved disabled:!text-status-approved-foreground";

export default function OnboardingAdmin() {
  const { t } = useTranslation(["onboarding", "common"]);
  const listQ = useOnboardingAdminList();
  const [selected, setSelected] = useState<AdminListRow | null>(null);
  const [configuring, setConfiguring] = useState(false);

  const rows = listQ.data ?? [];
  const trainees = useMemo(() => rows.filter((r) => r.employee.lifecycle_stage === "TRAINING"), [rows]);
  const docsReview = useMemo(
    () => rows.filter((r) => !r.employee.lifecycle_stage || r.employee.lifecycle_stage === "ONBOARDING" || r.employee.lifecycle_stage === "ACTIVE"),
    [rows],
  );
  const rejected = useMemo(() => rows.filter((r) => r.employee.lifecycle_stage === "REJECTED"), [rows]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">{t("admin.title")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("admin.subtitle")}</p>
        </div>
        <Button variant="outline" onClick={() => setConfiguring(true)}>
          <Settings className="mr-2 h-4 w-4" />{t("admin.configure")}
        </Button>
      </div>

      <Tabs defaultValue={trainees.length > 0 ? "trainees" : "documents"}>
        <TabsList className="w-full grid grid-cols-3 sm:inline-flex sm:w-auto">
          <TabsTrigger value="trainees" className="text-xs sm:text-sm">
            <GraduationCap className="mr-1 h-4 w-4 sm:mr-2" /><span className="truncate">Trainees</span>
            {trainees.length > 0 && <Badge variant="secondary" className="ml-1 sm:ml-2">{trainees.length}</Badge>}
          </TabsTrigger>
          <TabsTrigger value="documents" className="text-xs sm:text-sm">Documents</TabsTrigger>
          <TabsTrigger value="rejected" className="text-xs sm:text-sm">
            <ShieldAlert className="mr-1 h-4 w-4 sm:mr-2" /><span className="truncate">Pending</span>
            {rejected.length > 0 && <Badge variant="destructive" className="ml-1 sm:ml-2">{rejected.length}</Badge>}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="trainees" className="mt-4">
          <TraineesTable rows={trainees} />
        </TabsContent>

        <TabsContent value="documents" className="mt-4">
          <DocumentsTable rows={docsReview} onSelect={setSelected} />
        </TabsContent>

        <TabsContent value="rejected" className="mt-4">
          <RejectedTable rows={rejected} />
        </TabsContent>
      </Tabs>

      {selected && <ReviewDialog row={selected} onClose={() => setSelected(null)} />}
      {configuring && <ConfigureOnboardingDialog onClose={() => setConfiguring(false)} />}
    </div>
  );
}

function DocumentsTable({ rows, onSelect }: { rows: AdminListRow[]; onSelect: (r: AdminListRow) => void }) {
  const { t } = useTranslation(["onboarding", "common"]);
  const undoApproval = useTrainingUndoApproval();

  return (
    <Card>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("admin.table.employee")}</TableHead>
              <TableHead>{t("admin.table.type")}</TableHead>
              <TableHead>{t("admin.table.documents")}</TableHead>
              <TableHead>{t("admin.table.videos")}</TableHead>
              <TableHead>{t("admin.table.essentials")}</TableHead>
              <TableHead>{t("admin.table.status")}</TableHead>
              <TableHead></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => {
              const stage = r.employee.lifecycle_stage ?? "ONBOARDING";
              const canUndoApproval = stage === "ONBOARDING" || stage === "ACTIVE";
              return (
                <TableRow key={r.employee.id}>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{r.employee.first_name} {r.employee.last_name}</span>
                      {r.employee.is_legacy_employee && (
                        <Badge variant="outline" className="border-accent/40 bg-accent/10 text-accent-foreground">Legacy</Badge>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground">{r.employee.employee_code}</div>
                  </TableCell>
                  <TableCell>{r.employee.employment_type}</TableCell>
                  <TableCell>{r.progress.docs.approved}/{r.progress.docs.required}</TableCell>
                  <TableCell>
                    {r.progress.videos.exempt
                      ? <span className="text-xs text-muted-foreground">Waived</span>
                      : `${r.progress.videos.passed}/${r.progress.videos.total}`}
                  </TableCell>
                  <TableCell>{r.progress.essentials.issued}/{r.progress.essentials.total}</TableCell>
                  <TableCell>
                    <Badge className={STATUS_TONE[r.onboarding.status]}>
                      {t(`common:status.${r.onboarding.status}`, r.onboarding.status.replace("_", " "))}
                    </Badge>
                  </TableCell>
                  <TableCell className="flex justify-end gap-2">
                    <Button size="sm" variant="outline" onClick={() => onSelect(r)}>{t("admin.table.review")}</Button>
                    {canUndoApproval && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          try {
                            await undoApproval.mutateAsync(r.employee.id);
                            toast({ title: "Sent back to training", description: `${r.employee.first_name} is back in training.` });
                          } catch (e) {
                            toast({ title: "Couldn't undo", description: (e as Error).message, variant: "destructive" });
                          }
                        }}
                        disabled={undoApproval.isPending}
                      >
                        <Undo2 className="mr-1 h-4 w-4" />Undo approval
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function TraineesTable({ rows }: { rows: AdminListRow[] }) {
  const approve = useTrainingApprove();
  const reject = useTrainingReject();
  const [rejectFor, setRejectFor] = useState<AdminListRow | null>(null);
  const [reason, setReason] = useState("");

  if (rows.length === 0) {
    return (
      <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">
        No employees currently in training.
      </CardContent></Card>
    );
  }

  return (
    <>
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Employee</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Videos passed</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.employee.id}>
                  <TableCell>
                    <div className="font-medium">{r.employee.first_name} {r.employee.last_name}</div>
                    <div className="text-xs text-muted-foreground">{r.employee.employee_code}</div>
                  </TableCell>
                  <TableCell>{r.employee.employment_type}</TableCell>
                  <TableCell>{r.progress.videos.passed}/{r.progress.videos.total}</TableCell>
                  <TableCell className="flex justify-end gap-2">
                    <Button
                      size="sm"
                      className={cn(APPROVED_BUTTON_CLASS)}
                      onClick={async () => {
                        try {
                          await approve.mutateAsync(r.employee.id);
                          toast({ title: "Training approved", description: `${r.employee.first_name} can now upload documents.` });
                        } catch (e) {
                          toast({ title: "Couldn't approve", description: (e as Error).message, variant: "destructive" });
                        }
                      }}
                      disabled={approve.isPending}
                    >
                      <CheckCircle2 className="mr-1 h-4 w-4" />Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => { setRejectFor(r); setReason(""); }}
                    >
                      <XCircle className="mr-1 h-4 w-4" />Reject
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {rejectFor && (
        <Dialog open onOpenChange={() => setRejectFor(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Reject {rejectFor.employee.first_name} {rejectFor.employee.last_name}?</DialogTitle>
            </DialogHeader>
            <div className="space-y-2 text-sm">
              <p className="text-muted-foreground">
                Their account will be locked immediately and permanently deleted after the configured grace period (default 7 days).
                You can undo this from the Pending deletion tab during that window.
              </p>
              <Label htmlFor="reason">Reason</Label>
              <Textarea id="reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Did not meet training requirements" />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setRejectFor(null)}>Cancel</Button>
              <Button
                variant="destructive"
                onClick={async () => {
                  if (!reason.trim()) { toast({ title: "Reason required", variant: "destructive" }); return; }
                  try {
                    await reject.mutateAsync({ employeeId: rejectFor.employee.id, reason });
                    toast({ title: "Rejected", description: "Account will be auto-deleted after the grace period." });
                    setRejectFor(null);
                  } catch (e) {
                    toast({ title: "Couldn't reject", description: (e as Error).message, variant: "destructive" });
                  }
                }}
                disabled={reject.isPending}
              >
                {reject.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Confirm reject
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

function RejectedTable({ rows }: { rows: AdminListRow[] }) {
  const undo = useTrainingUndoRejection();
  const forceDelete = useTrainingForceDelete();
  const [confirmDelete, setConfirmDelete] = useState<AdminListRow | null>(null);
  if (rows.length === 0) {
    return (
      <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">
        No rejected accounts pending deletion.
      </CardContent></Card>
    );
  }
  return (
    <>
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Employee</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead>Auto-deletes in</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => {
                const dueAt = r.employee.scheduled_deletion_at ? new Date(r.employee.scheduled_deletion_at) : null;
                const days = dueAt ? Math.max(0, Math.ceil((dueAt.getTime() - Date.now()) / 86400000)) : null;
                return (
                  <TableRow key={r.employee.id}>
                    <TableCell>
                      <div className="font-medium">{r.employee.first_name} {r.employee.last_name}</div>
                      <div className="text-xs text-muted-foreground">{r.employee.employee_code}</div>
                    </TableCell>
                    <TableCell className="max-w-sm text-sm text-muted-foreground">
                      {r.employee.rejection_reason_text ?? "—"}
                    </TableCell>
                    <TableCell>
                      {days === null ? "—" : `${days} day${days === 1 ? "" : "s"}`}
                    </TableCell>
                    <TableCell className="flex justify-end gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          try {
                            await undo.mutateAsync(r.employee.id);
                            toast({ title: "Rejection undone", description: "Employee is back in training." });
                          } catch (e) {
                            toast({ title: "Couldn't undo", description: (e as Error).message, variant: "destructive" });
                          }
                        }}
                        disabled={undo.isPending}
                      >
                        <Undo2 className="mr-1 h-4 w-4" />Undo
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => setConfirmDelete(r)}
                        disabled={forceDelete.isPending}
                      >
                        Delete now
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {confirmDelete && (
        <Dialog open onOpenChange={() => setConfirmDelete(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Permanently delete this account?</DialogTitle>
            </DialogHeader>
            <p className="text-sm text-muted-foreground">
              This will delete the login for <strong>{confirmDelete.employee.first_name} {confirmDelete.employee.last_name}</strong> immediately
              and cannot be undone. The employee record is archived.
            </p>
            <DialogFooter>
              <Button variant="outline" onClick={() => setConfirmDelete(null)}>Cancel</Button>
              <Button
                variant="destructive"
                onClick={async () => {
                  try {
                    await forceDelete.mutateAsync(confirmDelete.employee.id);
                    toast({ title: "Account deleted" });
                    setConfirmDelete(null);
                  } catch (e) {
                    toast({ title: "Couldn't delete", description: (e as Error).message, variant: "destructive" });
                  }
                }}
                disabled={forceDelete.isPending}
              >
                {forceDelete.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Delete account
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}




function ReviewDialog({ row, onClose }: { row: AdminListRow; onClose: () => void }) {
  const { t } = useTranslation(["onboarding", "common"]);
  const empId = row.employee.id;
  const docsQ = useOnboardingDocuments(empId);
  const essQ = useOnboardingEssentials(empId);
  const statusQ = useOnboardingStatus(empId);
  const adminCfgQ = useAdminOnboardingConfig();
  const review = useReviewDocument();
  const issue = useIssueEssential();
  const approve = useApproveOnboarding();
  const reject = useRejectOnboarding();
  const revoke = useRevokeOnboarding();
  const upload = useUploadDocument();
  const waiveVideos = useWaiveVideos();
  const restoreVideos = useRestoreVideos();
  const [waiveReason, setWaiveReason] = useState("");
  const [showWaiveDialog, setShowWaiveDialog] = useState(false);
  const [reason, setReason] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const currentStatus = statusQ.data?.status;
  const ready = !!statusQ.data?.progress.ready_for_approval;
  const isApproved = currentStatus === "APPROVED";
  const isRejected = currentStatus === "REJECTED";
  const busy = submitted || approve.isPending || reject.isPending || revoke.isPending;

  const [preview, setPreview] = useState<{ url: string; blobUrl: string; mime: string; name: string; bytes: ArrayBuffer | null } | null>(null);
  const [previewLoadingId, setPreviewLoadingId] = useState<string | null>(null);
  const [reviewingDocs, setReviewingDocs] = useState<Record<string, boolean>>({});
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [confirmDoc, setConfirmDoc] = useState<OnboardingDoc | null>(null);

  const empType = (row.employee.employment_type === "NR" ? "NR" : "R") as "NR" | "R";
  const requiredDocs = adminCfgQ.data?.required_docs?.[empType] ?? [];
  const docsByKey = new Map((docsQ.data ?? []).map((d) => [d.doc_key, d] as const));
  const extraDocs = (docsQ.data ?? []).filter((d) => !requiredDocs.some((r) => r.key === d.doc_key));
  const mergedDocRows: Array<{ key: string; label: string; doc: OnboardingDoc | undefined; required: boolean }> = [
    ...requiredDocs.map((r) => ({ key: r.key, label: r.label, doc: docsByKey.get(r.key), required: r.required !== false })),
    ...extraDocs.map((d) => ({ key: d.doc_key, label: d.doc_key, doc: d, required: false })),
  ];

  async function handleAdminUpload(file: File, doc_key: string) {
    setUploadingKey(doc_key);
    try {
      const created = await upload.mutateAsync({ file, doc_key, employee_id: empId });
      setConfirmDoc(created);
    } catch (e) {
      toast({ title: "Upload failed", description: (e as Error).message, variant: "destructive" });
    } finally {
      setUploadingKey(null);
    }
  }

  // Revoke the object URL when preview closes/changes to avoid leaks.
  useEffect(() => {
    return () => {
      if (preview?.blobUrl) URL.revokeObjectURL(preview.blobUrl);
    };
  }, [preview?.blobUrl]);


  async function viewDoc(id: string, name: string) {
    setPreviewLoadingId(id);
    try {
      const { url, mime_type } = await onboardingApi.getDocSignedUrl(id);
      // Fetch the file as a blob so we can render it via a same-origin
      // object URL. This avoids Chrome blocking cross-origin PDFs/files
      // inside iframes and "page has been blocked" errors.
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Could not download file (${res.status})`);
      const blob = await res.blob();
      const mime = mime_type || blob.type || "application/octet-stream";
      const bytes = mime === "application/pdf" ? await blob.arrayBuffer() : null;
      const blobUrl = URL.createObjectURL(blob);
      setPreview({ url, blobUrl, mime, name, bytes });
    } catch (e) {
      toast({ title: t("admin.toasts.couldNotOpen"), description: (e as Error).message, variant: "destructive" });
    } finally {
      setPreviewLoadingId(null);
    }
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-3xl max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("admin.review.header", { name: `${row.employee.first_name} ${row.employee.last_name}` })}</DialogTitle>
        </DialogHeader>

        <div className="space-y-6">
          <section>
            <h3 className="mb-2 text-sm font-semibold">{t("admin.review.documentsTitle")}</h3>
            {mergedDocRows.length === 0 && <p className="text-sm text-muted-foreground">{t("admin.review.noDocuments")}</p>}
            {mergedDocRows.map((rowItem) => {
              const d = rowItem.doc;
              const isUploading = uploadingKey === rowItem.key;
              const canUpload = !d || d.status !== "APPROVED";
              return (
                <div key={rowItem.key} className="flex flex-wrap items-center justify-between gap-2 border-t py-2">
                  <div className="min-w-0">
                    <div className="font-medium">
                      {rowItem.label}
                      {!rowItem.required && <span className="ml-2 text-xs text-muted-foreground">(optional)</span>}
                    </div>
                    <div className="text-xs text-muted-foreground truncate">{d?.original_name ?? "Not uploaded yet"}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {d ? (
                      <Badge className={d.status === "APPROVED" ? APPROVED_BADGE_CLASS : d.status === "REJECTED" ? "!bg-destructive !text-destructive-foreground" : "!bg-status-pending !text-status-pending-foreground"}>
                        {t(`common:status.${d.status}`, d.status)}
                      </Badge>
                    ) : (
                      <Badge variant="outline">Missing</Badge>
                    )}
                    <Label className={`cursor-pointer ${!canUpload || isUploading ? "pointer-events-none opacity-50" : ""}`}>
                      <input
                        type="file"
                        className="hidden"
                        accept="image/*,application/pdf"
                        disabled={!canUpload || isUploading}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.target.value = "";
                          if (f) handleAdminUpload(f, rowItem.key);
                        }}
                      />
                      <span className="inline-flex items-center rounded-md border bg-background px-2.5 py-1 text-xs hover:bg-muted">
                        {isUploading ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Upload className="mr-1 h-3 w-3" />}
                        {d ? "Replace" : "Upload"}
                      </span>
                    </Label>
                    {d && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => viewDoc(d.id, d.original_name ?? d.doc_key)}
                          disabled={previewLoadingId === d.id || !d.file_path}
                        >
                          {previewLoadingId === d.id && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}
                          {t("admin.review.view")}
                        </Button>
                        <Button
                          className={cn(APPROVED_BUTTON_CLASS)}
                          size="sm"
                          onClick={async () => {
                            if (reviewingDocs[d.id] || d.status === "APPROVED") return;
                            setReviewingDocs((prev) => ({ ...prev, [d.id]: true }));
                            try { await review.mutateAsync({ id: d.id, decision: "APPROVED" }); }
                            finally { setReviewingDocs((prev) => ({ ...prev, [d.id]: false })); }
                          }}
                          disabled={!!reviewingDocs[d.id] || d.status === "APPROVED"}
                        >
                          {reviewingDocs[d.id] && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}
                          {t("admin.review.approve")}
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={async () => {
                            if (reviewingDocs[d.id] || d.status === "REJECTED") return;
                            setReviewingDocs((prev) => ({ ...prev, [d.id]: true }));
                            try { await review.mutateAsync({ id: d.id, decision: "REJECTED" }); }
                            finally { setReviewingDocs((prev) => ({ ...prev, [d.id]: false })); }
                          }}
                          disabled={!!reviewingDocs[d.id] || d.status === "REJECTED"}
                        >
                          {reviewingDocs[d.id] && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}
                          {t("admin.review.reject")}
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </section>


          <section>
            <h3 className="mb-2 text-sm font-semibold">{t("admin.review.essentialsTitle")} <span className="text-xs font-normal text-muted-foreground">(optional)</span></h3>
            {(essQ.data ?? []).map((e) => (
              <div key={e.item_key} className="flex items-center justify-between border-t py-2">
                <span>{e.item_label}</span>
                <Button
                  size="sm"
                  variant={e.issued ? "outline" : "default"}
                  disabled={issue.isPending}
                  onClick={() =>
                    issue.mutate({ employee_id: empId, item_key: e.item_key, item_label: e.item_label, issued: !e.issued })
                  }
                >
                  {e.issued ? <><XCircle className="mr-1 h-4 w-4" />{t("admin.review.markNotIssued")}</> : <><CheckCircle2 className="mr-1 h-4 w-4" />{t("admin.review.markIssued")}</>}
                </Button>
              </div>
            ))}
          </section>

          <section className="space-y-2 rounded-md border bg-muted/30 p-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold">Video & quiz requirement</h3>
                <p className="text-xs text-muted-foreground">
                  {row.employee.is_legacy_employee
                    ? "Marked as a legacy employee at creation — videos are not required."
                    : statusQ.data?.videos_waived
                      ? `Waived by HR${statusQ.data.videos_waived_reason ? ` — "${statusQ.data.videos_waived_reason}"` : ""}.`
                      : `${statusQ.data?.progress?.videos?.passed ?? 0} of ${statusQ.data?.progress?.videos?.total ?? 0} videos passed.`}
                </p>
              </div>
              {row.employee.is_legacy_employee ? (
                <Badge variant="outline" className="border-accent/40 bg-accent/10">Legacy</Badge>
              ) : statusQ.data?.videos_waived ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={restoreVideos.isPending}
                  onClick={async () => {
                    try {
                      await restoreVideos.mutateAsync(empId);
                      toast({ title: "Video requirement restored" });
                    } catch (e) {
                      toast({ title: "Couldn't restore", description: (e as Error).message, variant: "destructive" });
                    }
                  }}
                >
                  {restoreVideos.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Restore requirement
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => { setWaiveReason(""); setShowWaiveDialog(true); }}
                >
                  Waive videos
                </Button>
              )}
            </div>
          </section>



          <section className="space-y-2">
            <h3 className="text-sm font-semibold">{t("admin.review.finalApproval")}</h3>
            <div className="text-xs text-muted-foreground">
              {t("admin.review.ready", { state: ready ? t("common:states.yes") : t("common:states.no"), status: currentStatus })}
            </div>
            {!isApproved && (
              <>
                <Label htmlFor="rej-reason" className="text-xs">{t("admin.review.rejectionReason")}</Label>
                <Input id="rej-reason" value={reason} onChange={(e) => setReason(e.target.value)} disabled={isRejected} />
              </>
            )}
            {!ready && !isApproved && !isRejected && (
              <div className="text-xs text-amber-600">{t("admin.review.notReadyHint", "Approve is enabled once all documents are approved and training videos are passed (or waived). Essentials are optional.")}</div>
            )}
          </section>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t("common:actions.close")}</Button>

          {/* Reject / Revoke-approval */}
          {isApproved ? (
            <Button
              variant="destructive"
              onClick={async () => {
                if (busy) return;
                setSubmitted(true);
                try { await revoke.mutateAsync(empId); toast({ title: t("admin.toasts.revoked", "Approval revoked") }); onClose(); }
                catch (e) { setSubmitted(false); toast({ title: t("admin.toasts.failed"), description: (e as Error).message, variant: "destructive" }); }
              }}
              disabled={busy}
            >
              {revoke.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{t("admin.review.revokeApproval", "Revoke approval")}
            </Button>
          ) : (
            <Button
              variant="destructive"
              onClick={async () => {
                if (busy) return;
                if (!reason.trim()) {
                  toast({ title: t("admin.toasts.reasonRequired"), variant: "destructive" });
                  return;
                }
                setSubmitted(true);
                try { await reject.mutateAsync({ employeeId: empId, reason }); toast({ title: t("admin.toasts.rejected") }); onClose(); }
                catch (e) { setSubmitted(false); toast({ title: t("admin.toasts.failed"), description: (e as Error).message, variant: "destructive" }); }
              }}
              disabled={busy || isRejected}
            >
              {reject.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{t("admin.review.reject")}
            </Button>
          )}

          {/* Approve / Revoke-rejection */}
          {isRejected ? (
            <Button
              onClick={async () => {
                if (busy) return;
                setSubmitted(true);
                try { await revoke.mutateAsync(empId); toast({ title: t("admin.toasts.revoked", "Rejection revoked") }); onClose(); }
                catch (e) { setSubmitted(false); toast({ title: t("admin.toasts.failed"), description: (e as Error).message, variant: "destructive" }); }
              }}
              disabled={busy}
            >
              {revoke.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{t("admin.review.revokeRejection", "Revoke rejection")}
            </Button>
          ) : (
            <Button
              className={cn(APPROVED_BUTTON_CLASS)}
              onClick={async () => {
                if (busy || isApproved) return;
                setSubmitted(true);
                try { await approve.mutateAsync(empId); toast({ title: t("admin.toasts.approved") }); onClose(); }
                catch (e) { setSubmitted(false); toast({ title: t("admin.toasts.cannotApprove"), description: (e as Error).message, variant: "destructive" }); }
              }}
              disabled={busy || !ready || isApproved}
            >
              {approve.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isApproved ? t("admin.review.approved", "Approved") : t("admin.review.approveOnboarding")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>

      {preview && (
        <Dialog open onOpenChange={() => setPreview(null)}>
          <DialogContent className="max-w-5xl max-h-[90dvh] overflow-hidden p-0">
            <DialogHeader className="px-4 pt-4">
              <DialogTitle className="truncate">{preview.name}</DialogTitle>
            </DialogHeader>
            <div className="flex items-center justify-between gap-2 px-4 pb-2">
              <span className="text-xs text-muted-foreground">{preview.mime}</span>
              <div className="flex items-center gap-3">
                <a
                  href={preview.blobUrl}
                  download={preview.name}
                  className="text-xs text-primary underline"
                >
                  {t("admin.review.download", "Download")}
                </a>
                <a
                  href={preview.blobUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-primary underline"
                >
                  {t("admin.review.openInNewTab", "Open in new tab")}
                </a>
              </div>
            </div>
            <div className="h-[75vh] w-full bg-muted">
              {preview.mime.startsWith("image/") ? (
                <img src={preview.blobUrl} alt={preview.name} className="h-full w-full object-contain" />
              ) : preview.mime === "application/pdf" && preview.bytes ? (
                <PdfPreview bytes={preview.bytes} name={preview.name} />
              ) : (
                <iframe src={preview.blobUrl} title={preview.name} className="h-full w-full border-0" />
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}

      {confirmDoc && (
        <AdminUploadConfirmDialog
          doc={confirmDoc}
          onView={() => viewDoc(confirmDoc.id, confirmDoc.original_name ?? confirmDoc.doc_key)}
          onClose={() => setConfirmDoc(null)}
          onApprove={async (note) => {
            await review.mutateAsync({ id: confirmDoc.id, decision: "APPROVED", comment: note });
            toast({ title: "Document approved", description: "Verified and approved by HR." });
            setConfirmDoc(null);
          }}
        />
      )}

      {showWaiveDialog && (
        <Dialog open onOpenChange={(o) => !o && setShowWaiveDialog(false)}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Waive video & quiz requirement</DialogTitle>
            </DialogHeader>
            <p className="text-sm text-muted-foreground">
              This employee will not need to watch onboarding videos or pass the quiz. Documents remain required. Essentials are optional.
            </p>
            <div className="space-y-2">
              <Label htmlFor="waive-reason" className="text-xs">Reason (required)</Label>
              <Textarea
                id="waive-reason"
                value={waiveReason}
                onChange={(e) => setWaiveReason(e.target.value)}
                placeholder="e.g. Existing employee migrated from previous HRMS"
                rows={3}
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowWaiveDialog(false)}>Cancel</Button>
              <Button
                disabled={waiveReason.trim().length < 3 || waiveVideos.isPending}
                onClick={async () => {
                  try {
                    await waiveVideos.mutateAsync({ employeeId: empId, reason: waiveReason.trim() });
                    toast({ title: "Videos waived", description: "This employee no longer needs to complete the video training." });
                    setShowWaiveDialog(false);
                  } catch (e) {
                    toast({ title: "Couldn't waive", description: (e as Error).message, variant: "destructive" });
                  }
                }}
              >
                {waiveVideos.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Confirm waiver
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </Dialog>

  );
}

function AdminUploadConfirmDialog({
  doc, onView, onClose, onApprove,
}: {
  doc: OnboardingDoc;
  onView: () => void;
  onClose: () => void;
  onApprove: (note: string) => Promise<void>;
}) {
  const [verified, setVerified] = useState(false);
  const [note, setNote] = useState("Uploaded and verified by HR.");
  const [submitting, setSubmitting] = useState(false);

  const sizeKb = doc.size_bytes ? Math.max(1, Math.round(doc.size_bytes / 1024)) : null;

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Verify before approving</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <div className="rounded-md border bg-muted/30 p-3">
            <div className="font-medium">{doc.doc_key}</div>
            <div className="truncate text-xs text-muted-foreground">{doc.original_name ?? "—"}</div>
            <div className="mt-1 text-xs text-muted-foreground">
              {doc.mime_type ?? "unknown"}{sizeKb ? ` · ${sizeKb} KB` : ""}
            </div>
            <Button size="sm" variant="outline" className="mt-2" onClick={onView}>
              Preview file
            </Button>
          </div>
          <label className="flex items-start gap-2">
            <Checkbox checked={verified} onCheckedChange={(v) => setVerified(v === true)} className="mt-0.5" />
            <span className="text-sm">
              I have personally verified this document is correct and complete on behalf of the employee.
            </span>
          </label>
          <div className="space-y-1">
            <Label htmlFor="hr-note" className="text-xs">Attestation note (saved to audit trail)</Label>
            <Textarea
              id="hr-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={submitting}>Keep as Pending</Button>
          <Button
            className={cn(APPROVED_BUTTON_CLASS)}
            disabled={!verified || submitting}
            onClick={async () => {
              setSubmitting(true);
              try { await onApprove(note.trim() || "Verified by HR."); }
              catch (e) {
                toast({ title: "Could not approve", description: (e as Error).message, variant: "destructive" });
                setSubmitting(false);
              }
            }}
          >
            {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Approve now
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}


function PdfPreview({ bytes, name }: { bytes: ArrayBuffer; name: string }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [pages, setPages] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const urls: string[] = [];

    async function renderPdf() {
      try {
        setPages([]);
        setError(null);
        const pdf = await pdfjsLib.getDocument({ data: bytes.slice(0) }).promise;
        const width = Math.min(containerRef.current?.clientWidth ?? 900, 1100) - 32;

        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
          if (cancelled) break;
          const page = await pdf.getPage(pageNumber);
          const baseViewport = page.getViewport({ scale: 1 });
          const scale = Math.max(0.8, Math.min(2, width / baseViewport.width));
          const viewport = page.getViewport({ scale });
          const canvas = document.createElement("canvas");
          const context = canvas.getContext("2d");
          if (!context) throw new Error("PDF canvas is not available");
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          await page.render({ canvasContext: context, viewport }).promise;
          const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
          if (!blob) throw new Error("Could not render PDF page");
          const url = URL.createObjectURL(blob);
          urls.push(url);
          if (!cancelled) setPages((prev) => [...prev, url]);
        }
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      }
    }

    renderPdf();

    return () => {
      cancelled = true;
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [bytes]);

  if (error) {
    return <div className="flex h-full items-center justify-center p-6 text-sm text-destructive">{error}</div>;
  }

  return (
    <div ref={containerRef} className="h-full overflow-auto p-4">
      {pages.length === 0 ? (
        <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Rendering document…
        </div>
      ) : (
        <div className="mx-auto flex max-w-5xl flex-col gap-4">
          {pages.map((src, index) => (
            <img key={src} src={src} alt={`${name} page ${index + 1}`} className="mx-auto w-full max-w-full rounded-sm border bg-background shadow-xs" />
          ))}
        </div>
      )}
    </div>
  );
}
