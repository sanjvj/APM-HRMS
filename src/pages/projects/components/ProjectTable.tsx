import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { Project } from "@/api/projects";
import { DateCell, PriorityCell, StatusCell, TextCell, UrlCell } from "./inline/cells";
import { ownerName } from "../ProjectsContext";

export default function ProjectTable({
  projects,
  isLoading,
  emptyLabel = "No projects yet.",
}: {
  projects: Project[];
  isLoading?: boolean;
  emptyLabel?: string;
}) {
  return (
    <Card>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-[200px]">Project name</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Owner</TableHead>
              <TableHead className="whitespace-nowrap">Start date</TableHead>
              <TableHead className="whitespace-nowrap">Due date</TableHead>
              <TableHead>Priority</TableHead>
              <TableHead>URL</TableHead>
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={8} className="py-8 text-center text-sm text-muted-foreground">Loading…</TableCell>
              </TableRow>
            ) : projects.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="py-8 text-center text-sm text-muted-foreground">{emptyLabel}</TableCell>
              </TableRow>
            ) : (
              projects.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-medium">
                    <TextCell project={p} field="title" className="font-medium" />
                  </TableCell>
                  <TableCell><StatusCell project={p} /></TableCell>
                  <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                    {ownerName(p) ?? "—"}
                  </TableCell>
                  <TableCell><DateCell project={p} field="start_date" placeholder="Start" /></TableCell>
                  <TableCell><DateCell project={p} field="due_date" placeholder="Due" /></TableCell>
                  <TableCell><PriorityCell project={p} /></TableCell>
                  <TableCell><UrlCell project={p} /></TableCell>
                  <TableCell>
                    <Button variant="ghost" size="icon" className="h-7 w-7" asChild>
                      <Link to="/project/$projectId" params={{ projectId: p.id }} aria-label={`Open ${p.title}`}>
                        <ArrowUpRight className="h-4 w-4" />
                      </Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </Card>
  );
}
