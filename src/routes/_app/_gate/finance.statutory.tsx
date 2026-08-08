import { createFileRoute } from "@tanstack/react-router";
import StatutoryLayout from "@/pages/statutory/StatutoryLayout";

export const Route = createFileRoute("/_app/_gate/finance/statutory")({
  component: RouteComponent,
});

function RouteComponent() {
  return <StatutoryLayout />;
}
