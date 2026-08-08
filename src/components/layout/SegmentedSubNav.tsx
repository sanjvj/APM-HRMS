import { NavLink } from "@/lib/router-compat";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type SegmentedSubNavItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  visible?: boolean;
  end?: boolean;
};

interface Props {
  items: SegmentedSubNavItem[];
  className?: string;
}

export function SegmentedSubNav({ items, className }: Props) {
  const visible = items.filter((i) => i.visible !== false);
  if (visible.length === 0) return null;
  return (
    <div className={cn("w-full overflow-x-auto", className)}>
      <div className="inline-flex items-center gap-1 rounded-xl border bg-card p-1 shadow-xs">
        {visible.map(({ to, label, icon: Icon, end }) => {
          const prefix = to.endsWith("/") ? to : to + "/";
          const isPrefixOfAnother = visible.some((o) => o.to !== to && o.to.startsWith(prefix));
          const effectiveEnd = end ?? isPrefixOfAnother;
          return (
            <NavLink
              key={to}
              to={to}
              end={effectiveEnd}
              className={({ isActive }) =>
                cn(
                  "inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-primary text-primary-foreground shadow-xs ring-1 ring-primary/20"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )
              }
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </NavLink>
          );
        })}
      </div>
    </div>
  );
}

export default SegmentedSubNav;
