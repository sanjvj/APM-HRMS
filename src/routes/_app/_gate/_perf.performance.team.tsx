import { createFileRoute } from "@tanstack/react-router";
import TeamReviewsPage from "@/pages/performance/TeamReviewsPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/_perf/performance/team")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute allowed={["MD","MANAGER","LEADER"]}><TeamReviewsPage /></ProtectedRoute>;
}
