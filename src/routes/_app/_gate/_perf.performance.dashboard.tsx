import { createFileRoute } from "@tanstack/react-router";
import PerformanceDashboardPage from "@/pages/performance/PerformanceDashboardPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/_perf/performance/dashboard")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute ><PerformanceDashboardPage /></ProtectedRoute>;
}
