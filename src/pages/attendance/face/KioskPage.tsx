import { useEffect, useRef, useState } from "react";
import { format } from "date-fns";
import { Lock } from "lucide-react";
import { CameraView } from "@/components/face/CameraView";
import { KioskMatchCard } from "@/components/face/KioskMatchCard";
import { ModelLoadingOverlay } from "@/components/face/ModelLoadingOverlay";
import { KioskUnlockGate, lockKiosk } from "@/components/attendance/KioskUnlockGate";
import {
  FACE_MATCH_THRESHOLD,
  captureFrameJpeg,
  detectSingleFaceFast,
  getFaceApi,
  useFaceModelsFast,
  useKioskDescriptors,
  useKioskPunch,
} from "@/features/face";
import type { KioskPunchResult } from "@/api/face";

const SCAN_INTERVAL_MS = 400;
const COOLDOWN_MS = 15_000;

export default function KioskPage() {
  return (
    <KioskUnlockGate>
      <KioskInner />
    </KioskUnlockGate>
  );
}

function KioskInner() {


  const models = useFaceModelsFast();
  const descriptorsQ = useKioskDescriptors();
  const punchMut = useKioskPunch();
  const punchMutRef = useRef(punchMut);
  useEffect(() => { punchMutRef.current = punchMut; }, [punchMut]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const matcherRef = useRef<unknown>(null);
  const lockRef = useRef(false);
  const intervalRef = useRef<number | null>(null);

  const [geo, setGeo] = useState<{ lat: number | null; lng: number | null }>({ lat: null, lng: null });
  const [now, setNow] = useState(new Date());
  const [scanStatus, setScanStatus] = useState<"idle" | "scanning" | "matched" | "unknown" | "cooldown">("idle");
  const [lastResult, setLastResult] = useState<KioskPunchResult | null>(null);
  const [showUnknown, setShowUnknown] = useState(false);
  const [cooldownUntil, setCooldownUntil] = useState<number | null>(null);
  const [tickNow, setTickNow] = useState<number>(() => Date.now());
  const [videoReady, setVideoReady] = useState(false);
  const [matcherReady, setMatcherReady] = useState(false);
  const cooldownTimerRef = useRef<number | null>(null);

  // Clock
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  // Geolocation
  useEffect(() => {
    if (!("geolocation" in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => setGeo({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => setGeo({ lat: null, lng: null }),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }, []);

  // Build matcher when descriptors load
  useEffect(() => {
    setMatcherReady(false);
    matcherRef.current = null;
    if (!models.ready || !descriptorsQ.data?.length) return;
    const faceapi = getFaceApi();
    const labeled = descriptorsQ.data
      .filter((d) => Array.isArray(d.descriptor) && d.descriptor.length === 128)
      .map((d) => new faceapi.LabeledFaceDescriptors(
        d.employee_id,
        [Float32Array.from(d.descriptor)],
      ));
    if (labeled.length === 0) return;
    matcherRef.current = new faceapi.FaceMatcher(labeled, FACE_MATCH_THRESHOLD);
    setMatcherReady(true);
  }, [models.ready, descriptorsQ.data]);

  // Scanning loop
  useEffect(() => {
    if (!models.ready) return;
    if (!matcherReady) return;
    if (!videoReady) return;
    if (!videoRef.current) return;

    setScanStatus("scanning");
    const tick = async () => {
      if (lockRef.current || !videoRef.current) return;
      if (cooldownUntil && Date.now() < cooldownUntil) return;
      try {
        const det = await detectSingleFaceFast(videoRef.current);
        if (!det) return;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const m = (matcherRef.current as any).findBestMatch(det.descriptor);
        const distance: number = m.distance;
        const label: string = m.label;
        const confidence = 1 - distance;
        if (label === "unknown" || confidence < 0.5) {
          setScanStatus("unknown");
          setShowUnknown(true);
          window.setTimeout(() => setShowUnknown(false), 1500);
          return;
        }
        lockRef.current = true;
        const snapshot = captureFrameJpeg(videoRef.current, 0.6);
        const response = await punchMutRef.current.mutateAsync({
          employee_id: label,
          confidence,
          latitude: geo.lat,
          longitude: geo.lng,
          snapshot_base64: snapshot,
          device_info: navigator.userAgent,
        });
        if ("throttled" in response && response.throttled) {
          // Server-side cooldown hit — resync client cooldown, don't show a fresh card.
          setCooldownUntil(Date.now() + Math.max(1000, response.retry_after_ms));
          setScanStatus("cooldown");
          lockRef.current = false;
          return;
        }
        setLastResult(response as KioskPunchResult);
        setScanStatus("cooldown");
        setCooldownUntil(Date.now() + COOLDOWN_MS);
      } catch (e) {
        console.warn("scan tick error", e);
        lockRef.current = false;
      }
    };
    intervalRef.current = window.setInterval(tick, SCAN_INTERVAL_MS);
    return () => {
      if (intervalRef.current) window.clearInterval(intervalRef.current);
    };
  }, [models.ready, matcherReady, videoReady, geo.lat, geo.lng, cooldownUntil]);

  // Cooldown countdown ticker + auto-reset
  useEffect(() => {
    if (cooldownUntil == null) return;
    if (cooldownTimerRef.current) window.clearInterval(cooldownTimerRef.current);
    cooldownTimerRef.current = window.setInterval(() => {
      const t = Date.now();
      setTickNow(t);
      if (t >= cooldownUntil) {
        if (cooldownTimerRef.current) window.clearInterval(cooldownTimerRef.current);
        setCooldownUntil(null);
        setLastResult(null);
        lockRef.current = false;
        setScanStatus("scanning");
      }
    }, 250);
    return () => {
      if (cooldownTimerRef.current) window.clearInterval(cooldownTimerRef.current);
    };
  }, [cooldownUntil]);

  const cooldownSecondsLeft = cooldownUntil
    ? Math.max(0, Math.ceil((cooldownUntil - tickNow) / 1000))
    : 0;

  const descriptorsLoaded = !descriptorsQ.isLoading && !!descriptorsQ.data;
  const noEnrolled = descriptorsLoaded && (descriptorsQ.data?.length ?? 0) === 0;

  const statusLabel = scanStatus === "cooldown"
    ? `Next scan in ${cooldownSecondsLeft}s`
    : scanStatus === "matched"
    ? "Match Found"
    : scanStatus === "unknown"
    ? "Unknown Face"
    : scanStatus === "scanning"
    ? "Scanning…"
    : !models.ready
    ? "Loading models…"
    : !videoReady
    ? "Starting camera…"
    : noEnrolled
    ? "No enrolled faces"
    : !matcherReady
    ? "Preparing…"
    : "Initialising…";

  return (
    <div className="relative min-h-[100dvh] w-full overflow-hidden bg-[#0d0d0d] text-white">
      <div className="relative z-20 flex flex-col gap-3 px-4 pt-4 sm:flex-row sm:items-start sm:justify-between sm:px-6 sm:pt-6">
        <div className="flex items-center gap-3">
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-widest text-white/50 sm:text-xs">Annapoorna Mithai</p>
            <p className="text-base font-semibold sm:text-lg">Face Attendance Kiosk</p>
          </div>
          <button
            onClick={() => { lockKiosk(); window.location.reload(); }}
            className="flex shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-white/70 transition hover:bg-white/10"
          >
            <Lock className="h-3.5 w-3.5" /> Lock
          </button>
        </div>
        <div className="text-left sm:text-right">
          <p className="text-2xl font-semibold tabular-nums sm:text-3xl">{format(now, "h:mm:ss a")}</p>
          <p className="text-xs text-white/60 sm:text-sm">{format(now, "EEEE, d MMM yyyy")}</p>
        </div>
      </div>

      <div className="flex items-center justify-center px-4 pb-32 pt-4 sm:p-6">
        <div className="relative w-full max-w-2xl">
          <div className="relative aspect-[3/4] overflow-hidden rounded-2xl border border-cyan-400/30 shadow-[0_0_60px_-10px_rgba(34,211,238,0.6)] ring-2 ring-cyan-400/40 sm:aspect-[4/3] sm:rounded-3xl">
            <CameraView className="absolute inset-0" onReady={(v) => { videoRef.current = v; setVideoReady(true); }} />
            <div className="pointer-events-none absolute inset-0 rounded-2xl ring-2 ring-cyan-400/40 sm:rounded-3xl [animation:ping_2s_cubic-bezier(0,0,0.2,1)_infinite]" />
            {!models.ready && <ModelLoadingOverlay />}
          </div>
          <div className="mt-4 flex items-center justify-center sm:mt-6">
            <span className="rounded-full border border-white/20 bg-white/5 px-4 py-1.5 text-sm tracking-wide text-white/80">
              {statusLabel}
            </span>
          </div>
        </div>
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center px-4 sm:bottom-10">
        <KioskMatchCard
          result={lastResult}
          unknown={showUnknown && !lastResult}
          cooldownSecondsLeft={lastResult ? cooldownSecondsLeft : 0}
          cooldownTotalSeconds={COOLDOWN_MS / 1000}
        />
      </div>


      {(models.error || descriptorsQ.error) && (
        <div className="absolute inset-x-0 bottom-2 z-30 text-center text-xs text-red-300">
          {models.error ?? (descriptorsQ.error as Error)?.message}
        </div>
      )}
    </div>
  );
}
