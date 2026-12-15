/*
 * POST /api/reminders  (header  Authorization: Bearer <CRON_SECRET>)
 * Called every hour by the small reminder Worker (see reminder-worker/).
 * Emails each client once, about 24 hours before their inspection.
 */
import { isConfigured, listBookings, patchEvent } from "../_lib/google.js";
import { json, fail, bookingFromEvent, manageUrl } from "../_lib/util.js";
import { sendReminder } from "../_lib/email.js";
import { SETTINGS } from "../_lib/settings.js";

const HOUR = 3600000;

export async function onRequestPost({ request, env }) {
  if (!env.CRON_SECRET || request.headers.get("Authorization") !== "Bearer " + env.CRON_SECRET) {
    return fail("unauthorized", "Not allowed.", 401);
  }
  if (!isConfigured(env)) return fail("not_configured", "Online booking is not switched on yet.", 503);

  const now = new Date();
  const lead = SETTINGS.reminderHoursBefore * HOUR;
  const sent = [], skipped = [], failed = [];
  try {
    const events = await listBookings(env, now, new Date(now.getTime() + lead));
    for (const ev of events) {
      const b = bookingFromEvent(ev);
      if (!b.isBooking || b.cancelled) continue;
      const key = b.start.toISOString();
      if (b.remindedFor === key) continue;
      // Booked or moved less than ~2 hours before the reminder would be due: the
      // confirmation email was recent enough, so no reminder.
      if (b.bookedAt && b.start.getTime() - b.bookedAt < lead + 2 * HOUR) { skipped.push(b.id); continue; }
      try {
        await sendReminder(env, b, await manageUrl(env, request, b.id));
        await patchEvent(env, b.id, { extendedProperties: { private: { cps_reminded_for: key } } });
        sent.push(b.id);
      } catch (e) {
        console.error("reminder", b.id, e && e.message);
        failed.push(b.id);
      }
    }
    return json({ ok: true, sent: sent.length, skipped: skipped.length, failed: failed.length });
  } catch (e) {
    console.error("reminders", e && e.message);
    return fail("calendar_error", e && e.message, 502);
  }
}
