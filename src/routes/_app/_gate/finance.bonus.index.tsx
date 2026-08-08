import { createFileRoute } from "@tanstack/react-router";
import BonusDashboardPage from "@/pages/bonus/BonusDashboardPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/finance/bonus/")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute allowed={["MD","MANAGER","HR"]}><BonusDashboardPage /></ProtectedRoute>;
}
