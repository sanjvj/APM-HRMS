import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@/lib/router-compat";
import { Lock, Delete } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { kioskPinApi } from "@/api/kiosk";
import { loadFaceModelsFast } from "@/features/face/faceApi";

const SESSION_KEY = "apm.kiosk.unlocked";
const KIOSK_SESSION_KEY = "apm.kiosk.session_token";
const KIOSK_SESSION_EXPIRES_KEY = "apm.kiosk.session_expires_at";
const LOCKOUT_KEY = "apm.kiosk.lockout_until";
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 60_000;

export function isKioskUnlocked(): boolean {
  if (typeof window === "undefined" || localStorage.getItem(SESSION_KEY) !== "1") return false;
  const token = localStorage.getItem(KIOSK_SESSION_KEY);
  if (!token) {
    lockKiosk();
    return false;
  }
  const expiresAt = localStorage.getItem(KIOSK_SESSION_EXPIRES_KEY);
  if (expiresAt && Date.now() >= new Date(expiresAt).getTime()) {
    lockKiosk();
    return false;
  }
  return true;
}

export function lockKiosk() {
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(KIOSK_SESSION_KEY);
  localStorage.removeItem(KIOSK_SESSION_EXPIRES_KEY);
}


export function KioskUnlockGate({ children }: { children: ReactNode }) {
  const [unlocked, setUnlocked] = useState<boolean>(isKioskUnlocked());
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [lockoutLeft, setLockoutLeft] = useState(0);

  useEffect(() => {
    // Warm the face models while the operator enters the PIN so the kiosk
    // opens with weights already cached.
    loadFaceModelsFast().catch(() => { /* swallow — kiosk will retry */ });
  }, []);

  useEffect(() => {
    if (unlocked) return;
    kioskPinApi.status().then((r) => setConfigured(r.configured)).catch(() => setConfigured(null));
  }, [unlocked]);

  // Lockout timer
  useEffect(() => {
    const until = Number(localStorage.getItem(LOCKOUT_KEY) ?? 0);
    const tick = () => {
      const left = Math.max(0, until - Date.now());
      setLockoutLeft(left);
      if (left === 0) localStorage.removeItem(LOCKOUT_KEY);
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [attempts]);


  if (unlocked) return <>{children}</>;

  const locked = lockoutLeft > 0;

  async function submit() {
    if (busy || locked) return;
    if (!/^\d{4,8}$/.test(pin)) {
      toast.error("Enter a 4–8 digit PIN");
      return;
    }
    setBusy(true);
    try {
      const res = await kioskPinApi.verify(pin);
      if (res.ok) {
        localStorage.setItem(SESSION_KEY, "1");
        if (res.session_token) localStorage.setItem(KIOSK_SESSION_KEY, res.session_token);
        if (res.expires_at) localStorage.setItem(KIOSK_SESSION_EXPIRES_KEY, res.expires_at);
        localStorage.removeItem(LOCKOUT_KEY);
        setUnlocked(true);
        toast.success("Kiosk unlocked");
      } else {
        const next = attempts + 1;
        setAttempts(next);
        setPin("");
        if (next >= MAX_ATTEMPTS) {
          const until = Date.now() + LOCKOUT_MS;
          localStorage.setItem(LOCKOUT_KEY, String(until));
          setAttempts(0);
          toast.error("Too many wrong attempts. Locked for 60 seconds.");

        } else {
          toast.error(`Wrong PIN (${MAX_ATTEMPTS - next} attempts left)`);
        }
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Verification failed");
    } finally {
      setBusy(false);
    }
  }

  function press(d: string) {
    if (locked || busy) return;
    setPin((p) => (p.length >= 8 ? p : p + d));
  }
  function back() {
    if (locked || busy) return;
    setPin((p) => p.slice(0, -1));
  }

  return (
    <div className="flex min-h-[100dvh] w-full flex-col items-center justify-center bg-[#0d0d0d] p-6 text-white">
      <div className="flex w-full max-w-sm flex-col items-center gap-6">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-cyan-500/15 ring-2 ring-cyan-400/40">
          <Lock className="h-7 w-7 text-cyan-300" />
        </div>
        <div className="text-center">
          <h1 className="text-2xl font-semibold">Kiosk Locked</h1>
          <p className="mt-1 text-sm text-white/60">
            {configured === false
              ? "No PIN configured. Ask an admin to set the Kiosk Unlock PIN in Settings."
              : "Enter the Kiosk Unlock PIN to start face attendance."}
          </p>
        </div>

        {configured !== false && (
          <>
            <div className="flex h-14 w-full items-center justify-center gap-3 rounded-xl border border-white/10 bg-white/5 text-3xl tracking-[0.5em] tabular-nums">
              {pin.padEnd(4, "•").split("").map((c, i) => (
                <span key={i} className={i < pin.length ? "text-white" : "text-white/20"}>
                  {i < pin.length ? "•" : "•"}
                </span>
              ))}
            </div>

            {locked && (
              <p className="text-sm text-red-300">
                Locked. Try again in {Math.ceil(lockoutLeft / 1000)}s
              </p>
            )}

            <div className="grid w-full grid-cols-3 gap-3">
              {["1","2","3","4","5","6","7","8","9"].map((d) => (
                <button
                  key={d}
                  onClick={() => press(d)}
                  disabled={locked || busy}
                  className="h-14 rounded-xl border border-white/10 bg-white/5 text-xl font-semibold transition hover:bg-white/10 disabled:opacity-40"
                >{d}</button>
              ))}
              <button
                onClick={back}
                disabled={locked || busy}
                className="h-14 rounded-xl border border-white/10 bg-white/5 transition hover:bg-white/10 disabled:opacity-40 flex items-center justify-center"
              ><Delete className="h-5 w-5" /></button>
              <button
                onClick={() => press("0")}
                disabled={locked || busy}
                className="h-14 rounded-xl border border-white/10 bg-white/5 text-xl font-semibold transition hover:bg-white/10 disabled:opacity-40"
              >0</button>
              <Button
                onClick={submit}
                disabled={locked || busy || pin.length < 4}
                className="h-14 rounded-xl"
              >Unlock</Button>
            </div>
          </>
        )}

        <Link to="/attendance" className="text-xs text-white/40 underline-offset-2 hover:underline">
          ← Back to attendance
        </Link>
      </div>
    </div>
  );
}
