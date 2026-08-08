import { createFileRoute } from "@tanstack/react-router";
import ProjectGoalsPage from "@/pages/projects/detail/ProjectGoalsPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/project/$projectId/")({
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <ProtectedRoute requirePermission={{ module: "projects", action: "view" }}>
      <ProjectGoalsPage />
    </ProtectedRoute>
  );
}
