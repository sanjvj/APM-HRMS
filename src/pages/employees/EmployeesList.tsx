import { useEffect, useMemo, useState } from "react";
import { Link } from "@/lib/router-compat";
import { AlertTriangle, Archive, ArchiveRestore, LayoutGrid, List as ListIcon, Loader2, MailQuestion, Plus, Search, Trash2, Upload, UserPlus2, Users } from "lucide-react";
import { BulkUploadDialog } from "@/components/employees/BulkUploadDialog";
import { EmployeeCard } from "@/components/employees/EmployeeCard";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent } from "@/components/ui/card";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { AsyncBoundary } from "@/components/common/AsyncBoundary";
import { OptionsSelect } from "@/components/common/OptionsSelect";
import { EmployeesBulkBar } from "@/components/employees/EmployeesBulkBar";
import {
  useEmployees,
  useLocations,
  useBusinessFunctions,
  useRoles,
  useEmployeeStatuses,
  useUnlinkedAuthUsers,
  useRestoreEmployee,
  useClearAllUnlinkedAuthUsers,
} from "@/features/employees";
import { useModulePermissions, useHasRole } from "@/features/auth";
import { useIsMobile } from "@/hooks/use-mobile";
import { toAppError } from "@/lib/errors";
import type { AppRole, EmploymentStatus } from "@/types/domain";
import { LoginTypeBadge, computeLoginType } from "@/components/employees/LoginTypeBadge";
import { roleBadgeClass, departmentBadgeClass, neutralBadgeClass } from "@/lib/employeeColors";

import { EmployeeAnalyticsHeader } from "@/components/employees/EmployeeAnalyticsHeader";


export default function EmployeesList() {
  const { t } = useTranslation(["employees", "common"]);
  const { can } = useModulePermissions("employees");
  const canCreate = can("create");
  const canManage = can("edit");
  const isSuperAdmin = useHasRole("MD");
  const unlinkedQ = useUnlinkedAuthUsers(canManage);
  const pendingCount = unlinkedQ.data?.length ?? 0;
  const clearAllMut = useClearAllUnlinkedAuthUsers();
  const [confirmClear, setConfirmClear] = useState(false);

  const [showArchived, setShowArchived] = useState(false);
  const [locationId, setLocationId] = useState<string>("ALL");
  const [intendedRole, setIntendedRole] = useState<string>("ALL");
  const [status, setStatus] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [restoreId, setRestoreId] = useState<string | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [viewMode, setViewMode] = useState<"list" | "cards">(() => {
    if (typeof window === "undefined") return "list";
    return (localStorage.getItem("employees.viewMode") as "list" | "cards") ?? "list";
  });
  useEffect(() => {
    if (typeof window !== "undefined") localStorage.setItem("employees.viewMode", viewMode);
  }, [viewMode]);
  const isMobile = useIsMobile();
  const effectiveViewMode = isMobile ? "cards" : viewMode;

  // If a non-super-admin somehow toggles, force it off.
  useEffect(() => { if (!isSuperAdmin && showArchived) setShowArchived(false); }, [isSuperAdmin, showArchived]);

  const filters = useMemo(
    () => ({
      locationId: locationId === "ALL" ? null : locationId,
      intendedRole: intendedRole === "ALL" ? null : (intendedRole as AppRole),
      status: status === "ALL" ? null : (status as EmploymentStatus),
      search: search || null,
      includeArchived: showArchived,
    }),
    [locationId, intendedRole, status, search, showArchived],
  );


  const employeesQ = useEmployees(filters);
  const filteredData = useMemo(() => {
    const all = employeesQ.data ?? [];
    return onlyMissing ? all.filter((e) => !e.off_preference) : all;
  }, [employeesQ.data, onlyMissing]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  useEffect(() => { setSelected(new Set()); }, [locationId, intendedRole, status, search, showArchived]);
  const restoreMut = useRestoreEmployee();
  const rowIds = useMemo(() => filteredData.map((e) => e.id), [filteredData]);
  const allSelected = rowIds.length > 0 && rowIds.every((id) => selected.has(id));
  const someSelected = !allSelected && rowIds.some((id) => selected.has(id));
  function toggleAll() {
    setSelected((prev) => {
      if (allSelected) {
        const next = new Set(prev);
        rowIds.forEach((id) => next.delete(id));
        return next;
      }
      const next = new Set(prev);
      rowIds.forEach((id) => next.add(id));
      return next;
    });
  }
  function toggleOne(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  const locationsQ = useLocations();
  const businessFunctionsQ = useBusinessFunctions();
  const departmentName = (bid: string | null | undefined) =>
    bid ? (businessFunctionsQ.data ?? []).find((b) => b.id === bid)?.name ?? null : null;
  const rolesQ = useRoles();
  const statusesQ = useEmployeeStatuses();

  const locationOptions = useMemo(
    () => (locationsQ.data ?? []).map((l) => ({ value: l.id, label: l.name })),
    [locationsQ.data],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">{t("employees:list.title")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("employees:list.subtitle")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isSuperAdmin && (
            <Button
              variant={showArchived ? "default" : "outline"}
              onClick={() => setShowArchived((v) => !v)}
            >
              {showArchived ? (
                <><Users className="mr-2 h-4 w-4" /> {t("employees:list.viewActive", "View active")}</>
              ) : (
                <><Archive className="mr-2 h-4 w-4" /> {t("employees:list.viewArchived", "Archived")}</>
              )}
            </Button>
          )}
          {canManage && (
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className="relative">
                  <MailQuestion className="mr-2 h-4 w-4" />
                  {t("employees:list.pendingSignups")}
                  {pendingCount > 0 && (
                    <Badge className="ml-2 bg-accent text-accent-foreground hover:bg-accent">
                      {pendingCount}
                    </Badge>
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-96 p-0">
                <div className="flex items-start justify-between gap-2 border-b p-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium">{t("employees:list.pendingTitle")}</div>
                    <p className="text-xs text-muted-foreground">
                      {t("employees:list.pendingHelp")}
                    </p>
                  </div>
                  {isSuperAdmin && pendingCount > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 shrink-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
                      onClick={() => setConfirmClear(true)}
                      disabled={clearAllMut.isPending}
                    >
                      {clearAllMut.isPending ? (
                        <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="mr-1 h-3.5 w-3.5" />
                      )}
                      Clear all
                    </Button>
                  )}
                </div>
                <div className="max-h-80 overflow-y-auto p-2">
                  {unlinkedQ.isLoading ? (
                    <div className="flex items-center justify-center gap-2 p-6 text-xs text-muted-foreground">
                      <Loader2 className="h-3 w-3 animate-spin" /> {t("common:states.loading")}
                    </div>
                  ) : pendingCount === 0 ? (
                    <div className="p-6 text-center text-xs text-muted-foreground">
                      {t("employees:list.noUnlinked")}
                    </div>
                  ) : (
                    <ul className="space-y-1">
                      {(unlinkedQ.data ?? []).map((u) => {
                        const params = new URLSearchParams({ authUserId: u.id });
                        if (u.email) params.set("email", u.email);
                        return (
                          <li key={u.id}>
                            <Link
                              to={`/employees/new?${params.toString()}`}
                              className="flex items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-muted"
                            >
                              <div className="min-w-0">
                                <div className="truncate font-medium">{u.email ?? t("employees:list.noEmail")}</div>
                                <div className="text-xs text-muted-foreground">
                                  {t("employees:list.signedUpOn", { date: new Date(u.created_at).toLocaleDateString() })}
                                </div>
                              </div>
                              <Plus className="h-4 w-4 shrink-0 text-muted-foreground" />
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </PopoverContent>
            </Popover>
          )}
          {canCreate && (
            <>
              <Button variant="outline" onClick={() => setBulkOpen(true)}>
                <Upload className="mr-2 h-4 w-4" /> {t("employees:list.bulkUpload", "Bulk upload")}
              </Button>
              <Button asChild>
                <Link to="/employees/new">
                  <Plus className="mr-2 h-4 w-4" /> {t("employees:list.newEmployee")}
                </Link>
              </Button>
            </>
          )}
        </div>
      </div>

      {canManage && (
        <EmployeeAnalyticsHeader
          employees={employeesQ.data ?? []}
          loading={employeesQ.isLoading}
        />
      )}

      <div className="flex flex-col gap-2 rounded-md border bg-card px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-4">
        <h2 className="text-sm font-semibold">List and card view</h2>
        <ToggleGroup
          type="single"
          value={viewMode}
          onValueChange={(v) => v && setViewMode(v as "list" | "cards")}
          variant="outline"
          size="sm"
          className="w-full sm:w-auto"
        >
          <ToggleGroupItem value="list" aria-label="List view" className="flex-1 gap-1.5 sm:flex-none">
            <ListIcon className="h-4 w-4" /> List
          </ToggleGroupItem>
          <ToggleGroupItem value="cards" aria-label="Card view" className="flex-1 gap-1.5 sm:flex-none">
            <LayoutGrid className="h-4 w-4" /> Cards
          </ToggleGroupItem>
        </ToggleGroup>
      </div>

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative md:col-span-1">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("employees:list.searchPlaceholder")}
              className="pl-8"
            />
          </div>
          <OptionsSelect
            value={locationId}
            onValueChange={setLocationId}
            options={locationOptions}
            isLoading={locationsQ.isLoading}
            isError={locationsQ.isError}
            leading={{ value: "ALL", label: t("employees:list.allLocations") }}
            placeholder={t("employees:list.location")}
          />
          <OptionsSelect
            value={intendedRole}
            onValueChange={setIntendedRole}
            options={rolesQ.data}
            isLoading={rolesQ.isLoading}
            isError={rolesQ.isError}
            leading={{ value: "ALL", label: t("employees:list.allRoles") }}
            placeholder={t("employees:list.role")}
          />
          <OptionsSelect
            value={status}
            onValueChange={setStatus}
            options={statusesQ.data}
            isLoading={statusesQ.isLoading}
            isError={statusesQ.isError}
            leading={{ value: "ALL", label: t("employees:list.allStatuses") }}
            placeholder={t("employees:list.status")}
          />
        </CardContent>
      </Card>

      {showArchived ? (
        <div className="flex items-center gap-2 rounded-md border border-dashed bg-muted/40 p-3 text-sm text-muted-foreground">
          <Archive className="h-4 w-4" />
          {t("employees:list.archivedBanner", "Showing archived (soft-deleted) employees. Only Super Admins can see and restore these records.")}
        </div>
      ) : (
        <>
          {(() => {
            const allRows = employeesQ.data ?? [];
            const missingCount = allRows.filter((e) => !e.off_preference).length;
            if (missingCount === 0 && !onlyMissing) return null;
            return (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-500/40 bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4" />
                  <span>
                    <strong>{missingCount}</strong> employee{missingCount === 1 ? "" : "s"} missing an off preference — they can’t submit monthly leaves until it’s set.
                  </span>
                </div>
                <Button
                  size="sm"
                  variant={onlyMissing ? "default" : "outline"}
                  onClick={() => setOnlyMissing((v) => !v)}
                >
                  {onlyMissing ? "Show all" : "View only these"}
                </Button>
              </div>
            );
          })()}
          <EmployeesBulkBar
            selectedIds={Array.from(selected)}
            clearSelection={() => setSelected(new Set())}
          />
        </>
      )}

      <AsyncBoundary
        isLoading={employeesQ.isLoading}
        isError={employeesQ.isError}
        data={filteredData}
        isEmpty={(d) => d.length === 0}
        emptyFallback={
          <Card>
            <div className="flex flex-col items-center gap-2 p-10 text-center text-sm text-muted-foreground">
              <UserPlus2 className="h-8 w-8" />
              <div>{onlyMissing ? "No employees missing policy data." : t("employees:list.noMatches")}</div>
              {canCreate && !onlyMissing && (
                <Button variant="link" asChild><Link to="/employees/new">{t("employees:list.createFirst")}</Link></Button>
              )}
            </div>
          </Card>
        }
      >
        {(rows) =>
          effectiveViewMode === "cards" ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {rows.map((e) => (
                <EmployeeCard
                  key={e.id}
                  employee={e}
                  departmentName={departmentName(e.business_function_id)}
                  selected={selected.has(e.id)}
                  onToggleSelect={toggleOne}
                  canManage={canManage}
                  showArchived={showArchived}
                  isSuperAdmin={isSuperAdmin}
                  onRestore={setRestoreId}
                />
              ))}
            </div>
          ) : (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    {canManage && !showArchived && (
                      <TableHead className="w-10">
                        <Checkbox
                          checked={allSelected ? true : someSelected ? "indeterminate" : false}
                          onCheckedChange={toggleAll}
                          aria-label="Select all"
                        />
                      </TableHead>
                    )}
                    <TableHead>{t("employees:list.th.code")}</TableHead>
                    <TableHead>{t("employees:list.th.name")}</TableHead>
                    <TableHead className="hidden md:table-cell">{t("employees:list.th.email")}</TableHead>
                    <TableHead className="hidden md:table-cell">{t("employees:list.th.designation")}</TableHead>
                    <TableHead>{t("employees:list.th.status")}</TableHead>
                    <TableHead>{t("employees:list.th.type")}</TableHead>
                    <TableHead>Login</TableHead>

                    <TableHead className="hidden lg:table-cell">Policy</TableHead>
                    <TableHead className="hidden lg:table-cell">Off pref.</TableHead>
                    <TableHead className="hidden lg:table-cell">Department</TableHead>
                    <TableHead>Role</TableHead>
                    {showArchived && isSuperAdmin && (
                      <TableHead className="text-right">{t("employees:list.th.actions", "Actions")}</TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((e) => (
                    <TableRow key={e.id} data-state={selected.has(e.id) ? "selected" : undefined}>
                      {canManage && !showArchived && (
                        <TableCell className="w-10" onClick={(ev) => ev.stopPropagation()}>
                          <Checkbox
                            checked={selected.has(e.id)}
                            onCheckedChange={() => toggleOne(e.id)}
                            aria-label={`Select ${e.first_name} ${e.last_name}`}
                          />
                        </TableCell>
                      )}
                      <TableCell className="font-mono text-sm">
                        <Link to={`/employees/${e.id}`} className="hover:underline">{e.employee_code}</Link>
                      </TableCell>
                      <TableCell>
                        <Link to={`/employees/${e.id}`} className="font-medium hover:underline">
                          {e.first_name} {e.last_name}
                        </Link>
                      </TableCell>
                      <TableCell className="hidden text-sm text-muted-foreground md:table-cell">{e.email ?? "—"}</TableCell>
                      <TableCell className="hidden text-sm text-muted-foreground md:table-cell">{e.designation ?? "—"}</TableCell>
                      <TableCell><Badge className={neutralBadgeClass}>{e.status}</Badge></TableCell>
                      <TableCell><Badge className={neutralBadgeClass}>{e.employment_type}</Badge></TableCell>
                      <TableCell>
                        <LoginTypeBadge type={computeLoginType(e)} compact />
                      </TableCell>
                      <TableCell className="hidden lg:table-cell text-sm text-muted-foreground">
                        {e.policy_type ?? <span className="text-muted-foreground">—</span>}
                      </TableCell>
                      <TableCell className="hidden lg:table-cell text-sm text-muted-foreground">
                        {e.off_preference === "MONTHLY_LEAVE" ? (
                          <Badge className={neutralBadgeClass}>Monthly leave</Badge>
                        ) : e.off_preference === "WEEKLY_OFF" ? (
                          <Badge className={neutralBadgeClass}>Weekly off</Badge>
                        ) : (
                          <span className="text-muted-foreground">Not set</span>
                        )}
                      </TableCell>
                      <TableCell className="hidden lg:table-cell">
                        {departmentName(e.business_function_id) ? (
                          <Badge className={departmentBadgeClass(departmentName(e.business_function_id)!)}>
                            {departmentName(e.business_function_id)}
                          </Badge>
                        ) : (
                          <span className="text-muted-foreground">Not set</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {e.intended_role ? (
                          <Badge className={roleBadgeClass(e.intended_role)}>{e.intended_role}</Badge>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      {showArchived && isSuperAdmin && (
                        <TableCell className="text-right" onClick={(ev) => ev.stopPropagation()}>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={restoreMut.isPending}
                            onClick={() => setRestoreId(e.id)}
                          >
                            <ArchiveRestore className="mr-2 h-4 w-4" />
                            {t("employees:list.restore", "Restore")}
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              </div>
            </Card>
          )
        }
      </AsyncBoundary>

      <AlertDialog open={!!restoreId} onOpenChange={(open) => !open && setRestoreId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("employees:list.restoreConfirmTitle", "Restore employee?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                "employees:list.restoreConfirmDesc",
                "This will bring the archived employee back into the active list. You can archive them again later.",
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common:actions.cancel", "Cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={(ev) => {
                ev.preventDefault();
                if (!restoreId) return;
                restoreMut.mutate(restoreId, {
                  onSuccess: () => {
                    toast.success(t("employees:list.restoreSuccess", "Employee restored"));
                    setRestoreId(null);
                  },
                  onError: (err) => {
                    toast.error(toAppError(err).message);
                  },
                });
              }}
            >
              {restoreMut.isPending ? (
                <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> {t("common:states.loading", "Loading...")}</>
              ) : (
                t("employees:list.restore", "Restore")
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmClear} onOpenChange={setConfirmClear}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear all pending signups?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete {pendingCount} unlinked auth {pendingCount === 1 ? "user" : "users"}.
              Anyone previously signed up but not linked to an employee will need to sign up again.
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common:actions.cancel", "Cancel")}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async () => {
                try {
                  const res = await clearAllMut.mutateAsync();
                  toast.success(`Cleared ${res.deleted} pending signup${res.deleted === 1 ? "" : "s"}`);
                  if (res.failed.length) {
                    toast.error(`${res.failed.length} could not be deleted`);
                  }
                } catch (err) {
                  toast.error(toAppError(err, "Couldn't clear pending signups").message);
                } finally {
                  setConfirmClear(false);
                }
              }}
            >
              {clearAllMut.isPending ? (
                <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Clearing…</>
              ) : (
                <>Clear all</>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <BulkUploadDialog open={bulkOpen} onOpenChange={setBulkOpen} />
    </div>
  );
}

