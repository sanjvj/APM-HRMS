import { createFileRoute } from "@tanstack/react-router";
import FinanceLayout from "@/pages/finance/FinanceLayout";

export const Route = createFileRoute("/_app/_gate/finance")({
  component: RouteComponent,
});

function RouteComponent() {
  return <FinanceLayout />;
}
