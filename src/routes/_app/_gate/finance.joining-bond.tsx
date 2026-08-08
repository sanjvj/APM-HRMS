import { createFileRoute } from "@tanstack/react-router";
import JoiningBondDashboardPage from "@/pages/joining-bond/JoiningBondDashboardPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/finance/joining-bond")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute ><JoiningBondDashboardPage /></ProtectedRoute>;
}
