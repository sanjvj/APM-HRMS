import { Outlet } from "@/lib/router-compat";
import { IndianRupee, Wallet, HandCoins, ShieldAlert, LineChart, Sparkles, Gift, Banknote, ScrollText } from "lucide-react";
import { SegmentedSubNav } from "@/components/layout/SegmentedSubNav";
import { useCanAccess } from "@/features/auth/usePermissions";
import { useAuthProfile } from "@/features/auth/useAuthProfile";
import type { AppRole } from "@/types/domain";

export default function FinanceLayout() {
  const payroll = useCanAccess("payroll", "view");
  const profileQ = useAuthProfile();
  const roles = (profileQ.data?.roles ?? []) as AppRole[];
  const isAdmin = roles.includes("MD") || roles.includes("MANAGER");
  const isExec = isAdmin || roles.includes("HR");
  const isEmployee = roles.includes("IC") && !isAdmin;
  const isManager = (roles.includes("MANAGER") || roles.includes("LEADER")) && !isAdmin;

  return (
    <div className="space-y-5 p-4 md:p-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Payroll Management</h1>
        <p className="text-sm text-muted-foreground">
          Payroll, bonus, salary payments, statutory and joining bond.
        </p>
      </div>
      <SegmentedSubNav
        items={[
          {
            to: "/finance/payroll-dashboard",
            label: "Dashboard",
            icon: LineChart,
            visible: isExec,
          },
          {
            to: "/finance/payroll",
            label: "Payroll",
            icon: IndianRupee,
            visible: payroll.allowed && !isEmployee && !isManager,
          },
          {
            to: "/finance/salary-payments",
            label: "Salary Payments",
            icon: Banknote,
            visible: true,
          },
          {
            to: "/finance/bonus",
            label: "Bonus Admin",
            icon: Sparkles,
            visible: isExec,
          },
          {
            to: "/finance/bonus/cycles",
            label: "Bonus Overview",
            icon: Gift,
            visible: isAdmin,
          },
          {
            to: "/finance/bonus/me",
            label: "My Bonus",
            icon: Gift,
            visible: true,
          },
          {
            to: "/finance/statutory",
            label: "Statutory",
            icon: ScrollText,
            visible: true,
          },
          {
            to: "/finance/joining-bond",
            label: "Joining Bond",
            icon: ScrollText,
            visible: true,
          },
          { to: "/finance/advances", label: "Advances", icon: Wallet, visible: true },
          {
            to: "/finance/welfare",
            label: "Welfare fund",
            icon: HandCoins,
            visible: !isEmployee,
          },
          {
            to: "/finance/settlements",
            label: "Settlements & Forfeits",
            icon: ShieldAlert,
            visible: isAdmin,
          },
        ]}
      />
      <div>
        <Outlet />
      </div>
    </div>
  );
}

