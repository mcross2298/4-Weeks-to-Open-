// The week the check-in talks about: Monday to Sunday in New York, the same
// week Home, Stats and History count (value-stream-roadmap.md). A set at 9 pm
// is the next day in UTC, so counting UTC days turned one evening session into
// two. Plain JS so tools/test-mc-push-route.js runs this exact file.
const nyDay = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(d);

// GitHub can start Sunday's run after midnight, so on a Monday the recap is
// still about the week that just ended.
export function weekDays(now) {
  const [y, m, d] = nyDay(now).split("-").map(Number);
  let noon = Date.UTC(y, m - 1, d, 12);
  if (new Date(noon).getUTCDay() === 1) noon -= 86400000;
  const back = (new Date(noon).getUTCDay() + 6) % 7;
  const out = new Set();
  for (let i = back; i >= 0; i--) out.add(new Date(noon - i * 86400000).toISOString().slice(0, 10));
  return out;
}

export function trainedDays(loggedAt, now) {
  const week = weekDays(now);
  return new Set(loggedAt.map((t) => nyDay(new Date(t))).filter((d) => week.has(d))).size;
}
