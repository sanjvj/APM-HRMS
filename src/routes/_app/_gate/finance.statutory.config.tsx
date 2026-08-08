import { createFileRoute } from "@tanstack/react-router";
import StatutoryConfigPage from "@/pages/statutory/StatutoryConfigPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/finance/statutory/config")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute allowed={["MD","MANAGER"]}><StatutoryConfigPage /></ProtectedRoute>;
}
