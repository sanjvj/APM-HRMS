import { createFileRoute } from "@tanstack/react-router";
import PayrollList from "@/pages/payroll/PayrollList";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/finance/payroll")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute requirePermission={{ module: "payroll", action: "view" }}><PayrollList /></ProtectedRoute>;
}
