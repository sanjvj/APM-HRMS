import ProjectTable from "../components/ProjectTable";
import { useProjectsFilters } from "../ProjectsContext";

export default function TableView() {
  const { projects, isLoading } = useProjectsFilters();
  return <ProjectTable projects={projects} isLoading={isLoading} />;
}
