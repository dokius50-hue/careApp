# CaritasApp – Handover / Pick-up Guide

Use this when resuming work on the project.

---

## Quick start

```bash
cd /Users/xcodeclub/Documents/careApp
cp .env.example .env   # if needed, then fill in keys
npm install
npm run dev
```

Open **http://localhost:5173**. Sign in with a Neon Auth user; create or switch org as needed.

---

## Environment

Create `.env` in the project root (do not commit it):

```env
VITE_NEON_AUTH_BASE_URL=
VITE_NEON_DATA_API_URL=
VITE_APP_URL=https://shopeto.org
```

Filled by `neon init` / `neon env pull` (copy Auth and Data API URLs into the `VITE_` keys). Run `neon/schema.sql` against the linked branch. Org data was copied from Supabase; passwords were not — existing users must use Forgot password, not Sign up again.

---

## What’s implemented (current state)

- **Home:** Dashboard with today, balance, net cash, volunteer hours; clickable cards to Bank / Income & expenses / Volunteers; **Generate report** opens export overlay.
- **Income & expenses:** Add/edit/delete income and expense entries; display as “D Mon”; export overlay with date range + section checkboxes + aggregation (All entries / By month / By item).
- **Bank:** Add/edit/delete transactions; display dates as “D Mon”; month headers as “Short month Year”; export overlay.
- **Volunteers:** Add/edit/delete hours; display dates as “D Mon”; “By volunteer” in export; export overlay.
- **Export overlay (report):**
  - Date range (From / To).
  - Sections: Income summary, Expense summary, Income entries, Expense entries, Bank summary, Bank transactions, Volunteer hours summary, Hours by volunteer – each with tickbox; entries-type sections have dropdown: **All entries**, **By month**, **By item** (Hours by volunteer shows “By volunteer” for item).
  - **Generate PDF** uses `react-to-print`.
  - **Send by email:** field + button; calls Supabase Edge Function `send-report-email` (sends via Resend). Frontend sends `Authorization: Bearer <anon key>` so the Supabase gateway accepts the request (no 401). If Resend is misconfigured you get 502 and the UI shows the error.
- **i18n:** `src/i18n/en.json` (and minimal `it.json`). New UI strings added there.
- **Delete:** Edit flows for bank tx, income/expense, volunteer hours have a **Delete** button (label from `common.delete`).

---

## Email (Netlify + Resend)

Report and invite emails go through `netlify/functions/send-report-email.mjs` and `send-invite-email.mjs`. Set `RESEND_API_KEY` or `RESEND_API_KEY_SHOPETO` (and optionally `REPORT_FROM_EMAIL`, `SITE_URL`) in Netlify env. Local email: `npx netlify dev`.

Default from-address is `reports@shopeto.org`. Resend returns 403 until the domain is verified; use `REPORT_FROM_EMAIL=onboarding@resend.dev` for tests.

```bash
curl -s -X POST "http://localhost:8888/.netlify/functions/send-report-email" \
  -H "Content-Type: application/json" \
  -d '{"to":"you@example.com","payload":{"orgName":"Test","dateFrom":"2025-01-01","dateTo":"2025-01-31","generatedAt":"2025-01-31 12:00","reportData":{}}}'
```

---

## Debug / console noise

- `debugLog` POSTs to `http://127.0.0.1:7393/...` and logs `ERR_CONNECTION_REFUSED` if nothing is listening. Safe to ignore or disable that call in dev.

---

## Repo and docs

- **Main app/docs:** `README.md` (shown on GitHub; principles, schema, pages, export overlay, i18n, PWA).
- **Handover:** this file (`HANDOVER.md`).

To commit and push:

```bash
git add -A
git status   # ensure .env is not staged
git commit -m "Handover: export email (Resend), report sections, date display, delete on edit"
git push
```
