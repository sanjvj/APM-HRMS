import { createFileRoute } from "@tanstack/react-router";
import BonusCyclesPage from "@/pages/bonus/BonusCyclesPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/finance/bonus/cycles")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute allowed={["MD","MANAGER"]}><BonusCyclesPage /></ProtectedRoute>;
}
