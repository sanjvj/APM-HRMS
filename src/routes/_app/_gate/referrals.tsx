import { createFileRoute } from "@tanstack/react-router";
import ReferralsLayout from "@/pages/referrals/ReferralsLayout";

export const Route = createFileRoute("/_app/_gate/referrals")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ReferralsLayout />;
}
