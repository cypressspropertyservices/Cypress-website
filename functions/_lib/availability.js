import { SETTINGS } from "./settings.js";
import { freeBusy } from "./google.js";
import { bookableRange, candidateSlots, freeSlots, subtractBusy } from "./slots.js";
import { zonedParts } from "./time.js";

const BUF = SETTINGS.bufferMinutes * 60000;

/*
 * Open start times between two calendar dates (inclusive), checked against Google Calendar.
 * exclude: { start, end } of a booking being rescheduled, so its own time is not counted as busy.
 */
export async function openSlots(env, now, from, to, exclude) {
  const range = bookableRange(now, from, to);
  if (!range) return [];
  const candidates = candidateSlots(range.from, range.to);
  if (!candidates.length) return [];
  const timeMin = new Date(candidates[0].start.getTime() - BUF);
  const timeMax = new Date(candidates[candidates.length - 1].end.getTime() + BUF);
  let busy = await freeBusy(env, timeMin, timeMax);
  if (exclude) busy = subtractBusy(busy, exclude.start, exclude.end);
  return freeSlots(candidates, busy, now);
}

/* True when this exact start time is open right now. */
export async function isOpen(env, now, start, exclude) {
  const p = zonedParts(start, SETTINGS.timezone);
  const day = { y: p.year, m: p.month, d: p.day };
  const slots = await openSlots(env, now, day, day, exclude);
  return slots.some((s) => s.start.getTime() === start.getTime());
}

export function publicSettings(now) {
  const r = bookableRange(now, null, null);
  const iso = (d) => d.y + "-" + String(d.m).padStart(2, "0") + "-" + String(d.d).padStart(2, "0");
  return {
    timezone: SETTINGS.timezone,
    timezoneLabel: SETTINGS.timezoneLabel,
    durationMinutes: SETTINGS.durationMinutes,
    inspectionTypes: SETTINGS.inspectionTypes,
    firstDate: iso(r.from),
    lastDate: iso(r.to),
    openDays: Object.keys(SETTINGS.hours).map(Number)
  };
}

