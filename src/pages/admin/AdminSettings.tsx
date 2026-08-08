import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ConfigSection, type ConfigField } from "@/components/admin/ConfigSection";
import { RolePermissionsEditor } from "@/components/admin/RolePermissionsEditor";
import { MasterDataEditor } from "@/components/admin/MasterDataEditor";
import { BiometricDevicesSection } from "@/components/admin/BiometricDevicesSection";
import { DropdownOptionsEditor } from "@/components/admin/DropdownOptionsEditor";
import { KioskPinSettings } from "@/components/admin/KioskPinSettings";


const ATTENDANCE: ConfigField[] = [
  { key: "attendance.late_threshold_minutes", label: "Late grace (minutes)", type: "number", min: 0 },
  { key: "attendance.fine_base_paise", label: "Fine base", type: "number", unit: "paise_to_rupees", min: 0, step: 0.01 },
  { key: "attendance.fine_per_late_paise", label: "Fine per late", type: "number", unit: "paise_to_rupees", min: 0, step: 0.01 },
  { key: "attendance.fine_per_absent_paise", label: "Fine per absent", type: "number", unit: "paise_to_rupees", min: 0, step: 0.01 },
  { key: "attendance.fine_cap_paise", label: "Monthly fine cap", type: "number", unit: "paise_to_rupees", min: 0, step: 0.01 },
  { key: "attendance.fine_max_level", label: "Max compounding level", type: "number", min: 1 },
  { key: "attendance.monthly_level_decay", label: "Monthly level decay", type: "number", min: 0 },
  { key: "attendance.short_buffer_minutes", label: "Short work buffer (min)", type: "number", min: 0 },
  { key: "attendance.short_work_buffer", label: "Short work occurrences buffer", type: "number", min: 0 },
  { key: "attendance.short_work_penalty_points", label: "Short work penalty (pts)", type: "number" },
  { key: "attendance.min_present_minutes", label: "Min present minutes", type: "number", min: 0 },
  { key: "attendance.permission_min_minutes", label: "Permission min (min)", type: "number", min: 0 },
  { key: "attendance.permission_max_minutes", label: "Permission max (min)", type: "number", min: 0 },
];

const ROSTER: ConfigField[] = [
  {
    key: "roster.deadlines",
    label: "Deadlines, grace window & points (JSON)",
    type: "json",
  },
];

const LEAVE: ConfigField[] = [

  { key: "leave.default_annual_quota", label: "Default annual quota (days)", type: "number", min: 0 },
  { key: "leave.max_past_days", label: "Max past days for backdated request", type: "number", min: 0 },
  { key: "leave.manager_only_approval", label: "Manager-only approval", type: "boolean" },
  { key: "leave.sick_treated_as_unpaid", label: "Sick leave treated as unpaid", type: "boolean" },
  { key: "leave.nr_tier_180_days", label: "NR eligibility — Tier 180 (days)", type: "number" },
  { key: "leave.nr_tier_300_days", label: "NR eligibility — Tier 300 (days)", type: "number" },
  { key: "leave.nr_breathing_180_days", label: "Breathing period — Tier 180", type: "number" },
  { key: "leave.nr_breathing_300_days", label: "Breathing period — Tier 300", type: "number" },
  { key: "leave.nr_working_days_lookback", label: "Working-days lookback window", type: "number" },
  { key: "leave.inactive_statuses", label: "Inactive statuses", type: "json" },
];

const PAYROLL: ConfigField[] = [
  { key: "payroll.daily_rate_divisor", label: "Daily rate divisor (Outlet policy: 30)", type: "number", min: 1 },
  { key: "payroll.standard_working_days", label: "Standard days in month (Outlet policy: 30)", type: "number", min: 1 },
  { key: "payroll.lop_base", label: "LOP base (GROSS / BASIC)", type: "text" },
  { key: "payroll.l2_memo_fine_paise", label: "L2 memo fine", type: "number", unit: "paise_to_rupees", step: 0.01 },
  { key: "payroll.short_work_penalty_paise", label: "Short work penalty", type: "number", unit: "paise_to_rupees", step: 0.01 },
  { key: "payroll.allow_manager_view", label: "Managers can view payroll", type: "boolean" },
  { key: "advance.max_amount_paise", label: "Max advance amount", type: "number", unit: "paise_to_rupees", step: 0.01 },
  { key: "advance.default_recovery_months", label: "Default recovery months", type: "number", min: 1 },
];

const DISCIPLINARY: ConfigField[] = [
  { key: "disciplinary.fine.l1_paise", label: "L1 fine", type: "number", unit: "paise_to_rupees", step: 0.01 },
  { key: "disciplinary.fine.l2_paise", label: "L2 fine", type: "number", unit: "paise_to_rupees", step: 0.01 },
  { key: "disciplinary.fine.l3_paise", label: "L3 fine", type: "number", unit: "paise_to_rupees", step: 0.01 },
  { key: "leaderboard.points.l1", label: "Leaderboard pts — L1", type: "number" },
  { key: "leaderboard.points.l2", label: "Leaderboard pts — L2", type: "number" },
  { key: "leaderboard.points.l3", label: "Leaderboard pts — L3", type: "number" },
  { key: "leaderboard.points.full_attendance", label: "Pts — Full attendance", type: "number" },
  { key: "leaderboard.points.zero_warnings", label: "Pts — Zero warnings", type: "number" },
  { key: "leaderboard.points.appreciation", label: "Pts — Appreciation", type: "number" },
  { key: "leaderboard.points.saved_loss", label: "Pts — Saved loss", type: "number" },
  { key: "leaderboard.points.streak_30", label: "Pts — 30-day streak", type: "number" },
  { key: "leaderboard.points.streak_60", label: "Pts — 60-day streak", type: "number" },
  { key: "leaderboard.points.streak_90", label: "Pts — 90-day streak", type: "number" },
  { key: "leaderboard.points.short_work_per_day", label: "Pts — Short work / day", type: "number" },
];

import { useTranslation } from "react-i18next";

export default function AdminSettings() {
  const { t } = useTranslation("admin");
  return (
    <div className="space-y-6 p-4 md:p-6">
      <header>
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </header>

      <Tabs defaultValue="roles" className="space-y-4">
        <TabsList className="flex flex-wrap">
          <TabsTrigger value="roles">{t("tabs.roles")}</TabsTrigger>
          <TabsTrigger value="dropdowns">{t("tabs.dropdowns")}</TabsTrigger>
          <TabsTrigger value="locations">{t("tabs.locations")}</TabsTrigger>
          <TabsTrigger value="functions">{t("tabs.functions")}</TabsTrigger>
          <TabsTrigger value="attendance">{t("tabs.attendance")}</TabsTrigger>
          <TabsTrigger value="leave">{t("tabs.leave")}</TabsTrigger>
          <TabsTrigger value="payroll">{t("tabs.payroll")}</TabsTrigger>
          <TabsTrigger value="disciplinary">{t("tabs.disciplinary")}</TabsTrigger>
          <TabsTrigger value="devices">{t("tabs.devices")}</TabsTrigger>
          <TabsTrigger value="kiosk">Kiosk</TabsTrigger>
          <TabsTrigger value="roster">Duty Roster</TabsTrigger>
        </TabsList>



        <TabsContent value="roles">
          <RolePermissionsEditor />
        </TabsContent>
        <TabsContent value="dropdowns">
          <DropdownOptionsEditor />
        </TabsContent>
        <TabsContent value="locations">
          <MasterDataEditor
            kind="location"
            title={t("sections.locations.title")}
            description={t("sections.locations.description")}
          />
        </TabsContent>
        <TabsContent value="functions">
          <MasterDataEditor
            kind="function"
            title={t("sections.functions.title")}
            description={t("sections.functions.description")}
          />
        </TabsContent>
        <TabsContent value="attendance">
          <ConfigSection
            title={t("sections.attendance.title")}
            description={t("sections.attendance.description")}
            prefix="attendance."
            fields={ATTENDANCE}
          />
        </TabsContent>
        <TabsContent value="leave">
          <ConfigSection
            title={t("sections.leave.title")}
            description={t("sections.leave.description")}
            prefix="leave."
            fields={LEAVE}
          />
        </TabsContent>
        <TabsContent value="payroll">
          <ConfigSection
            title={t("sections.payroll.title")}
            description={t("sections.payroll.description")}
            prefix=""
            fields={PAYROLL}
          />
        </TabsContent>
        <TabsContent value="disciplinary">
          <ConfigSection
            title={t("sections.disciplinary.title")}
            description={t("sections.disciplinary.description")}
            prefix=""
            fields={DISCIPLINARY}
          />
        </TabsContent>
        <TabsContent value="devices">
          <BiometricDevicesSection />
        </TabsContent>
        <TabsContent value="kiosk">
          <KioskPinSettings />
        </TabsContent>
        <TabsContent value="roster">
          <ConfigSection
            title="Duty roster deadlines & points"
            description="Cut-off day of the previous month for each level (individual leave day is in the current month), the hour of day, the grace window before penalties fire, and the points awarded or deducted."
            prefix="roster."
            fields={ROSTER}
          />
        </TabsContent>
      </Tabs>

    </div>
  );
}


