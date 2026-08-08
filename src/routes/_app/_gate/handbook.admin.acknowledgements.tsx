import { createFileRoute } from "@tanstack/react-router";
import HandbookAcknowledgements from "@/pages/handbook/HandbookAcknowledgements";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/handbook/admin/acknowledgements")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute allowed={["MD","HR"]}><HandbookAcknowledgements /></ProtectedRoute>;
}
