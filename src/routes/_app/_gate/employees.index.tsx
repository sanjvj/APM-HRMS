import { createFileRoute } from "@tanstack/react-router";
import EmployeesList from "@/pages/employees/EmployeesList";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/employees/")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute allowed={["MD","HR"]}><EmployeesList /></ProtectedRoute>;
}
