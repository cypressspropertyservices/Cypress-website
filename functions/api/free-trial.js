/*
 * POST /api/free-trial  ->  Complimentary Inspection request (complimentary-inspection.html).
 * (The path keeps its old name so existing pages keep working.)
 * Emails the request to the business and a receipt to the client. Nothing goes on the
 * calendar: the business contacts the client to confirm first.
 */
import { isConfigured } from "../_lib/google.js";
import { json, fail, readJson, verifyTurnstile } from "../_lib/util.js";
import { sendTrialRequestToOwner, sendTrialReceipt } from "../_lib/email.js";
import { parseYmd } from "../_lib/time.js";
import { SETTINGS } from "../_lib/settings.js";

const EMAIL_RE = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]{2,}$/;

function clean(v, max) {
  return String(v == null ? "" : v).replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, max);
}

export async function onRequestPost({ request, env, waitUntil }) {
  if (!isConfigured(env)) return fail("not_configured", "Online requests are not switched on yet. Please call or text " + SETTINGS.phoneDisplay + ".", 503);
  const b = await readJson(request);
  if (!b) return fail("bad_request", "Something went wrong. Please try again.");
  if (b._gotcha || b.website) return json({ ok: true }); // spam trap

  const t = {
    company: clean(b.company_name, 150),
    companyPhone: clean(b.company_phone, 40),
    portfolio: clean(b.portfolio_size, 60),
    name: clean(b.contact_name, 100),
    role: clean(b.contact_role, 100),
    email: clean(b.email, 200).toLowerCase(),
    phone: clean(b.contact_phone, 40),
    address: clean(b.property_address, 300),
    propertyType: clean(b.property_type, 60),
    date: clean(b.requested_date, 10),
    time: clean(b.requested_time, 20),
    access: clean(b.access_details, 1500),
    ack: clean(b.terms_ack, 10)
  };
  if (!t.company) return fail("invalid", "Please enter your company name.");
  if (t.name.length < 2) return fail("invalid", "Please enter your name.");
  if (!EMAIL_RE.test(t.email)) return fail("invalid", "Please enter a valid email address.");
  if (t.companyPhone.replace(/\D/g, "").length < 10 || t.phone.replace(/\D/g, "").length < 10) return fail("invalid", "Please enter phone numbers with area code.");
  if (t.address.length < 5) return fail("invalid", "Please enter the property address.");
  // Required on the current form; a field the page doesn't send at all is not checked.
  if ("portfolio_size" in b && !t.portfolio) return fail("invalid", "Please enter how many properties you manage.");
  if ("access_details" in b && !t.access) return fail("invalid", "Please describe how we'll get into the property (key pickup, lockbox code, etc.).");
  if (!t.propertyType) return fail("invalid", "Please choose the property type.");
  const d = parseYmd(t.date);
  if (!d) return fail("invalid", "Please choose a requested date.");
  if (!t.time) return fail("invalid", "Please choose a preferred time.");
  if (t.ack !== "yes") return fail("invalid", "Please tick the one-per-firm acknowledgement.");
  t.dateLabel = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric", year: "numeric" })
    .format(new Date(Date.UTC(d.y, d.m - 1, d.d)));

  if (!(await verifyTurnstile(env, b.turnstileToken, request.headers.get("CF-Connecting-IP")))) {
    return fail("spam_check", "Please complete the spam check and try again.");
  }

  try {
    // The business must get the request; if that email fails, say so instead of pretending it worked.
    await sendTrialRequestToOwner(env, t);
  } catch (e) {
    console.error("free-trial", e && e.message);
    return fail("email_error", "Sorry, we couldn't send your request.", 502);
  }
  waitUntil(sendTrialReceipt(env, t).catch((e) => console.error("trial receipt", e && e.message)));
  return json({ ok: true });
}
