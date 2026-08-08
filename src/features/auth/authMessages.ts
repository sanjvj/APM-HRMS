/**
 * Translate raw Supabase auth errors into safe, user-friendly messages.
 * Never surface raw error strings to the UI.
 */
export function toAuthMessage(err: unknown, fallback = "Something went wrong. Please try again."): string {
  const msg = (err as { message?: string } | undefined)?.message?.toLowerCase() ?? "";
  const status = (err as { status?: number } | undefined)?.status;

  if (!msg && !status) return fallback;

  if (msg.includes("invalid login credentials") || msg.includes("invalid_credentials")) {
    return "Invalid email or password.";
  }
  if (msg.includes("email not confirmed")) {
    return "Please confirm your email address before signing in.";
  }
  if (msg.includes("user already registered") || msg.includes("already been registered")) {
    return "An account with this email already exists.";
  }
  if (msg.includes("weak") && msg.includes("password") || msg.includes("pwned")) {
    return "This password has appeared in a known data breach. Please choose a stronger, unique password.";
  }
  if (msg.includes("password") && msg.includes("at least")) {
    return "Password must be at least 6 characters.";
  }
  if (msg.includes("password") && (msg.includes("short") || msg.includes("length"))) {
    return "Password is too short. Use at least 6 characters.";
  }
  if (msg.includes("signup") && (msg.includes("disabled") || msg.includes("not allowed"))) {
    return "New signups are currently disabled. Contact your administrator.";
  }
  if (msg.includes("email") && msg.includes("invalid")) {
    return "That email address looks invalid.";
  }
  if (msg.includes("rate limit") || status === 429) {
    return "Too many attempts. Please wait a moment and try again.";
  }
  if (msg.includes("network") || msg.includes("failed to fetch")) {
    return "Network error. Check your connection and try again.";
  }
  if (msg.includes("jwt") || msg.includes("session") || status === 401) {
    return "Your session has expired. Please sign in again.";
  }
  if (status && status >= 500) {
    return "Service temporarily unavailable. Please try again shortly.";
  }
  return fallback;
}
