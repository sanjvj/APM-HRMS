import { createFileRoute } from "@tanstack/react-router";
import SettlementsList from "@/pages/finance/SettlementsList";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/finance/settlements")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute requirePermission={{ module: "payroll", action: "view" }}><SettlementsList /></ProtectedRoute>;
}
