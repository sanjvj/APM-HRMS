import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/_gate/time/")({
  beforeLoad: () => {
    throw redirect({ to: "/time/attendance" });
  },
});
