import { Outlet } from "@/lib/router-compat";
import { LayoutDashboard, Target, Sparkles, Calendar, ClipboardList, Users, Settings2, Award, CalendarCheck, Goal } from "lucide-react";
import { SegmentedSubNav } from "@/components/layout/SegmentedSubNav";
import { useAuthProfile } from "@/features/auth/useAuthProfile";
import type { AppRole } from "@/types/domain";

export default function PerformanceLayout() {
  const profileQ = useAuthProfile();
  const roles = (profileQ.data?.roles ?? []) as AppRole[];
  const isAdmin = roles.includes("MD") || roles.includes("MANAGER");
  const isExec = isAdmin || roles.includes("HR");
  const isMgr = isAdmin || roles.includes("MANAGER") || roles.includes("LEADER");

  return (
    <div className="space-y-5 p-4 md:p-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Performance</h1>
        <p className="text-sm text-muted-foreground">
          KRAs, monthly reviews and appraisals — configurable end-to-end.
        </p>
      </div>
      <SegmentedSubNav
        items={[
          { to: "/performance/dashboard", label: "Dashboard", icon: LayoutDashboard, visible: true },
          { to: "/performance/my-reviews", label: "My reviews", icon: ClipboardList, visible: true },
          { to: "/performance/team", label: "Team reviews", icon: Users, visible: isMgr },
          { to: "/performance/appraisal", label: "Appraisal", icon: Award, visible: true },
          { to: "/performance/appraisal/monthly", label: "Monthly Review", icon: CalendarCheck, visible: true },
          { to: "/performance/appraisal/annual", label: "Annual Appraisal", icon: Award, visible: true },
          { to: "/performance/kra-goals", label: "KRA Goals", icon: Goal, visible: isMgr },
          { to: "/performance/cycles", label: "Cycles", icon: Calendar, visible: isAdmin },
          { to: "/performance/kras", label: "KRA library", icon: Target, visible: isAdmin },
          { to: "/performance/skills", label: "Skills library", icon: Sparkles, visible: isAdmin },
          { to: "/performance/config", label: "Config", icon: Settings2, visible: isAdmin },
        ]}
      />
      <div>
        <Outlet />
      </div>
    </div>
  );
}
