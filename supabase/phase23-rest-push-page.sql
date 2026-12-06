-- ===========================================================================
-- MC Training — rest_push.page / .theme (phase 23, rest-push-roadmap.md)
-- The workout page a rest push was armed on, and the theme the athlete was
-- in, so a tap reopens that page (its sets and running rest restored by
-- mc-session.js) in that theme. Both are validated by the rest-push function
-- and again by mc-push-route.js before a tap uses them. Safe to re-run.
-- ===========================================================================
alter table public.rest_push add column if not exists page  text;
alter table public.rest_push add column if not exists theme text;
