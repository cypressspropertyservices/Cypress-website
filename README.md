# Cypress Property Services website

The new website for cypresspropertyservices.net. It is plain HTML and CSS with no build step, so Cloudflare Pages can host it for free with its default settings.

```
index.html              the homepage (all sections)
404.html                "page not found" page
css/styles.css          all styling
js/config.js            site settings (backup booking link, spam check key, form endpoint)
js/main.js              menu, complimentary inspection form (sends to functions/api/free-trial.js)
js/booking.js           the booking calendar, and the reschedule/cancel page
booking.html            page clients open from their email to reschedule or cancel
functions/              booking backend (Cloudflare Pages Functions): Google Calendar, Gmail
functions/_lib/settings.js  booking hours and rules
reminder-worker/        hourly timer that sends reminder emails (see section 2)
images/                 photos and logo (see "Photos" below)
images/report/          page thumbnails of the sample report
sample-report.pdf       the sample report (compressed)
_headers                Cloudflare caching and PDF headers
tools/                  helper script for the sample report
```

## 1. Put the site on Cloudflare Pages (free)

1. Sign in at https://dash.cloudflare.com (create a free account if needed).
2. Go to **Workers & Pages → Create → Pages → Connect to Git**.
3. Choose GitHub, allow access to the `cypress-website` repository, and select it.
4. Settings:
   - **Production branch:** `main`
   - **Framework preset:** None
   - **Build command:** leave empty
   - **Build output directory:** `/` (leave as is)
5. Click **Save and Deploy**. In about a minute the site is live at `https://<project-name>.pages.dev`.

Every change merged into `main` publishes automatically. Pull requests get their own preview link.

### Point cypresspropertyservices.net at it (when you're ready)

Do this only once you're happy with the `.pages.dev` version; until then the Google Site stays live.

1. In the Pages project, open **Custom domains → Set up a custom domain** and enter `cypresspropertyservices.net`, then repeat for `www.cypresspropertyservices.net`.
2. Cloudflare shows the DNS records to add. The simplest path is to move the domain's DNS to Cloudflare (free); Cloudflare walks you through it. If you keep DNS where it is now, add the CNAME record it shows for `www`.
3. In Google Sites, remove the custom domain once the new site is showing, so the two don't conflict.

## 2. Turn on online booking (your own calendar)

The Schedule section runs the site's own booking calendar. It reads your free and busy times from Google Calendar, puts each booking on your calendar, and emails the client from your Gmail: a confirmation with a calendar invite, a reminder the day before, and notices when they reschedule or cancel. Every email has a link where the client can reschedule or cancel. You get a copy of each booking at info@cypresspropertyservices.net, and replying to it writes straight to the client. Nothing here costs money: it uses Cloudflare's free plan and your Google account.

**Rules** (change them in `functions/_lib/settings.js`): Monday to Friday, 8 AM to 7 PM Pacific; 1-hour inspections, with start times every 30 minutes; 30 minutes kept free before and after each inspection for travel; at least 24 hours' notice; up to 60 days ahead.

**Blocking time off:** add an event to your Google Calendar and make sure it shows as **Busy**. All-day events are set to **Free** by default, so for a holiday open the event and change **Free** to **Busy**. You can also list holiday dates under `blockedDates` in the settings file.

**Changing a booking yourself:** each calendar event has the client's details and a "Reschedule or cancel" link in its description. Use that link, not Google Calendar, so the client gets an email. If you drag an event to a new time in Google Calendar, the reminder follows the new time, but the client isn't told.

Until the setup below is done (or if Google ever refuses the connection), the Schedule section shows a "Call or text to book" card instead of the calendar.

**Setup check:** open `/api/status` on your site (for example `https://cypress-website.pages.dev/api/status`). It lists which of the five secrets Cloudflare can see and whether Google accepts them, without showing their values. `"ready": true` means the calendar is working.

The setup takes about 20 minutes, in four parts.

### Part A: give the site access to your Google Calendar and Gmail

Use the Google account whose calendar you book inspections on, ideally the one that owns info@cypresspropertyservices.net, because the emails are sent from it.

1. Go to https://console.cloud.google.com and sign in with that account. Accept the terms if asked.
2. At the top, click the project picker, then **New project**. Name it `Cypress Booking` and click **Create**. Make sure it is selected in the project picker.
3. Search the top bar for **Google Calendar API**, open it and click **Enable**. Do the same for **Gmail API**.
4. Search for **Google Auth Platform** and open it, then click **Get started**:
   - App name `Cypress Booking`, and your email as the support email.
   - **Audience:** if your account is Google Workspace (a paid business account at @cypresspropertyservices.net), choose **Internal**. Otherwise choose **External**.
   - Contact email: yours. Agree and click **Create**.
5. **Only if you chose External:** open **Audience** in the left menu and click **Publish app**, then confirm, so the status reads **In production**. This matters: in "Testing" status Google cuts the connection after 7 days. You do not need to submit the app for verification.
6. Open **Clients** in the left menu, then **Create client**:
   - Application type **Web application**, name `Cypress booking`.
   - Under **Authorized redirect URIs** click **Add URI** and paste `https://developers.google.com/oauthplayground`
   - Click **Create**. Copy the **Client ID** and **Client secret** somewhere safe for the next steps.
7. Open https://developers.google.com/oauthplayground
   - Click the gear icon at the top right, tick **Use your own OAuth credentials**, and paste the Client ID and Client secret.
   - In the box on the left that says **Input your own scopes**, paste this (one line, with spaces):
     `https://www.googleapis.com/auth/calendar https://www.googleapis.com/auth/gmail.send`
   - Click **Authorize APIs** and sign in with the same Google account. If Google says the app isn't verified, click **Advanced**, then **Go to Cypress Booking**. That warning is about your own app, and only you ever see it. Allow both permissions.
   - Click **Exchange authorization code for tokens**. Copy the **Refresh token** (it is long and often starts with `1//`).

### Part B: add the settings to Cloudflare Pages

1. Make two long random passwords (any password generator, 32 characters or more, letters and numbers only). One is the **booking secret**, the other is the **reminder secret**. You don't need to remember them.
2. In the Cloudflare dashboard open **Workers & Pages**, then your site's Pages project, then **Settings → Variables and Secrets**. For **Production**, add each of these as type **Secret**:

| Name | Value |
| --- | --- |
| `GOOGLE_CLIENT_ID` | Client ID from Part A |
| `GOOGLE_CLIENT_SECRET` | Client secret from Part A |
| `GOOGLE_REFRESH_TOKEN` | Refresh token from Part A |
| `BOOKING_SECRET` | the booking secret |
| `CRON_SECRET` | the reminder secret |

   Optional settings (type **Text**):
   - `SITE_URL`: your site's address, for example `https://cypresspropertyservices.net`, used in email links. Without it, links use whatever address the client booked from.
   - `OWNER_EMAIL`: where your booking notices go, and the reply-to address. Default info@cypresspropertyservices.net.
   - `MAIL_FROM`: the "from" address on client emails, if you want something other than inspections@cypresspropertyservices.net (the default, set in `functions/_lib/settings.js`). See "Sending from inspections@" below.
   - `CALENDAR_ID`: the calendar bookings go on. Default is your main calendar. To use another of your calendars, copy its **Calendar ID** from Google Calendar **Settings → (the calendar) → Integrate calendar**.
   - `BUSY_CALENDAR_IDS`: other calendars, comma separated, whose events should also block booking times (for example a personal calendar shared with this account).
3. Open **Deployments**, and on the latest one choose **Retry deployment** (settings only apply to new deployments).
4. Open your site and go to **Schedule Inspection**. You should see your calendar with open times. Book a test inspection with your own email, then check that the event is on your Google Calendar and both emails arrived. Cancel it with the link in the email.

### Part C: turn on reminder emails

Pages can't run on a timer, so a tiny separate Worker (free) asks the site every hour to send reminders that are due.

1. In the Cloudflare dashboard open **Workers & Pages → Create → Create Worker** (start from "Hello World"). Name it `cypress-booking-reminders` and click **Deploy**.
2. Click **Edit code**, delete what's there, paste the whole of `reminder-worker/worker.js` from this repository, and click **Deploy**.
3. Go back to the Worker and open **Settings**:
   - Under **Variables and Secrets** add `SITE_URL` (type Text) with your site address, such as `https://cypresspropertyservices.net` (or the `.pages.dev` address until the domain moves), and `CRON_SECRET` (type Secret) with the same reminder secret as in Part B.
   - Under **Trigger Events** click **Add → Cron Triggers**, and enter `0 * * * *` (every hour). Save.
4. To test it, open the Worker's address with `?key=` and your reminder secret on the end, for example `https://cypress-booking-reminders.yourname.workers.dev/?key=...`. It should show `{"ok":true,"sent":0,...}`.

Clients get one reminder about 24 hours before. Someone who books (or reschedules) less than about 26 hours ahead doesn't get one, since their confirmation just arrived.

### Part D (optional): spam protection

The booking form has a hidden spam trap already. If spam bookings ever get through, turn on Cloudflare Turnstile (free): in the Cloudflare dashboard open **Turnstile → Add widget**, add your domain(s), and choose **Managed**. Put the **site key** in `js/config.js` as `turnstileSiteKey`, and add the **secret key** to the Pages project as a Secret named `TURNSTILE_SECRET_KEY`, then redeploy.

### Sending from inspections@cypresspropertyservices.net

Client emails go out through the Gmail account you connected in Part A. Gmail only puts inspections@cypresspropertyservices.net in the "From" line once that address is a verified **Send mail as** address on that account; until then it uses the account's own address. One-time setup:

1. The address must exist as a real mailbox (or an alias that delivers to one) with your domain's email provider, because Gmail sends it a verification code.
2. In Gmail on the connected account, open **Settings (gear) → See all settings → Accounts and Import → Send mail as → Add another email address**.
3. Name `Cypress Property Services`, address `inspections@cypresspropertyservices.net`. Leave **Treat as an alias** ticked. Click **Next**.
4. Enter your email provider's outgoing (SMTP) server details for that address: server, port (usually 587, TLS), username (usually the full address) and its password. For Google Workspace that's `smtp.gmail.com`, port 587, and an [app password](https://myaccount.google.com/apppasswords).
5. Open the verification email that arrives at inspections@ and click the link (or type the code).

Nothing needs redeploying: the next booking email comes from inspections@. Replies from clients go to inspections@ as well; your new-booking notices still go to info@.

### If something goes wrong

- **The Schedule section shows "Call or text to book"** instead of your calendar: open `/api/status`. A `MISSING` setting means it wasn't added under **Production** or the deployment wasn't retried after adding it. `invalid_grant` means the refresh token is wrong or expired (repeat Part A step 7, and check step 5). `invalid_client` means the Client ID or secret is wrong. `accessNotConfigured` or `SERVICE_DISABLED` means the Calendar API isn't enabled (Part A step 3).
- **"We couldn't load the calendar"**: Google refused the request. In the Pages project open **Deployments → (latest) → Functions → Real-time logs** and load the page again to see why. `invalid_grant` means the refresh token is wrong or expired: repeat step 7 of Part A (and check step 5), then update `GOOGLE_REFRESH_TOKEN`.
- **Bookings work but no emails arrive**: check that Gmail API is enabled (Part A step 3) and that you allowed the Gmail permission in step 7.

## 3. Complimentary Inspection requests

The Complimentary Inspection form (`complimentary-inspection.html`, first booking only, one per firm) needs no extra setup: it uses the same Google connection as the booking calendar. Complimentary inspections are not booked on the calendar. When someone sends the form:

- You get an email at info@cypresspropertyservices.net with everything they entered: company, company phone, properties managed, their name, role, email and direct phone, the property address and type, the requested date and time, and the access details (key pickup, lockbox). Replying to it writes straight to them.
- They get an email saying the request was received and isn't booked until you confirm.
- Nothing is added to your calendar. Contact them, agree on a time, and add it to your calendar yourself (or book it for them in the calendar as a Move-In, Move-Out, Tenant in Place or Commercial inspection, which sends them the usual confirmation and reminder).

The calendar's inspection types are set in `functions/_lib/settings.js` and don't include the Complimentary Inspection.

## 4. Add the sample report

Hosting the PDF here (instead of Google Drive) fixes the thumbnail-to-gallery links, because the visitor's browser PDF viewer follows them.

`sample-report.pdf` is already here: the 43.6 MB original compressed to about 13 MB (photos at 1024 px, all 111 internal links kept), with the six homepage thumbnails in `images/report/`.

To replace it with a new report later, keep in mind Cloudflare Pages has a **25 MB limit per file**. The helper script compresses it and remakes the thumbnails:

```bash
tools/prepare-sample-report.sh "/path/to/Official Inspection Report.pdf"
```

This writes `sample-report.pdf` (photos at 150 dpi, links kept) and the six thumbnails in `images/report/`. Commit both. No command line? Any "compress PDF" tool that keeps links works too (for example Adobe Acrobat's **Reduce File Size**); save it as `sample-report.pdf` in the top folder of this repository.

## Photos

Drop these files into `images/` and they appear automatically (placeholders show until then):

| File | Where it shows | Suggested size |
| --- | --- | --- |
| `logo.png` | header, next to the name | 200×200, transparent |
| `hero.jpg` | big photo at the top (darkened behind the text) | 2000×1200 |

Keep each photo under about 400 KB (https://squoosh.app does this in the browser).
