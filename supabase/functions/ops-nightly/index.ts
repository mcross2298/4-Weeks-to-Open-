// ===========================================================================
// ops-nightly — refreshes training baselines and runs the missed-session rule
// (ops-signals-roadmap.md O2, issue #421), then writes each athlete's program
// phase and week load to ops_state (O3, issue #461)
//
// Called once a night by pg_cron (supabase/phase20-ops-nightly-cron.sql),
// never by the app. All of the logic is public.ops_refresh_training() in
// supabase/phase19-ops-baselines.sql and public.ops_refresh_training_state()
// in supabase/phase22-ops-training-state.sql, where tools/test-ops-signals.js
// runs both; this function only authenticates the call and runs it with the service role.
//
//   POST /functions/v1/ops-nightly
//   Header: x-cron-secret: <CRON_SECRET>      (the same secret as weekly-checkin)
//   -> { for_day, athletes, events, state: { for_day, athletes, changed } }
//
// It writes events and baselines only. It sends no push: notification belongs
// to the owner's briefs (issue #421, "Rules write events only").
//
// Deploy with verify_jwt: false — the cron secret is the authentication, as
// for weekly-checkin and field-reports.
// ===========================================================================
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const CRON_SECRET = Deno.env.get("CRON_SECRET") ?? "";
const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SB_SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);
  // An unset secret must refuse every call, not accept an empty header.
  if (!CRON_SECRET || req.headers.get("x-cron-secret") !== CRON_SECRET) {
    return json({ error: "unauthorized" }, 401);
  }
  const sb = createClient(SB_URL, SB_SERVICE, { auth: { persistSession: false } });
  const { data, error } = await sb.rpc("ops_refresh_training");
  if (error) {
    console.error("ops-nightly: refresh failed", error.code, error.message);
    return json({ error: "refresh failed", code: error.code ?? null }, 500);
  }
  // A state failure is reported but does not hide the events already written.
  const st = await sb.rpc("ops_refresh_training_state");
  if (st.error) {
    console.error("ops-nightly: state refresh failed", st.error.code, st.error.message);
    return json({ ...data, state: null, state_error: st.error.code ?? "failed" }, 500);
  }
  return json({ ...data, state: st.data });
});
