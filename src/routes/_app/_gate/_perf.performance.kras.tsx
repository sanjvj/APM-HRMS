import { createFileRoute } from "@tanstack/react-router";
import KraLibraryPage from "@/pages/performance/KraLibraryPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/_perf/performance/kras")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute allowed={["MD","MANAGER"]}><KraLibraryPage /></ProtectedRoute>;
}
