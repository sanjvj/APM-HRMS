import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/_gate/statutory/payroll")({
  beforeLoad: () => {
    throw redirect({ to: "/finance/statutory/payroll" });
  },
});
