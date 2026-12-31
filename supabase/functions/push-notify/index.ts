// ===========================================================================
// push-notify — Web Push milestone notification sender (Supabase Edge Function)
// ---------------------------------------------------------------------------
// Called by the client after detecting a milestone (a new PR).
// Looks up the user's push subscription and sends a Web Push message.
//
//   POST /functions/v1/push-notify
//   Authorization: Bearer <user-access-token>
//   Body: { "title": "...", "body": "..." }
//   -> { sent: true } | { sent: false, reason: "..." }
//
// Secrets (set with `supabase secrets set`):
//   VAPID_PUBLIC_KEY   (the applicationServerKey shipped in mc-push.js)
//   VAPID_PRIVATE_KEY  (raw 32-byte base64url scalar — keep server-side only)
//   VAPID_SUBJECT      (e.g. "mailto:owner@example.com")
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY  (auto-injected on deploy)
// ===========================================================================
import webpush from "npm:web-push@3";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const VAPID_PUBLIC  = Deno.env.get("VAPID_PUBLIC_KEY")  ?? "";
const VAPID_PRIVATE = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
const VAPID_SUBJECT = Deno.env.get("VAPID_SUBJECT")     ?? "mailto:noreply@example.com";
const SB_URL        = Deno.env.get("SUPABASE_URL")!;
const SB_SERVICE    = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const PUSH_TYPES = ["pr", "checkin", "rest"];

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });

  const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "").trim();
  if (!token) return json({ sent: false, reason: "unauthorized" }, 401);

  const sb = createClient(SB_URL, SB_SERVICE, { auth: { persistSession: false } });
  const { data: { user }, error: authErr } = await sb.auth.getUser(token);
  if (authErr || !user) return json({ sent: false, reason: "invalid_token" }, 401);

  let title = "MC Training", body = "You have a new milestone!";
  let type: string | undefined;
  try {
    const payload = await req.json();
    if (payload.title) title = String(payload.title).slice(0, 100);
    if (payload.body)  body  = String(payload.body).slice(0, 200);
    // SP1: the service worker routes a tap by type (mc-push-route.js). Only
    // a known type is forwarded, so a client cannot steer the tap elsewhere.
    if (PUSH_TYPES.includes(payload.type)) type = payload.type;
    // The streak push was removed (owner, 2026-12-31). A phone still on an older
    // version asks for it; without this it would go out untyped, mute or not.
    if (payload.type === "streak") return json({ sent: false, reason: "retired" });
  } catch (_) { /* use defaults */ }

  // SP2: a type switched off in Settings (mc_notify_v1, synced) is not sent.
  if (type) {
    const { data: prefRow } = await sb
      .from("user_sync")
      .select("data")
      .eq("user_id", user.id)
      .eq("store_key", "mc_notify_v1")
      .maybeSingle();
    const prefs = prefRow?.data as Record<string, unknown> | null;
    if (prefs && prefs[type] === false) return json({ sent: false, reason: "muted" });
  }

  // Fleet audit B-SEC-002: every device the athlete turned pushes on for, as
  // weekly-checkin does. One row with no order went to an arbitrary device,
  // often an old phone, so the push the athlete asked for never showed.
  const { data: rows } = await sb
    .from("push_subscriptions")
    .select("endpoint, p256dh, auth")
    .eq("user_id", user.id);

  if (!rows || rows.length === 0) {
    return json({ sent: false, reason: "no_subscription" });
  }

  if (!VAPID_PUBLIC || !VAPID_PRIVATE) {
    return json({ sent: false, reason: "vapid_not_configured" }, 503);
  }

  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE);
  const message = JSON.stringify({ title, body, type, icon: "./icon.svg", badge: "./icon.svg" });
  let sent = 0, expired = 0;
  for (const sub of rows) {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, message);
      sent++;
    } catch (err: any) {
      // 404 / 410: the push service no longer knows this subscription (an
      // uninstalled app, a reset phone); remove it.
      if (err?.statusCode === 404 || err?.statusCode === 410) {
        await sb.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
        expired++;
      } else {
        console.error("push error", err?.statusCode, err?.message);
      }
    }
  }
  if (sent) return json({ sent: true, devices: sent });
  if (expired === rows.length) return json({ sent: false, reason: "subscription_expired" });
  return json({ sent: false, reason: "send_failed" }, 502);
});
