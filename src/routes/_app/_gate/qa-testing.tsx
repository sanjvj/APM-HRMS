import { createFileRoute } from "@tanstack/react-router";
import QATestDashboard from "@/pages/qa/QATestDashboard";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/qa-testing")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute allowed={["MD","MANAGER"]}><QATestDashboard /></ProtectedRoute>;
}
