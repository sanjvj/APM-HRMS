import { createFileRoute } from "@tanstack/react-router";
import ExitDetailPage from "@/pages/exit/ExitDetailPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/exit/detail/$id")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute ><ExitDetailPage /></ProtectedRoute>;
}
