import { ACTIVE_STATUSES } from "@/api/projects";
import ProjectTable from "../components/ProjectTable";
import { useProjectsFilters } from "../ProjectsContext";

export default function ActiveView() {
  const { projects, isLoading } = useProjectsFilters();
  const active = projects.filter((p) => ACTIVE_STATUSES.includes(p.status));
  return (
    <ProjectTable
      projects={active}
      isLoading={isLoading}
      emptyLabel="No active projects — nothing in planning, in progress or paused."
    />
  );
}
