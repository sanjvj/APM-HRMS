import { NavLink, Outlet } from "@/lib/router-compat";
import { Headphones, Inbox, LayoutDashboard, LineChart, Settings, FileText } from "lucide-react";
import { cn } from "@/lib/utils";
import { useHasRole } from "@/features/auth/useRoles";

const tabs = [
  { to: "/helpdesk", label: "My Helpdesk", icon: Headphones, end: true },
  { to: "/helpdesk/inbox", label: "Ticket Inbox", icon: Inbox, roles: ["MD", "MANAGER", "HR", "MANAGER", "LEADER"] as const },
  { to: "/helpdesk/hr", label: "HR Dashboard", icon: LayoutDashboard, roles: ["MD", "MANAGER", "HR"] as const },
  { to: "/helpdesk/executive", label: "Executive Analytics", icon: LineChart, roles: ["MD", "MANAGER", "HR"] as const },
  { to: "/helpdesk/reports", label: "Reports", icon: FileText, roles: ["MD", "MANAGER", "HR", "MANAGER", "LEADER"] as const },
  { to: "/helpdesk/admin", label: "Helpdesk Config", icon: Settings, roles: ["MD", "MANAGER"] as const },
];

export default function HelpdeskLayout() {
  const isExec = useHasRole(["MD", "MANAGER", "HR"]);
  const isManager = useHasRole(["MD", "MANAGER", "HR", "MANAGER", "LEADER"]);
  const isAdmin = useHasRole(["MD", "MANAGER"]);

  const visible = tabs.filter((t) => {
    if (!t.roles) return true;
    if (t.roles.includes("MANAGER" as any) || t.roles.includes("LEADER" as any)) return isManager;
    if (t.roles.includes("HR" as any)) return isExec;
    return isAdmin;
  });

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight" style={{ fontFamily: "'Fraunces', serif" }}>Helpdesk Desk</h1>
        <p className="text-sm text-muted-foreground">Raise, triage and resolve employee tickets.</p>
      </div>
      <nav className="flex flex-wrap gap-1 border-b overflow-x-auto">
        {visible.map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            end={t.end}
            className={({ isActive }) => cn(
              "flex items-center gap-2 rounded-t-md px-3 py-2 text-sm border-b-2 -mb-px whitespace-nowrap",
              isActive ? "border-primary text-primary font-medium" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            <t.icon className="h-4 w-4" />{t.label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </div>
  );
}
