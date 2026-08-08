import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/_gate/payroll/welfare")({
  beforeLoad: () => {
    throw redirect({ to: "/finance/welfare" });
  },
});
