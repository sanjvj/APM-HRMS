import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "@/lib/router-compat";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, Copy, KeyRound, Link2, Loader2, Mail } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from "@/components/ui/form";
import { OptionsSelect } from "@/components/common/OptionsSelect";
import { cn } from "@/lib/utils";
import { eligibleManagers, managerRoleFor, roleLabel } from "@/lib/roleHierarchy";

import { toast } from "@/hooks/use-toast";
import { employeesApi } from "@/api";
import {
  useBusinessFunctions,
  useCreateEmployee,
  useEmployees,
  useEmployeeStatuses,
  useEmploymentTypes,
  useLocations,
  useRoles,
} from "@/features/employees";

type TFn = (key: string, opts?: Record<string, unknown>) => string;

type LoginMethod = "email" | "code_pin" | "both";

function addDays(iso: string, days: number): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Validation rules per login method:
 *  - email     → email + password required, PIN ignored
 *  - code_pin  → email/password ignored, PIN required (auto or manual digits)
 *  - both      → email + password required AND PIN required
 *
 * We use a single zod object + superRefine so the form retains a stable
 * shape that react-hook-form is happy with.
 */
function buildSchema(t: TFn) {
  return z
    .object({
      login_method: z.enum(["email", "code_pin", "both"]),
      full_name: z
        .string()
        .trim()
        .min(2, t("employees:create.validation.fullNameRequired"))
        .max(120),
      email: z.string().trim().max(255).optional().or(z.literal("")),
      phone: z
        .string()
        .trim()
        .min(7, t("employees:create.validation.phoneRequired"))
        .max(20, t("employees:create.validation.phoneTooLong"))
        .regex(/^[0-9+\-\s()]+$/, t("employees:create.validation.phoneInvalid")),
      intended_role: z.string().min(1, t("employees:create.validation.selectRole")),
      location_id: z.string().uuid(t("employees:create.validation.selectLocation")),
      business_function_id: z
        .string()
        .uuid(t("employees:create.validation.selectFunction")),
      reporting_manager_id: z.string().optional().or(z.literal("NONE")),
      employment_type: z.string().min(1, t("employees:create.validation.selectType")),
      policy_type: z
        .string()
        .refine((v) => ["OUTLET", "FACTORY", "CORPORATE"].includes(v), "Select policy type"),
      religion: z
        .string()
        .refine(
          (v) => ["HINDU", "MUSLIM", "CHRISTIAN", "JAIN", "SIKH", "BUDDHIST", "OTHER"].includes(v),
          "Select religion",
        ),
      off_preference: z.string().optional().or(z.literal("")),
      probation_end_date: z.string().optional().or(z.literal("")),
      date_of_joining: z.string().min(1, t("employees:create.validation.dojRequired")),
      designation: z.string().trim().max(120).optional().or(z.literal("")),
      ctc_rupees: z
        .string()
        .trim()
        .optional()
        .refine(
          (v) => !v || /^\d+(\.\d{1,2})?$/.test(v),
          t("employees:create.validation.ctcInvalid"),
        ),
      biometric_user_id: z.string().trim().max(50).optional().or(z.literal("")),
      password: z.string().optional().or(z.literal("")),
      confirm_password: z.string().optional().or(z.literal("")),
      pin_mode: z.enum(["auto", "manual"]),
      pin: z.string().optional().or(z.literal("")),
      is_legacy_employee: z.boolean(),
    })
    .superRefine((d, ctx) => {
      const needsEmail = d.login_method === "email" || d.login_method === "both";
      const needsPin = d.login_method === "code_pin" || d.login_method === "both";

      if (needsEmail) {
        const emailVal = d.email?.trim() ?? "";
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["email"],
            message: t("employees:create.validation.invalidEmail"),
          });
        }
        // Temporary password is generated securely by the backend.

      }

      if (needsPin && d.pin_mode === "manual" && !/^\d{4,6}$/.test(d.pin ?? "")) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["pin"],
          message: t("employees:create.validation.pinInvalid"),
        });
      }
    });
}

type FormValues = z.infer<ReturnType<typeof buildSchema>>;

export default function CreateEmployee() {
  const navigate = useNavigate();
  const { t } = useTranslation(["employees", "common"]);
  const [searchParams] = useSearchParams();
  const prefilledEmail = searchParams.get("email")?.trim() ?? "";
  const pendingAuthUserId = searchParams.get("authUserId")?.trim() ?? "";
  const isLinkingPendingSignup = !!pendingAuthUserId;

  const createMut = useCreateEmployee();
  const locationsQ = useLocations();
  const bfQ = useBusinessFunctions();
  const rolesQ = useRoles();
  const employmentTypesQ = useEmploymentTypes();
  const activeStatusesQ = useEmployeeStatuses();
  const activeStatus = activeStatusesQ.data?.[0]?.value ?? "ACTIVE";
  const managersQ = useEmployees({ status: activeStatus as never });

  const schema = useMemo(() => buildSchema(t as TFn), [t]);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      // When onboarding a pending signup, the auth user already exists with an
      // email, so email is the only sensible default.
      login_method: isLinkingPendingSignup ? "email" : "code_pin",
      full_name: "",
      email: prefilledEmail,
      phone: "",
      intended_role: "",
      location_id: "",
      business_function_id: "",
      reporting_manager_id: "NONE",
      employment_type: "",
      
      policy_type: "",
      religion: "",
      off_preference: "",
      probation_end_date: addDays(new Date().toISOString().slice(0, 10), 60),
      date_of_joining: new Date().toISOString().slice(0, 10),
      designation: "",
      ctc_rupees: "",
      biometric_user_id: "",
      password: "",
      confirm_password: "",
      pin_mode: "auto",
      pin: "",
      is_legacy_employee: false,
    },
  });

  const [revealedPin, setRevealedPin] = useState<{ code: string; pin: string } | null>(
    null,
  );
  const [revealedPassword, setRevealedPassword] = useState<{ email: string; password: string } | null>(
    null,
  );
  const loginMethod = form.watch("login_method") as LoginMethod;
  const pinMode = form.watch("pin_mode");
  const needsEmail = loginMethod === "email" || loginMethod === "both";
  const needsPin = loginMethod === "code_pin" || loginMethod === "both";

  useEffect(() => {
    if (prefilledEmail && !form.getValues("email")) {
      form.setValue("email", prefilledEmail);
    }
  }, [prefilledEmail, form]);

  // Auto-derive probation_end_date = DOJ + 60d whenever DOJ changes,
  // unless the HR user has manually edited it.
  const [probationTouched, setProbationTouched] = useState(false);
  const dojWatch = form.watch("date_of_joining");
  useEffect(() => {
    if (!probationTouched && dojWatch) {
      form.setValue("probation_end_date", addDays(dojWatch, 60));
    }
  }, [dojWatch, probationTouched, form]);


  const managers = useMemo(() => managersQ.data ?? [], [managersQ.data]);
  const locationOptions = useMemo(
    () => (locationsQ.data ?? []).map((l) => ({ value: l.id, label: l.name })),
    [locationsQ.data],
  );
  const bfOptions = useMemo(
    () => (bfQ.data ?? []).map((b) => ({ value: b.id, label: b.name })),
    [bfQ.data],
  );

  // Reporting manager must be exactly one level above the selected role
  // (IC -> Supervisor -> Manager -> Leader -> MD; HR -> MD).
  const intendedRoleWatch = form.watch("intended_role");
  const eligibleManagerList = useMemo(
    () => eligibleManagers(intendedRoleWatch, managers),
    [intendedRoleWatch, managers],
  );
  const expectedManagerRole = managerRoleFor(intendedRoleWatch);
  const managerOptions = useMemo(
    () =>
      eligibleManagerList.map((m) => ({
        value: m.id,
        label: `${m.first_name} ${m.last_name} · ${m.employee_code} · ${roleLabel(m.intended_role)}`,
      })),
    [eligibleManagerList],
  );

  // Drop a previously picked manager as soon as they stop being eligible.
  useEffect(() => {
    const current = form.getValues("reporting_manager_id");
    if (!current || current === "NONE") return;
    if (!eligibleManagerList.some((m) => m.id === current)) {
      form.setValue("reporting_manager_id", "NONE");
    }
  }, [eligibleManagerList, form]);


  async function onSubmit(values: FormValues) {
    const [first, ...rest] = values.full_name.trim().split(/\s+/);
    const last = rest.join(" ") || "—";
    const wantEmail = values.login_method === "email" || values.login_method === "both";
    const wantPin = values.login_method === "code_pin" || values.login_method === "both";
    const emailForRow = wantEmail ? values.email?.trim() || null : null;

    try {
      const created = await createMut.mutateAsync({
        first_name: first,
        last_name: last,
        // Field-only staff get a null email; HR can add one later from the profile.
        email: emailForRow,
        phone: values.phone,
        intended_role: values.intended_role,
        location_id: values.location_id,
        business_function_id: values.business_function_id,
        reporting_manager_id:
          values.reporting_manager_id && values.reporting_manager_id !== "NONE"
            ? values.reporting_manager_id
            : null,
        employment_type: values.employment_type,
        policy_type: values.policy_type,
        religion: values.religion,
        off_preference: values.off_preference || null,
        probation_end_date:
          values.probation_end_date || addDays(values.date_of_joining, 60) || null,
        date_of_joining: values.date_of_joining,
        designation: values.designation || null,
        ctc_paise: values.ctc_rupees
          ? Math.round(parseFloat(values.ctc_rupees) * 100)
          : null,
        metadata: {
          biometric_user_id: values.biometric_user_id?.trim() || null,
        },
        is_legacy_employee: values.is_legacy_employee,
        lifecycle_stage: values.is_legacy_employee ? "ONBOARDING" : "TRAINING",
      } as never);


      // Pending-signup linking: auth user already exists.
      if (isLinkingPendingSignup) {
        try {
          await employeesApi.linkEmployeeToUser(created.id, pendingAuthUserId, {
            allowEmailMismatch: true,
          });
          toast({
            title: t("employees:create.toast.createdLinked"),
            description: `${created.employee_code} · ${created.first_name} ${created.last_name}`,
          });
        } catch (linkErr) {
          toast({
            title: t("employees:create.toast.createdLinkFailed"),
            description:
              (linkErr as Error).message || t("employees:create.toast.linkManualHint"),
            variant: "destructive",
          });
        }
        navigate(`/employees/${created.id}`);
        return;
      }

      // Email login provisioning (Email or Both methods).
      if (wantEmail && emailForRow) {
        try {
          const login = await employeesApi.createEmployeeLogin({
            email: emailForRow,
            employeeId: created.id,
          });

          toast({
            title: t("employees:create.toast.createdLogin"),
            description: `${created.employee_code} · ${created.first_name} ${created.last_name}`,
          });
          if (login.temporary_password) {
            setRevealedPassword({ email: login.email, password: login.temporary_password });
          }
          if (login.temporary_password && !wantPin) {
            return;
          }
        } catch (loginErr) {
          toast({
            title: t("employees:create.toast.createdLoginFailed"),
            description:
              (loginErr as Error).message || t("employees:create.toast.loginManualHint"),
            variant: "destructive",
          });
        }
      }

      // Code+PIN provisioning (Code+PIN or Both methods).
      if (wantPin) {
        try {
          const res = await employeesApi.setEmployeePin(
            created.id,
            values.pin_mode === "manual" ? values.pin : undefined,
          );
          setRevealedPin({ code: created.employee_code, pin: res.pin });
          return; // wait for HR to dismiss reveal dialog before navigating
        } catch (pinErr) {
          toast({
            title: t("employees:create.toast.pinFailed"),
            description: (pinErr as Error).message,
            variant: "destructive",
          });
        }
      } else {
        toast({
          title: t("employees:create.toast.createdLogin"),
          description: `${created.employee_code} · ${created.first_name} ${created.last_name}`,
        });
      }

      navigate("/employees");
    } catch (err) {
      toast({
        title: t("employees:create.toast.createFailed"),
        description: (err as Error).message || t("employees:create.toast.fallbackError"),
        variant: "destructive",
      });
    }
  }

  const methodCards: { value: LoginMethod; title: string; desc: string; icon: typeof Mail }[] =
    [
      {
        value: "email",
        title: t("employees:create.loginMethod.emailTitle"),
        desc: t("employees:create.loginMethod.emailDesc"),
        icon: Mail,
      },
      {
        value: "code_pin",
        title: t("employees:create.loginMethod.codeTitle"),
        desc: t("employees:create.loginMethod.codeDesc"),
        icon: KeyRound,
      },
      {
        value: "both",
        title: t("employees:create.loginMethod.bothTitle"),
        desc: t("employees:create.loginMethod.bothDesc"),
        icon: Mail,
      },
    ];

  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" onClick={() => navigate(-1)}>
        <ArrowLeft className="mr-2 h-4 w-4" /> {t("common:actions.back")}
      </Button>

      <Card>
        <CardHeader>
          <CardTitle>
            {isLinkingPendingSignup
              ? t("employees:create.titleLink")
              : t("employees:create.titleNew")}
          </CardTitle>
          <CardDescription>
            {isLinkingPendingSignup
              ? t("employees:create.descLink")
              : t("employees:create.descNew")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLinkingPendingSignup && (
            <div className="mb-4 flex items-start gap-2 rounded-md border border-accent/40 bg-accent/10 p-3 text-sm">
              <Link2 className="mt-0.5 h-4 w-4 text-accent-foreground" />
              <div>
                <div className="font-medium">
                  {t("employees:create.linkingBanner", {
                    email: prefilledEmail || t("employees:list.noEmail"),
                  })}
                </div>
                <div className="text-xs text-muted-foreground">
                  {t("employees:create.linkingHelp")}
                </div>
              </div>
            </div>
          )}
          <Form {...form}>
            <form
              onSubmit={form.handleSubmit(onSubmit)}
              className="grid gap-4 md:grid-cols-2"
            >
              <FormField
                control={form.control}
                name="full_name"
                render={({ field }) => (
                  <FormItem className="md:col-span-2">
                    <FormLabel>{t("employees:create.fields.fullName")}</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="Sanjay Surya" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="phone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("employees:create.fields.phone")}</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="+91 …" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="biometric_user_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Device ID (from fingerprint machine)</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="e.g. 12" />
                    </FormControl>
                    <FormDescription>
                      User ID configured on the outlet's biometric reader. Distinct from Employee Code.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="intended_role"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("employees:create.fields.hrRole")}</FormLabel>
                    <FormControl>
                      <OptionsSelect
                        value={field.value}
                        onValueChange={field.onChange}
                        options={rolesQ.data}
                        isLoading={rolesQ.isLoading}
                        isError={rolesQ.isError}
                        placeholder={t("employees:create.fields.selectRole")}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="employment_type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("employees:create.fields.employmentType")}</FormLabel>
                    <FormControl>
                      <OptionsSelect
                        value={field.value}
                        onValueChange={field.onChange}
                        options={employmentTypesQ.data}
                        isLoading={employmentTypesQ.isLoading}
                        isError={employmentTypesQ.isError}
                        placeholder={t("employees:create.fields.selectType")}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="is_legacy_employee"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-start gap-3 rounded-md border bg-muted/30 p-3">
                    <FormControl>
                      <Checkbox checked={field.value} onCheckedChange={(v) => field.onChange(!!v)} />
                    </FormControl>
                    <div className="space-y-1 leading-tight">
                      <FormLabel className="font-medium">Existing employee (skip onboarding videos & quiz)</FormLabel>
                      <FormDescription className="text-xs">
                        Check this when migrating a staff member who is already working with APM. Documents and essentials are still required.
                      </FormDescription>
                    </div>
                  </FormItem>
                )}
              />


              <FormField
                control={form.control}
                name="policy_type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Policy type</FormLabel>
                    <FormControl>
                      <OptionsSelect
                        value={field.value}
                        onValueChange={field.onChange}
                        options={[
                          { value: "OUTLET", label: "Outlet" },
                          { value: "FACTORY", label: "Factory" },
                          { value: "CORPORATE", label: "Corporate" },
                        ]}
                        placeholder="Select policy type"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="religion"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Religion</FormLabel>
                    <FormControl>
                      <OptionsSelect
                        value={field.value}
                        onValueChange={field.onChange}
                        options={[
                          { value: "HINDU", label: "Hindu" },
                          { value: "MUSLIM", label: "Muslim" },
                          { value: "CHRISTIAN", label: "Christian" },
                          { value: "JAIN", label: "Jain" },
                          { value: "SIKH", label: "Sikh" },
                          { value: "BUDDHIST", label: "Buddhist" },
                          { value: "OTHER", label: "Other" },
                        ]}
                        placeholder="Select religion"
                      />
                    </FormControl>
                    <FormDescription>
                      Required for festival leave policy.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="off_preference"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Off preference (optional)</FormLabel>
                    <FormControl>
                      <OptionsSelect
                        value={field.value ?? ""}
                        onValueChange={field.onChange}
                        options={[
                          { value: "WEEKLY_OFF", label: "Weekly off (Sat & Sun)" },
                          { value: "MONTHLY_LEAVE", label: "Monthly leave (4 days)" },
                        ]}
                        placeholder="Decide later"
                      />
                    </FormControl>
                    <FormDescription>
                      Decides who fills the monthly duty-roster leave picker. Can be set later by HR.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="probation_end_date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Probation ends</FormLabel>
                    <FormControl>
                      <Input
                        type="date"
                        value={field.value ?? ""}
                        onChange={(e) => {
                          setProbationTouched(true);
                          field.onChange(e.target.value);
                        }}
                      />
                    </FormControl>
                    <FormDescription>
                      Auto-set to joining date + 60 days. You can override.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />


              <FormField
                control={form.control}
                name="location_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("employees:create.fields.location")}</FormLabel>
                    <FormControl>
                      <OptionsSelect
                        value={field.value}
                        onValueChange={field.onChange}
                        options={locationOptions}
                        isLoading={locationsQ.isLoading}
                        isError={locationsQ.isError}
                        placeholder={t("employees:create.fields.selectLocation")}
                        emptyLabel={t("employees:create.fields.noLocations")}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="business_function_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("employees:create.fields.businessFunction")}</FormLabel>
                    <FormControl>
                      <OptionsSelect
                        value={field.value}
                        onValueChange={field.onChange}
                        options={bfOptions}
                        isLoading={bfQ.isLoading}
                        isError={bfQ.isError}
                        placeholder={t("employees:create.fields.selectFunction")}
                        emptyLabel={t("employees:create.fields.noFunctions")}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="reporting_manager_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("employees:create.fields.reportingManager")}</FormLabel>
                    <FormControl>
                      <OptionsSelect
                        value={field.value || "NONE"}
                        onValueChange={field.onChange}
                        options={managerOptions}
                        isLoading={managersQ.isLoading}
                        isError={managersQ.isError}
                        disabled={!intendedRoleWatch}
                        leading={{
                          value: "NONE",
                          label: t("employees:create.fields.none"),
                        }}
                        placeholder={t("employees:create.fields.none")}
                        emptyLabel={
                          expectedManagerRole
                            ? `No eligible ${roleLabel(expectedManagerRole)} found`
                            : t("employees:create.fields.noActive")
                        }
                      />
                    </FormControl>
                    <p className="text-xs text-muted-foreground">
                      {!intendedRoleWatch
                        ? "Select a role first to see eligible managers."
                        : expectedManagerRole
                          ? `Only ${roleLabel(expectedManagerRole)}s (or higher, if none exist) can be selected.`
                          : "MD has no reporting manager."}
                    </p>
                    <FormMessage />
                  </FormItem>

                )}
              />

              <FormField
                control={form.control}
                name="date_of_joining"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("employees:create.fields.doj")}</FormLabel>
                    <FormControl>
                      <Input type="date" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="designation"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("employees:create.fields.designation")}</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        placeholder={t("employees:create.fields.designationPlaceholder")}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="ctc_rupees"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("employees:create.fields.ctc")}</FormLabel>
                    <FormControl>
                      <Input {...field} inputMode="decimal" placeholder="e.g. 480000" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* ─── Login method selector ─────────────────────────────────── */}
              <div className="md:col-span-2 mt-2 rounded-md border bg-muted/30 p-4 space-y-4">
                <div>
                  <div className="text-sm font-medium">
                    {t("employees:create.loginMethod.title")}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {t("employees:create.loginMethod.help")}
                  </p>
                </div>

                <FormField
                  control={form.control}
                  name="login_method"
                  render={({ field }) => (
                    <FormItem>
                      <FormControl>
                        <RadioGroup
                          value={field.value}
                          onValueChange={field.onChange}
                          disabled={isLinkingPendingSignup}
                          className="grid gap-2 md:grid-cols-3"
                        >
                          {methodCards.map((m) => {
                            const Icon = m.icon;
                            const selected = field.value === m.value;
                            return (
                              <label
                                key={m.value}
                                htmlFor={`lm-${m.value}`}
                                className={cn(
                                  "flex cursor-pointer items-start gap-3 rounded-md border bg-background p-3 transition-colors",
                                  selected
                                    ? "border-primary ring-2 ring-primary/20"
                                    : "hover:border-primary/40",
                                  isLinkingPendingSignup &&
                                    !selected &&
                                    "cursor-not-allowed opacity-50",
                                )}
                              >
                                <RadioGroupItem
                                  id={`lm-${m.value}`}
                                  value={m.value}
                                  className="mt-1"
                                />
                                <div className="space-y-1">
                                  <div className="flex items-center gap-2 text-sm font-medium">
                                    <Icon className="h-3.5 w-3.5 text-muted-foreground" />
                                    {m.title}
                                  </div>
                                  <p className="text-xs text-muted-foreground">
                                    {m.desc}
                                  </p>
                                </div>
                              </label>
                            );
                          })}
                        </RadioGroup>
                      </FormControl>
                      {isLinkingPendingSignup && (
                        <FormDescription>
                          {t("employees:create.loginMethod.lockedPendingSignup")}
                        </FormDescription>
                      )}
                    </FormItem>
                  )}
                />

                {/* Email login block — temporary password is generated */}
                {needsEmail && (
                  <div className="space-y-3 rounded-md border bg-background p-3">
                    <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Initial login password
                    </div>
                    <p className="text-xs text-muted-foreground">
                      A secure temporary password is generated when the login is created. Copy it from the confirmation and share it securely.
                    </p>
                    <div className="grid gap-3 md:grid-cols-2">
                      <FormField
                        control={form.control}
                        name="email"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>{t("employees:create.fields.email")}</FormLabel>
                            <FormControl>
                              <Input
                                type="email"
                                autoComplete="email"
                                {...field}
                                value={field.value ?? ""}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <div className="space-y-2">
                        <FormLabel>Temporary password</FormLabel>
                        <Input value="Generated on creation" readOnly className="bg-muted" />
                      </div>
                    </div>
                  </div>
                )}



                {/* Code + PIN block */}
                {needsPin && (
                  <div className="space-y-3 rounded-md border bg-background p-3">
                    <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      {t("employees:create.codePinSection.title")}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {t("employees:create.codePinSection.help")}
                    </p>
                    <div className="flex flex-wrap gap-4 text-sm">
                      <label className="flex items-center gap-2">
                        <input
                          type="radio"
                          checked={pinMode === "auto"}
                          onChange={() => form.setValue("pin_mode", "auto")}
                        />
                        {t("employees:profile.codeLogin.autoGen")}
                      </label>
                      <label className="flex items-center gap-2">
                        <input
                          type="radio"
                          checked={pinMode === "manual"}
                          onChange={() => form.setValue("pin_mode", "manual")}
                        />
                        {t("employees:profile.codeLogin.manual")}
                      </label>
                    </div>
                    {pinMode === "manual" && (
                      <FormField
                        control={form.control}
                        name="pin"
                        render={({ field }) => (
                          <FormItem className="max-w-xs">
                            <Label className="text-xs">
                              {t("employees:profile.codeLogin.pinLabel")}
                            </Label>
                            <FormControl>
                              <Input
                                inputMode="numeric"
                                maxLength={6}
                                {...field}
                                value={field.value ?? ""}
                                onChange={(e) =>
                                  field.onChange(e.target.value.replace(/\D/g, ""))
                                }
                                placeholder="4–6 digits"
                                className="font-mono"
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    )}
                  </div>
                )}
              </div>

              <div className="md:col-span-2 flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigate(-1)}
                >
                  {t("common:actions.cancel")}
                </Button>
                <Button type="submit" disabled={createMut.isPending}>
                  {createMut.isPending && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  {isLinkingPendingSignup
                    ? t("employees:create.submitLink")
                    : t("employees:create.submitNew")}
                </Button>
              </div>
            </form>
          </Form>
        </CardContent>
      </Card>

      <Dialog
        open={!!revealedPin}
        onOpenChange={(o) => {
          if (!o) {
            setRevealedPin(null);
            if (!revealedPassword) navigate("/employees");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("employees:profile.codeLogin.revealTitle")}</DialogTitle>
            <DialogDescription>
              {t("employees:profile.codeLogin.revealDesc")}
            </DialogDescription>
          </DialogHeader>
          {revealedPin && (
            <div className="space-y-3 py-2">
              <div className="rounded-md border bg-muted/40 p-4 text-center">
                <div className="text-xs uppercase tracking-wide text-muted-foreground">
                  {t("employees:profile.codeLogin.employeeCode")} /{" "}
                  {t("employees:profile.codeLogin.pinLabel")}
                </div>
                <div className="mt-2 font-mono text-2xl tracking-widest">
                  {revealedPin.code} · {revealedPin.pin}
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => {
                  navigator.clipboard.writeText(
                    `${revealedPin.code} / ${revealedPin.pin}`,
                  );
                  toast({ title: t("employees:profile.codeLogin.copied") });
                }}
              >
                <Copy className="mr-2 h-4 w-4" />
                {t("employees:profile.codeLogin.copy")}
              </Button>
            </div>
          )}
          <DialogFooter>
            <Button
              onClick={() => {
                setRevealedPin(null);
                if (!revealedPassword) navigate("/employees");
              }}
            >
              {t("common:actions.done", "Done")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!revealedPassword && !revealedPin}
        onOpenChange={(o) => {
          if (!o) {
            setRevealedPassword(null);
            navigate("/employees");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Email login created</DialogTitle>
            <DialogDescription>
              Copy this temporary password now and share it through a secure channel.
            </DialogDescription>
          </DialogHeader>
          {revealedPassword && (
            <div className="space-y-3 py-2">
              <div className="rounded-md border bg-muted/40 p-4 text-center">
                <div className="text-xs uppercase tracking-wide text-muted-foreground">
                  {revealedPassword.email} · password
                </div>
                <div className="mt-2 break-all font-mono text-2xl tracking-widest">
                  {revealedPassword.password}
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => {
                  navigator.clipboard.writeText(revealedPassword.password);
                  toast({ title: "Copied to clipboard" });
                }}
              >
                <Copy className="mr-2 h-4 w-4" /> Copy password
              </Button>
            </div>
          )}
          <DialogFooter>
            <Button
              onClick={() => {
                setRevealedPassword(null);
                navigate("/employees");
              }}
            >
              {t("common:actions.done", "Done")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
