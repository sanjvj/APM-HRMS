import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/_gate/statutory/hr")({
  beforeLoad: () => {
    throw redirect({ to: "/finance/statutory/hr" });
  },
});
