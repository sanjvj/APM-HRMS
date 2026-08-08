import { createFileRoute } from "@tanstack/react-router";
import AnnualAppraisalPage from "@/pages/performance/AnnualAppraisalPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/_perfplain/performance/appraisal/annual")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute requirePermission={{ module: "appraisal", action: "view" }}><AnnualAppraisalPage /></ProtectedRoute>;
}
