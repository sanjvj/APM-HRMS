import { useCallback, useEffect, useRef, useState } from "react";
import { CornerUpLeft } from "lucide-react";
import { cn } from "@/lib/utils";

const SWIPE_THRESHOLD = 56;
const MAX_DRAG = 84;
const LONG_PRESS_MS = 450;

interface Props {
  mine: boolean;
  enabled: boolean;
  onReply: () => void;
  onLongPress: () => void;
  children: React.ReactNode;
  className?: string;
}

/** Touch wrapper: horizontal swipe triggers reply, long press opens the action sheet. */
export function SwipeableMessage({ mine, enabled, onReply, onLongPress, children, className }: Props) {
  const [dx, setDx] = useState(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  const axis = useRef<"none" | "x" | "y">("none");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fired = useRef(false);

  const clearTimer = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  if (!enabled) return <div className={className}>{children}</div>;

  const buzz = () => {
    try {
      navigator.vibrate?.(12);
    } catch {
      /* ignore */
    }
  };

  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    start.current = { x: t.clientX, y: t.clientY };
    axis.current = "none";
    fired.current = false;
    clearTimer();
    timer.current = setTimeout(() => {
      if (axis.current === "x") return;
      fired.current = true;
      buzz();
      onLongPress();
    }, LONG_PRESS_MS);
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (!start.current) return;
    const t = e.touches[0];
    const diffX = t.clientX - start.current.x;
    const diffY = t.clientY - start.current.y;
    if (axis.current === "none") {
      if (Math.abs(diffX) > 10 || Math.abs(diffY) > 10) {
        axis.current = Math.abs(diffX) > Math.abs(diffY) ? "x" : "y";
        clearTimer();
      }
      return;
    }
    if (axis.current !== "x" || fired.current) return;
    // Own messages swipe left, others swipe right.
    const dir = mine ? -1 : 1;
    const travel = diffX * dir;
    if (travel <= 0) {
      setDx(0);
      return;
    }
    const next = Math.min(travel, MAX_DRAG) * dir;
    setDx(next);
  };

  const finish = () => {
    clearTimer();
    if (!fired.current && axis.current === "x" && Math.abs(dx) >= SWIPE_THRESHOLD) {
      buzz();
      onReply();
    }
    setDx(0);
    start.current = null;
    axis.current = "none";
  };

  const progress = Math.min(Math.abs(dx) / SWIPE_THRESHOLD, 1);

  return (
    <div
      className={cn("relative touch-pan-y select-none", className)}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={finish}
      onTouchCancel={finish}
      onContextMenu={(e) => {
        if (dx !== 0) e.preventDefault();
      }}
    >
      <div
        className={cn(
          "pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted-foreground",
          mine ? "right-0" : "left-0",
        )}
        style={{ opacity: progress }}
      >
        <CornerUpLeft className="h-4 w-4" />
      </div>
      <div
        style={{ transform: `translateX(${dx}px)`, transition: dx === 0 ? "transform 160ms ease-out" : undefined }}
      >
        {children}
      </div>
    </div>
  );
}
