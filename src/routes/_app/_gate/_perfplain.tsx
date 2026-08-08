import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/_gate/_perfplain")({
  component: () => <Outlet />,
});
