# Rest-timer push — "10 secs left in your rest"

Opened 2026-12-05. One phase.

## Why

A Home Screen app cannot show the running rest countdown once it is in the
background, and on iPhone its JavaScript timers stop when the phone is locked.
The phone cannot wake itself at the right moment, so the server sends a push
10 seconds before the rest ends.

## Owner decisions on record (AskUserQuestion, 2026-12-05)

1. **The "no new push types" rule is overridden for this one type.** That
   decision came from Command Center and the executive plan
   (`autonomy-exec-roadmap.md`, "Attention: none"). The owner chose to add
   `rest`, and that note now points here.
2. **One alert only:** "10 secs left in your rest". No second push when the
   rest ends.
3. **Only when the app is hidden.** The push is scheduled when the page goes
   to the background with a rest running, and cancelled when it comes back.
   A rest with 12 seconds or less left at that point is not scheduled.
4. **The Edge Function does the timing.** No queue and no pg_cron.

## Design

- **`supabase/functions/rest-push`.** `schedule` writes a row to
  `public.rest_push` (one per user, with a fresh random token) and answers at
  once. A background task (`EdgeRuntime.waitUntil`) sleeps until the fire
  time, re-reads the row, and sends only if the token still matches. `cancel`
  deletes the row.
- **The free plan's 150 s wall clock.** A worker stays alive at most 150 s
  (Supabase's "Limits" page, read 2026-12-05). When the wait is longer than
  `HOP_MS` (100 s), the function sleeps 100 s and then calls itself with the
  user id and token. That hop is authorised only by a matching row, never by
  a user claim, so a stranger cannot forge one.
- **`public.rest_push`** (`supabase/phase21-rest-push.sql`). RLS is on, with no
  policy and no grant to `anon` or `authenticated`. Only the service role
  reads or writes it.
- **Client.** `mc-timer.js` arms the push on `visibilitychange` → hidden and
  disarms it on visible. `MC_SB.restPush()` in `mc-supabase.js` sends with
  `keepalive` and a token cached while the page was still visible, because a
  page going to the background may be frozen before an async auth call
  finishes. `mc_rest_push_v1` (sessionStorage) records that a push is armed,
  so the next page load in the app cancels it when the rest is gone.
- **Settings.** A `rest` row in `NOTIFY` ("Rest timer"), muted through
  `mc_notify_v1` like every other type and checked on both sides.
- **Tap.** `mc-push-route.js` `rest` → focuses any open window (the workout),
  and a new notification replaces the previous one (`mc-rest` tag).

## Known limits (not verified on a phone from here)

- Push delivery goes through Apple's or Google's push service, so the alert
  may arrive a few seconds late. It is not guaranteed to land at exactly
  10 seconds.
- If Supabase shuts a worker down mid-sleep, that one push is lost. Nothing
  retries it.
- It needs the user signed in, notifications on, and on iPhone the app opened
  from its Home Screen icon (iOS 16.4 or later, per Apple's web-push support).

## Owner actions

Apply `supabase/phase21-rest-push.sql`, then deploy the `rest-push` function
and redeploy `push-notify` (its `PUSH_TYPES` gained `rest`).

## Follow-up (2026-12-06): the tap opened Home, in Sand

The owner's first real push arrived. Tapping it had two problems:

1. **It opened Home, not the workout.** The push did not say which page it
   came from, and on iPhone the tap found no open app window to focus, so the
   router fell back to Home. Now the client sends the page (`mm-p1.html?day=2`)
   when it arms the push, `rest_push.page` stores it (`phase23`), and the push
   carries it. `mc-push-route.js` honours it only as a bare page in the app's
   folder (`OWN_PAGE`, the same pattern the function checks). The reopened
   page's `mc-session.js` restores its ticked sets and the running rest from
   its wall-clock end time.
2. **It came back in Sand after a rest begun in dark.** The exact cause was
   not confirmed from here. The likely one is that the relaunched app re-read
   its look fresh instead of keeping what was on screen. Now the push also
   carries the theme on screen when it was armed, and the head boot gives
   `?from=push&theme=light|dark` precedence for that page load only.
   `theme=` without `from=push` is ignored.

Owner action: apply `supabase/phase23-rest-push-page.sql` before redeploying
`rest-push`, because the function now selects those columns.
