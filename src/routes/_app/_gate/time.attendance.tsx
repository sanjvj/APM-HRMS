import { createFileRoute } from "@tanstack/react-router";
import AttendanceList from "@/pages/attendance/AttendanceList";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/time/attendance")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute requirePermission={{ module: "attendance", action: "view" }}><AttendanceList /></ProtectedRoute>;
}
