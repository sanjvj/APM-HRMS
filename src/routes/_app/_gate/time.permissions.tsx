import { createFileRoute } from "@tanstack/react-router";
import PermissionsList from "@/pages/attendance/PermissionsList";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/time/permissions")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute requirePermission={{ module: "attendance", action: "view" }}><PermissionsList /></ProtectedRoute>;
}
