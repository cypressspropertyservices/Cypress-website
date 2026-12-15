/* GET /api/availability?from=YYYY-MM-DD&to=YYYY-MM-DD  ->  open start times grouped by date */
import { isConfigured, getEvent } from "../_lib/google.js";
import { openSlots, publicSettings } from "../_lib/availability.js";
import { groupByDate } from "../_lib/slots.js";
import { parseYmd, dayIndex, addDays } from "../_lib/time.js";
import { json, fail, checkToken, bookingFromEvent } from "../_lib/util.js";

export async function onRequestGet({ request, env }) {
  if (!isConfigured(env)) return fail("not_configured", "Online booking is not switched on yet.", 503);
  const url = new URL(request.url);
  const now = new Date();
  const settings = publicSettings(now);
  let from = parseYmd(url.searchParams.get("from")) || parseYmd(settings.firstDate);
  let to = parseYmd(url.searchParams.get("to")) || addDays(from, 41);
  if (dayIndex(to) - dayIndex(from) > 41) to = addDays(from, 41);

  // When rescheduling, the booking's own time doesn't count as busy.
  let exclude = null;
  const id = url.searchParams.get("exclude");
  if (id && (await checkToken(env, id, url.searchParams.get("t") || ""))) {
    const ev = await getEvent(env, id);
    if (ev && ev.status !== "cancelled") {
      const b = bookingFromEvent(ev);
      exclude = { start: b.start, end: b.end };
    }
  }

  try {
    const slots = await openSlots(env, now, from, to, exclude);
    return json({ ok: true, settings, slots: groupByDate(slots) });
  } catch (e) {
    console.error("availability", e && e.message);
    return fail("calendar_error", "We couldn't load the calendar right now.", 502);
  }
}
