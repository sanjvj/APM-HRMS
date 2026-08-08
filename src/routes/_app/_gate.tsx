import { createFileRoute } from "@tanstack/react-router";
import { LifecycleGate } from "@/components/onboarding/LifecycleGate";

export const Route = createFileRoute("/_app/_gate")({
  component: RouteComponent,
});

function RouteComponent() {
  return <LifecycleGate />;
}
