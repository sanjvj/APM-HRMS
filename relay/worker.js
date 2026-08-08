/**
 * Cloudflare Worker Relay for eSSL / ZKTeco ADMS Biometric Hardware
 *
 * eSSL X2008 / ZKTeco devices hardcode HTTP requests to /iclock/* paths:
 *   - /iclock/cdata
 *   - /iclock/getrequest
 *   - /iclock/devicecmd
 *
 * This relay receives those requests, logs them for troubleshooting, and
 * forwards method, headers, query parameters, and raw body to the real
 * Supabase Edge Function URL:
 *   https://dvgyupnkkddiajtpjwme.supabase.co/functions/v1/biometric-ingest
 */

const TARGET_SUPABASE_FUNCTION_URL =
  "https://dvgyupnkkddiajtpjwme.supabase.co/functions/v1/biometric-ingest";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;
    const search = url.search;

    // Log incoming request details for live troubleshooting via `wrangler tail`
    console.log(`[ADMS Relay] Incoming request: ${method} ${path}${search}`);

    // Allow all /iclock/* paths (including /iclock/cdata, /iclock/cdata.aspx, /iclock/getrequest, etc.)
    if (!path.startsWith("/iclock/")) {
      console.log(`[ADMS Relay] Path "${path}" not allowed. Returning 404.`);
      return new Response("Not Found", {
        status: 404,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }

    try {
      const searchParams = new URLSearchParams(search);
      const sn = searchParams.get("SN");
      if (sn && !searchParams.has("key") && !request.headers.has("x-device-key")) {
        searchParams.set("key", `adms_${sn}`);
      }

      const targetUrl = `${TARGET_SUPABASE_FUNCTION_URL}?${searchParams.toString()}`;
      console.log(`[ADMS Relay] Forwarding ${method} -> ${targetUrl}`);

      const headers = new Headers();
      const contentType = request.headers.get("content-type");
      if (contentType) headers.set("content-type", contentType);

      const deviceKey = request.headers.get("x-device-key");
      if (deviceKey) headers.set("x-device-key", deviceKey);

      const fetchOptions = {
        method: method,
        headers: headers,
      };

      // Only pass body for non-GET/HEAD methods (devices send plain text / tab-separated data)
      if (method !== "GET" && method !== "HEAD") {
        fetchOptions.body = await request.arrayBuffer();
      }

      const response = await fetch(targetUrl, fetchOptions);
      console.log(`[ADMS Relay] Upstream returned HTTP ${response.status}`);

      const responseHeaders = new Headers();
      const resContentType = response.headers.get("content-type");
      if (resContentType) {
        responseHeaders.set("content-type", resContentType);
      }

      const responseBody = await response.arrayBuffer();
      return new Response(responseBody, {
        status: response.status,
        headers: responseHeaders,
      });
    } catch (err) {
      console.error("[ADMS Relay Error] Failed to forward request to Supabase function:", err);
      return new Response("Relay Error: Failed to reach upstream biometric function", {
        status: 502,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }
  },
};
