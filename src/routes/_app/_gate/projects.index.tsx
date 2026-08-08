import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/_gate/projects/")({
  beforeLoad: () => {
    throw redirect({ to: "/projects/table" });
  },
});
