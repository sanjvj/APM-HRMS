import { createFileRoute } from "@tanstack/react-router";
import ExitIndex from "@/pages/exit/ExitIndex";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/exit/")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute ><ExitIndex /></ProtectedRoute>;
}
