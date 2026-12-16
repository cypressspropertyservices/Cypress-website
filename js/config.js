/*
 * Site settings: small settings for the booking calendar and forms.
 *
 * Online booking runs on the site's own calendar (js/booking.js and the functions/ folder),
 * connected to your Google Calendar. Its hours and rules live in functions/_lib/settings.js.
 * The complimentary inspection request form is handled by the same backend (functions/api/free-trial.js).
 *
 * turnstileSiteKey
 *   Optional free Cloudflare Turnstile spam check on the booking form (see README). Leave "" for none.
 */
window.CYPRESS_CONFIG = {
  turnstileSiteKey: "",
  phoneDisplay: "(831) 275-9200",
  phoneLink: "tel:+18312759200",
  email: "info@cypresspropertyservices.net"
};
