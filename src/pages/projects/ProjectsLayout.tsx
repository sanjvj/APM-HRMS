import { useState } from "react";
import { Outlet } from "@/lib/router-compat";
import {
  LayoutDashboard,
  Table as TableIcon,
  LayoutGrid,
  Calendar as CalendarIcon,
  Plus,
  Activity,
  GanttChartSquare,
  Columns3,
  PieChart,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ViewToggleNav } from "@/components/operations/ViewToggleNav";
import ProjectDialog from "./components/ProjectDialog";
import ProjectsToolbar from "./components/ProjectsToolbar";
import { ProjectsFiltersProvider } from "./ProjectsContext";
import { useCanManageProjects } from "./permissions";

export default function ProjectsLayout() {
  const [open, setOpen] = useState(false);
  const canManage = useCanManageProjects();

  return (
    <ProjectsFiltersProvider>
      <div className="space-y-4 p-4 md:p-6">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Projects</h1>
            <p className="text-sm text-muted-foreground">
              Track initiatives across owners, status, priority and dates.
            </p>
          </div>
          {canManage && (
            <Button onClick={() => setOpen(true)} className="gap-2 self-start md:self-auto">
              <Plus className="h-4 w-4" /> New project
            </Button>
          )}
        </div>

        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <ViewToggleNav
            items={[
              { to: "/projects/table", label: "All", icon: TableIcon },
              { to: "/projects/active", label: "Active", icon: Activity },
              { to: "/projects/timeline", label: "Timeline", icon: GanttChartSquare },
              { to: "/projects/board", label: "Board", icon: Columns3 },
              { to: "/projects/status", label: "Status Breakdown", icon: PieChart },
              { to: "/projects/dashboard", label: "Dashboard", icon: LayoutDashboard },
              { to: "/projects/gallery", label: "Gallery", icon: LayoutGrid },
              { to: "/projects/calendar", label: "Calendar", icon: CalendarIcon },
            ]}
          />
          <ProjectsToolbar />
        </div>

        <Outlet />
        {canManage && <ProjectDialog open={open} onOpenChange={setOpen} />}
      </div>
    </ProjectsFiltersProvider>
  );
}
