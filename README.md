# NaijaOpportunity
Premium minimal redesign (29 Dec 2026): deep navy #102A43, emerald #087F5B, white,
background #F5F7FA, text #172B4D, secondary #667085, border #E4E7EC, gold #E8B44A
sparingly. System sans (Inter/Manrope if present, no webfont download). Sticky nav
(Home, Find Opportunities, Jobs, Scholarships, Grants, Training, Business,
International, search/notifications, Sign In + Create Account), mobile hamburger +
sticky bottom nav (Home/Explore/Saved/Alerts/Profile), hero "Your Next Opportunity
Starts Here." with category + location search and popular tags, 18 main category
cards mapping to the existing sections, featured cards (organisation initials, no
invented logos) with View Details modal and Save, Latest and Closing Soon lists,
and dedicated Scholarships/Jobs/Grants/Training/Business/International sections
filtering the real listings with honest empty states. Dark navy 5-column footer,
(c) 2027, "Discover. Apply. Grow.", founder Abubakar Muhammad Basheer —
POYMTECHSolution, Ilorin.

All 27 sections (565 subcategories) of opportunities for Nigerians: employment, scholarships,
business grants, internships, skills/vocational, apprenticeships, fellowships, NYSC, business,
agriculture, technology, international, government empowerment, competitions, creative industry,
sports, volunteering, professional development, housing, financial inclusion, education/exams,
special groups, procurement/contracts, research funding, events, personal talent/income, diaspora.
Plus 10 tools: personalised matching, Opportunity Assistant, application assistant (CV, cover
letter, personal statement, scholarship essay, business proposal, grant guidance, interview prep,
document checklist), deadline tracker, verification/scam checker + fraud report, alerts
(phone Web Push alerts + weekly digest; email/SMS/WhatsApp sending not connected — stated honestly on page),
application progress dashboard (incl. Ready to Apply), submission portal preparer, free learning/resource centre,
opportunity calendar.
Verified listings only (34, last checked 1 Jan 2027). WCAHealth Recruitment 2027 added 1 Jan 2027 with caution: org/HCFAP verified official, roles on MyJobMag/boards closing 13 Jan 2027, not yet on official careers page when checked, confirm form via info@wcafricahealth.org, never pay. Otemu Educational Foundation Scholarship added 1 Jan 2027 (opens 5 Jan 2027, nine Niger Delta states, official site verified). State & Federal Government Empowerment section added 1 Jan 2027 at Basheer request: all 36 states + FCT coverage chips; verified open Enugu ImpactHER (closes 18 Jan 2027), AGRI-BDSP Kaduna/Niger/Nasarawa (closes 6 Jan 2027), N-HYPPADEC Kwara ₦50,000 distribution (no online portal/closing date published), federal TVET, ITF SUPA and NELFUND added; N-Power honestly watchlisted as no new batch confirmed by NSIPA, Anambra 1Youth2Skills Phase 3 closed 20 Nov 2026, Akwa Ibom ARISE cautioned, GEEP/NYIF no confirmed online form. States without a verified open programme say so honestly. Subcategories without a verified listing say
so honestly; never invent opportunities, statistics, testimonials or logos. Official links only. Never pay to apply.

## Honest limits (stated on the page)
Sign In / Create Account create a **local profile on the device only** — there is
no server account, database or password yet, and nothing is uploaded. Saved
listings, application statuses, alert choices and submissions stay in the
browser's localStorage on that device. The admin area is a **local preview/review
queue** for submissions saved on that device only; it is not secure multi-user
admin and approving there publishes nothing. Phone push alerts are live (see below); email/SMS/WhatsApp
sending is not connected yet. Dashboard statuses include Ready to Apply. The
Opportunity Assistant marks verified listings separately from guidance.

Proposed live URL:
https://naija-opportunity.islamicdailydrive.workers.dev/

## Deploy guard
Folder `naija-opportunity` + title `NaijaOpportunity — ...` + Cloudflare Worker `naija-opportunity`
+ URL above must all match. Deploy `worker.js` code only to that Worker, one site at a time,
then verify live title, logo, favicon, og-image, 27 sections and one Apply link.
Warn Basheer before any Google prompt/code. After deploy, sync to GitHub
`poymtechsolution/naija-opportunity`.

## Updating listings
Edit the DATA array in index.html (title, category, sec:[section numbers], org, description,
who, deadline, deadline label, location, get, need, official URL, keywords).
Only list opportunities verified on the organisation's own page or a trusted report naming
the official portal. Date every check. Then run: python3 build-worker.py

## Master Prompt completion (29 Dec 2026, v2)
Implemented from Naija_Opportunity_Master_Website_Improvement_Prompt.docx, preserving
all working features: honest trust statuses (Official Source Linked / Source Checked /
Awaiting Review / Expired) with definitions, eligibility checklist + Share in listing
details, extra filters (who / mode / deadline) with result count + reset, FAQ,
Privacy/Terms/Disclaimer, export-my-data (JSON) and delete-all-my-data controls,
canonical/OG/Twitter/JSON-LD SEO, PWA manifest + service worker (public content only,
network-first), robots.txt + sitemap.xml routes, security headers
(nosniff, frame, referrer, permissions), friendly 404.
Tested: page JS + worker.js `node --check` OK; no duplicate IDs; 34 listings;
worker fetch harness: /, robots, sitemap, manifest, sw.js, logo = 200, unknown = 404,
title + trust section + nosniff verified in served HTML. Not tested: real phone /
WhatsApp in-app browser (ask Basheer for one phone check after deploy).

### Not yet connected — exact setup required (do not pretend otherwise)
- Server database + secure accounts (registration/login/password reset, cross-device
  saved/tracker, admin roles/audit): needs Cloudflare D1 (or Supabase) + auth provider;
  secrets as Worker environment variables, never in code.
- Email alerts: needs a real email provider (e.g. Resend/SendGrid) API key + verified domain.
- WhatsApp alerts: needs approved WhatsApp Business API provider + user consent.
- Live AI assistant API: current assistant is rule-based over verified listings;
  a model API key (server-side only) is required for conversational AI.
- Organisation submissions currently prepare a local review queue only; server
  moderation needs the database above.
Deploy: worker.js only to Worker `naija-opportunity`, verify live title/trust/27
sections/manifest, warn Basheer before any Google prompt/code, then GitHub sync.

## Phone push notifications (29 Dec 2026)
Real Web Push (not just on-page reminders): Alerts panel → "Turn on phone
notifications" → browser permission prompt (Allow) → PushManager subscription
stored in Cloudflare KV namespace `naija-opportunity-push`
(id `<PUSH_KV_NAMESPACE_ID_REDACTED>`, binding `PUSH_KV`). A test
notification is sent immediately; "Send test notification" and "Turn off"
buttons appear once subscribed. Cron `0 7 * * *` UTC = 08:00 Africa/Lagos
daily sends: new verified listings (compared with the seen-listings state in
KV, so existing listings do not spam new subscribers) and closing alerts at
7/3/1/0 days before a published deadline, honouring each subscriber's
new/closing/category choices, with per-subscriber dedupe and removal of
expired (404/410) subscriptions. Payloads are RFC 8291 aes128gcm encrypted;
VAPID public key is in index.html/build-worker.py, private key is only the
Cloudflare Worker secret `VAPID_PRIVATE_JWK` (generated inside Cloudflare,
never written to files/chat). Source: `push-server.js` + `service-worker.js`,
concatenated/embedded by build-worker.py; listing fields for alerts are
extracted from the DATA array at build time.
Honest limits: permission must be granted by the user on each device;
Android Chrome / installed PWA works best; iPhone requires Add to Home
Screen first (iOS 16.4+) then enabling inside the installed app; WhatsApp's
in-app browser may not support push — open in Chrome. No name/email/phone is
needed or stored for push; only the push subscription + alert choices.
Redeploy guard: every future deploy of Worker `naija-opportunity` MUST keep
bindings `PUSH_KV` (kv_namespace above) and `VAPID_PRIVATE_JWK`
(secret_text, use inherit binding) and cron `0 7 * * *`, or notifications
break. Verify after deploy: /api/push/health, /sw.js contains push handler,
manifest, live title, and one real phone enable + test notification.
