import { createFileRoute } from "@tanstack/react-router";
import AppraisalPage from "@/pages/performance/AppraisalPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/_perfplain/performance/appraisal/")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute requirePermission={{ module: "appraisal", action: "view" }}><AppraisalPage /></ProtectedRoute>;
}
