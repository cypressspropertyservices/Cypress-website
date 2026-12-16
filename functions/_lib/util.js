import { SETTINGS } from "./settings.js";

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}

export function fail(code, message, status = 400) {
  return json({ ok: false, error: code, message }, status);
}

export function siteUrl(env, request) {
  return (env.SITE_URL || new URL(request.url).origin).replace(/\/+$/, "");
}

const enc = new TextEncoder();

export function b64url(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function b64(str) {
  const bytes = enc.encode(str);
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}

/* Signed token in the client's manage link, so only they can change their booking. */
export async function manageToken(env, id) {
  const key = await crypto.subtle.importKey("raw", enc.encode(env.BOOKING_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode("booking:" + id)));
  return b64url(sig).slice(0, 32);
}

export async function checkToken(env, id, token) {
  if (typeof id !== "string" || typeof token !== "string" || !/^[a-v0-9]{5,64}$/.test(id)) return false;
  const good = await manageToken(env, id);
  if (good.length !== token.length) return false;
  let diff = 0;
  for (let i = 0; i < good.length; i++) diff |= good.charCodeAt(i) ^ token.charCodeAt(i);
  return diff === 0;
}

export async function manageUrl(env, request, id) {
  return siteUrl(env, request) + "/booking?id=" + id + "&t=" + (await manageToken(env, id));
}

/* Google Calendar event ids use the characters a-v and 0-9. */
export function newEventId() {
  const chars = "0123456789abcdefghijklmnopqrstuv";
  const r = crypto.getRandomValues(new Uint8Array(22));
  let s = "cps";
  for (const b of r) s += chars[b & 31];
  return s;
}

export async function readJson(request) {
  try {
    const t = await request.text();
    if (t.length > 20000) return null;
    return JSON.parse(t);
  } catch (e) {
    return null;
  }
}

function clean(v, max) {
  return String(v == null ? "" : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max);
}

const EMAIL_RE = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]{2,}$/;

/* Checks and tidies the booking form. Returns { data } or { error }. */
export function validateBooking(body) {
  const d = {
    type: clean(body.type, 40),
    name: clean(body.name, 100),
    email: clean(body.email, 200).toLowerCase(),
    company: clean(body.company, 150),
    phone: clean(body.phone, 40),
    address: clean(body.address, 300),
    properties: clean(body.properties, 60),
    access: clean(body.access, 1000)
  };
  if (SETTINGS.inspectionTypes.indexOf(d.type) === -1) return { error: "Please choose an inspection type." };
  if (d.name.length < 2) return { error: "Please enter your name." };
  if (!EMAIL_RE.test(d.email)) return { error: "Please enter a valid email address." };
  if (!d.company) return { error: "Please enter your company name." };
  if (d.phone.replace(/\D/g, "").length < 10) return { error: "Please enter a phone number with area code." };
  if (d.address.length < 5) return { error: "Please enter the property address." };
  if (d.access.length < 3) return { error: "Please tell us how we'll pick up keys or get into the lockbox." };
  return { data: d };
}

/* Cloudflare Turnstile spam check. Skipped when TURNSTILE_SECRET_KEY is not set. */
export async function verifyTurnstile(env, token, ip) {
  if (!env.TURNSTILE_SECRET_KEY) return true;
  if (!token) return false;
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: String(token), remoteip: ip || "" })
  });
  const j = await res.json().catch(() => ({}));
  return !!j.success;
}

export function inspectionLabel(type) {
  return type + " Inspection";
}

/* Reads a booking back out of its Google Calendar event. */
export function bookingFromEvent(ev) {
  const p = (ev.extendedProperties && ev.extendedProperties.private) || {};
  return {
    id: ev.id,
    cancelled: ev.status === "cancelled",
    isBooking: p.cps_booking === "1",
    type: p.cps_type || "",
    name: p.cps_name || "",
    email: p.cps_email || "",
    company: p.cps_company || "",
    phone: p.cps_phone || "",
    address: p.cps_address || ev.location || "",
    properties: p.cps_props || "",
    access: p.cps_access || "",
    seq: +(p.cps_seq || 0),
    bookedAt: +(p.cps_booked_at || 0),
    remindedFor: p.cps_reminded_for || "",
    start: new Date(ev.start && (ev.start.dateTime || ev.start.date)),
    end: new Date(ev.end && (ev.end.dateTime || ev.end.date))
  };
}

export function eventDescription(b, link) {
  return [
    "Inspection: " + b.type,
    "Name: " + b.name,
    "Email: " + b.email,
    "Company: " + b.company,
    "Company phone: " + b.phone,
    "Property address: " + b.address,
    "Number of properties: " + (b.properties || "not given"),
    "Key pickup / lockbox: " + (b.access || "not given"),
    "",
    "Booked online at " + SETTINGS.businessName + ".",
    "Reschedule or cancel (emails the client): " + link
  ].join("\n");
}

export function eventBody(b, link, start, end, extra) {
  return Object.assign({
    summary: inspectionLabel(b.type) + ": " + (b.company || b.name),
    location: b.address,
    description: eventDescription(b, link),
    start: { dateTime: start.toISOString(), timeZone: SETTINGS.timezone },
    end: { dateTime: end.toISOString(), timeZone: SETTINGS.timezone },
    extendedProperties: {
      private: {
        cps_booking: "1",
        cps_type: b.type,
        cps_name: b.name,
        cps_email: b.email,
        cps_company: b.company,
        cps_phone: b.phone,
        cps_address: b.address.slice(0, 1000),
        cps_props: b.properties,
        cps_access: (b.access || "").slice(0, 1000),
        cps_seq: String(b.seq || 0),
        cps_booked_at: String(b.bookedAt || Date.now()),
        cps_reminded_for: ""
      }
    }
  }, extra || {});
}
