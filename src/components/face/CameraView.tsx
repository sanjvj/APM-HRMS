import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";

interface Props {
  facingMode?: "user" | "environment";
  className?: string;
  onReady?: (video: HTMLVideoElement) => void;
}

export function CameraView({ facingMode = "user", className, onReady }: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const onReadyRef = useRef(onReady);
  const [error, setError] = useState<string | null>(null);
  const [streaming, setStreaming] = useState(false);

  // Keep the latest onReady in a ref so we don't retear the stream when
  // parent re-renders pass a new inline callback.
  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (cancelled || !videoRef.current) {
          stream?.getTracks().forEach((t) => t.stop());
          return;
        }
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setStreaming(true);
        onReadyRef.current?.(videoRef.current);
      } catch (e) {
        setError((e as Error).message ?? "Camera access denied");
      }
    })();
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [facingMode]);

  return (
    <div className={className}>
      {error ? (
        <div className="flex h-full w-full items-center justify-center bg-black/80 p-6 text-center text-sm text-destructive-foreground">
          {error}. Please allow camera access and refresh.
        </div>
      ) : (
        <video ref={videoRef} className="h-full w-full object-cover" playsInline muted />
      )}
      {!streaming && !error && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-white">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      )}
    </div>
  );
}
