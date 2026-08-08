import { createFileRoute } from "@tanstack/react-router";
import Training from "@/pages/training/Training";

export const Route = createFileRoute("/_app/_gate/training")({
  component: RouteComponent,
});

function RouteComponent() {
  return <Training />;
}
