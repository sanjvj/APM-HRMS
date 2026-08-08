import { createFileRoute } from "@tanstack/react-router";
import HandbookPage from "@/pages/handbook/HandbookPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/handbook/")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute requirePermission={{ module: "handbook", action: "view" }}><HandbookPage /></ProtectedRoute>;
}
