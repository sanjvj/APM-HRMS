import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/_gate/advances/")({
  beforeLoad: () => {
    throw redirect({ to: "/finance/advances" });
  },
});
