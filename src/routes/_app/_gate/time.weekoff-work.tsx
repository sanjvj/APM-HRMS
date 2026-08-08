import { createFileRoute } from "@tanstack/react-router";
import WeekOffWorkPage from "@/pages/time/WeekOffWorkPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/time/weekoff-work")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute requirePermission={{ module: "attendance", action: "view" }}><WeekOffWorkPage /></ProtectedRoute>;
}
