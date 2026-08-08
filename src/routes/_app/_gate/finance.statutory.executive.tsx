import { createFileRoute } from "@tanstack/react-router";
import ExecutiveStatutoryDashboard from "@/pages/statutory/ExecutiveStatutoryDashboard";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/finance/statutory/executive")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute allowed={["MD","MANAGER","HR"]}><ExecutiveStatutoryDashboard /></ProtectedRoute>;
}
