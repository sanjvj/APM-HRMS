import { createFileRoute } from "@tanstack/react-router";
import Index from "@/pages/Index";

export const Route = createFileRoute("/_app/_gate/")({
  component: RouteComponent,
});

function RouteComponent() {
  return <Index />;
}
