import { createFileRoute } from "@tanstack/react-router";
import HandbookAdmin from "@/pages/handbook/HandbookAdmin";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/handbook/admin/")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute allowed={["MD","HR"]}><HandbookAdmin /></ProtectedRoute>;
}
