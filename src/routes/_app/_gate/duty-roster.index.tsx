import { createFileRoute } from "@tanstack/react-router";
import DutyRosterPage from "@/pages/duty-roster/DutyRosterPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/duty-roster/")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute ><DutyRosterPage /></ProtectedRoute>;
}
