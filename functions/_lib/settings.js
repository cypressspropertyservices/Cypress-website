/*
 * Booking settings. Change these and merge to update the live calendar.
 *
 * hours: opening hours per weekday (0 = Sunday ... 6 = Saturday), in Pacific time.
 *   Leave a day out to close it. An inspection must END by the closing time.
 * blockedDates: whole days with no bookings (holidays, vacation), as "YYYY-MM-DD".
 *   You can also block time by adding a "Busy" event to your Google Calendar.
 */
export const SETTINGS = {
  businessName: "Cypress Property Services",
  timezone: "America/Los_Angeles",
  timezoneLabel: "Pacific Time",

  hours: {
    1: ["08:00", "19:00"], // Monday
    2: ["08:00", "19:00"], // Tuesday
    3: ["08:00", "19:00"], // Wednesday
    4: ["08:00", "19:00"], // Thursday
    5: ["08:00", "19:00"]  // Friday
  },
  blockedDates: [
    // Holiday closure
    "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27",
  ],

  durationMinutes: 60,     // length of an inspection
  bufferMinutes: 30,       // travel time kept free before and after each inspection
  slotStepMinutes: 30,     // start times offered every 30 minutes (8:00, 8:30, 9:00 ...)
  minNoticeHours: 24,      // earliest booking is 24 hours from now
  maxDaysAhead: 60,        // latest booking is 60 days from today
  reminderHoursBefore: 24, // reminder email goes out about this long before

  inspectionTypes: [
    "Move-In",
    "Move-Out",
    "Tenant in Place",
    "Commercial"
  ],

  phoneDisplay: "(831) 275-9200",
  ownerEmail: "info@cypresspropertyservices.net",
  // Address client emails come from (and replies go to). Gmail only uses it once it is a
  // verified "Send mail as" address on the connected Google account (see README); until
  // then Gmail sends from the account's own address.
  fromEmail: "inspections@cypresspropertyservices.net"
};
