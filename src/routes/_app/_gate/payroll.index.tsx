import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/_gate/payroll/")({
  beforeLoad: () => {
    throw redirect({ to: "/finance/payroll" });
  },
});
