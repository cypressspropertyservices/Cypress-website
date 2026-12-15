/*
 * Google Calendar and Gmail through one OAuth refresh token for the business
 * Google account. See README section "Turn on online booking".
 */

let cachedToken = null; // { token, expires, key }

function roots(env) {
  // TEST_GOOGLE_ROOT is only for local testing against a fake Google server.
  const t = env.TEST_GOOGLE_ROOT;
  return {
    oauth: t ? t + "/token" : "https://oauth2.googleapis.com/token",
    calendar: t ? t + "/calendar/v3" : "https://www.googleapis.com/calendar/v3",
    gmail: t ? t + "/gmail/v1" : "https://gmail.googleapis.com/gmail/v1"
  };
}

export function isConfigured(env) {
  return !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.GOOGLE_REFRESH_TOKEN && env.BOOKING_SECRET);
}

export class GoogleError extends Error {
  constructor(status, body) {
    super("Google API " + status + ": " + String(body).slice(0, 300));
    this.status = status;
  }
}

async function accessToken(env) {
  const key = env.GOOGLE_CLIENT_ID + env.GOOGLE_REFRESH_TOKEN.slice(-8);
  if (cachedToken && cachedToken.key === key && cachedToken.expires > Date.now() + 60000) return cachedToken.token;
  const res = await fetch(roots(env).oauth, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      refresh_token: env.GOOGLE_REFRESH_TOKEN,
      grant_type: "refresh_token"
    })
  });
  if (!res.ok) throw new GoogleError(res.status, await res.text());
  const j = await res.json();
  cachedToken = { token: j.access_token, expires: Date.now() + (j.expires_in || 3600) * 1000, key };
  return j.access_token;
}

async function call(env, url, opts = {}) {
  const token = await accessToken(env);
  const res = await fetch(url, {
    method: opts.method || "GET",
    headers: Object.assign({ Authorization: "Bearer " + token }, opts.body ? { "Content-Type": "application/json" } : {}),
    body: opts.body ? JSON.stringify(opts.body) : undefined
  });
  if (opts.allow && opts.allow.indexOf(res.status) !== -1) return { _status: res.status };
  if (!res.ok) throw new GoogleError(res.status, await res.text());
  if (res.status === 204) return {};
  return res.json();
}

export function bookingCalendar(env) {
  return env.CALENDAR_ID || "primary";
}

function busyCalendars(env) {
  const ids = (env.BUSY_CALENDAR_IDS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const main = bookingCalendar(env);
  if (ids.indexOf(main) === -1) ids.unshift(main);
  return ids;
}

/* Busy periods across the booking calendar and any extra calendars. */
export async function freeBusy(env, timeMin, timeMax) {
  const j = await call(env, roots(env).calendar + "/freeBusy", {
    method: "POST",
    body: { timeMin: timeMin.toISOString(), timeMax: timeMax.toISOString(), items: busyCalendars(env).map((id) => ({ id })) }
  });
  const out = [];
  for (const id in j.calendars || {}) {
    const c = j.calendars[id];
    if (c.errors && c.errors.length) throw new GoogleError(502, "freeBusy error for a calendar: " + JSON.stringify(c.errors));
    for (const b of c.busy || []) out.push({ start: new Date(b.start), end: new Date(b.end) });
  }
  return out;
}

function eventsUrl(env, rest) {
  return roots(env).calendar + "/calendars/" + encodeURIComponent(bookingCalendar(env)) + "/events" + (rest || "");
}

export function insertEvent(env, event) {
  return call(env, eventsUrl(env, "?sendUpdates=none"), { method: "POST", body: event });
}

/* Returns null when the event does not exist. */
export async function getEvent(env, id) {
  const r = await call(env, eventsUrl(env, "/" + encodeURIComponent(id)), { allow: [404, 410] });
  return r._status ? null : r;
}

export function patchEvent(env, id, patch) {
  return call(env, eventsUrl(env, "/" + encodeURIComponent(id) + "?sendUpdates=none"), { method: "PATCH", body: patch });
}

export function deleteEvent(env, id) {
  return call(env, eventsUrl(env, "/" + encodeURIComponent(id) + "?sendUpdates=none"), { method: "DELETE", allow: [404, 410] });
}

/* Website bookings that start between timeMin and timeMax. */
export async function listBookings(env, timeMin, timeMax) {
  const q = new URLSearchParams({
    timeMin: timeMin.toISOString(), timeMax: timeMax.toISOString(),
    singleEvents: "true", orderBy: "startTime", maxResults: "250",
    privateExtendedProperty: "cps_booking=1"
  });
  const j = await call(env, eventsUrl(env, "?" + q.toString()));
  return j.items || [];
}

export function sendMail(env, rawBase64Url) {
  return call(env, roots(env).gmail + "/users/me/messages/send", { method: "POST", body: { raw: rawBase64Url } });
}
