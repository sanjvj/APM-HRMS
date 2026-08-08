import { Outlet } from "@/lib/router-compat";
import { LayoutDashboard, Users, Wallet, BarChart3, Settings2, FileSpreadsheet } from "lucide-react";
import { SegmentedSubNav } from "@/components/layout/SegmentedSubNav";
import { useAuthProfile } from "@/features/auth/useAuthProfile";
import type { AppRole } from "@/types/domain";

export default function StatutoryLayout() {
  const profileQ = useAuthProfile();
  const roles = (profileQ.data?.roles ?? []) as AppRole[];
  const isAdmin = roles.includes("MD") || roles.includes("MANAGER");
  const isExec = isAdmin || roles.includes("HR");

  const base = "/finance/statutory";

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-1">
        <div className="eyebrow">Compliance</div>
        <h2 className="text-lg font-semibold tracking-tight">Statutory Compliance</h2>
        <p className="text-sm text-muted-foreground">
          ESI &amp; PF configuration, coverage, deductions and audit — fully dynamic.
        </p>
      </div>
      <SegmentedSubNav
        items={[
          { to: base, label: "My compliance", icon: LayoutDashboard, visible: true, end: true },
          { to: `${base}/hr`, label: "HR overview", icon: Users, visible: isExec },
          { to: `${base}/payroll`, label: "Payroll", icon: Wallet, visible: isExec },
          { to: `${base}/executive`, label: "Executive", icon: BarChart3, visible: isExec },
          { to: `${base}/config`, label: "Config", icon: Settings2, visible: isAdmin },
          { to: `${base}/reports`, label: "Reports", icon: FileSpreadsheet, visible: isExec },
        ]}
      />
      <div>
        <Outlet />
      </div>
    </div>
  );
}
