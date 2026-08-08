import { Search, SlidersHorizontal, ArrowDownUp, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Label } from "@/components/ui/label";
import { ALL_STATUSES, PRIORITIES, STATUS_LABEL } from "@/api/projects";
import { useProjectsFilters, type SortKey } from "../ProjectsContext";

const SORTS: { key: SortKey; label: string }[] = [
  { key: "title", label: "Project name" },
  { key: "status", label: "Status" },
  { key: "priority", label: "Priority" },
  { key: "start_date", label: "Start date" },
  { key: "due_date", label: "Due date" },
];

export default function ProjectsToolbar() {
  const f = useProjectsFilters();
  const activeFilters = (f.status !== "all" ? 1 : 0) + (f.priority !== "all" ? 1 : 0);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative w-full sm:w-56">
        <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={f.search}
          onChange={(e) => f.setSearch(e.target.value)}
          placeholder="Search projects"
          className="h-9 pl-8"
        />
      </div>

      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" size="sm" className="h-9 gap-2">
            <SlidersHorizontal className="h-4 w-4" />
            Filter{activeFilters ? ` (${activeFilters})` : ""}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-64 space-y-3">
          <div className="space-y-1.5">
            <Label className="text-xs">Status</Label>
            <Select value={f.status} onValueChange={f.setStatus}>
              <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {ALL_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Priority</Label>
            <Select value={f.priority} onValueChange={f.setPriority}>
              <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All priorities</SelectItem>
                {PRIORITIES.map((p) => (
                  <SelectItem key={p} value={p} className="capitalize">{p.toLowerCase()}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {activeFilters > 0 && (
            <Button variant="ghost" size="sm" className="w-full gap-2" onClick={f.reset}>
              <X className="h-4 w-4" /> Clear filters
            </Button>
          )}
        </PopoverContent>
      </Popover>

      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" size="sm" className="h-9 gap-2">
            <ArrowDownUp className="h-4 w-4" /> Sort
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-56 space-y-3">
          <div className="space-y-1.5">
            <Label className="text-xs">Sort by</Label>
            <Select value={f.sortKey} onValueChange={(v) => f.setSortKey(v as SortKey)}>
              <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                {SORTS.map((s) => (
                  <SelectItem key={s.key} value={s.key}>{s.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Direction</Label>
            <Select value={f.sortAsc ? "asc" : "desc"} onValueChange={(v) => f.setSortAsc(v === "asc")}>
              <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="asc">Ascending</SelectItem>
                <SelectItem value="desc">Descending</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
