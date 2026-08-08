import { createFileRoute } from "@tanstack/react-router";
import SOP from "@/pages/sop/SOP";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/sop")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute ><SOP /></ProtectedRoute>;
}
