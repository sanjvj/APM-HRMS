import { createFileRoute } from "@tanstack/react-router";
import CyclesPage from "@/pages/performance/CyclesPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/_perf/performance/cycles")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute allowed={["MD","MANAGER"]}><CyclesPage /></ProtectedRoute>;
}
