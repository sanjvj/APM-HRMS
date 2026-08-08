import { useEffect, useState } from "react";
import { loadFaceModels, loadFaceModelsFast } from "./faceApi";

export function useFaceModels() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadFaceModels()
      .then(() => { if (!cancelled) setReady(true); })
      .catch((e) => { if (!cancelled) setError(e?.message ?? "Failed to load face models"); });
    return () => { cancelled = true; };
  }, []);
  return { ready, error };
}

// Fast variant — loads only TinyFaceDetector + landmarks + recognition.
// Use for the live kiosk loop where per-frame latency matters more than
// max detection accuracy.
export function useFaceModelsFast() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadFaceModelsFast()
      .then(() => { if (!cancelled) setReady(true); })
      .catch((e) => { if (!cancelled) setError(e?.message ?? "Failed to load face models"); });
    return () => { cancelled = true; };
  }, []);
  return { ready, error };
}
