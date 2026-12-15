/* POST /api/cancel {id, t, reason}  ->  removes the event and emails both sides */
import { isConfigured, getEvent, deleteEvent } from "../_lib/google.js";
import { json, fail, readJson, checkToken, bookingFromEvent, siteUrl } from "../_lib/util.js";
import { sendCancelled, sendOwnerNotice } from "../_lib/email.js";

export async function onRequestPost({ request, env, waitUntil }) {
  if (!isConfigured(env)) return fail("not_configured", "Online booking is not switched on yet.", 503);
  const body = await readJson(request);
  if (!body || !(await checkToken(env, body.id, body.t))) return fail("not_found", "We couldn't find that booking.", 404);
  try {
    const ev = await getEvent(env, body.id);
    if (!ev || ev.status === "cancelled") return json({ ok: true, already: true });
    const b = bookingFromEvent(ev);
    if (!b.isBooking) return fail("not_found", "We couldn't find that booking.", 404);
    if (b.start <= new Date()) return fail("too_late", "This inspection has already started, so it can't be cancelled online. Please call us.");
    await deleteEvent(env, b.id);
    const reason = String(body.reason || "").trim().slice(0, 500);
    waitUntil(Promise.allSettled([
      sendCancelled(env, b, siteUrl(env, request) + "/#schedule"),
      sendOwnerNotice(env, "cancelled", b, null, reason)
    ]).then((r) => r.forEach((x) => x.status === "rejected" && console.error("email", x.reason && x.reason.message))));
    return json({ ok: true });
  } catch (e) {
    console.error("cancel", e && e.message);
    return fail("calendar_error", "We couldn't cancel right now. Please try again or call us.", 502);
  }
}
