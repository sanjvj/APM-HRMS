import { createFileRoute } from "@tanstack/react-router";
import EnrollPage from "@/pages/attendance/face/EnrollPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/attendance/face/enroll")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute allowed={["MD","HR"]} requirePermission={{ module: "face_kiosk", action: "view" }}><EnrollPage /></ProtectedRoute>;
}
