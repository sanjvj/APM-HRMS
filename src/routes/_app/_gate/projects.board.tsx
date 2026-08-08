import { createFileRoute } from "@tanstack/react-router";
import BoardView from "@/pages/projects/views/BoardView";

export const Route = createFileRoute("/_app/_gate/projects/board")({
  component: BoardView,
});
