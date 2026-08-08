import { createFileRoute } from "@tanstack/react-router";
import TableView from "@/pages/projects/views/TableView";

export const Route = createFileRoute("/_app/_gate/projects/table")({
  component: RouteComponent,
});

function RouteComponent() {
  return <TableView />;
}
