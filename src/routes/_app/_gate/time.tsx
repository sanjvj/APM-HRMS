import { createFileRoute } from "@tanstack/react-router";
import TimeLayout from "@/pages/time/TimeLayout";

export const Route = createFileRoute("/_app/_gate/time")({
  component: RouteComponent,
});

function RouteComponent() {
  return <TimeLayout />;
}
