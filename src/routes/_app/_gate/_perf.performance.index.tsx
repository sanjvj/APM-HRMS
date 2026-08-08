import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/_gate/_perf/performance/")({
  beforeLoad: () => {
    throw redirect({ to: "/performance/dashboard" });
  },
});
