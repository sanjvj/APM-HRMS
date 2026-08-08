import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/_gate/attendance/")({
  beforeLoad: () => {
    throw redirect({ to: "/time/attendance" });
  },
});
