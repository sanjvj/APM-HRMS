import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { useProjects } from "@/features/projects/hooks";
import type { Project, ProjectPriority, ProjectStatus } from "@/api/projects";

export type SortKey = "title" | "status" | "priority" | "start_date" | "due_date";

type Ctx = {
  search: string;
  setSearch: (v: string) => void;
  status: string;
  setStatus: (v: string) => void;
  priority: string;
  setPriority: (v: string) => void;
  sortKey: SortKey;
  setSortKey: (v: SortKey) => void;
  sortAsc: boolean;
  setSortAsc: (v: boolean) => void;
  reset: () => void;
  projects: Project[];
  isLoading: boolean;
};

const ProjectsFiltersContext = createContext<Ctx | null>(null);

export function ProjectsFiltersProvider({ children }: { children: ReactNode }) {
  const { data = [], isLoading } = useProjects();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [priority, setPriority] = useState("all");
  const [sortKey, setSortKey] = useState<SortKey>("due_date");
  const [sortAsc, setSortAsc] = useState(true);

  const projects = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = data.filter((p) => {
      if (q && !`${p.title} ${p.description ?? ""}`.toLowerCase().includes(q)) return false;
      if (status !== "all" && p.status !== (status as ProjectStatus)) return false;
      if (priority !== "all" && p.priority !== (priority as ProjectPriority)) return false;
      return true;
    });
    const arr = [...filtered];
    arr.sort((a, b) => {
      const av = a[sortKey] ?? "";
      const bv = b[sortKey] ?? "";
      return sortAsc
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av));
    });
    return arr;
  }, [data, search, status, priority, sortKey, sortAsc]);

  const value: Ctx = {
    search,
    setSearch,
    status,
    setStatus,
    priority,
    setPriority,
    sortKey,
    setSortKey,
    sortAsc,
    setSortAsc,
    reset: () => {
      setSearch("");
      setStatus("all");
      setPriority("all");
    },
    projects,
    isLoading,
  };

  return <ProjectsFiltersContext.Provider value={value}>{children}</ProjectsFiltersContext.Provider>;
}

export function useProjectsFilters() {
  const ctx = useContext(ProjectsFiltersContext);
  if (!ctx) throw new Error("useProjectsFilters must be used inside ProjectsFiltersProvider");
  return ctx;
}

export function ownerName(p: Project) {
  if (!p.owner) return null;
  return [p.owner.first_name, p.owner.last_name].filter(Boolean).join(" ");
}
