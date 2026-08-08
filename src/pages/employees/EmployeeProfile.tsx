import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "@/lib/router-compat";
import { ArrowLeft, CalendarDays, CheckCircle2, Link2, Link2Off, Loader2, Pencil, Save, Search, Trash2, X, XCircle } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useTranslation } from "react-i18next";
import { PolicyProfileCard } from "@/components/employees/PolicyProfileCard";
import { UserRolesCard } from "@/components/employees/UserRolesCard";
import { CompensationCard } from "@/components/employees/CompensationCard";
import { LoginAccessCard } from "@/components/employees/LoginAccessCard";
import { PerformanceSummaryCard } from "@/components/employees/PerformanceSummaryCard";
import { LoginTypeBadge, computeLoginType } from "@/components/employees/LoginTypeBadge";
import { StatutoryComplianceSection } from "@/features/statutory/StatutoryComplianceSection";
import { SalaryPaymentSection } from "@/features/salary-payment/SalaryPaymentSection";
import { JoiningBondSection } from "@/features/joining-bond/JoiningBondSection";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { toast } from "@/hooks/use-toast";
import { employeesApi } from "@/api";
import { EmailMismatchError } from "@/api/employees";
import {
  useAuthUser,
  useDeleteAuthUser,
  useEmployee,
  useEmployees,
  useLinkEmployeeUser,
  useLocations,
  useBusinessFunctions,
  useSoftDeleteEmployee,
  useUnlinkEmployeeUser,
  useUnlinkedAuthUsers,
  useUpdateEmployee,
  useRoles,
} from "@/features/employees";
import { OptionsSelect } from "@/components/common/OptionsSelect";
import { useModulePermissions, useCurrentEmployee } from "@/features/auth";
import { departmentBadgeClass, roleBadgeClass, neutralBadgeClass } from "@/lib/employeeColors";
import { eligibleManagers, isValidManagerRole, managerRoleFor, roleLabel } from "@/lib/roleHierarchy";

import { DoorOpen } from "lucide-react";


export default function EmployeeProfile() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { t } = useTranslation(["employees", "common"]);
  const employeeQ = useEmployee(id);
  const locationsQ = useLocations();
  const businessFunctionsQ = useBusinessFunctions();
  const allEmployees = useEmployees();
  const { can, isSuperAdmin } = useModulePermissions("employees");
  const canManage = can("edit");


  const linkMut = useLinkEmployeeUser(id);
  const unlinkMut = useUnlinkEmployeeUser(id);
  const deleteUserMut = useDeleteAuthUser();
  const deleteEmpMut = useSoftDeleteEmployee(id);
  const linkedAuthUserQ = useAuthUser(employeeQ.data?.user_id ?? null);
  const updateEmpMut = useUpdateEmployee(id);
  const rolesQ = useRoles();

  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState({
    first_name: "",
    last_name: "",
    email: "",
    phone: "",
    biometric_user_id: "",
    designation: "",
    date_of_joining: "",
    location_id: "",
    business_function_id: "",
    reporting_manager_id: "",
    intended_role: "",
  });
  useEffect(() => {
    const e = employeeQ.data;
    if (!e) return;
    const meta = (e.metadata ?? {}) as Record<string, unknown>;
    const bioId = e.biometric_user_id ?? (meta.biometric_user_id as string | undefined) ?? "";
    setEditForm({
      first_name: e.first_name ?? "",
      last_name: e.last_name ?? "",
      email: e.email ?? "",
      phone: e.phone ?? "",
      biometric_user_id: bioId,
      designation: e.designation ?? "",
      date_of_joining: e.date_of_joining ?? "",
      location_id: e.location_id ?? "",
      business_function_id: e.business_function_id ?? "",
      reporting_manager_id: e.reporting_manager_id ?? "",
      intended_role: e.intended_role ?? "",
    });
  }, [employeeQ.data]);

  async function saveHeaderEdits() {
    try {
      await updateEmpMut.mutateAsync({
        first_name: editForm.first_name.trim(),
        last_name: editForm.last_name.trim(),
        email: editForm.email.trim() || null,
        phone: editForm.phone.trim() || null,
        designation: editForm.designation.trim() || null,
        date_of_joining: editForm.date_of_joining || undefined,
        location_id: editForm.location_id || null,
        business_function_id: editForm.business_function_id || null,
        reporting_manager_id: editForm.reporting_manager_id || null,
        metadata: {
          ...((employeeQ.data?.metadata as Record<string, unknown>) ?? {}),
          biometric_user_id: editForm.biometric_user_id.trim() || null,
        },
        ...(editForm.intended_role
          ? { intended_role: editForm.intended_role as never }
          : {}),
      });
      toast({ title: "Details updated" });
      setIsEditing(false);
    } catch (err) {
      toast({ title: "Couldn't save", description: (err as Error).message, variant: "destructive" });
    }
  }

  const [userIdToLink, setUserIdToLink] = useState("");
  const [emailToFind, setEmailToFind] = useState("");
  const [lookupLoading, setLookupLoading] = useState(false);
  const [confirmDeleteEmp, setConfirmDeleteEmp] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [confirmDeleteUser, setConfirmDeleteUser] = useState(false);

  // Pending signups (auth users with no employee record yet)
  const unlinkedQ = useUnlinkedAuthUsers(canManage && !employeeQ.data?.user_id);

  const locationName = (lid: string | null) =>
    lid ? (locationsQ.data ?? []).find((l) => l.id === lid)?.name ?? "—" : "—";
  const departmentName = (bid: string | null | undefined) =>
    bid ? (businessFunctionsQ.data ?? []).find((b) => b.id === bid)?.name ?? "—" : null;
  const managerOf = (mid: string | null) =>
    mid ? (allEmployees.data ?? []).find((e) => e.id === mid) : null;

  // Reporting manager must be exactly one level above this employee's role
  // (IC -> Supervisor -> Manager -> Leader -> MD; HR -> MD), falling back up
  // the chain when no one holds the immediate level.
  const employeeRole = (isEditing ? editForm.intended_role : employeeQ.data?.intended_role) || null;
  const expectedManagerRole = managerRoleFor(employeeRole);
  const eligibleManagerList = eligibleManagers(employeeRole, allEmployees.data ?? [], {
    excludeId: id,
  });
  const currentManagerInvalid =
    !!editForm.reporting_manager_id &&
    !isValidManagerRole(employeeRole, managerOf(editForm.reporting_manager_id)?.intended_role);


  async function findByEmail() {
    if (!emailToFind.trim()) return;
    setLookupLoading(true);
    try {
      const found = await employeesApi.lookupAuthUser({ email: emailToFind.trim() });
      if (!found) {
        toast({ title: t("employees:profile.toast.noMatchingUser"), description: t("employees:profile.toast.noMatchingUserDesc"), variant: "destructive" });
        return;
      }
      setUserIdToLink(found.id);
      toast({ title: t("employees:profile.toast.userFound"), description: found.email ?? found.id });
    } catch (err) {
      toast({ title: t("employees:profile.toast.lookupFailed"), description: (err as Error).message, variant: "destructive" });
    } finally {
      setLookupLoading(false);
    }
  }

  async function doLink(allowEmailMismatch = false) {
    if (!userIdToLink.trim()) return;
    try {
      await linkMut.mutateAsync({ userId: userIdToLink.trim(), allowEmailMismatch });
      toast({ title: t("employees:profile.toast.linked"), description: t("employees:profile.toast.linkedDesc") });
      setUserIdToLink("");
      setEmailToFind("");
    } catch (err) {
      if (err instanceof EmailMismatchError) {
        const ok = window.confirm(
          t("employees:profile.toast.emailMismatchPrompt", {
            empEmail: err.employeeEmail ?? t("employees:create.fields.none"),
            authEmail: err.authEmail ?? t("employees:create.fields.none"),
          }),
        );
        if (ok) {
          await doLink(true);
        }
        return;
      }
      toast({ title: t("employees:profile.toast.linkFailed"), description: (err as Error).message, variant: "destructive" });
    }
  }

  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" onClick={() => navigate(-1)}>
        <ArrowLeft className="mr-2 h-4 w-4" /> {t("common:actions.back")}
      </Button>

      <AsyncBoundary
        isLoading={employeeQ.isLoading}
        isError={employeeQ.isError}
        data={employeeQ.data}
        isEmpty={(d) => !d}
        emptyFallback={
          <Card><CardContent className="p-10 text-center text-sm text-muted-foreground">
            {t("employees:profile.notFound")}
          </CardContent></Card>
        }
      >
        {(emp) => emp && (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <CardTitle className="text-2xl">{emp.first_name} {emp.last_name}</CardTitle>
                    <CardDescription className="font-mono">{emp.employee_code}</CardDescription>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge className={neutralBadgeClass}>{emp.status}</Badge>
                    <Badge className={neutralBadgeClass}>{emp.employment_type}</Badge>
                    {departmentName(emp.business_function_id) ? (
                      <Badge className={departmentBadgeClass(departmentName(emp.business_function_id)!)}>
                        {departmentName(emp.business_function_id)}
                      </Badge>
                    ) : (
                      canManage && (
                        <Badge className={neutralBadgeClass}>No department set</Badge>
                      )
                    )}
                    {emp.intended_role && (
                      <Badge className={roleBadgeClass(emp.intended_role)}>{emp.intended_role}</Badge>
                    )}
                    <LoginTypeBadge type={computeLoginType(emp)} />
                    {emp.user_id ? (
                      <Badge className={neutralBadgeClass}>
                        <CheckCircle2 className="mr-1 h-3 w-3" /> {t("employees:profile.linked")}
                      </Badge>
                    ) : (
                      <Badge className={neutralBadgeClass}>
                        <XCircle className="mr-1 h-3 w-3" /> {t("employees:profile.notLinked")}
                      </Badge>
                    )}
                    {canManage && !isEditing && (
                      <Button variant="outline" size="sm" onClick={() => setIsEditing(true)}>
                        <Pencil className="mr-2 h-4 w-4" /> Edit details
                      </Button>
                    )}
                  </div>
                </div>
              </CardHeader>
              {isEditing && canManage ? (
                <CardContent className="grid gap-4 md:grid-cols-2 text-sm">
                  <div className="space-y-1.5">
                    <Label>First name</Label>
                    <Input value={editForm.first_name} onChange={(e) => setEditForm((f) => ({ ...f, first_name: e.target.value }))} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Last name</Label>
                    <Input value={editForm.last_name} onChange={(e) => setEditForm((f) => ({ ...f, last_name: e.target.value }))} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Email</Label>
                    <Input type="email" value={editForm.email} onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Phone</Label>
                    <Input value={editForm.phone} onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Device ID (from fingerprint machine)</Label>
                    <Input
                      value={editForm.biometric_user_id}
                      onChange={(e) => setEditForm((f) => ({ ...f, biometric_user_id: e.target.value }))}
                      placeholder="e.g. 12"
                    />
                    <p className="text-xs text-muted-foreground">
                      User ID configured on biometric reader. Distinct from Employee Code.
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Designation</Label>
                    <Input value={editForm.designation} onChange={(e) => setEditForm((f) => ({ ...f, designation: e.target.value }))} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Date of joining</Label>
                    <Input type="date" value={editForm.date_of_joining} onChange={(e) => setEditForm((f) => ({ ...f, date_of_joining: e.target.value }))} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Location</Label>
                    <Select value={editForm.location_id || "NONE"} onValueChange={(v) => setEditForm((f) => ({ ...f, location_id: v === "NONE" ? "" : v }))}>
                      <SelectTrigger><SelectValue placeholder="Select location" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="NONE">—</SelectItem>
                        {(locationsQ.data ?? []).map((l) => (
                          <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>{t("employees:create.fields.businessFunction")}</Label>
                    <Select value={editForm.business_function_id || "NONE"} onValueChange={(v) => setEditForm((f) => ({ ...f, business_function_id: v === "NONE" ? "" : v }))}>
                      <SelectTrigger><SelectValue placeholder={t("employees:create.fields.selectFunction")} /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="NONE">—</SelectItem>
                        {(businessFunctionsQ.data ?? []).map((b) => (
                          <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Role</Label>
                    <OptionsSelect
                      value={editForm.intended_role}
                      onValueChange={(v) =>
                        setEditForm((f) => ({ ...f, intended_role: v, reporting_manager_id: "" }))
                      }
                      options={rolesQ.data}
                      isLoading={rolesQ.isLoading}
                      isError={rolesQ.isError}
                      placeholder="Select role"
                    />
                    <p className="text-xs text-muted-foreground">
                      Changing the role resets the reporting manager so the hierarchy stays valid.
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Reporting manager</Label>
                    <Select value={editForm.reporting_manager_id || "NONE"} onValueChange={(v) => setEditForm((f) => ({ ...f, reporting_manager_id: v === "NONE" ? "" : v }))}>
                      <SelectTrigger><SelectValue placeholder="Select manager" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="NONE">—</SelectItem>
                        {eligibleManagerList.map((m) => (
                          <SelectItem key={m.id} value={m.id}>
                            {m.first_name} {m.last_name} · {m.employee_code} · {roleLabel(m.intended_role)}
                          </SelectItem>
                        ))}
                        {eligibleManagerList.length === 0 && (
                          <div className="px-2 py-1.5 text-sm text-muted-foreground">
                            {expectedManagerRole
                              ? `No eligible ${roleLabel(expectedManagerRole)} found`
                              : "MD has no reporting manager"}
                          </div>
                        )}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">
                      {expectedManagerRole
                        ? `Only ${roleLabel(expectedManagerRole)}s (or higher, if none exist) can be selected.`
                        : "MD has no reporting manager."}
                    </p>
                    {currentManagerInvalid && (
                      <p className="text-xs text-amber-600">
                        Current manager doesn't match the hierarchy rule — please pick a valid one.
                      </p>
                    )}
                  </div>

                  <div className="md:col-span-2 flex items-center gap-2">
                    <Button size="sm" onClick={saveHeaderEdits} disabled={updateEmpMut.isPending}>
                      {updateEmpMut.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                      Save
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setIsEditing(false)} disabled={updateEmpMut.isPending}>
                      <X className="mr-2 h-4 w-4" /> Cancel
                    </Button>
                  </div>
                </CardContent>
              ) : (
                <CardContent className="grid gap-4 md:grid-cols-2 text-sm">
                  <Field label={t("employees:profile.fields.email")} value={emp.email ?? "—"} />
                  <Field label={t("employees:profile.fields.phone")} value={emp.phone ?? "—"} />
                  <Field
                    label="Device ID (fingerprint machine)"
                    value={
                      emp.biometric_user_id ??
                      ((emp.metadata as Record<string, unknown>)?.biometric_user_id as string | undefined) ??
                      "—"
                    }
                  />
                  <Field label={t("employees:profile.fields.designation")} value={emp.designation ?? "—"} />
                  <Field label={t("employees:profile.fields.doj")} value={emp.date_of_joining ?? "—"} />
                  <Field label={t("employees:profile.fields.location")} value={locationName(emp.location_id)} />
                  <Field
                    label={t("employees:profile.fields.department")}
                    value={departmentName(emp.business_function_id) ?? "—"}
                  />
                  <Field
                    label={t("employees:profile.fields.manager")}
                    value={
                      managerOf(emp.reporting_manager_id) ? (
                        <Link to={`/employees/${emp.reporting_manager_id}`} className="hover:underline">
                          {managerOf(emp.reporting_manager_id)!.first_name}{" "}
                          {managerOf(emp.reporting_manager_id)!.last_name}
                        </Link>
                      ) : "—"
                    }
                  />
                </CardContent>
              )}
              <CardContent className="flex flex-wrap items-center justify-between gap-2 pt-0">
                <Button variant="outline" size="sm" asChild>
                  <Link to={`/attendance?employeeId=${emp.id}`}>
                    <CalendarDays className="mr-2 h-4 w-4" /> {t("employees:profile.viewAttendance")}
                  </Link>
                </Button>
                {isSuperAdmin && (
                  <Button
                    variant="destructive"
                    size="sm"
                    disabled={deleteEmpMut.isPending}
                    onClick={() => setConfirmDeleteEmp(true)}
                  >
                    {deleteEmpMut.isPending ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Trash2 className="mr-2 h-4 w-4" />
                    )}
                    {t("employees:profile.deleteEmployee")}
                  </Button>
                )}
              </CardContent>
            </Card>



            <PolicyProfileCard employee={emp} canEdit={canManage} />

            <CompensationCard employeeId={emp.id} ctcPaise={emp.ctc_paise} canManage={canManage} />

            {canManage && (
              <LoginAccessCard
                employeeId={emp.id}
                employeeCode={emp.employee_code ?? ""}
                userId={emp.user_id ?? null}
                codeLoginEnabled={!!emp.code_login_enabled}
                pinSetAt={emp.pin_set_at ?? null}
              />
            )}

            {canManage && emp.user_id && <UserRolesCard userId={emp.user_id} />}


            {canManage && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">{t("employees:profile.loginLink.title")}</CardTitle>
                  <CardDescription>
                    {emp.user_id
                      ? t("employees:profile.loginLink.linkedDesc")
                      : t("employees:profile.loginLink.unlinkedDesc")}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {emp.user_id ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-muted/30 p-3">
                      <div className="space-y-1">
                        <div className="text-xs uppercase tracking-wide text-muted-foreground">
                          {t("employees:profile.loginLink.linkedLogin")}
                        </div>
                        <div className="font-medium">
                          {linkedAuthUserQ.isLoading
                            ? t("common:states.loading")
                            : linkedAuthUserQ.data?.email ?? t("employees:profile.loginLink.emailUnavailable")}
                        </div>
                        <code className="text-xs text-muted-foreground">{emp.user_id}</code>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          variant="outline" size="sm"
                          onClick={async () => {
                            try {
                              await unlinkMut.mutateAsync();
                              toast({ title: t("employees:profile.toast.unlinked"), description: t("employees:profile.toast.unlinkedDesc") });
                            } catch (err) {
                              toast({ title: t("employees:profile.toast.unlinkFailed"), description: (err as Error).message, variant: "destructive" });
                            }
                          }}
                          disabled={unlinkMut.isPending}
                        >
                          {unlinkMut.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Link2Off className="mr-2 h-4 w-4" />}
                          {t("employees:profile.loginLink.unlink")}
                        </Button>
                        {isSuperAdmin && emp.user_id && (
                          <Button
                            variant="destructive" size="sm"
                            disabled={deleteUserMut.isPending}
                            onClick={() => setConfirmDeleteUser(true)}
                          >
                            {deleteUserMut.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}
                            {t("employees:profile.loginLink.deleteUser")}
                          </Button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="space-y-2 rounded-md border bg-muted/20 p-3">
                        <div className="flex items-center justify-between">
                          <Label className="text-xs uppercase tracking-wide text-muted-foreground">
                            {t("employees:profile.loginLink.pendingLabel")}
                          </Label>
                          {unlinkedQ.isFetching && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />}
                        </div>
                        {unlinkedQ.isLoading ? (
                          <div className="text-xs text-muted-foreground">{t("common:states.loading")}</div>
                        ) : (unlinkedQ.data ?? []).length === 0 ? (
                          <div className="text-xs text-muted-foreground">
                            {t("employees:profile.loginLink.noUnlinkedHint")}
                          </div>
                        ) : (
                          <div className="max-h-48 space-y-1 overflow-y-auto">
                            {(unlinkedQ.data ?? []).map((u) => (
                              <button
                                key={u.id}
                                type="button"
                                onClick={() => {
                                  setUserIdToLink(u.id);
                                  setEmailToFind(u.email ?? "");
                                }}
                                className={`flex w-full items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-muted ${
                                  userIdToLink === u.id ? "bg-muted" : ""
                                }`}
                              >
                                <span className="truncate">{u.email ?? t("employees:list.noEmail")}</span>
                                <span className="text-xs text-muted-foreground">
                                  {new Date(u.created_at).toLocaleDateString()}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                        <div className="flex-1">
                          <Label htmlFor="emailFind" className="text-xs">{t("employees:profile.loginLink.orFindByEmail")}</Label>
                          <Input
                            id="emailFind"
                            type="email"
                            value={emailToFind}
                            onChange={(e) => setEmailToFind(e.target.value)}
                            placeholder={emp.email ?? "user@example.com"}
                          />
                        </div>
                        <Button
                          variant="outline" size="sm"
                          disabled={!emailToFind.trim() || lookupLoading}
                          onClick={findByEmail}
                        >
                          {lookupLoading
                            ? <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            : <Search className="mr-2 h-4 w-4" />}
                          {t("employees:profile.loginLink.findUser")}
                        </Button>
                      </div>

                      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                        <div className="flex-1">
                          <Label htmlFor="userId" className="text-xs">{t("employees:profile.loginLink.selectedUserId")}</Label>
                          <Input
                            id="userId"
                            value={userIdToLink}
                            onChange={(e) => setUserIdToLink(e.target.value)}
                            placeholder="uuid…"
                            className="font-mono text-xs"
                          />
                        </div>
                        <Button
                          size="sm"
                          disabled={!userIdToLink.trim() || linkMut.isPending}
                          onClick={() => doLink(false)}
                        >
                          {linkMut.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Link2 className="mr-2 h-4 w-4" />}
                          {t("employees:profile.loginLink.linkLogin")}
                        </Button>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {t("employees:profile.loginLink.autolinkHint", { email: emp.email ?? t("employees:profile.loginLink.noEmailOnFile") })}
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </AsyncBoundary>

      <AlertDialog
        open={confirmDeleteEmp}
        onOpenChange={(open) => {
          setConfirmDeleteEmp(open);
          if (!open) setDeleteConfirmText("");
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("employees:profile.confirm.deleteEmpTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {employeeQ.data
                ? t("employees:profile.confirm.deleteEmpBody", {
                    name: `${employeeQ.data.first_name} ${employeeQ.data.last_name}`,
                    code: employeeQ.data.employee_code,
                  })
                : ""}
              {employeeQ.data?.user_id ? t("employees:profile.confirm.deleteEmpAlsoLogin") : ""}
              {t("employees:profile.confirm.deleteEmpUndo")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2">
            <Label htmlFor="delete-confirm-text" className="text-sm">
              Type <span className="font-mono font-semibold">DELETE</span> to confirm
            </Label>
            <Input
              id="delete-confirm-text"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="DELETE"
              autoComplete="off"
              autoFocus
              className="font-mono"
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common:actions.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteConfirmText.trim() !== "DELETE"}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 disabled:opacity-50"
              onClick={async () => {
                const emp = employeeQ.data;
                if (!emp) return;
                try {
                  if (emp.user_id) {
                    await deleteUserMut.mutateAsync(emp.user_id);
                  }
                  await deleteEmpMut.mutateAsync();
                  toast({ title: t("employees:profile.toast.employeeDeleted") });
                  setDeleteConfirmText("");
                  navigate("/employees");
                } catch (err) {
                  toast({
                    title: t("employees:profile.toast.deleteEmpFailed"),
                    description: (err as Error).message,
                    variant: "destructive",
                  });
                }
              }}
            >
              {t("employees:profile.confirm.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>


      <AlertDialog open={confirmDeleteUser} onOpenChange={setConfirmDeleteUser}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("employees:profile.confirm.deleteUserTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("employees:profile.confirm.deleteUserBody", { target: linkedAuthUserQ.data?.email ?? employeeQ.data?.user_id })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common:actions.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async () => {
                const userId = employeeQ.data?.user_id;
                if (!userId) return;
                try {
                  await deleteUserMut.mutateAsync(userId);
                  toast({ title: t("employees:profile.toast.userDeleted"), description: t("employees:profile.toast.userDeletedDesc") });
                } catch (err) {
                  toast({ title: t("employees:profile.toast.deleteUserFailed"), description: (err as Error).message, variant: "destructive" });
                }
              }}
            >
              {t("employees:profile.confirm.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {employeeQ.data?.id && (
        <div className="pt-4">
          <PerformanceSummaryCard employeeId={employeeQ.data.id} />
          <div className="mt-4">
            <StatutoryComplianceSection employeeId={employeeQ.data.id} />
          </div>
          <div className="mt-4">
            <SalaryPaymentSection employeeId={employeeQ.data.id} />
          </div>
          <JoiningBondSection employeeId={employeeQ.data.id} />
          <ResignationRequestCard viewedEmployeeId={employeeQ.data.id} />
        </div>
      )}
    </div>
  );
}


function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="mt-1 font-medium">{value}</div>
    </div>
  );
}

function ResignationRequestCard({ viewedEmployeeId }: { viewedEmployeeId: string }) {
  const meQ = useCurrentEmployee();
  const isOwn = meQ.data?.id === viewedEmployeeId;
  if (!isOwn) return null;
  return (
    <Card className="mt-4 border-[hsl(var(--cta)/0.25)]">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <DoorOpen className="h-4 w-4 text-[hsl(var(--cta))]" /> Resignation
        </CardTitle>
        <CardDescription>
          Considering leaving the organisation? Initiate your resignation request. HR will review and guide you through the F&amp;F process.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button asChild variant="cta-outline">
          <Link to="/exit/me">Request resignation</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
