import { createFileRoute } from "@tanstack/react-router";
import PerfConfigPage from "@/pages/performance/ConfigPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/_perf/performance/config")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute allowed={["MD","MANAGER"]}><PerfConfigPage /></ProtectedRoute>;
}
