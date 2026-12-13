// ===========================================================================
// rest-push — "10 secs left in your rest" (Supabase Edge Function)
// ---------------------------------------------------------------------------
// rest-push-roadmap.md. A Home Screen app cannot run its rest countdown in
// the background, so when the page is hidden mid-rest the client asks this
// function to push 10 seconds before the rest ends, and cancels when the page
// comes back.
//
//   POST /functions/v1/rest-push
//   Authorization: Bearer <user-access-token>
//   { "action": "schedule", "delay_ms": 72000 }  -> { scheduled: true }
//   { "action": "cancel" }                       -> { cancelled: true }
//
// The delay is relative, so the phone's clock never has to agree with ours.
// One row per user in public.rest_push (phase21-rest-push.sql) holds the
// pending push and a fresh random token. The background task sends only if
// its token is still the row's, so a cancel or a newer rest silences it.
//
// The free plan keeps a worker alive at most 150 s (Supabase's "Limits"
// page). A longer wait sleeps HOP_MS, then calls this function again with
// { action: "hop", user_id, token }. A hop is authorised by a row matching
// both values, never by the caller, and the token is an unguessable UUID.
//
// Secrets: the same VAPID_* as push-notify; SUPABASE_URL,
// SUPABASE_SERVICE_ROLE_KEY and SUPABASE_ANON_KEY are injected on deploy.
// ===========================================================================
import webpush from "npm:web-push@3";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

const VAPID_PUBLIC  = Deno.env.get("VAPID_PUBLIC_KEY")  ?? "";
const VAPID_PRIVATE = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
const VAPID_SUBJECT = Deno.env.get("VAPID_SUBJECT")     ?? "mailto:noreply@example.com";
const SB_URL        = Deno.env.get("SUPABASE_URL")!;
const SB_SERVICE    = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const HOP_KEY       = Deno.env.get("SUPABASE_ANON_KEY") ?? SB_SERVICE;

export const HOP_MS = 100_000;               // well inside the 150 s wall clock
export const MAX_DELAY_MS = 60 * 60 * 1000;  // an hour is not a rest
export const LATE_MS = 15_000;               // past this, the rest is over: drop it
const TITLE = "Rest timer";
const BODY = "10 secs left in your rest";
// A bare page in the app's folder, as mc-push-route.js's OWN_PAGE accepts.
const OWN_PAGE = /^[a-z0-9][a-z0-9-]*\.html(\?[a-z0-9=&_.%-]*)?$/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// deno-lint-ignore no-explicit-any
type SB = any;

function background(p: Promise<unknown>) {
  const guarded = p.catch((e) => console.error("rest-push task", e?.message ?? e));
  if (typeof EdgeRuntime !== "undefined" && EdgeRuntime?.waitUntil) EdgeRuntime.waitUntil(guarded);
}

async function pending(sb: SB, userId: string, token: string) {
  const { data } = await sb.from("rest_push").select("token, fire_at, page, theme").eq("user_id", userId).maybeSingle();
  return data && data.token === token ? data : null;
}

async function send(sb: SB, userId: string, row: { page?: string | null; theme?: string | null }) {
  // SP2: the Settings switch (mc_notify_v1, synced; unset is on).
  const { data: prefRow } = await sb.from("user_sync").select("data")
    .eq("user_id", userId).eq("store_key", "mc_notify_v1").maybeSingle();
  const prefs = prefRow?.data as Record<string, unknown> | null;
  if (prefs && prefs.rest === false) return "muted";
  if (!VAPID_PUBLIC || !VAPID_PRIVATE) return "vapid_not_configured";

  // Fleet audit B-SEC-002: every device with pushes on, not one arbitrary row.
  const { data: rows } = await sb.from("push_subscriptions")
    .select("endpoint, p256dh, auth").eq("user_id", userId);
  if (!rows || !rows.length) return "no_subscription";
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE);
  const message = JSON.stringify({ title: TITLE, body: BODY, type: "rest", url: row.page ?? undefined, theme: row.theme ?? undefined, icon: "./icon.svg", badge: "./icon.svg" });
  let sent = 0;
  for (const sub of rows) {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        message,
        { TTL: 30, urgency: "high" },
      );
      sent++;
    } catch (err: any) {
      if (err?.statusCode === 404 || err?.statusCode === 410) await sb.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
      console.error("rest-push send", err?.statusCode, err?.message);
    }
  }
  return sent ? "sent" : "send_failed";
}

async function waitAndSend(sb: SB, userId: string, token: string) {
  const row = await pending(sb, userId, token);
  if (!row) return;
  const wait = Date.parse(row.fire_at) - Date.now();
  if (wait > HOP_MS) {
    await sleep(HOP_MS);
    if (!(await pending(sb, userId, token))) return;
    await fetch(SB_URL + "/functions/v1/rest-push", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + HOP_KEY, apikey: HOP_KEY },
      body: JSON.stringify({ action: "hop", user_id: userId, token }),
    });
    return;
  }
  if (wait > 0) await sleep(wait);
  // Claim it: only the task whose token is still current deletes the row,
  // and only that one sends.
  const { data: claimed } = await sb.from("rest_push").delete()
    .eq("user_id", userId).eq("token", token).select("user_id");
  if (!claimed || !claimed.length) return;
  if (Date.now() - Date.parse(row.fire_at) > LATE_MS) return;
  await send(sb, userId, row);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);

  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch (_) { /* empty */ }
  const action = String(body.action ?? "");
  const sb = createClient(SB_URL, SB_SERVICE, { auth: { persistSession: false } });

  if (action === "hop") {
    const userId = String(body.user_id ?? ""), token = String(body.token ?? "");
    if (!UUID.test(userId) || !UUID.test(token)) return json({ ok: false }, 400);
    if (!(await pending(sb, userId, token))) return json({ ok: false, reason: "gone" });
    background(waitAndSend(sb, userId, token));
    return json({ ok: true }, 202);
  }

  const jwt = (req.headers.get("Authorization") ?? "").replace("Bearer ", "").trim();
  if (!jwt) return json({ ok: false, reason: "unauthorized" }, 401);
  const { data: { user }, error } = await sb.auth.getUser(jwt);
  if (error || !user) return json({ ok: false, reason: "invalid_token" }, 401);

  if (action === "cancel") {
    await sb.from("rest_push").delete().eq("user_id", user.id);
    return json({ cancelled: true });
  }
  if (action === "schedule") {
    const delay = Number(body.delay_ms);
    if (!Number.isFinite(delay) || delay < 0 || delay > MAX_DELAY_MS) return json({ ok: false, reason: "delay" }, 400);
    const page = typeof body.page === "string" && body.page.length <= 200 && OWN_PAGE.test(body.page) ? body.page : null;
    const theme = body.theme === "light" || body.theme === "dark" ? body.theme : null;
    const token = crypto.randomUUID();
    const { error: upErr } = await sb.from("rest_push").upsert({
      user_id: user.id, token, fire_at: new Date(Date.now() + delay).toISOString(), page, theme, created_at: new Date().toISOString(),
    });
    if (upErr) return json({ ok: false, reason: "store" }, 500);
    background(waitAndSend(sb, user.id, token));
    return json({ scheduled: true });
  }
  return json({ ok: false, reason: "action" }, 400);
});
