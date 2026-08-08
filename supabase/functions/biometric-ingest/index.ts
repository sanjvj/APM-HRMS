// Public endpoint for biometric devices to push punches.
//
// Auth (any one of):
//   - header `x-device-key: <raw key>`
//   - query string `?key=<raw key>`
//   - query string `?SN=<serial>` (fallback for physical eSSL/ZKTeco hardware with no key UI)
//
// Supported request shapes:
//   1) JSON (local agent / custom integrations):
//        POST  body { punches: [{ employee_code, punch_time, direction? }, ...] }
//                  or single { employee_code, punch_time, direction? }
//   2) eSSL ADMS protocol (eSSL X-series, ZKTeco push):
//        GET   ?SN=...&options=all&pushver=...   -> options handshake
//        GET   /getrequest?SN=...                -> command queue (we return OK)
//        POST  ?SN=...&table=ATTLOG&Stamp=...    -> tab-separated punch lines
//        POST  ?SN=...&table=OPERLOG|OPTIONS     -> accepted, no-op, returns OK
//
// Side effects (for any successful punch ingestion):
//   - inserts rows into biometric_punches_raw (audit, always)
//   - upserts attendance_logs (check_in = earliest, check_out = latest of day, IST)
//   - updates biometric_devices.last_seen_at / last_seen_ip

import { createClient } from "npm:@supabase/supabase-js@2.105.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-device-key",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const text = (body: string, status = 200) =>
  new Response(body, {
    status,
    headers: { ...corsHeaders, "Content-Type": "text/plain; charset=utf-8" },
  });

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

interface Punch {
  employee_code: string;
  punch_time: string; // ISO UTC
  direction?: "IN" | "OUT" | "UNKNOWN";
}

// ---------- payload parsers ----------

function normalizeJsonPunches(body: unknown): Punch[] {
  if (!body || typeof body !== "object") return [];
  const b = body as Record<string, unknown>;
  const list = Array.isArray(b.punches) ? b.punches : [b];
  const out: Punch[] = [];
  for (const raw of list) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    const employee_code = typeof r.employee_code === "string" ? r.employee_code.trim() : "";
    const punch_time = typeof r.punch_time === "string" ? r.punch_time : "";
    if (!employee_code || !punch_time) continue;
    if (Number.isNaN(Date.parse(punch_time))) continue;
    const dir = typeof r.direction === "string" ? r.direction.toUpperCase() : "UNKNOWN";
    out.push({
      employee_code,
      punch_time,
      direction: dir === "IN" || dir === "OUT" ? dir : "UNKNOWN",
    });
  }
  return out;
}

// Parse eSSL ADMS ATTLOG body. Each line:
//   user_id \t YYYY-MM-DD HH:MM:SS \t status \t verify \t workcode \t reserved1 \t reserved2
// status: 0=check-in, 1=check-out, 2/3=break, 4/5=OT in/out
function parseAttlog(raw: string): Punch[] {
  const out: Punch[] = [];
  const lines = raw.split(/\r?\n/);
  for (const line of lines) {
    if (!line.trim()) continue;
    const parts = line.split(/\t|\s{2,}/); // tolerate spaces when device uses them
    if (parts.length < 2) continue;
    const userId = (parts[0] ?? "").trim();
    const ts = (parts[1] ?? "").trim();
    const statusRaw = (parts[2] ?? "").trim();
    if (!userId || !ts) continue;

    // Treat the device timestamp as IST (Asia/Kolkata, UTC+5:30) and convert to UTC ISO.
    const m = ts.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/);
    if (!m) continue;
    const [, y, mo, d, h, mi, s] = m;
    const utcMs = Date.UTC(+y, +mo - 1, +d, +h, +mi, +s) - 5.5 * 60 * 60 * 1000;
    const punch_time = new Date(utcMs).toISOString();

    let direction: Punch["direction"] = "UNKNOWN";
    if (statusRaw === "0" || statusRaw === "4") direction = "IN";
    else if (statusRaw === "1" || statusRaw === "5") direction = "OUT";

    out.push({ employee_code: userId, punch_time, direction });
  }
  return out;
}

// eSSL options block returned on the handshake GET.
function essOptionsBlock(sn: string): string {
  const stamp = Date.now().toString();
  return [
    `GET OPTION FROM:${sn}`,
    `ATTLOGStamp=${stamp}`,
    `OPERLOGStamp=${stamp}`,
    `ATTPHOTOStamp=${stamp}`,
    `ErrorDelay=30`,
    `Delay=10`,
    `TransTimes=00:00;14:00`,
    `TransInterval=1`,
    `TransFlag=TransData AttLog OpLog AttPhoto EnrollUser ChgUser EnrollFP ChgFP UserPic`,
    `TimeZone=8`,
    `Realtime=1`,
    `Encrypt=None`,
  ].join("\n") + "\n";
}

// ---------- main ----------

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const reqUrl = new URL(req.url);
  const qp = reqUrl.searchParams;
  const deviceKey =
    req.headers.get("x-device-key") ??
    qp.get("key") ??
    qp.get("device_key") ??
    "";
  // Serial number (?SN=...) is sent by standard eSSL/ZKTeco ADMS push hardware.
  const sn = (qp.get("SN") ?? "").trim();

  const supaUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supaUrl || !serviceKey) return json({ error: "Server misconfigured" }, 500);
  const admin = createClient(supaUrl, serviceKey, { auth: { persistSession: false } });

  let device: { id: string; serial_number: string; status: string; location_id: string | null } | null = null;

  if (deviceKey) {
    // Primary auth: API Key hash lookup (used by custom API clients / local agent integration)
    const keyHash = await sha256Hex(deviceKey);
    const { data, error: devErr } = await admin
      .from("biometric_devices")
      .select("id, serial_number, status, location_id")
      .eq("api_key_hash", keyHash)
      .maybeSingle();
    if (devErr) {
      console.error("device lookup failed", devErr);
      return json({ error: "Unauthorized" }, 401);
    }
    device = data ?? null;
  } else if (sn) {
    // Hardware fallback auth: eSSL / ZKTeco physical devices (X-series, ZMM220 platform) send
    // standard ADMS protocol requests with ?SN=... and have no UI in firmware to configure custom keys/headers.
    // Matching against registered serial_number satisfies hardware constraints safely.
    const { data, error: devErr } = await admin
      .from("biometric_devices")
      .select("id, serial_number, status, location_id")
      .eq("serial_number", sn)
      .maybeSingle();
    if (devErr) {
      console.error("device lookup by SN failed", devErr);
      return json({ error: "Unauthorized" }, 401);
    }
    device = data ?? null;

    if (!device) {
      // Auto-register physical eSSL hardware on first ADMS connection so hardware connects seamlessly.
      const { data: firstLoc } = await admin.from("locations").select("id").limit(1).maybeSingle();
      const defaultLocId = firstLoc?.id ?? null;
      const dummyKey = `auto_adms_${sn}_${Date.now()}`;
      const dummyHash = await sha256Hex(dummyKey);

      const { data: newDev, error: insErr } = await admin
        .from("biometric_devices")
        .insert({
          serial_number: sn,
          label: `eSSL ADMS Reader (${sn})`,
          status: "ACTIVE",
          location_id: defaultLocId,
          api_key_hash: dummyHash,
          api_key_prefix: `apm_${sn.slice(0, 8)}`,
          notes: "Auto-registered on first ADMS push connection",
        })
        .select("id, serial_number, status, location_id")
        .single();
      if (!insErr && newDev) {
        console.log(`[biometric-ingest] Auto-registered device SN ${sn}`);
        device = newDev;
      } else if (insErr) {
        console.error("auto-register device failed", insErr);
      }
    }
  }

  if (!device) return json({ error: "Unauthorized" }, 401);
  if (device.status !== "ACTIVE") return json({ error: `Device is ${device.status}` }, 403);

  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ??
    req.headers.get("cf-connecting-ip") ??
    null;

  // heartbeat early (also covers handshake-only calls)
  await admin
    .from("biometric_devices")
    .update({ last_seen_at: new Date().toISOString(), last_seen_ip: ip })
    .eq("id", device.id);

  // ---------- eSSL ADMS GET (handshake / command queue) ----------
  if (req.method === "GET") {
    const snForOptions = sn || device.serial_number;
    const path = reqUrl.pathname;
    if (qp.get("options") === "all" || path.endsWith("/cdata") || path.endsWith("/iclock/cdata")) {
      return text(essOptionsBlock(snForOptions));
    }
    if (path.endsWith("/getrequest") || path.endsWith("/iclock/getrequest")) {
      return text("OK");
    }
    if (path.endsWith("/devicecmd") || path.endsWith("/iclock/devicecmd")) {
      return text("OK");
    }
    return text("OK");
  }

  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  // ---------- read body & detect format ----------
  const contentType = (req.headers.get("content-type") ?? "").toLowerCase();
  const rawBody = await req.text();
  const table = (qp.get("table") ?? "").toUpperCase();

  let punches: Punch[] = [];
  let format: "JSON" | "ADMS" = "JSON";

  if (table === "ATTLOG" || (!contentType.includes("json") && rawBody.includes("\t"))) {
    format = "ADMS";
    punches = parseAttlog(rawBody);
  } else if (table && table !== "ATTLOG") {
    // OPERLOG / OPTIONS / etc — device expects plain OK acknowledgement
    return text(`OK: 0`);
  } else {
    try {
      punches = normalizeJsonPunches(JSON.parse(rawBody));
    } catch {
      return json({ error: "Invalid JSON body" }, 400);
    }
  }

  if (punches.length === 0) {
    return format === "ADMS"
      ? text("OK: 0")
      : json({ error: "No valid punches in payload" }, 400);
  }

  // ---------- resolve employee codes ----------
  // 1) First attempt: Match raw device User ID against employees.biometric_user_id
  //    scoped to the device's location_id (explicit machine mapping).
  const rawCodes = Array.from(new Set(punches.map((p) => p.employee_code)));
  const codeToId = new Map<string, string>();

  if (device.location_id) {
    const { data: bioMatchedEmps } = await admin
      .from("employees")
      .select("id, metadata")
      .eq("location_id", device.location_id)
      .eq("is_deleted", false);
    for (const e of bioMatchedEmps ?? []) {
      const meta = (e.metadata ?? {}) as Record<string, unknown>;
      const bioId = (e as Record<string, unknown>).biometric_user_id ?? meta.biometric_user_id ?? null;
      if (bioId && typeof bioId === "string" && rawCodes.includes(bioId) && !codeToId.has(bioId)) {
        codeToId.set(bioId, e.id as string);
      }
    }
  }

  // 2) Fallback attempt: For any raw codes not matched via biometric_user_id,
  //    try legacy employee_code candidate list matching ("42" -> "APM042", "APM42", "42").
  const remainingRawCodes = rawCodes.filter((raw) => !codeToId.has(raw));
  if (remainingRawCodes.length > 0) {
    const candidates = new Set<string>();
    const candidateForRaw = new Map<string, string[]>();
    for (const raw of remainingRawCodes) {
      const list: string[] = [raw];
      const digits = raw.replace(/\D/g, "");
      if (digits) {
        const padded = "APM" + digits.padStart(3, "0");
        list.push(padded);
        list.push("APM" + digits);
      }
      for (const c of list) candidates.add(c);
      candidateForRaw.set(raw, list);
    }
    const { data: employees } = await admin
      .from("employees")
      .select("id, employee_code")
      .in("employee_code", Array.from(candidates))
      .eq("is_deleted", false);
    const lookup = new Map<string, string>();
    for (const e of employees ?? []) lookup.set(e.employee_code as string, e.id as string);
    for (const raw of remainingRawCodes) {
      const list = candidateForRaw.get(raw) ?? [raw];
      for (const c of list) {
        const id = lookup.get(c);
        if (id) { codeToId.set(raw, id); break; }
      }
    }
  }

  // ---------- insert raw punches (audit) ----------
  const rawRows = punches.map((p) => ({
    device_id: device.id,
    serial_number: device.serial_number,
    employee_code: p.employee_code,
    employee_id: codeToId.get(p.employee_code) ?? null,
    punch_time: p.punch_time,
    direction: p.direction ?? "UNKNOWN",
    raw_payload: { ...p, format } as unknown as Record<string, unknown>,
    processed: false,
  }));
  const { error: rawErr } = await admin.from("biometric_punches_raw").insert(rawRows);
  if (rawErr) {
    console.error("raw insert failed", rawErr);
    return format === "ADMS"
      ? text("ERROR: insert failed", 500)
      : json({ error: "Failed to record punches" }, 500);
  }

  // ---------- bucket by employee+day(IST) and upsert attendance ----------
  const buckets = new Map<string, { employee_id: string; log_date: string; times: number[] }>();
  const unknownCodes: string[] = [];
  for (const p of punches) {
    const empId = codeToId.get(p.employee_code);
    if (!empId) {
      unknownCodes.push(p.employee_code);
      continue;
    }
    const t = new Date(p.punch_time).getTime();
    const istDate = new Date(t + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const k = `${empId}__${istDate}`;
    const cur = buckets.get(k) ?? { employee_id: empId, log_date: istDate, times: [] };
    cur.times.push(t);
    buckets.set(k, cur);
  }

  let upserted = 0;
  for (const b of buckets.values()) {
    const earliest = new Date(Math.min(...b.times)).toISOString();
    const latest = new Date(Math.max(...b.times)).toISOString();

    const { data: existing } = await admin
      .from("attendance_logs")
      .select("id, status, check_in, check_out, source")
      .eq("employee_id", b.employee_id)
      .eq("log_date", b.log_date)
      .maybeSingle();

    if (existing && existing.status === "LEAVE") continue;

    if (!existing) {
      await admin.from("attendance_logs").insert({
        employee_id: b.employee_id,
        log_date: b.log_date,
        check_in: earliest,
        check_out: b.times.length > 1 ? latest : null,
        source: "BIOMETRIC",
        status: "PRESENT",
        device_id: device.serial_number,
      });
    } else {
      const newIn = existing.check_in && new Date(existing.check_in) < new Date(earliest)
        ? existing.check_in
        : earliest;
      const newOut = existing.check_out && new Date(existing.check_out) > new Date(latest)
        ? existing.check_out
        : latest;
      await admin
        .from("attendance_logs")
        .update({
          check_in: newIn,
          check_out: newOut !== newIn ? newOut : existing.check_out,
          source: existing.source === "MANUAL" ? "MANUAL" : "BIOMETRIC",
          status: existing.status === "ABSENT" ? "PRESENT" : existing.status,
        })
        .eq("id", existing.id);
    }
    upserted++;
  }

  await admin
    .from("biometric_punches_raw")
    .update({ processed: true })
    .eq("device_id", device.id)
    .in(
      "employee_code",
      Array.from(new Set(punches.map((p) => p.employee_code).filter((c) => codeToId.has(c)))),
    )
    .eq("processed", false);

  if (format === "ADMS") {
    // eSSL expects plain text. "OK: N" is the conventional ack.
    return text(`OK: ${punches.length}`);
  }
  return json({
    received: punches.length,
    attendance_days_updated: upserted,
    unknown_employee_codes: Array.from(new Set(unknownCodes)),
  });
});
