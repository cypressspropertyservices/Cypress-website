/* POST /api/reschedule {id, t, start}  ->  moves the event and emails both sides */
import { isConfigured, getEvent, patchEvent } from "../_lib/google.js";
import { isOpen } from "../_lib/availability.js";
import { json, fail, readJson, checkToken, bookingFromEvent, manageUrl, eventBody } from "../_lib/util.js";
import { sendRescheduled, sendOwnerNotice } from "../_lib/email.js";
import { SETTINGS } from "../_lib/settings.js";
import { formatLong } from "../_lib/time.js";

export async function onRequestPost({ request, env, waitUntil }) {
  if (!isConfigured(env)) return fail("not_configured", "Online booking is not switched on yet.", 503);
  const body = await readJson(request);
  if (!body || !(await checkToken(env, body.id, body.t))) return fail("not_found", "We couldn't find that booking.", 404);
  const start = new Date(body.start);
  if (isNaN(start)) return fail("invalid", "Please choose a new time.");
  try {
    const ev = await getEvent(env, body.id);
    if (!ev || ev.status === "cancelled") return fail("cancelled", "This booking was cancelled. Please book a new time.", 410);
    const b = bookingFromEvent(ev);
    if (!b.isBooking) return fail("not_found", "We couldn't find that booking.", 404);
    const now = new Date();
    if (b.start <= now) return fail("too_late", "This inspection has already started, so it can't be moved online. Please call us.");
    if (!(await isOpen(env, now, start, { start: b.start, end: b.end }))) {
      return fail("slot_taken", "Sorry, that time is no longer open. Please pick another.", 409);
    }
    const oldStart = b.start;
    const end = new Date(start.getTime() + SETTINGS.durationMinutes * 60000);
    const link = await manageUrl(env, request, b.id);
    const nb = Object.assign({}, b, { start, end, seq: b.seq + 1, bookedAt: now.getTime() });
    const full = eventBody(nb, link, start, end);
    await patchEvent(env, b.id, {
      start: full.start, end: full.end, extendedProperties: full.extendedProperties, description: full.description
    });
    waitUntil(Promise.allSettled([
      sendRescheduled(env, nb, oldStart, link),
      sendOwnerNotice(env, "rescheduled", nb, link, oldStart)
    ]).then((r) => r.forEach((x) => x.status === "rejected" && console.error("email", x.reason && x.reason.message))));
    return json({ ok: true, start: start.toISOString(), when: formatLong(start, SETTINGS.timezone) });
  } catch (e) {
    console.error("reschedule", e && e.message);
    return fail("calendar_error", "We couldn't move your booking right now. Please try again or call us.", 502);
  }
}
