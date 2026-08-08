# eSSL ADMS Path-Rewriting Relay (Cloudflare Worker)

## Overview
Physical eSSL / ZKTeco biometric readers (such as X2008 / ZMM220 platform) hardcode all push requests to standard ADMS endpoints:
- `POST/GET /iclock/cdata`
- `GET /iclock/getrequest`
- `POST /iclock/devicecmd`

The device's **Cloud Server Setting** menu only accepts a bare domain/IP in the *Server Address* field, with no option to specify a custom URL path.

Our Supabase Edge Function resides at a fixed path:
`https://dvgyupnkkddiajtpjwme.supabase.co/functions/v1/biometric-ingest`

This Cloudflare Worker acts as a lightweight, stateless relay that:
1. Listens for requests on `/iclock/cdata`, `/iclock/getrequest`, and `/iclock/devicecmd`.
2. Logs incoming requests for real-time monitoring.
3. Forwards the HTTP method, query string (`?SN=...`), `Content-Type`, and raw payload to the Supabase Edge Function.
4. Returns the response (`OK` or command payloads) directly back to the physical device.

---

## Deployment

Deploy the worker to Cloudflare using `wrangler`:

```bash
cd relay
npx wrangler deploy
```

*(Requires a free Cloudflare account. If not logged in, run `npx wrangler login` first).*

---

## Live Monitoring

To watch live punch requests and handshakes arriving from physical devices in real time:

```bash
cd relay
npx wrangler tail
```

---

## Hardware Configuration (eSSL / ZKTeco Device)

In the device menu, navigate to **Comm. Settings → Cloud Server Setting**:

| Setting Field | Value |
|---|---|
| **Server Mode** | `ADMS` |
| **Enable Domain Name** | `ON` |
| **Server Address** | `essl-adms-relay.<your-subdomain>.workers.dev` *(bare domain only, no `https://` or trailing slashes)* |
| **Server Port** | `443` |
| **Enable Proxy Server** | `OFF` |

Once saved, the device will connect to the Cloudflare Worker, which rewrites the path to Supabase Edge Function transparently.
