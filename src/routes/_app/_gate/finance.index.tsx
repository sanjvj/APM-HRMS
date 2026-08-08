import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/_gate/finance/")({
  beforeLoad: () => {
    throw redirect({ to: "/finance/payroll" });
  },
});
