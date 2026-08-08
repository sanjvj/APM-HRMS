import { createFileRoute } from "@tanstack/react-router";
import ProjectsLayout from "@/pages/projects/ProjectsLayout";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/projects")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute requirePermission={{ module: "projects", action: "view" }}><ProjectsLayout /></ProtectedRoute>;
}
