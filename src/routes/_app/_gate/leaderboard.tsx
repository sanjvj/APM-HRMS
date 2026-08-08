import { createFileRoute } from "@tanstack/react-router";
import Leaderboard from "@/pages/leaderboard/Leaderboard";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/leaderboard")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute requirePermission={{ module: "leaderboard", action: "view" }}><Leaderboard /></ProtectedRoute>;
}
