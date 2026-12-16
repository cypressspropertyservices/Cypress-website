/*
 * GET /api/status  ->  setup check for the owner: which settings Cloudflare can see,
 * and whether Google accepts them. Shows no secret values.
 */
import { freeBusy } from "../_lib/google.js";

const NAMES = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REFRESH_TOKEN", "BOOKING_SECRET", "CRON_SECRET"];

export async function onRequestGet({ env }) {
  const settings = {};
  for (const n of NAMES) settings[n] = env[n] ? "set" : "MISSING";
  let google = "not checked (settings missing)";
  if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.GOOGLE_REFRESH_TOKEN) {
    try {
      const now = new Date();
      await freeBusy(env, now, new Date(now.getTime() + 3600000));
      google = "ok";
    } catch (e) {
      const m = String((e && e.message) || e);
      const code = /invalid_grant|invalid_client|unauthorized_client|accessNotConfigured|SERVICE_DISABLED|insufficientPermissions|ACCESS_TOKEN_SCOPE_INSUFFICIENT|notFound|forbidden/i.exec(m);
      google = "error: " + (code ? code[0] : "status " + ((e && e.status) || "unknown"));
    }
  }
  const ready = google === "ok" && NAMES.every((n) => env[n]);
  // Names only (never values) of every setting this deployment can see, to spot typos or spaces.
  const names_seen = Object.keys(env || {}).filter((n) => n !== "ASSETS").map((n) => JSON.stringify(n));
  return new Response(JSON.stringify({ ready, settings, google, names_seen, check_version: 2 }, null, 2), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}
