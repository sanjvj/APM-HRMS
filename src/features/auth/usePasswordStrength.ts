import { useEffect, useState } from "react";

export type PasswordCheck =
  | { status: "idle" }
  | { status: "too-short"; minLength: number }
  | { status: "checking"; score: number; label: string }
  | { status: "ok"; score: number; label: string }
  | { status: "pwned"; score: number; label: string; count: number }
  | { status: "error"; score: number; label: string };

const MIN_LENGTH = 6;

function scorePassword(pw: string): { score: number; label: string } {
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  const label =
    score <= 1 ? "Weak" : score === 2 ? "Fair" : score === 3 ? "Good" : "Strong";
  return { score: Math.min(score, 4), label };
}

/**
 * SHA-1 the password client-side, send only the first 5 hex chars to HIBP's
 * range API (k-anonymity). The full password never leaves the browser.
 */
async function checkPwned(pw: string, signal: AbortSignal): Promise<number> {
  const buf = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(pw));
  const hex = Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
  const prefix = hex.slice(0, 5);
  const suffix = hex.slice(5);
  const res = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
    signal,
    headers: { "Add-Padding": "true" },
  });
  if (!res.ok) throw new Error("HIBP request failed");
  const text = await res.text();
  for (const line of text.split("\n")) {
    const [hashSuffix, count] = line.trim().split(":");
    if (hashSuffix?.toUpperCase() === suffix) return Number(count) || 0;
  }
  return 0;
}

export function usePasswordStrength(password: string): PasswordCheck {
  const [state, setState] = useState<PasswordCheck>({ status: "idle" });

  useEffect(() => {
    if (!password) {
      setState({ status: "idle" });
      return;
    }
    if (password.length < MIN_LENGTH) {
      setState({ status: "too-short", minLength: MIN_LENGTH });
      return;
    }

    const { score, label } = scorePassword(password);
    setState({ status: "checking", score, label });

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const count = await checkPwned(password, controller.signal);
        if (count > 0) {
          setState({ status: "pwned", score, label, count });
        } else {
          setState({ status: "ok", score, label });
        }
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        // Network/HIBP failure shouldn't block the user — fall back to local score.
        setState({ status: "error", score, label });
      }
    }, 450);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [password]);

  return state;
}
