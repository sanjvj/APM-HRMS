import { createFileRoute } from "@tanstack/react-router";
import DepartmentTasksPage from "@/pages/projects/detail/DepartmentTasksPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/project/$projectId/$dept")({
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <ProtectedRoute requirePermission={{ module: "projects", action: "view" }}>
      <DepartmentTasksPage />
    </ProtectedRoute>
  );
}
