/* Time zone helpers that work in Cloudflare Workers (Intl with full time zone data). */

const fmtCache = {};
function partsFormatter(tz) {
  if (!fmtCache[tz]) {
    fmtCache[tz] = new Intl.DateTimeFormat("en-US", {
      timeZone: tz, hourCycle: "h23",
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", weekday: "short"
    });
  }
  return fmtCache[tz];
}

/* Wall-clock parts of an instant in a time zone. */
export function zonedParts(date, tz) {
  const p = {};
  for (const x of partsFormatter(tz).formatToParts(date)) p[x.type] = x.value;
  const dow = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday);
  return { year: +p.year, month: +p.month, day: +p.day, hour: +p.hour, minute: +p.minute, second: +p.second, dow };
}

function offsetMs(date, tz) {
  const p = zonedParts(date, tz);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(date.getTime() / 1000) * 1000;
}

/* The instant at which the wall clock in tz reads y-m-d h:min. */
export function zonedToUtc(y, m, d, h, min, tz) {
  const guess = Date.UTC(y, m - 1, d, h, min);
  let t = guess - offsetMs(new Date(guess), tz);
  const off2 = offsetMs(new Date(t), tz);
  if (guess - off2 !== t) t = guess - off2;
  return new Date(t);
}

export function ymd(y, m, d) {
  return y + "-" + String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0");
}

export function parseYmd(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ""));
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return { y, m: mo, d };
}

/* Add days to a calendar date (no time zone involved). */
export function addDays(date, n) {
  const dt = new Date(Date.UTC(date.y, date.m - 1, date.d + n));
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
}

export function dayIndex(date) {
  return Math.round(Date.UTC(date.y, date.m - 1, date.d) / 86400000);
}

export function weekday(date) {
  return new Date(Date.UTC(date.y, date.m - 1, date.d)).getUTCDay();
}

/* "Tuesday, January 6, 2027 at 9:00 AM PST" */
export function formatLong(date, tz) {
  const d = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(date);
  return d + " at " + formatTime(date, tz, true);
}

export function formatTime(date, tz, withZone) {
  const o = { timeZone: tz, hour: "numeric", minute: "2-digit" };
  if (withZone) o.timeZoneName = "short";
  return new Intl.DateTimeFormat("en-US", o).format(date);
}
