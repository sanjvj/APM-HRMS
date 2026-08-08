import { createFileRoute } from "@tanstack/react-router";
import SalaryPaymentDashboardPage from "@/pages/salary-payments/SalaryPaymentDashboardPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/finance/salary-payments")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute ><SalaryPaymentDashboardPage /></ProtectedRoute>;
}
