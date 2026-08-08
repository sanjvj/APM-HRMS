import { Loader2 } from "lucide-react";

export function ModelLoadingOverlay({ message = "Loading face models…" }: { message?: string }) {
  return (
    <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-black/85 text-white">
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
      <p className="text-sm">{message}</p>
      <p className="text-xs text-white/60">First load downloads ~6 MB of models</p>
    </div>
  );
}
