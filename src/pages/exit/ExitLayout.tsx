import { Outlet, NavLink } from "@/lib/router-compat";
import { cn } from "@/lib/utils";
import { useAuthProfile } from "@/features/auth/useAuthProfile";
import type { AppRole } from "@/types/domain";

export default function ExitLayout() {
  const roles = (useAuthProfile().data?.roles ?? []) as AppRole[];
  const isAdmin = roles.includes("MD") || roles.includes("HR");
  const link = ({ isActive }: { isActive: boolean }) =>
    cn("px-3 py-2 text-sm rounded-md whitespace-nowrap",
       isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted");
  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Exit Management &amp; F&amp;F</h1>
          <p className="text-sm text-muted-foreground">Full lifecycle separation, clearance, and Full &amp; Final settlement.</p>
        </div>
      </div>
      <div className="flex gap-1 overflow-x-auto border-b pb-1">
        <NavLink to="/exit/me" end className={link}>My exit</NavLink>
        {isAdmin && <NavLink to="/exit" end className={link}>HR dashboard</NavLink>}
        {isAdmin && <NavLink to="/exit/list" className={link}>All requests</NavLink>}
      </div>
      <Outlet />
    </div>
  );
}
