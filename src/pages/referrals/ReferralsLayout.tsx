import { NavLink, Outlet } from "@/lib/router-compat";
import { UserPlus, Inbox } from "lucide-react";
import { cn } from "@/lib/utils";
import { useHasRole } from "@/features/auth/useRoles";

export default function ReferralsLayout() {
  const isAdmin = useHasRole(["MD", "HR"]);
  const tabs = [
    { to: "/referrals", label: "My Referrals", icon: UserPlus, end: true, show: true },
    { to: "/referrals/inbox", label: "Referrals Inbox", icon: Inbox, show: isAdmin },
  ].filter((t) => t.show);

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight" style={{ fontFamily: "'Fraunces', serif" }}>Employee Referrals</h1>
        <p className="text-sm text-muted-foreground">Refer great candidates. Earn rewards on confirmation.</p>
      </div>
      {tabs.length > 1 && (
        <nav className="flex flex-wrap gap-1 border-b overflow-x-auto">
          {tabs.map((t) => (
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
      )}
      <Outlet />
    </div>
  );
}
