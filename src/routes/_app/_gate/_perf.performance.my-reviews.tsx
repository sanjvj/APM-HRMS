import { createFileRoute } from "@tanstack/react-router";
import MyReviewsPage from "@/pages/performance/MyReviewsPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/_perf/performance/my-reviews")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute ><MyReviewsPage /></ProtectedRoute>;
}
