import { useCallback, useEffect, useRef, useState } from "react";
import { Play, Pause, Volume2, VolumeX, Maximize } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

interface Props {
  src: string;
  /** seconds already watched, used to resume + as starting "max reached" */
  initialWatchedSeconds?: number;
  /** Required fraction of total duration before onCompleted fires (e.g. 0.95) */
  minWatchRatio?: number;
  /** Called periodically (throttled) with the maximum seconds watched so far */
  onProgress?: (watchedSeconds: number, durationSeconds: number) => void;
  /** Called once when minWatchRatio is reached */
  onCompleted?: () => void;
  className?: string;
}

function formatTime(s: number) {
  if (!Number.isFinite(s) || s < 0) s = 0;
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

/**
 * Unskippable HTML5 video player.
 * - No seek bar; arrow-key seeking and right-click are blocked.
 * - If the user (or any other code) advances currentTime past their `maxReached`,
 *   we snap it back. So they can rewind freely but cannot skip ahead.
 */
export function UnskippableVideoPlayer({
  src,
  initialWatchedSeconds = 0,
  minWatchRatio = 0.95,
  onProgress,
  onCompleted,
  className,
}: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const maxReachedRef = useRef<number>(initialWatchedSeconds);
  const lastReportedRef = useRef<number>(initialWatchedSeconds);
  const completedRef = useRef<boolean>(false);

  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [current, setCurrent] = useState(initialWatchedSeconds);
  const [duration, setDuration] = useState(0);

  // Initial resume position once metadata is ready
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onMeta = () => {
      setDuration(v.duration || 0);
      const start = Math.min(initialWatchedSeconds, Math.max(0, (v.duration || 0) - 0.5));
      if (start > 0) {
        v.currentTime = start;
        maxReachedRef.current = start;
        setCurrent(start);
      }
    };
    v.addEventListener("loadedmetadata", onMeta);
    return () => v.removeEventListener("loadedmetadata", onMeta);
  }, [initialWatchedSeconds]);

  const reportProgress = useCallback((force = false) => {
    const next = maxReachedRef.current;
    if (force || next - lastReportedRef.current >= 5) {
      lastReportedRef.current = next;
      onProgress?.(next, videoRef.current?.duration || 0);
    }
    const dur = videoRef.current?.duration || 0;
    if (!completedRef.current && dur > 0 && next >= dur * minWatchRatio) {
      completedRef.current = true;
      onCompleted?.();
    }
  }, [onProgress, onCompleted, minWatchRatio]);

  const onTimeUpdate = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    // Block forward seeking: if currentTime jumped past maxReached + small grace, snap back.
    if (v.currentTime > maxReachedRef.current + 0.75) {
      v.currentTime = maxReachedRef.current;
      return;
    }
    if (v.currentTime > maxReachedRef.current) {
      maxReachedRef.current = v.currentTime;
    }
    setCurrent(v.currentTime);
    reportProgress();
  }, [reportProgress]);

  const onSeeking = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.currentTime > maxReachedRef.current + 0.75) {
      v.currentTime = maxReachedRef.current;
    }
  }, []);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) v.play(); else v.pause();
  }, []);

  const toggleMute = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
  }, []);

  const changeVolume = useCallback((value: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.volume = value;
    setVolume(value);
    if (value === 0) { v.muted = true; setMuted(true); }
    else if (v.muted) { v.muted = false; setMuted(false); }
  }, []);

  const goFullscreen = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen();
    else el.requestFullscreen?.();
  }, []);

  // Block arrow-key seeking when the video has focus
  const onKeyDown = useCallback((e: React.KeyboardEvent) => {
    if ([" ", "ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown", "Home", "End"].includes(e.key)) {
      e.preventDefault();
      if (e.key === " ") togglePlay();
    }
  }, [togglePlay]);

  // Persist final progress on unmount / pause / end / tab close
  useEffect(() => {
    const flush = () => reportProgress(true);
    const onVis = () => { if (document.visibilityState === "hidden") flush(); };
    window.addEventListener("beforeunload", flush);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("beforeunload", flush);
      document.removeEventListener("visibilitychange", onVis);
      flush();
    };
  }, [reportProgress]);

  const progressPct = duration > 0 ? Math.min(100, (current / duration) * 100) : 0;

  return (
    <div
      ref={containerRef}
      className={cn("relative w-full overflow-hidden rounded-lg bg-black shadow-brand", className)}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={onKeyDown}
      tabIndex={0}
    >
      <video
        ref={videoRef}
        src={src}
        className="w-full aspect-video bg-black"
        controlsList="nodownload noplaybackrate noremoteplayback"
        disablePictureInPicture
        disableRemotePlayback
        playsInline
        preload="metadata"
        onTimeUpdate={onTimeUpdate}
        onSeeking={onSeeking}
        onPlay={() => setPlaying(true)}
        onPause={() => { setPlaying(false); reportProgress(true); }}
        onEnded={() => { setPlaying(false); reportProgress(true); }}
        onClick={togglePlay}
      />
      <div className="flex items-center gap-2 bg-black/90 px-3 py-2 text-white">
        <Button size="icon" variant="ghost" className="h-8 w-8 text-white hover:bg-white/10" onClick={togglePlay} aria-label={playing ? "Pause" : "Play"}>
          {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </Button>
        <Button size="icon" variant="ghost" className="h-8 w-8 text-white hover:bg-white/10" onClick={toggleMute} aria-label={muted ? "Unmute" : "Mute"}>
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </Button>
        <input
          type="range"
          min={0} max={1} step={0.05}
          value={muted ? 0 : volume}
          onChange={(e) => changeVolume(Number(e.target.value))}
          className="w-20 accent-primary"
          aria-label="Volume"
        />
        <div className="flex-1 px-2">
          <Progress value={progressPct} className="h-1.5" />
        </div>
        <span className="text-xs tabular-nums opacity-80">
          {formatTime(current)} / {formatTime(duration)}
        </span>
        <Button size="icon" variant="ghost" className="h-8 w-8 text-white hover:bg-white/10" onClick={goFullscreen} aria-label="Fullscreen">
          <Maximize className="h-4 w-4" />
        </Button>
      </div>
      <div className="bg-black/60 px-3 py-1 text-center text-[11px] text-white/70">
        Skipping forward is disabled — watch the video to unlock the quiz.
      </div>
    </div>
  );
}
