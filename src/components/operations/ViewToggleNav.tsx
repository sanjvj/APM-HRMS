import { NavLink } from "@/lib/router-compat";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type ViewToggleItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
};

export function ViewToggleNav({ items }: { items: ViewToggleItem[] }) {
  return (
    <div className="w-full overflow-x-auto">
      <div className="inline-flex items-center gap-1 rounded-xl border bg-card p-1 shadow-xs">
        {items.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cn(
                "inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-medium transition-colors",
                isActive
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )
            }
          >
            <Icon className="h-4 w-4" />
            <span>{label}</span>
          </NavLink>
        ))}
      </div>
    </div>
  );
}

export default ViewToggleNav;
