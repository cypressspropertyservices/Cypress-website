import { SETTINGS } from "./settings.js";
import { zonedParts, zonedToUtc, ymd, addDays, dayIndex, weekday } from "./time.js";

const MIN = 60000;

export function todayLocal(now) {
  const p = zonedParts(now, SETTINGS.timezone);
  return { y: p.year, m: p.month, d: p.day };
}

/* First and last calendar dates that can ever be booked, clamped to [from, to]. */
export function bookableRange(now, from, to) {
  const first = todayLocal(now);
  const last = addDays(first, SETTINGS.maxDaysAhead);
  const a = !from || dayIndex(from) < dayIndex(first) ? first : from;
  const b = !to || dayIndex(to) > dayIndex(last) ? last : to;
  return dayIndex(a) > dayIndex(b) ? null : { from: a, to: b };
}

/* Every start time offered on the given dates, ignoring the calendar. */
export function candidateSlots(from, to) {
  const out = [];
  const tz = SETTINGS.timezone;
  for (let d = from; dayIndex(d) <= dayIndex(to); d = addDays(d, 1)) {
    const key = ymd(d.y, d.m, d.d);
    const hours = SETTINGS.hours[weekday(d)];
    if (!hours || SETTINGS.blockedDates.indexOf(key) !== -1) continue;
    const [oh, om] = hours[0].split(":").map(Number);
    const [ch, cm] = hours[1].split(":").map(Number);
    const open = oh * 60 + om, close = ch * 60 + cm;
    for (let t = open; t + SETTINGS.durationMinutes <= close; t += SETTINGS.slotStepMinutes) {
      const start = zonedToUtc(d.y, d.m, d.d, Math.floor(t / 60), t % 60, tz);
      out.push({ date: key, start, end: new Date(start.getTime() + SETTINGS.durationMinutes * MIN) });
    }
  }
  return out;
}

/* Remove [cutStart, cutEnd) from a list of busy periods (used when rescheduling). */
export function subtractBusy(busy, cutStart, cutEnd) {
  const out = [];
  for (const b of busy) {
    if (b.end <= cutStart || b.start >= cutEnd) { out.push(b); continue; }
    if (b.start < cutStart) out.push({ start: b.start, end: cutStart });
    if (b.end > cutEnd) out.push({ start: cutEnd, end: b.end });
  }
  return out;
}

/* Slots that respect notice, the 60-day window, busy calendar time and travel buffers. */
export function freeSlots(candidates, busy, now) {
  const earliest = now.getTime() + SETTINGS.minNoticeHours * 60 * MIN;
  const buf = SETTINGS.bufferMinutes * MIN;
  return candidates.filter((s) => {
    if (s.start.getTime() < earliest) return false;
    const a = s.start.getTime() - buf, b = s.end.getTime() + buf;
    for (const x of busy) {
      if (x.start.getTime() < b && x.end.getTime() > a) return false;
    }
    return true;
  });
}

export function groupByDate(slots) {
  const out = {};
  for (const s of slots) (out[s.date] = out[s.date] || []).push(s.start.toISOString());
  return out;
}
