import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  Loader2,
  Pencil,
  Trash2,
  Upload,
  Wand2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { OptionsSelect } from "@/components/common/OptionsSelect";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  downloadCsvTemplate,
  downloadXlsxTemplate,
  parseFile,
  validateRows,
  downloadCredentialsCsv,
  BULK_COLUMNS,
  type RawRow,
  type ResolvedRow,
} from "@/lib/bulkTemplate";
import {
  useEmployees,
  useLocations,
  useBusinessFunctions,
  useRoles,
  useEmploymentTypes,
} from "@/features/employees";
import {
  useBulkImportEmployees,
  type ImportSummary,
  DEFAULT_EMAIL_PASSWORD,
} from "@/features/employees/useBulkImportEmployees";

type Step = "template" | "upload" | "preview" | "importing" | "done";

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}

export function BulkUploadDialog({ open, onOpenChange }: Props) {
  const { t } = useTranslation(["employees", "common"]);
  const [step, setStep] = useState<Step>("template");
  const [fileName, setFileName] = useState<string>("");
  const [rows, setRows] = useState<ResolvedRow[]>([]);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [editor, setEditor] = useState<{ rowIndex: number; draft: Record<string, string> } | null>(
    null,
  );

  const locationsQ = useLocations();
  const bfQ = useBusinessFunctions();
  const rolesQ = useRoles();
  const typesQ = useEmploymentTypes();
  const employeesQ = useEmployees({ includeArchived: false });

  const importMut = useBulkImportEmployees();

  const ctxReady =
    !!locationsQ.data && !!bfQ.data && !!rolesQ.data && !!typesQ.data && !!employeesQ.data;


  function revalidate(rs: ResolvedRow[]): ResolvedRow[] {
    if (!ctxReady) return rs;
    const raws: RawRow[] = rs.map((r) => ({ rowIndex: r.rowIndex, raw: r.raw }));
    return validateRows(raws, {
      locations: locationsQ.data!,
      businessFunctions: bfQ.data!,
      employees: employeesQ.data!,
      roles: rolesQ.data!,
      employmentTypes: typesQ.data!,
    });
  }

  function saveEditor() {
    if (!editor) return;
    const next = rows.map((r) =>
      r.rowIndex === editor.rowIndex ? { ...r, raw: { ...editor.draft } } : r,
    );
    setRows(revalidate(next));
    setEditor(null);
  }

  function deleteRow(rowIndex: number) {
    setRows((rs) => rs.filter((r) => r.rowIndex !== rowIndex));
  }

  function openEditor(r: ResolvedRow) {
    setEditor({ rowIndex: r.rowIndex, draft: { ...r.raw } });
  }

  function fixNextError() {
    const next = rows.find((r) => r.errors.length > 0);
    if (next) openEditor(next);
  }




  const stats = useMemo(() => {
    const ready = rows.filter((r) => r.errors.length === 0).length;
    const errored = rows.length - ready;
    return { ready, errored, total: rows.length };
  }, [rows]);

  function reset() {
    setStep("template");
    setFileName("");
    setRows([]);
    setSummary(null);
    setParseError(null);
  }

  function close() {
    if (importMut.isPending) return;
    onOpenChange(false);
    setTimeout(reset, 200);
  }

  async function handleFile(file: File) {
    setParseError(null);
    setFileName(file.name);
    try {
      const raw: RawRow[] = await parseFile(file);
      if (!raw.length) {
        setParseError("File has no data rows.");
        return;
      }
      if (!ctxReady) {
        setParseError("Reference data still loading — try again in a moment.");
        return;
      }
      const validated = validateRows(raw, {
        locations: locationsQ.data!,
        businessFunctions: bfQ.data!,
        employees: employeesQ.data!,
        roles: rolesQ.data!,
        employmentTypes: typesQ.data!,
      });
      setRows(validated);
      setStep("preview");
    } catch (e) {
      setParseError(e instanceof Error ? e.message : String(e));
    }
  }

  async function runImport() {
    setStep("importing");
    try {
      const result = await importMut.mutateAsync(rows);
      setSummary(result);
      setStep("done");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
      setStep("preview");
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>{t("employees:bulkUpload.title", "Bulk upload employees")}</DialogTitle>
          <DialogDescription>
            {t(
              "employees:bulkUpload.desc",
              "Upload a CSV or Excel file to create many employees at once. We'll validate every row and show credentials at the end.",
            )}
          </DialogDescription>
        </DialogHeader>

        {step === "template" && (
          <div className="space-y-4">
            <div className="rounded-md border bg-muted/40 p-4 text-sm">
              <div className="mb-2 font-medium">
                {t("employees:bulkUpload.step1Title", "Step 1 — Download template")}
              </div>
              <p className="text-muted-foreground">
                Columns must match the HR operations sheet: <strong>S.No, Name, Designation, Location, Phone, Employment Type, Date of Joining, Business Department, Sub Department, Category, Reporting to, Final Authorized Person</strong>. Dates accept <code>DD.MM.YYYY</code>. Role permission is taken from <strong>Category</strong> — but if <strong>Designation</strong> is HR, the role is forced to HR. Every employee gets a Code + PIN login; reporting manager is linked from the profile afterward.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => downloadCsvTemplate()}>
                <Download className="mr-2 h-4 w-4" /> CSV template
              </Button>
              <Button variant="outline" onClick={() => downloadXlsxTemplate()}>
                <Download className="mr-2 h-4 w-4" /> Excel template
              </Button>
            </div>
            <DialogFooter>
              <Button variant="ghost" onClick={close}>
                {t("common:actions.cancel", "Cancel")}
              </Button>
              <Button onClick={() => setStep("upload")}>
                {t("employees:bulkUpload.next", "Next: Upload file")}
              </Button>
            </DialogFooter>
          </div>
        )}

        {step === "upload" && (
          <div className="space-y-4">
            <label
              className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-md border-2 border-dashed border-muted-foreground/30 p-10 text-center text-sm transition hover:bg-muted/40"
            >
              <Upload className="h-8 w-8 text-muted-foreground" />
              <div className="font-medium">
                {t("employees:bulkUpload.dropHint", "Click to choose a .csv or .xlsx file")}
              </div>
              {fileName && (
                <div className="text-xs text-muted-foreground">{fileName}</div>
              )}
              <input
                type="file"
                accept=".csv,.xlsx,.xls"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFile(f);
                }}
              />
            </label>
            {parseError && (
              <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                <AlertCircle className="mt-0.5 h-4 w-4" />
                {parseError}
              </div>
            )}
            {!ctxReady && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3 w-3 animate-spin" /> Loading reference data…
              </div>
            )}
            <DialogFooter>
              <Button variant="ghost" onClick={() => setStep("template")}>
                {t("common:actions.back", "Back")}
              </Button>
            </DialogFooter>
          </div>
        )}

        {step === "preview" && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Badge variant="outline">
                <FileSpreadsheet className="mr-1 h-3 w-3" />
                {fileName}
              </Badge>
              <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
                {stats.ready} ready
              </Badge>
              {stats.errored > 0 && (
                <Badge variant="destructive">{stats.errored} with errors</Badge>
              )}
              <span className="text-muted-foreground">· {stats.total} total</span>
            </div>

            <ScrollArea className="h-[360px] rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12">#</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Login</TableHead>
                    <TableHead>Location</TableHead>
                    <TableHead>Issues</TableHead>
                    <TableHead className="w-24 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={r.rowIndex}>
                      <TableCell className="text-xs text-muted-foreground">
                        {r.rowIndex}
                      </TableCell>
                      <TableCell>
                        {r.errors.length === 0 ? (
                          r.warnings.length ? (
                            <Badge variant="outline" className="border-amber-500 text-amber-700">
                              Warning
                            </Badge>
                          ) : (
                            <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
                              Ready
                            </Badge>
                          )
                        ) : (
                          <Badge variant="destructive">Error</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-sm">
                        {r.raw["Name"] || "—"}
                      </TableCell>
                      <TableCell className="text-xs">
                        <span className="text-muted-foreground">Code + PIN (auto)</span>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {r.raw["Location"] || "—"}
                      </TableCell>
                      <TableCell className="text-xs">
                        {r.errors.length > 0 && (
                          <div className="text-destructive">{r.errors.join("; ")}</div>
                        )}
                        {r.warnings.length > 0 && (
                          <div className="text-amber-700">{r.warnings.join("; ")}</div>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            size="icon"
                            variant={r.errors.length ? "default" : "ghost"}
                            className="h-7 w-7"
                            onClick={() => openEditor(r)}
                            title="Edit row"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-destructive hover:text-destructive"
                            onClick={() => deleteRow(r.rowIndex)}
                            title="Delete row"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ScrollArea>

            <p className="text-xs text-muted-foreground">
              Rows with errors will be skipped — click the pencil to fix them inline. Every
              employee is set up with APM-code login and the default PIN{" "}
              <code className="rounded-sm bg-muted px-1">{DEFAULT_EMAIL_PASSWORD}</code>. They'll
              be forced to pick their own 4-digit PIN on their first sign-in.
            </p>

            <DialogFooter className="gap-2 sm:gap-2">
              <Button variant="ghost" onClick={() => setStep("upload")}>
                {t("common:actions.back", "Back")}
              </Button>
              {stats.errored > 0 && (
                <Button variant="outline" onClick={fixNextError}>
                  <Wand2 className="mr-2 h-4 w-4" /> Fix next error ({stats.errored})
                </Button>
              )}
              <Button onClick={runImport} disabled={stats.ready === 0}>
                {t("employees:bulkUpload.import", "Import {{n}} employees", {
                  n: stats.ready,
                })}
              </Button>
            </DialogFooter>
          </div>
        )}

        {step === "importing" && (
          <div className="space-y-4 py-6">
            <div className="flex items-center gap-2 text-sm">
              <Loader2 className="h-4 w-4 animate-spin" />
              Importing {importMut.progress.done} / {importMut.progress.total}
              {importMut.progress.current && (
                <span className="text-muted-foreground">· {importMut.progress.current}</span>
              )}
            </div>
            <Progress
              value={
                importMut.progress.total
                  ? (importMut.progress.done / importMut.progress.total) * 100
                  : 0
              }
            />
          </div>
        )}

        {step === "done" && summary && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              <span className="font-medium">
                {summary.credentials.length} created
              </span>
              {summary.failures.length > 0 && (
                <Badge variant="destructive">{summary.failures.length} failed</Badge>
              )}
            </div>

            <div className="rounded-md border border-amber-400/50 bg-amber-50/60 p-3 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
              Share these credentials securely with each employee. Email users should change
              their password and Code + PIN users should change their PIN on first login.
            </div>

            <ScrollArea className="h-[300px] rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Code</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead>Login</TableHead>
                    <TableHead>Password / PIN</TableHead>
                    <TableHead className="w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {summary.credentials.map((c) => (
                    <TableRow key={c.employee_code}>
                      <TableCell className="font-mono text-xs">{c.employee_code}</TableCell>
                      <TableCell className="text-sm">{c.name}</TableCell>
                      <TableCell className="text-xs uppercase text-muted-foreground">
                        {c.login_kind === "email" ? "Email" : "Code + PIN"}
                      </TableCell>
                      <TableCell className="font-mono text-xs">{c.identifier}</TableCell>
                      <TableCell className="font-mono text-xs">{c.secret}</TableCell>
                      <TableCell>
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => {
                            navigator.clipboard.writeText(
                              `${c.identifier}\n${c.secret}`,
                            );
                            toast.success("Copied");
                          }}
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ScrollArea>

            {summary.failures.length > 0 && (
              <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-xs">
                <div className="mb-1 font-medium text-destructive">Failed rows</div>
                <ul className="space-y-1">
                  {summary.failures.map((f) => (
                    <li key={f.rowIndex} className="flex items-start gap-2">
                      <X className="mt-0.5 h-3 w-3 text-destructive" />
                      <span>
                        Row {f.rowIndex} — {f.name}: {f.message}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => downloadCredentialsCsv(summary.credentials)}
                disabled={summary.credentials.length === 0}
              >
                <Download className="mr-2 h-4 w-4" /> Download credentials (CSV)
              </Button>
              <Button onClick={close}>{t("common:actions.done", "Done")}</Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>

      <Sheet open={!!editor} onOpenChange={(o) => !o && setEditor(null)}>
        <SheetContent side="right" className="w-full sm:max-w-lg overflow-y-auto">
          {editor && (() => {
            const original = rows.find((r) => r.rowIndex === editor.rowIndex);
            const setField = (k: string, v: string) =>
              setEditor({ ...editor, draft: { ...editor.draft, [k]: v } });
            const d = editor.draft;
            return (
              <>
                <SheetHeader>
                  <SheetTitle>Fix row #{editor.rowIndex}</SheetTitle>
                  <SheetDescription>
                    Update the fields below. We'll re-validate when you save.
                  </SheetDescription>
                </SheetHeader>

                {original && original.errors.length > 0 && (
                  <div className="mt-3 rounded-md border border-destructive/40 bg-destructive/10 p-2 text-xs text-destructive">
                    {original.errors.join("; ")}
                  </div>
                )}

                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="space-y-1 col-span-2">
                    <Label>Name *</Label>
                    <Input value={d["Name"] ?? ""} onChange={(e) => setField("Name", e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label>Designation</Label>
                    <Input value={d["Designation"] ?? ""} onChange={(e) => setField("Designation", e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label>Phone *</Label>
                    <Input value={d["Phone"] ?? ""} onChange={(e) => setField("Phone", e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label>Date of Joining *</Label>
                    <Input
                      placeholder="DD.MM.YYYY"
                      value={d["Date of Joining"] ?? ""}
                      onChange={(e) => setField("Date of Joining", e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Employment Type *</Label>
                    <OptionsSelect
                      value={(d["Employment Type"] ?? "").toUpperCase()}
                      onValueChange={(v) => setField("Employment Type", v)}
                      options={typesQ.data?.map((o) => ({ value: o.value.toUpperCase(), label: o.label }))}
                      isLoading={typesQ.isLoading}
                      placeholder="Select type"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Category (role) *</Label>
                    <Input
                      placeholder="Manager / Individual Contributor / HR / …"
                      value={d["Category"] ?? ""}
                      onChange={(e) => setField("Category", e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Location *</Label>
                    <Select
                      value={d["Location"] ?? ""}
                      onValueChange={(v) => setField("Location", v)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select location" />
                      </SelectTrigger>
                      <SelectContent>
                        {(locationsQ.data ?? []).map((l) => (
                          <SelectItem key={l.id} value={l.name}>{l.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label>Business Department *</Label>
                    <Select
                      value={d["Business Department"] ?? ""}
                      onValueChange={(v) => setField("Business Department", v)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select vertical" />
                      </SelectTrigger>
                      <SelectContent>
                        {(bfQ.data ?? []).map((b) => (
                          <SelectItem key={b.id} value={b.name}>{b.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label>Sub Department</Label>
                    <Input value={d["Sub Department"] ?? ""} onChange={(e) => setField("Sub Department", e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label>Reporting to</Label>
                    <Input value={d["Reporting to"] ?? ""} onChange={(e) => setField("Reporting to", e.target.value)} />
                  </div>
                  <div className="space-y-1 col-span-2">
                    <Label>Final Authorized Person</Label>
                    <Input value={d["Final Authorized Person"] ?? ""} onChange={(e) => setField("Final Authorized Person", e.target.value)} />
                  </div>
                </div>

                <SheetFooter className="mt-6 gap-2">
                  <Button variant="ghost" onClick={() => setEditor(null)}>Cancel</Button>
                  <Button onClick={saveEditor}>Save &amp; revalidate</Button>
                </SheetFooter>
              </>
            );
          })()}
        </SheetContent>
      </Sheet>
    </Dialog>
  );
}
