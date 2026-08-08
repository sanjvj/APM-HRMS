import { CalendarDays, CheckCheck } from "lucide-react";
import { ViewToggleNav } from "@/components/operations/ViewToggleNav";
import { useReportRosters, monthKey } from "@/features/duty-roster/hooks";
import { useDirectReports } from "@/features/duty-roster/shiftHooks";

/** Tabs for the Duty Roster module. Approvals shows for anyone with direct reports. */
export function RosterSubNav() {
  const reportsQ = useDirectReports();
  const rostersQ = useReportRosters(monthKey());
  const hasReports = (reportsQ.data ?? []).length > 0 || (rostersQ.data ?? []).length > 0;
  const pending = (rostersQ.data ?? []).filter((r) => r.status === "PENDING").length;

  const items = [
    { to: "/duty-roster", label: "My roster", icon: CalendarDays, end: true },
    ...(hasReports
      ? [
          {
            to: "/duty-roster/approvals",
            label: pending > 0 ? `Leave approvals (${pending})` : "Leave approvals",
            icon: CheckCheck,
          },
        ]
      : []),
  ];

  if (items.length === 1) return null;
  return <ViewToggleNav items={items} />;
}
