import { Outlet } from "@/lib/router-compat";
import { CalendarCheck, Clock, CalendarRange, Moon, CalendarPlus } from "lucide-react";
import { SegmentedSubNav } from "@/components/layout/SegmentedSubNav";
import { useCanAccess } from "@/features/auth/usePermissions";
import { useAuthProfile } from "@/features/auth/useAuthProfile";
import type { AppRole } from "@/types/domain";

export default function TimeLayout() {
  const attendance = useCanAccess("attendance", "view");
  const leaves = useCanAccess("leaves", "view");
  const profileQ = useAuthProfile();
  const roles = (profileQ.data?.roles ?? []) as AppRole[];
  const isAdmin = roles.includes("MD") || roles.includes("MANAGER");
  const isEmployee = roles.includes("IC") && !isAdmin;

  return (
    <div className="space-y-5 p-4 md:p-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Time & Attendance</h1>
        <p className="text-sm text-muted-foreground">
          Attendance, permissions, leaves and NR entitlements in one place.
        </p>
      </div>
      <SegmentedSubNav
        items={[
          { to: "/time/attendance", label: "Attendance", icon: CalendarCheck, visible: attendance.allowed },
          { to: "/time/permissions", label: "Permissions", icon: Clock, visible: attendance.allowed },
          { to: "/time/leaves", label: "Leaves", icon: CalendarRange, visible: leaves.allowed },
          { to: "/time/weekoff-work", label: "Weekly-off worked", icon: CalendarPlus, visible: attendance.allowed },
          { to: "/time/nr", label: "NR entitlements", icon: Moon, visible: leaves.allowed && !isEmployee },
        ]}
      />
      <div>
        <Outlet />
      </div>
    </div>
  );
}
