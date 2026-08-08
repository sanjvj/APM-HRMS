import { createFileRoute } from "@tanstack/react-router";
import PerformanceLayout from "@/pages/performance/PerformanceLayout";

export const Route = createFileRoute("/_app/_gate/_perf")({
  component: RouteComponent,
});

function RouteComponent() {
  return <PerformanceLayout />;
}
