/**
 * Cloudflare Worker: eSSL ADMS → Supabase relay
 *
 * Deploy on a subdomain you own, e.g. biometric.annapoornamithai.in
 * The eSSL X2008 device only accepts a bare host in "Server Address" and
 * auto-appends /iclock/cdata, /iclock/getrequest, etc. This Worker accepts
 * those paths and forwards them verbatim to the Supabase Edge Function,
 * which authenticates the device by serial number (?SN=...).
 *
 * --- One-time setup ---
 * 1. Cloudflare Dashboard → Workers & Pages → Create → "Hello World"
 * 2. Paste this file as the Worker script.
 * 3. Workers → your-worker → Settings → Triggers → Add Custom Domain
 *      biometric.annapoornamithai.in
 *    (Cloudflare auto-creates DNS + SSL.)
 * 4. On the device set:
 *      Server Address : biometric.annapoornamithai.in
 *      Server Port    : 80   (eSSL X2008 firmware almost always plain HTTP)
 *                            Cloudflare will upgrade to HTTPS at the edge.
 *      Enable Domain Name : YES
 *      Enable ADMS / Push : YES
 */

const SUPABASE_FUNCTION_BASE =
  "https://dvgyupnkkddiajtpjwme.supabase.co/functions/v1/biometric-ingest";

export default {
  async fetch(request) {
    const url = new URL(request.url);

    // Forward any /iclock/* path (and root) to the edge function, preserving
    // path + query string. Device serial in ?SN=... is what authenticates.
    const target = SUPABASE_FUNCTION_BASE + url.pathname + url.search;

    // Clone headers but strip hop-by-hop / Cloudflare-specific ones.
    const headers = new Headers(request.headers);
    headers.delete("host");
    headers.delete("cf-connecting-ip");
    headers.delete("cf-ipcountry");
    headers.delete("cf-ray");
    headers.delete("cf-visitor");

    const init = {
      method: request.method,
      headers,
      body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body,
      redirect: "manual",
    };

    const resp = await fetch(target, init);

    // Return the function response unchanged so the device sees plain text.
    return new Response(resp.body, {
      status: resp.status,
      headers: resp.headers,
    });
  },
};
