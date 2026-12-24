# RMA Plastik Corporate Website

Premium B2B corporate website architecture for RMA Plastik.

## Stack
- React + Vite
- React Router
- Node.js + Express
- MongoDB-ready API architecture

## Phase 1
- Brand and information architecture
- Design system foundation
- Homepage wireframe and component architecture
- API skeleton

## Planned modules
Products, Industries, Technologies, Engineering, Company, Resources, RFQ, Admin.

## Local development

```bash
# API (needs MongoDB)
cd server
cp .env.example .env        # fill in MONGODB_URI, JWT_SECRET
npm install
npm run create-admin        # uses ADMIN_EMAIL / ADMIN_PASSWORD from .env
npm run dev                 # http://localhost:5000

# Website
cd client
npm install
npm run dev                 # http://localhost:5173 (proxies /api to :5000)
```

In production, set `VITE_API_URL` for the client build and `CLIENT_URL` (comma-separated allowed origins) for the API.

## Production (Hosting.com.tr Node.js hosting)

The site is built on GitHub Actions and copied to `public_html`; the API runs as a cPanel
Node.js (Passenger) app with `server/passenger.cjs` as startup file and MongoDB Atlas as database.
Setup, environment variables, GitHub secrets, publishing, backups and rollback:
**[docs/hosting-com-tr-deployment.md](docs/hosting-com-tr-deployment.md)**.

```bash
cd server
npm test                        # API tests (no database needed)
npm run check-env -- --db --smtp  # on the hosting: settings, Atlas and SMTP check
npm run backup-db               # database backup as gzip'ed Extended JSON
```

## SEO, analytics and production build

`npm run build` (client) builds the app, prerenders every public page in TR/EN/AR to
static HTML (`dist/<lang>/<path>/index.html`) and writes `sitemap.xml` and `robots.txt`.
The browser hydrates that HTML instead of drawing the page again. Public pages are
code-split (`src/routes/publicPages.js`) and English/Arabic texts load only when needed
(Turkish is always included), so a visitor downloads little more than the page they open;
the other pages are fetched in the background once the first one is ready.
Page `<head>` tags come from `src/seo/Seo.jsx`; measurement goes through Google Tag Manager
(`VITE_GTM_ID`) with Consent Mode v2 and a cookie banner. See
[docs/analytics-seo-setup.md](docs/analytics-seo-setup.md) for GTM, GA4, Google Ads,
Meta Pixel, Hotjar, Search Console and nginx setup.

## Content management (admin panel)

Products, page texts and contact settings are edited at `/admin` and stored in MongoDB.
"Yayınla" (Publish) rebuilds the static site from `/api/content`. First run on the server:
`cd server && npm run seed-content`. Details: [docs/content-management.md](docs/content-management.md).

Turkish texts saved in the panel are translated into English and Arabic in the background
with Claude (`ANTHROPIC_API_KEY`); empty or untouched EN/AR fields only, never manual ones.
See [docs/content-management.md](docs/content-management.md#otomatik-i̇ngilizce-ve-arapça-çeviri).

## Quote request emails

Every quote form submission is saved to MongoDB and emailed to `QUOTE_NOTIFY_TO`
(default `info@rmaplastik.com` when it is not set)
(`server/services/quoteEmail.js`). "Reply" in the inbox goes straight to the customer.
Set these in `server/.env`:

| Variable | Example |
| --- | --- |
| `SMTP_HOST` / `SMTP_PORT` | `proxy.uzmanposta.com` / `587` (STARTTLS, enforced); or `465` with `SMTP_SECURE=true` |
| `SMTP_USER` | `web@rmaplastik.com` (the mailbox that sends the mail) |
| `SMTP_PASS` | that mailbox's password (only in `server/.env` on the server, never in git) |
| `MAIL_FROM` | optional; default `"RMA Plastik" <SMTP_USER>`. If set, use the same address and single quotes: `'"RMA Plastik" <web@rmaplastik.com>'` |
| `QUOTE_NOTIFY_TO` | `info@rmaplastik.com` (comma-separated for several) |
| `LOST_QUOTE_NOTIFY_TO` | sent the moment a request is marked "Kaybedildi" (Lost); default `mustafayildiz@rmaplastik.com,emreayranci007@gmail.com,info@rmaplastik.com` so these managers can re-contact the customer |

Without SMTP settings the request is still saved and a warning is logged; a mail
error never fails the customer's submission. The same SMTP account sends the customer
confirmation, catalogue links, offers, password reset and user invitation e-mails
(those links also need `CLIENT_URL`). Check the settings on the server with
`cd server && npm run mail-test` (add an address to also send a test e-mail).

## Meeting requests (face to face / Microsoft Teams)

The "Toplantı Talep Edin" bubble opens a 3-step meeting request (type, Türkiye-time slot,
subject and contact details; online guests). Requests land in `/admin/meetings` and are
mailed to `MEETING_NOTIFY_TO` (default `info@rmaplastik.com`). Confirming in the panel sets
the time, the RMA staff and the place or Teams link, and mails the customer, the guests and
the staff with a calendar invitation. Teams links are created automatically when the
Microsoft Graph settings are present, otherwise pasted in. A reminder goes out 24 hours
before each confirmed meeting (`npm run meeting-reminders` from cron as well). Setup:
**[docs/meetings.md](docs/meetings.md)**.

## Languages (TR / EN / AR)

- Public pages live under a language prefix: `/tr/...`, `/en/...`, `/ar/...`.
  `/` and old unprefixed links redirect to the visitor's saved language, otherwise Turkish (default).
- Texts are in `client/src/i18n/locales/{tr,en,ar}.js`. All three files must keep the same keys;
  product texts are under `catalog.<product-slug>`.
- Arabic switches the page to right-to-left. Use logical CSS properties
  (`inset-inline-start`, `padding-inline-end`, `text-align: start`, ...) instead of `left`/`right`
  so new styles mirror automatically.
- The admin panel stays in English. Each quote request stores the site language it was sent from.
