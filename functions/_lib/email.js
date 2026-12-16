import { SETTINGS } from "./settings.js";
import { b64, b64url, inspectionLabel } from "./util.js";
import { formatLong } from "./time.js";
import { sendMail } from "./google.js";

const TZ = SETTINGS.timezone;

function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function encodeHeader(s) {
  return /^[\x20-\x7e]*$/.test(s) ? s : "=?UTF-8?B?" + b64(s) + "?=";
}

function wrap76(s) {
  return s.replace(/.{1,76}/g, "$&\r\n");
}

function ownerEmail(env) {
  return env.OWNER_EMAIL || SETTINGS.ownerEmail;
}

/* Builds a MIME message (HTML + plain text, optional .ics) and sends it through Gmail. */
async function send(env, { to, subject, html, text, ics, replyTo }) {
  const from = env.MAIL_FROM || SETTINGS.fromEmail || ownerEmail(env);
  const alt = "alt_" + crypto.randomUUID().replace(/-/g, "");
  const mixed = "mix_" + crypto.randomUUID().replace(/-/g, "");
  const lines = [
    "From: " + encodeHeader(SETTINGS.businessName) + " <" + from + ">",
    "To: " + to,
    "Reply-To: " + (replyTo || from),
    "Subject: " + encodeHeader(subject),
    "MIME-Version: 1.0",
    "Content-Type: multipart/mixed; boundary=\"" + mixed + "\"",
    "",
    "--" + mixed,
    "Content-Type: multipart/alternative; boundary=\"" + alt + "\"",
    "",
    "--" + alt,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    wrap76(b64(text)),
    "--" + alt,
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    wrap76(b64(html)),
    "--" + alt + "--"
  ];
  if (ics) {
    lines.push(
      "--" + mixed,
      "Content-Type: text/calendar; charset=UTF-8; method=PUBLISH; name=\"inspection.ics\"",
      "Content-Disposition: attachment; filename=\"inspection.ics\"",
      "Content-Transfer-Encoding: base64",
      "",
      wrap76(b64(ics))
    );
  }
  lines.push("--" + mixed + "--", "");
  const raw = b64url(new TextEncoder().encode(lines.join("\r\n")));
  return sendMail(env, raw);
}

function icsDate(d) {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function icsText(s) {
  return String(s || "").replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

function buildIcs(b, link) {
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//" + SETTINGS.businessName + "//Booking//EN", "METHOD:PUBLISH", "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    "UID:" + b.id + "@cypresspropertyservices.net",
    "SEQUENCE:" + (b.seq || 0),
    "DTSTAMP:" + icsDate(new Date()),
    "DTSTART:" + icsDate(b.start),
    "DTEND:" + icsDate(b.end),
    "SUMMARY:" + icsText(inspectionLabel(b.type) + " with " + SETTINGS.businessName),
    "LOCATION:" + icsText(b.address),
    "DESCRIPTION:" + icsText("Reschedule or cancel: " + link + "\nQuestions: " + SETTINGS.phoneDisplay),
    "STATUS:CONFIRMED",
    "END:VEVENT", "END:VCALENDAR", ""
  ];
  // Fold long lines at 74 characters as the iCalendar format requires.
  return lines.map((l) => l.replace(/(.{74})(?=.)/g, "$1\r\n ")).join("\r\n");
}

function googleCalLink(b) {
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: inspectionLabel(b.type) + " with " + SETTINGS.businessName,
    dates: icsDate(b.start) + "/" + icsDate(b.end),
    location: b.address,
    details: "Questions: " + SETTINGS.phoneDisplay
  });
  return "https://calendar.google.com/calendar/render?" + q.toString();
}

/* Shared email layout in the site's colours. */
function layout(title, intro, rows, buttons, footer) {
  const rowHtml = rows.map(([k, v]) =>
    '<tr><td style="padding:8px 0;color:#4A5A51;font-size:14px;width:150px;vertical-align:top">' + esc(k) +
    '</td><td style="padding:8px 0;color:#14231B;font-size:15px;font-weight:600">' + esc(v) + "</td></tr>").join("");
  const btnHtml = buttons.map(([label, href, primary]) =>
    '<a href="' + esc(href) + '" style="display:inline-block;margin:0 8px 8px 0;padding:12px 20px;border-radius:8px;font-weight:600;font-size:15px;text-decoration:none;' +
    (primary ? "background:#A8550F;color:#ffffff" : "border:2px solid #1E4D36;color:#1E4D36") + '">' + esc(label) + "</a>").join("");
  return '<!doctype html><html><body style="margin:0;background:#EEF3EF;font-family:Inter,Segoe UI,Roboto,Helvetica,Arial,sans-serif">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEF3EF;padding:24px 12px"><tr><td align="center">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden">' +
    '<tr><td style="background:#1E4D36;padding:20px 28px;color:#ffffff;font-size:18px;font-weight:700">' + esc(SETTINGS.businessName) + "</td></tr>" +
    '<tr><td style="padding:28px">' +
    '<h1 style="margin:0 0 12px;font-size:24px;line-height:1.2;color:#14231B">' + esc(title) + "</h1>" +
    '<p style="margin:0 0 20px;font-size:16px;line-height:1.5;color:#3A4A41">' + esc(intro) + "</p>" +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #DCE4DF;border-bottom:1px solid #DCE4DF;margin-bottom:24px">' + rowHtml + "</table>" +
    btnHtml +
    '<p style="margin:20px 0 0;font-size:14px;line-height:1.5;color:#4A5A51">' + esc(footer) + "</p>" +
    "</td></tr></table></td></tr></table></body></html>";
}

function textVersion(title, intro, rows, buttons, footer) {
  return [title, "", intro, "", ...rows.map(([k, v]) => k + ": " + v), "", ...buttons.map(([l, h]) => l + ": " + h), "", footer, "", SETTINGS.businessName].join("\n");
}

function clientRows(b) {
  return [
    ["Inspection", inspectionLabel(b.type)],
    ["When", formatLong(b.start, TZ)],
    ["Length", "About 1 hour"],
    ["Property", b.address],
    ["Company", b.company],
    ["Key pickup / lockbox", b.access || "not given"]
  ];
}

function ownerRows(b) {
  return [
    ["Inspection", inspectionLabel(b.type)],
    ["When", formatLong(b.start, TZ)],
    ["Name", b.name],
    ["Email", b.email],
    ["Company", b.company],
    ["Company phone", b.phone],
    ["Property", b.address],
    ["Properties", b.properties || "not given"],
    ["Key pickup / lockbox", b.access || "not given"]
  ];
}

const help = "Need to reach us? Call or text " + SETTINGS.phoneDisplay + " or reply to this email.";

function mail(env, to, subject, title, intro, rows, buttons, footer, ics, replyTo) {
  return send(env, {
    to, subject, ics, replyTo,
    html: layout(title, intro, rows, buttons, footer),
    text: textVersion(title, intro, rows, buttons, footer)
  });
}

export async function sendConfirmation(env, b, link) {
  const first = b.name.split(" ")[0];
  return mail(env, b.email,
    "Confirmed: " + inspectionLabel(b.type) + " on " + formatLong(b.start, TZ),
    "Your inspection is booked",
    "Hi " + first + ", thanks for booking with " + SETTINGS.businessName + ". Here are your details. A calendar invite is attached.",
    clientRows(b),
    [["Add to Google Calendar", googleCalLink(b), true], ["Reschedule or cancel", link, false]],
    "We'll send you a reminder the day before. " + help,
    buildIcs(b, link));
}

export async function sendReminder(env, b, link) {
  const first = b.name.split(" ")[0];
  return mail(env, b.email,
    "Reminder: " + inspectionLabel(b.type) + " " + formatLong(b.start, TZ),
    "See you soon",
    "Hi " + first + ", this is a reminder of your upcoming inspection.",
    clientRows(b),
    [["Reschedule or cancel", link, false]],
    "Please make sure we can get into the property at that time. " + help);
}

export async function sendRescheduled(env, b, oldStart, link) {
  const first = b.name.split(" ")[0];
  return mail(env, b.email,
    "Rescheduled: " + inspectionLabel(b.type) + " on " + formatLong(b.start, TZ),
    "Your inspection has a new time",
    "Hi " + first + ", your inspection has moved from " + formatLong(oldStart, TZ) + ". The updated calendar invite is attached.",
    clientRows(b),
    [["Add to Google Calendar", googleCalLink(b), true], ["Reschedule or cancel", link, false]],
    help,
    buildIcs(b, link));
}

export async function sendCancelled(env, b, rebookUrl) {
  const first = b.name.split(" ")[0];
  return mail(env, b.email,
    "Cancelled: " + inspectionLabel(b.type) + " on " + formatLong(b.start, TZ),
    "Your inspection is cancelled",
    "Hi " + first + ", your inspection has been cancelled. If you'd like to pick a new time, you can book again any time.",
    clientRows(b),
    [["Book a new time", rebookUrl, true]],
    help);
}

/* Notice to the business inbox. Replies go straight to the client. */
export async function sendOwnerNotice(env, kind, b, link, extra) {
  let title, intro;
  if (kind === "new") {
    title = "New booking";
    intro = "A new inspection was booked on the website.";
  } else if (kind === "rescheduled") {
    title = "Booking rescheduled";
    intro = "The client moved their inspection" + (extra ? " from " + formatLong(extra, TZ) : "") + ".";
  } else {
    title = "Booking cancelled";
    intro = "This inspection was cancelled and removed from your calendar." + (extra ? " Reason: " + extra : "");
  }
  const buttons = kind === "cancelled" ? [] : [["Reschedule or cancel for the client", link, false]];
  return mail(env, ownerEmail(env),
    title + ": " + inspectionLabel(b.type) + ", " + (b.company || b.name) + ", " + formatLong(b.start, TZ),
    title, intro, ownerRows(b), buttons,
    "Reply to this email to write to the client.", null, b.email);
}

/* Complimentary inspection requests: nothing goes on the calendar until the business confirms. */
function trialRows(t) {
  return [
    ["Company", t.company],
    ["Company phone", t.companyPhone],
    ["Properties managed", t.portfolio || "not given"],
    ["Name", t.name],
    ["Role", t.role || "not given"],
    ["Email", t.email],
    ["Direct phone", t.phone],
    ["Property", t.address],
    ["Property type", t.propertyType],
    ["Requested date", t.dateLabel],
    ["Preferred time", t.time],
    ["Access details", t.access || "not given"]
  ];
}

export async function sendTrialRequestToOwner(env, t) {
  return mail(env, ownerEmail(env),
    "Complimentary Inspection request: " + t.company + ", " + t.dateLabel,
    "New Complimentary Inspection request",
    "Someone requested a Complimentary Inspection. Nothing was added to your calendar. Contact them to confirm a time, then add it to your calendar.",
    trialRows(t), [],
    "Reply to this email to write to " + t.name + ".", null, t.email);
}

export async function sendTrialReceipt(env, t) {
  const first = t.name.split(" ")[0];
  return mail(env, t.email,
    "We received your Complimentary Inspection request",
    "Thanks, we got your request",
    "Hi " + first + ", thanks for requesting a Complimentary Inspection with " + SETTINGS.businessName +
      ". It isn't booked yet: we'll contact you within one business day to confirm the date and time.",
    trialRows(t).filter(([k]) => ["Company", "Property", "Property type", "Requested date", "Preferred time"].indexOf(k) !== -1),
    [],
    "The Complimentary Inspection is for your first booking with us, one per firm. " + help);
}
