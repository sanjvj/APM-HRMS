import { createFileRoute } from "@tanstack/react-router";
import ChatPage from "@/pages/chat/ChatPage";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";

export const Route = createFileRoute("/_app/_gate/chat")({
  component: RouteComponent,
});

function RouteComponent() {
  return <ProtectedRoute requirePermission={{ module: "chat", action: "view" }}><ChatPage /></ProtectedRoute>;
}
