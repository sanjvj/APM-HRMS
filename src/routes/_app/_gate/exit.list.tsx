import { createFileRoute } from "@tanstack/react-router";
import ExitListPage from "@/pages/exit/ExitListPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/exit/list")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute allowed={["MD","HR"]}><ExitListPage /></ProtectedRoute>;
}
