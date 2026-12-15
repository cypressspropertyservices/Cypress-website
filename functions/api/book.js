/* POST /api/book  ->  creates the Google Calendar event and sends the emails */
import { isConfigured, insertEvent } from "../_lib/google.js";
import { isOpen } from "../_lib/availability.js";
import { json, fail, readJson, validateBooking, verifyTurnstile, newEventId, manageUrl, eventBody } from "../_lib/util.js";
import { sendConfirmation, sendOwnerNotice } from "../_lib/email.js";
import { SETTINGS } from "../_lib/settings.js";
import { formatLong } from "../_lib/time.js";

export async function onRequestPost({ request, env, waitUntil }) {
  if (!isConfigured(env)) return fail("not_configured", "Online booking is not switched on yet.", 503);
  const body = await readJson(request);
  if (!body) return fail("bad_request", "Something went wrong. Please try again.");
  if (body.website) return json({ ok: true, spam: true }); // honeypot field

  const v = validateBooking(body);
  if (v.error) return fail("invalid", v.error);
  const start = new Date(body.start);
  if (isNaN(start)) return fail("invalid", "Please choose a time.");

  const ip = request.headers.get("CF-Connecting-IP");
  if (!(await verifyTurnstile(env, body.turnstileToken, ip))) {
    return fail("spam_check", "Please complete the spam check and try again.");
  }

  const now = new Date();
  try {
    if (!(await isOpen(env, now, start))) {
      return fail("slot_taken", "Sorry, that time was just taken. Please pick another.", 409);
    }
    const id = newEventId();
    const link = await manageUrl(env, request, id);
    const end = new Date(start.getTime() + SETTINGS.durationMinutes * 60000);
    const b = Object.assign({}, v.data, { id, start, end, seq: 0, bookedAt: now.getTime() });
    await insertEvent(env, Object.assign({ id }, eventBody(b, link, start, end)));

    const mails = Promise.allSettled([sendConfirmation(env, b, link), sendOwnerNotice(env, "new", b, link)])
      .then((r) => r.forEach((x) => x.status === "rejected" && console.error("email", x.reason && x.reason.message)));
    waitUntil(mails);

    return json({ ok: true, id, when: formatLong(start, SETTINGS.timezone), start: start.toISOString(), manageUrl: link, email: b.email });
  } catch (e) {
    console.error("book", e && e.message);
    return fail("calendar_error", "We couldn't save your booking. Please try again, or call " + SETTINGS.phoneDisplay + ".", 502);
  }
}
