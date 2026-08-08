import { createFileRoute } from "@tanstack/react-router";
import MyBonusPage from "@/pages/bonus/MyBonusPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/finance/bonus/me")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute ><MyBonusPage /></ProtectedRoute>;
}
