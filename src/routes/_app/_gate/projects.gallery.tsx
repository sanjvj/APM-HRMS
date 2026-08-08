import { createFileRoute } from "@tanstack/react-router";
import GalleryView from "@/pages/projects/views/GalleryView";

export const Route = createFileRoute("/_app/_gate/projects/gallery")({
  component: RouteComponent,
});

function RouteComponent() {
  return <GalleryView />;
}
