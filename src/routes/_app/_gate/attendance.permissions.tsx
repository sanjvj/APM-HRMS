import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/_gate/attendance/permissions")({
  beforeLoad: () => {
    throw redirect({ to: "/time/permissions" });
  },
});
