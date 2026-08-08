import { createFileRoute } from "@tanstack/react-router";
import KraGoalsPage from "@/pages/performance/KraGoalsPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/_perfplain/performance/kra-goals")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute ><KraGoalsPage /></ProtectedRoute>;
}
