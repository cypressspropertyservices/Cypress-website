/*
 * Site settings: the only file you need to edit to switch on booking and the form.
 *
 * bookingUrl
 *   Your Calendly or Google Calendar booking page link, for example
 *   "https://calendly.com/cypress-inspections/inspection" or
 *   "https://calendar.app.google/XXXXXXXX".
 *   Leave it empty ("") and the Schedule section shows a "call or text" card instead.
 *
 * freeTrialFormEndpoint
 *   Your Formspree form endpoint, for example "https://formspree.io/f/abcdwxyz".
 *   Leave it empty and the free trial form shows a message asking people to call or text.
 */
window.CYPRESS_CONFIG = {
  bookingUrl: "",
  freeTrialFormEndpoint: "",
  phoneDisplay: "(831) 275-9200",
  phoneLink: "tel:+18312759200",
  email: "inspections@cypresspropertyservices.net"
};
