/*
 * Site settings: the only file you need to edit to switch on booking and the form.
 *
 * Online booking runs on the site's own calendar (js/booking.js and the functions/ folder),
 * connected to your Google Calendar. Its hours and rules live in functions/_lib/settings.js.
 *
 * bookingUrl
 *   Backup only: shown in the Schedule section if the site's own calendar isn't switched on yet
 *   (for example before the Google setup in the README is done). Set it to "" once your own
 *   calendar is live to drop Calendly completely. With both off, visitors see a "call or text" card.
 *
 * turnstileSiteKey
 *   Optional free Cloudflare Turnstile spam check on the booking form (see README). Leave "" for none.
 *
 * freeTrialFormEndpoint
 *   Your Formspree form endpoint, for example "https://formspree.io/f/abcdwxyz".
 *   Leave it empty and the free trial form shows a message asking people to call or text.
 */
window.CYPRESS_CONFIG = {
  bookingUrl: "https://calendly.com/cypresspropertyservices/appointments?hide_gdpr_banner=1&primary_color=a8550f",
  turnstileSiteKey: "",
  freeTrialFormEndpoint: "",
  phoneDisplay: "(831) 275-9200",
  phoneLink: "tel:+18312759200",
  email: "info@cypresspropertyservices.net"
};
