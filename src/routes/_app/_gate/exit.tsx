import { createFileRoute } from "@tanstack/react-router";
import ExitLayout from "@/pages/exit/ExitLayout";

export const Route = createFileRoute("/_app/_gate/exit")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ExitLayout />;
}
