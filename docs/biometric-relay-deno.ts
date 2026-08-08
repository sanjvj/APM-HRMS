/**
 * Deno Deploy relay: eSSL ADMS → Supabase Edge Function
 *
 * The eSSL X2008 device only accepts a bare host in its "Server Address"
 * field and auto-appends paths like /iclock/cdata, /iclock/getrequest, etc.
 * Deno Deploy gives us a free HTTPS host (your-project.deno.dev) that
 * forwards those requests verbatim to the Supabase Edge Function
 * `biometric-ingest`, which authenticates the device by serial number
 * sent in the ?SN= query string.
 *
 * ============================================================
 *  DEPLOY (free, no credit card)
 * ============================================================
 * 1. Go to https://deno.com/deploy and sign in with GitHub or Google.
 * 2. Click "New Project" → "Playground".
 * 3. Give it a name, e.g. `apm-biometric`. The URL will become
 *      https://apm-biometric.deno.dev
 *    (or it may append a random suffix — note the exact URL.)
 * 4. Paste this entire file into the playground editor.
 * 5. Click "Save & Deploy".
 *
 * ============================================================
 *  DEVICE SETTINGS (eSSL X2008 → Cloud Server Setting)
 * ============================================================
 *   Server Mode         : ADMS
 *   Enable Domain Name  : ON
 *   Server Address      : apm-biometric.deno.dev   (← your URL, no https://)
 *   Enable Proxy Server : OFF
 *   (Server Port stays at whatever default — Deno Deploy serves 80/443.)
 *
 * Save → Reboot the device. Within ~30 seconds it will hit
 *   https://apm-biometric.deno.dev/iclock/cdata?SN=JNP2243800900&options=all
 * which this relay forwards to the Supabase function.
 *
 * ============================================================
 *  TEST BEFORE WIRING THE DEVICE
 * ============================================================
 *   curl "https://apm-biometric.deno.dev/iclock/cdata?SN=JNP2243800900&options=all"
 *
 * Expected response (plain text):
 *   GET OPTION FROM:JNP2243800900
 *   ATTLOGStamp=...
 *   ...
 */

const SUPABASE_FUNCTION_BASE =
  "https://dvgyupnkkddiajtpjwme.supabase.co/functions/v1/biometric-ingest";

Deno.serve(async (request: Request) => {
  const url = new URL(request.url);

  // Forward path + query verbatim. Device serial in ?SN=... authenticates.
  const target = SUPABASE_FUNCTION_BASE + url.pathname + url.search;

  // Clone headers, strip hop-by-hop + platform-specific ones.
  const headers = new Headers(request.headers);
  headers.delete("host");
  headers.delete("content-length");
  headers.delete("cf-connecting-ip");
  headers.delete("cf-ipcountry");
  headers.delete("cf-ray");
  headers.delete("cf-visitor");
  headers.delete("x-forwarded-host");

  const init: RequestInit = {
    method: request.method,
    headers,
    body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body,
    redirect: "manual",
  };

  try {
    const resp = await fetch(target, init);
    return new Response(resp.body, {
      status: resp.status,
      headers: resp.headers,
    });
  } catch (err) {
    console.error("relay error", err);
    return new Response("ERROR: relay failed", { status: 502 });
  }
});
