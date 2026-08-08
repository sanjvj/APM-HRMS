import { createFileRoute } from "@tanstack/react-router";
import EmployeeProfile from "@/pages/employees/EmployeeProfile";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/employees/$id")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute allowed={["MD","HR"]}><EmployeeProfile /></ProtectedRoute>;
}
