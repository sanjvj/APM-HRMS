import { createFileRoute } from "@tanstack/react-router";
import NrEntitlements from "@/pages/leaves/NrEntitlements";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/time/nr")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute requirePermission={{ module: "leaves", action: "view" }}><NrEntitlements /></ProtectedRoute>;
}
