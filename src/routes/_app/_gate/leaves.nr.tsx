import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/_gate/leaves/nr")({
  beforeLoad: () => {
    throw redirect({ to: "/time/nr" });
  },
});
