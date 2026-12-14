# Cypress Property Services website

The new website for cypresspropertyservices.net. It is plain HTML and CSS with no build step, so Cloudflare Pages can host it for free with its default settings.

```
index.html              the homepage (all sections)
404.html                "page not found" page
css/styles.css          all styling
js/config.js            the 2 settings to fill in (booking link, form endpoint)
js/main.js              menu, booking embed, free trial form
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

## 2. Turn on online booking

Hours are 7 days a week, 8 AM to 6 PM, with holidays blocked. Either service works and both are free:

- **Calendly (free plan):** create one event type (for example "Property inspection", 60 min). Under **Availability** set every day 8:00 AM–6:00 PM, and use **Date-specific hours → Unavailable** to block holidays. Copy the event link.
- **Google Calendar appointment schedule:** in Google Calendar, **Create → Appointment schedule**, set every day 8 AM–6 PM, and block holidays by adding all-day "busy" events (or date-specific hours). Open the booking page and copy its link.

Paste the link into `js/config.js`:

```js
bookingUrl: "https://calendly.com/your-name/property-inspection",
```

Until it is set, the Schedule section shows a "Call or text" card instead.

## 3. Turn on the free trial form

1. Create a free account at https://formspree.io and a new form. Set it to email inspections@cypresspropertyservices.net (or whichever inbox you want).
2. Copy the form endpoint, which looks like `https://formspree.io/f/abcdwxyz`.
3. Paste it into `js/config.js`:

```js
freeTrialFormEndpoint: "https://formspree.io/f/abcdwxyz",
```

The free plan allows 50 submissions a month. The form sends: company name, address, phone, website, portfolio size; the booking person's name, role, email and phone; the property address, rental or commercial, requested date and time, notes, and the one-per-company acknowledgement. Until the endpoint is set, the form asks visitors to call or text.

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
| `service-move-in.jpg` | Move-In/Move-Out card | 1200×750 |
| `service-annual-safety.jpg` | Annual Safety card | 1200×750 |
| `service-commercial.jpg` | Commercial card | 1200×750 |
| `owners.jpg` | Jack and Cole | 1200×900 |

Keep each photo under about 400 KB (https://squoosh.app does this in the browser).
