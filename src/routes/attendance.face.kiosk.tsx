import { createFileRoute } from "@tanstack/react-router";
import KioskPage from "@/pages/attendance/face/KioskPage";

export const Route = createFileRoute("/attendance/face/kiosk")({
  component: RouteComponent,
});

function RouteComponent() {
  return <KioskPage />;
}
