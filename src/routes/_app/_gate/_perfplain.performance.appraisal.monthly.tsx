import { createFileRoute } from "@tanstack/react-router";
import MonthlyReviewsPage from "@/pages/performance/MonthlyReviewsPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/_perfplain/performance/appraisal/monthly")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute requirePermission={{ module: "appraisal", action: "view" }}><MonthlyReviewsPage /></ProtectedRoute>;
}
