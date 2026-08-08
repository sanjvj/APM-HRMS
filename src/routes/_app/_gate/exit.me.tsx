import { createFileRoute } from "@tanstack/react-router";
import MyExitPage from "@/pages/exit/MyExitPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/exit/me")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute ><MyExitPage /></ProtectedRoute>;
}
