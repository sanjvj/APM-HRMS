import { createFileRoute } from "@tanstack/react-router";
import DisciplinaryAndAppreciations from "@/pages/leaderboard/DisciplinaryAndAppreciations";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/discipline")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute requirePermission={{ module: "disciplinary", action: "view" }}><DisciplinaryAndAppreciations /></ProtectedRoute>;
}
