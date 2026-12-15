/*
 * Reminder timer for the booking calendar.
 *
 * Cloudflare Pages can't run things on a schedule, so this tiny Worker wakes up every
 * hour and asks the site to send any reminder emails that are due. Paste this file into
 * a new Worker in the Cloudflare dashboard (see README, "Turn on reminder emails").
 *
 * Worker settings it needs:
 *   SITE_URL     your site address, e.g. https://cypresspropertyservices.net
 *   CRON_SECRET  the same secret you gave the Pages project
 * Trigger: Cron "0 * * * *" (every hour)
 */
export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(run(env));
  },
  // Visiting the Worker's address with ?key=<CRON_SECRET> runs it once, to test it.
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!env.CRON_SECRET || url.searchParams.get("key") !== env.CRON_SECRET) return new Response("Not allowed", { status: 401 });
    return new Response(await run(env), { headers: { "Content-Type": "application/json" } });
  }
};

async function run(env) {
  const res = await fetch(env.SITE_URL.replace(/\/+$/, "") + "/api/reminders", {
    method: "POST",
    headers: { Authorization: "Bearer " + env.CRON_SECRET }
  });
  const text = await res.text();
  if (!res.ok) console.error("reminders failed", res.status, text);
  return text;
}
