import { createFileRoute } from "@tanstack/react-router";
import MyPhotoPage from "@/pages/attendance/face/MyPhotoPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/attendance/face/me")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute ><MyPhotoPage /></ProtectedRoute>;
}
