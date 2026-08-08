import { createFileRoute } from "@tanstack/react-router";
import StatutoryReportsPage from "@/pages/statutory/StatutoryReportsPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/finance/statutory/reports")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute allowed={["MD","MANAGER","HR"]}><StatutoryReportsPage /></ProtectedRoute>;
}
