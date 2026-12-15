/* GET /api/booking?id=...&t=...  ->  one booking, for the reschedule/cancel page */
import { isConfigured, getEvent } from "../_lib/google.js";
import { json, fail, checkToken, bookingFromEvent, inspectionLabel } from "../_lib/util.js";
import { SETTINGS } from "../_lib/settings.js";
import { formatLong } from "../_lib/time.js";

export async function onRequestGet({ request, env }) {
  if (!isConfigured(env)) return fail("not_configured", "Online booking is not switched on yet.", 503);
  const url = new URL(request.url);
  const id = url.searchParams.get("id"), t = url.searchParams.get("t");
  if (!(await checkToken(env, id, t))) return fail("not_found", "We couldn't find that booking. Please use the link in your email.", 404);
  try {
    const ev = await getEvent(env, id);
    if (!ev) return json({ ok: true, booking: { status: "cancelled" } });
    const b = bookingFromEvent(ev);
    const status = b.cancelled ? "cancelled" : b.end < new Date() ? "past" : "upcoming";
    return json({
      ok: true,
      booking: {
        status,
        type: inspectionLabel(b.type),
        name: b.name,
        company: b.company,
        address: b.address,
        start: b.start.toISOString(),
        when: formatLong(b.start, SETTINGS.timezone)
      }
    });
  } catch (e) {
    console.error("booking", e && e.message);
    return fail("calendar_error", "We couldn't load your booking right now.", 502);
  }
}
