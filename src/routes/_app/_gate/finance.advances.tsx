import { createFileRoute } from "@tanstack/react-router";
import AdvancesPage from "@/pages/advances/AdvancesPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/finance/advances")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute ><AdvancesPage /></ProtectedRoute>;
}
