import { createFileRoute } from "@tanstack/react-router";
import SkillsLibraryPage from "@/pages/performance/SkillsLibraryPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/_perf/performance/skills")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute allowed={["MD","MANAGER"]}><SkillsLibraryPage /></ProtectedRoute>;
}
