import { createFileRoute } from "@tanstack/react-router";
import CreateEmployee from "@/pages/employees/CreateEmployee";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/employees/new")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute allowed={["MD","HR"]}><CreateEmployee /></ProtectedRoute>;
}
