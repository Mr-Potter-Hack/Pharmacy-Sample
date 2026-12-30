# UP Pharmacy Disclosure Website — Project Context

## Goal & Target Audience
Build a reusable, mobile-first public disclosure web platform for **local small standalone medical stores** in Uttar Pradesh (nearby districts include Hasanpur, Amroha, Gajraula, Moradabad), built to match reported **UP FSDA** requirements.
- **Compliance framing:** Never claim "government/FSDA approved." Present sites as built to match reported UP FSDA requirements (dated 1 Oct 2026, reported in force from 1 Nov 2026; Circular cited as `FSDA/OC/2026-27/3208`, though one source cited Order No. 838). Remind owners to confirm district-specific expectations with their Drug Inspector.
- **Optional raw history:** Read `@docs/chat-history.md` only when full earlier conversation details or pricing/pitch notes are needed.

## Functional & Regulatory Requirements
Public page (`index.html`) requires **zero login** and must work smoothly on slow mobile networks (Hindi + English labels):
1. **Shop identity:** Registered shop name (exact match to drug licence), complete premises address, licence holder name, valid drug licence numbers (Form 20 / Form 21), timings, Call/WhatsApp & Google Maps links.
2. **Pharmacist card:** Appointed pharmacist's name, UP Pharmacy Council registration number, and consented headshot photo.
3. **Searchable medicine stock list:** Instant search by brand/salt name and stock status (weekly updates), with a visible **"Last Updated: DD MMM YYYY, HH:MM IST"** badge.
4. **Counter display:** Permanent custom domain URL + static high-contrast QR code (separate from UPI QR). Never print temporary `.pages.dev` preview URLs on laminated QR standees.
5. **Optional Hospital Mode toggle:** Adds `Manufacturer`, `Brand`, `Generic/Salt`, `PTR` (purchase price), and `PTC` (patient price).
6. **Optional Upsell (Dec 10, 2026 rule):** Private, password-protected **Supplier/Delivery KYC Register** inside Admin (delivery agent name, firm, drug licence no., mobile, address, ID proof reference). Never expose Aadhaar numbers publicly.

## Strict Constraints ("Do Not Build")
- **No medicine product photos:** Do NOT download images for every medicine. Use only the pharmacist headshot and optional 3–4 simple category icons (Tablet, Syrup, Injection, Drops).
- **No e-commerce or prescription ordering:** No "Buy Now", checkout cart, or WhatsApp medicine-ordering flow for prescription drugs.
- **No restricted ads/claims:** No discount banners/ads for Schedule H, H1, or X drugs, and no disease-cure claims.
- **No private data on public endpoints:** No patient names, prescriptions, invoices, or raw supplier Aadhaar scans.

## Workflow & Multi-Shop Architecture
- **Stock management (Admin-only):** Public site is read-only. Updates happen strictly in `admin.html` via: (1) manual single-medicine entry, (2) pasting AI-cleaned bulk CSV/JSON, or (3) uploading a shop CSV/Excel export (e.g., Marg ERP `Stocks → Current Stock`, Vyapar, Busy, Tally). Strip customer/invoice columns before saving, and update the IST timestamp on publish.
- **Domain management:** The developer manages custom domains separately (do not build domain-buying logic).

### Hosting & Rollout Phases
- **Phase 1 — Sample Demo & First 1–5 Shops (Current Task):**
  - Pure static files hosted free on **Cloudflare Pages** (`index.html`, `admin.html`, `/data/demo.json` or per-shop `stock.json`).
  - Include realistic sample stock data so the site can be pitched directly to local shopkeepers on mobile.
- **Phase 2 — Multi-Tenant Scaling (5–100 Shops):**
  - One shared codebase on **Cloudflare Pages** (supports up to 100 custom domains attached to one project).
  - One shared **Cloudflare D1** SQLite database separating all stores by `shop_id`:
    - `shops` table: `shop_id`, `domain`, `shop_name`, `licence_no`, `pharmacist_name`, `last_updated`, plus contact/address fields.
    - `medicines` table: `id`, `shop_id`, `medicine_name`, `salt`, `status` (plus optional `manufacturer`, `ptr`, `ptc`).
  - Look up `shop_id` from `window.location.hostname` so each shop's domain displays only its own rows.
  - **Cloudflare Pages Functions** inside `/functions/api/`:
    - `stock.js` (public GET: returns 1 shop's info + medicines from D1).
    - `publish.js` (protected POST: verifies secret token from Cloudflare env vars, runs batched D1 update via `db.batch()`, updates `last_updated` in IST).
  - Add `_routes.json` to route only `/api/*` to Functions so static HTML/CSS/photos stay unlimited.
  - Store small compressed pharmacist JPGs (under 100 KB) in `/photos/`.

## Coding Conventions
- Keep Phase 1 cleanly structured so swapping `fetch('/data/demo.json')` to `fetch('/api/stock')` upgrades smoothly to Phase 2 without rewriting the UI.
- Never hardcode admin secrets/tokens in client-side HTML or committed files.
- Keep `AGENTS.md` concise; ask before changing database table structure or deployment target.

## Phase 1 Refinements Applied
- Removed `category` filter/icons/fields, timings/open-close hours, `compliance_circular` admin field, single-medicine add/edit/delete CRUD, and Hospital Mode toggle from the sample site.
- Added diff-based bulk upload preview (`+Added / ~Updated / −Removed / Unchanged`), 5,000-row per-file cap, 2/day soft cap + 15-min cooldown (with advisory badge), Excel (`.xls`) / UTF-8 BOM CSV / JSON stock exports, and auto-resizing pharmacist photo upload (`400×400 px` JPG under 95 KB, internal path hidden).

## Phase 2 Security & Hardening Checklist (Must Solve Before Launch)
1. **Server-side enforcement (never client-only):** Enforce auth, 2/day soft cap + 15-min cooldown (with developer bypass flag), and 5,000-row / 2 MB body limits inside `POST /api/publish`.
2. **Per-shop auth tokens (no single shared master secret):** Issue hashed per-shop API tokens (or Cloudflare Access / OTP session) bound to one `shop_id`. Never trust `shop_id` from the request body.
3. **Strict tenant isolation:** Normalize `url.hostname.toLowerCase()`, match an indexed `UNIQUE` `domain` column in D1 `shops`, return `404` for unknown hosts, and disallow public `?shop_id=` overrides.
4. **Field allowlist (not just regex denylist):** Accept only approved public medicine keys (`medicine_name`, `salt`, `pack`, `schedule`, `status`, `manufacturer`, `ptr`, `ptc`) on both client and server so misspelled private columns (`mob_no`, `adhr`, `pt_name`, `inv#`, `rx_no`) are always dropped.
5. **Private Supplier KYC isolation:** Move Supplier KYC out of browser `localStorage` into a separate private D1 table or encrypted storage behind strong server-side auth; never include it in `GET /api/stock` or public exports. Keep ID refs masked only.
6. **Diff-based D1 writes & recovery:** Run batched diff writes (`INSERT`/`UPDATE`/`DELETE` changed rows only) via `db.batch()`, require confirmation before full `replace`, save 1–2 pre-replace snapshots / audit logs, and enable Cloudflare D1 Time Travel backups.
7. **Public payload hygiene & formula safety:** Consider omitting `ptr` (wholesale purchase price) and optionally `ptc` from public `GET /api/stock` when Hospital Mode is off. Keep formula-injection neutralization on CSV exports (`=`, `+`, `-`, `@`, `\t`, `\r`).
8. **Edge protection & headers:** Add Cloudflare Pages `_headers` (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, strict `CSP`), protect `admin.html` & `/api/publish` with Cloudflare Access, and always encode only the shop's permanent custom domain on laminated QR standees.

## Two-Role Multi-Tenant Access & Super Admin (Scaffolded for Phase 2)
- **`shops` control columns** (`migrations/0001_init.sql`): `can_self_edit` (`0`=Managed, `1`=Self-Serve), `is_active` (`1`=Active, `0`=Paused/Unpaid), `access_key_hash` (SHA-256 hex digest of 24-char random CSPRNG key; `NULL` for managed-only), `max_bulk_per_day` (default `2`), `mode` (`retail` / `hospital`).
- **Built files ready for Phase 2:** `migrations/0001_init.sql`, `_routes.json`, `_headers`, `functions/api/_utils.js`, `functions/api/stock.js`, `functions/api/publish.js`, `functions/api/admin/shops.js`, `super-admin.html`, `js/super-admin.js`.
- **Super Admin access (no extra domain needed):** Open `https://<project>.pages.dev/super-admin.html` behind free **Cloudflare Access** (email OTP) + encrypted `SUPER_ADMIN_KEY` Cloudflare Secret (generated via `python -c "import secrets; print(secrets.token_urlsafe(32))"`). Never hardcode `SUPER_ADMIN_KEY` or put Super Admin on shopkeepers' custom domain QR standees.
- **Pharmacist photo upload:** Both `admin.html` and `super-admin.html` auto-resize any JPG/PNG/WebP to `400×400 px` JPEG under `95 KB` via `<canvas>` (supports direct D1 data URL save with no R2 card needed, or **Download JPG** for `/photos/`).

## Status & Next Session Resume Point (Parked Until First Clients)
- **Current stage:** Phase 1 static sample hosted on GitHub Pages (`https://mr-potter-hack.github.io/Pharmacy-Sample/`) for pitching local stores. **Hold Phase 2 D1 deployment until first real paying clients sign up.**
- **When resuming tomorrow / on first client:**
  1. Confirm GitHub Pages is live on `main / (root)` (`.nojekyll` included; all paths use `./`).
  2. Collect 1st real shop's verified Form 20/21 licences, consented pharmacist photo, and a sanitized Marg/Vyapar/Busy/Tally CSV sample (`Stocks → Current Stock`).
  3. On Phase 2 launch: run `node`/Wrangler syntax check on `functions/api/*.js`, create D1 DB + apply `migrations/0001_init.sql`, enable **D1 Time Travel**, set `SUPER_ADMIN_KEY` secret, enable **Cloudflare Access** on `/super-admin.html` & `/api/admin/*`, swap `DATA_URL` in `js/app.js` to `/api/stock`, and attach custom domains (never print `.pages.dev` or `.github.io` on laminated standees).