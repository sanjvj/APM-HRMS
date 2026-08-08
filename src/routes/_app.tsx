import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";
import AppLayout from "@/components/layout/AppLayout";

export const Route = createFileRoute("/_app")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute><AppLayout /></ProtectedRoute>;
}
