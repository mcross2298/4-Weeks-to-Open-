// upsert-health's row builder (fleet audit B-DB-001). Plain JavaScript so
// tools/test-upsert-health.js runs this exact file in node.
//
// Only the fields an upload carries are written, so a Shortcut that sends
// steps alone no longer sets the day's heart rate, HRV, sleep and calories to
// NULL. A value must be a finite number of zero or more ("8,234" is read as
// 8234; steps are a whole number); anything else is a 400 that names the
// field, not a raw database error. The date is a New York day: YYYY-MM-DD as
// sent, or a timestamp converted to New York (an 11:30 PM ET reading sent as
// UTC belongs to that evening, not the next day).
const HEALTH_FIELDS = ['steps', 'resting_heart_rate', 'hrv_ms', 'sleep_hours', 'active_calories'];
function healthDay(v) {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return isNaN(Date.parse(s + 'T00:00:00Z')) ? null : s;
  const t = Date.parse(s);
  if (isNaN(t) || !/^\d{4}-\d{2}-\d{2}T/.test(s)) return null;
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));
}
export function healthRow(body, userId, nowIso) {
  if (!body || typeof body !== 'object') return { error: 'Invalid JSON body' };
  const date = healthDay(body.date);
  if (!date) return { error: 'date must be YYYY-MM-DD or an ISO timestamp' };
  const row = { user_id: userId, date, updated_at: nowIso };
  let any = false;
  for (const f of HEALTH_FIELDS) {
    if (!(f in body) || body[f] === null || body[f] === '') continue;
    let v = body[f];
    if (typeof v === 'string') v = v.replace(/,/g, '').trim();
    const n = typeof v === 'number' ? v : (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : NaN);
    if (!Number.isFinite(n) || n < 0) return { error: f + ' must be a number of 0 or more' };
    row[f] = f === 'steps' ? Math.round(n) : n;
    any = true;
  }
  if (!any) return { error: 'No health values to save' };
  return { row };
}
