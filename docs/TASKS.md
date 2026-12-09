# TCOS merch: task briefs

One brief per task. Hand a developer (or their AI tool) the brief together with the docs it names: [FRONTEND.md](FRONTEND.md), [BACKEND.md](BACKEND.md) and the [POC](poc/merch-poc.drawio).

- **Team:** **DO** (DevOps, project lead) does setup and configuration. **BE** does models, endpoints and business rules. **FE1** (client), **FE2** (dashboard), **FE3** (POS, payment helpers, emails) do components and pages.
- **Sprints:** two, one week each.
- **Paths:** relative to the repo root.
- **Sizes:** rough guesses. S is about a day, M two to three days, L about a week.
- **Shared parts:** marked **shared**. Other tasks build on them, so their owner reviews any change to them.

## Order

1. **Foundation (F1–F8) comes first**, in the first days of sprint 1. F1 and F3 unblock the most. F5's fixtures let every page run without the server.
2. **Sprint 1 (1.1–1.9)** and the sprint 1 server tasks run in parallel after the foundation. Goal: one online purchase works end to end, with a plain details form and no emails.
3. **Sprint 2 (2.1–2.10)** adds Google sign-in, the address lookup, emails, the orders back office and the POS.
4. **Server (S1–S11)** runs alongside. X3 switches each page from fixtures to the real API when its endpoint is ready.
5. **Infrastructure (I1–I9)** is DO's, alongside the foundation.

## Decisions

| # | Decision |
|---|---|
| D1 | Products: separate `products` collection with `shop_id`, variants embedded. **BE confirms; DO to approve.** |
| D10 | **Proposed by BE, needs the CEO (question 21):** online orders start as `payment_status: PENDING_CHECK` and an admin verifies each slip against the bank account before shipping (BACKEND.md "Business rules" 6). |
| D2 | A **new Atlas project** with a **free (M0) cluster**, separate from the enrollment site's project. Every Atlas cluster is a replica set, so transactions work. The merch server never connects to the enrollment cluster. |
| D3 | The Google Cloud project is owned by the TCOS Google account; DO sets it up. |
| D4 | **No enrollment data.** The merch `users` collection starts empty and keeps the draft schema. A buyer's first Google sign-in creates their user; later sign-ins autofill from it. |
| D5 | Client: if the slip's QR can't be read, block the order. |
| D6 | POS authenticates with `ADMIN_ACCESS_TOKEN`, set as an env var on the POS's VM. |
| D7 | New dependencies approved: QR rendering, QR decoding, `google-auth-library`, `resend`, `mongoose`, `express`. |
| D8 | `apps/client` and `apps/server` on Cloudflare Workers. `apps/dashboard` and `apps/pos` on a private VM, reachable only over Tailscale. |
| D9 | `apps/dashboard` and `apps/pos` run under `pm2`. **Still open: CI platform** (affects I3). |
| D11 | **CEO (questions 22, 23):** refunds and wrong amounts are settled outside the system: the shop contacts the buyer over LINE. A paid order that runs out of stock is kept as `payment_status: REFUND_DUE` so the admin can find the buyer (BACKEND.md "Business rules" 10). |
| D12 | **CEO (question 24):** the buyer pays before the order is placed, in one checkout session, so there are no unpaid orders to cancel. The checkout re-checks stock every 15 s and removes what sold out. |
| D13 | **Promotion sets (CEO question 14):** "buy these items, in these amounts, for this price". Admins create, edit, switch off and delete sets in the dashboard; items can come from several shops, and buyers mix each item's allowed variants. Shown first in the shop. Sets ignore `buy_limit`. Online and POS (the POS screen shows them with 2.6). Deleting a product or variant warns, then cascades (BACKEND.md "Data model", "Business rules" 11). |
| D14 | **PromptPay QR from promptpay.io:** `PaymentQR` shows `https://promptpay.io/<PROMPTPAY_ID>/<total>.png` instead of building the QR in the browser, with the account name (`PROMPTPAY_NAME`) and number under it. The buyer's browser loads it from that third-party service. |
| D15 | **Dashboard token from `.env`:** the dashboard has no sign-in screen. `ADMIN_ACCESS_TOKEN` is in its server-side env, and `apps/dashboard/src/app/api/[...path]/route.ts` adds it to `/admin/*` calls (the same way the POS works, F7). Tailscale is the only gate. |
| D16 | **Postcodes from a live source:** the server reads `kongvut/thai-province-data`'s `api/latest` files (maintained; follows DOPA names and Thailand Post postcodes) instead of a bundled snapshot, so upstream fixes reach buyers within a day. Thailand Post has no public postcode API. Each postcode's answer is cached with the Cache API for a day, because parsing the ~3 MB source costs ~15 ms CPU (over the free plan's 10 ms, `TODO(Workers plan)`); the source files are edge-cached for a day too. If the source is down, the lookup answers `503 UNAVAILABLE` and step ① can't continue until it's back. |
| D17 | **Images in R2:** product, variant and set images are stored in the R2 bucket `merch-images`, served from its own domain (`IMAGES_PUBLIC_URL`). The dashboard uploads photos from the device after shrinking them to 1600 px WebP; pasted links are copied into R2 by the server on save. Replaced or archived images are deleted unless another live record uses them. Setup: `npx wrangler r2 bucket create merch-images`, connect a custom domain to the bucket, set `IMAGES_PUBLIC_URL` (Text). |
| D18 | **Dark TCOS look:** the shop and dashboard follow enroll.thecomingofstages.com and the portfolio site: warm near-black surfaces, one gold accent, Prompt for headings and Sarabun for text, the TCOS logo with "Merch". Tokens in `packages/ui/src/styles.css`, written down in FRONTEND.md "Design direction". |
| D19 | **Import from a sheet:** the dashboard imports shops, products and variants from an .xlsx (Google Sheets: File → Download → Microsoft Excel). One row per variant: `shop`, `product`, `variant`, `price` required; `online_stock`, `buy_limit`, `visible_to_online`, `description`, `product_images`, `variant_image` optional; empty shop/product/description/images cells repeat the row above (merged cells). Read in the browser by `readXlsxRows` (no dependency), turned into `POST /admin/import` by `parseCatalogSheet`. |
| D20 | **Privacy (PDPA):** the shop has a privacy notice at `/privacy` (Thai, then English), linked from every page's footer and next to the Google sign-in, since signing in collects the email (s.23: notice at or before collection). Controller: The Coming of Stages (เด็กไทยติดเวที), official_account@thecomingofstages.com. Orders rest on the sale (s.24(3)), so step ③ asks the buyer to tick that they read and accept the policy, not to "consent"; "สั่งซื้อ" stays disabled until then, and the order stores `privacy_accepted: { version, at }` (`PRIVACY_VERSION` in `@merch/shared`). Usage statistics are asked for separately, by a non-blocking banner on every shop page (`ConsentBanner`): yes and no look the same, nothing is tracked and no visitor id exists before a yes, the footer button "การเก็บสถิติการใช้งาน" asks again, and the server keeps the record (`analytics_consents`: visitor id, version, accepted / withdrawn time). A yes counts only once that record is saved. Retention: orders 1 year after the sale, accounts 1 year after the last order, statistics until the team deletes them or the visitor asks. TODO(retention job): nothing deletes them yet. Not legal advice: have someone who knows the PDPA read `/privacy` before launch. |
| D21 | **Usage statistics:** a funnel per product (seen → opened → added to cart → checkout → ordered), counted as hits, sessions and visitors (the STAT A/B-testing lecture's denominators). Only after a recorded yes to the D20 question, checked on the device and again on the server (`409 NO_CONSENT`). A random visitor id, a session id that changes after 30 idle minutes, a step and a product; a purchase only labels the session (isPurchased), never tied to the order or the buyer. Kept until an admin deletes them on the dashboard's Analytics page (before a day, or all). Promotion sets are not counted separately. Days are Thailand days. |
| D23 | **Ordering without Google sign-in:** Google blocks its sign-in inside Instagram's and LINE's browsers, where most buyers arrive. Step ① offers Google sign-in or, next to it, the button "กรอกข้อมูลด้วยตัวเอง" (details typed by hand, email included, with "กรุณาตรวจสอบความถูกต้อง" under the email). Inside Instagram, Facebook, LINE and TikTok only the typed form shows. `POST /orders` takes a session or none; without one the order keeps the typed email, links no user and changes no user (an unchecked email must never fill someone's autofill). A typo shows up as a bounce: Resend's webhook sets `email_invalid` on the order, the dashboard shows "Invalid Email", and the team reaches the buyer by phone or LINE. The shop's `/api` proxy allows 5 orders a minute per network (`429 RATE_LIMITED`, "มีออเดอร์มากเกินไปในเครือข่ายนี้ กรุณาลองอีกครั้ง"), since fake slips can hold stock until the team rejects them. TODO(privacy copy): `/privacy` still says the email comes from Google. |
| D24 | **Cash at the POS:** decided by the project lead, before the CEO has answered question 25 (cash or PromptPay only), so that question stays open. The pay screen has a third way to finish: "Cash" saves the sale with `verify_method: CASH`, `VERIFIED`, and no `slip_qr_data`, like "Manual verify". Only the sale is recorded, not the amount handed over or the change. The POS stays anonymous (`users` null). |
| D25 | **A POS sale is saved once, however often it is sent:** the POS makes a random `sale_id` for a cart and sends the same one on every retry (Confirm pressed again after a lost reply, Back and pay again, a reload). The server keeps it on the purchase under a unique partial index; a repeat answers with the saved sale and changes nothing, and two requests at the same moment save once. Before this, only a QR sale was safe to retry (its slip is unique); Manual verify and Cash could be saved twice. The id is optional, so an older tablet still works, unprotected. Limit: the POS forgets the id only after it sees a saved sale, so if a sale was saved but its reply was lost and staff then leave the same cart in place for the next customer, that sale is answered with the first one and not saved again. |

## Open questions in these briefs

Leave these as `TODO(<question>)` until the project lead answers:

1. **Names** of the new Atlas project, cluster and database. Affects I2.
2. **CI platform.** Affects I3.
3. **Mongoose on Workers:** not yet confirmed to work. F3 checks it. If it doesn't, use the official `mongodb` driver, as the portfolio project does.
4. **Workers plan:** free or paid. Affects I4.
5. **Domains** for the client and the server. They must share one parent domain (see I6).
6. **Database connection per request** (raised by BE). `withDb` opens a new connection for every request: TLS, auth and server discovery each time, and many connections against M0's limit. Caching it per isolate may be faster, but Workers may refuse a socket opened in another request, and AGENTS.md forbids it today. DO and BE measure both on staging before changing `db.ts`.

---

## Foundation (sprint 1, first days)

### F1. Workspace
- **Size:** S · **Depends on:** I1 · **Owner:** DO · **shared**
- **Read:** FRONTEND.md "Workspace layout"
- **Files:** root `package.json`, root `.gitignore`, `packages/ui/`, `packages/shared/`, each app's `package.json`
- **Do:**
  - Root npm workspace with `apps/*` and `packages/*`; one lockfile at the root instead of one per app.
  - Root `.gitignore` covers `node_modules/` and `.next/`.
  - One React and one TypeScript version across all apps (`apps/pos` currently pins `react 19.3.0`).
  - Move `apps/pos/app/` to `apps/pos/src/app/`, matching the other apps.
  - Commit the `AGENTS.md` files that `next dev` creates.
- **Done when:** `npm install` at the root works, and every app builds.

### F2. App scaffolding and design tokens
- **Size:** S · **Depends on:** F1 · **Owner:** DO · **shared**
- **Read:** FRONTEND.md "Workspace layout", "Design direction" (Palette, Type)
- **Files:** `packages/ui/src/styles.css`, each app's `next.config.ts`, `globals.css`, `layout.tsx`, `.env.example`
- **Do:**
  - Put the palette from FRONTEND.md "Palette" in `packages/ui/src/styles.css` as Tailwind theme tokens.
  - Load Chonburi and Anuphan with `next/font/google`, with the `thai` and `latin` subsets.
  - In each app: `transpilePackages`, the `@import` and `@source` lines, `NEXT_PUBLIC_API_URL` in `.env.example`.
- **Done when:** a test page in each app shows a heading in Chonburi and body text in Anuphan, using the tokens, and imports one component from `@merch/ui`.

### F3. Server skeleton on Workers
- **Size:** M · **Depends on:** F1, I2 · **Owner:** DO · **shared**
- **Read:** BACKEND.md "Stack", "Hosting", "Folder layout", "Environment"
- **Files:** `apps/server/wrangler.jsonc`, `apps/server/src/index.ts`, `src/app/server.ts`, `src/app/config/`, `src/app/database/db.ts`, `src/app/routes/health.route.ts`, `.dev.vars.example`
- **Do:**
  - Express on Workers with `nodejs_compat` listed explicitly.
  - Read and check the environment at start; list every secret in `.dev.vars.example` with empty values.
  - Connect to the merch database on the new cluster.
  - Check that Mongoose works on Workers. If it doesn't, switch `database/db.ts` to the official `mongodb` driver and tell BE before S1.
  - The error format from BACKEND.md "API".
- **Done when:** `npx wrangler dev` starts the server locally, and `GET /health` reads from MongoDB.

### F4. Shared schemas and types
- **Size:** M · **Depends on:** F1 · **Owner:** FE2 (BE reviews) · **shared**
- **Read:** BACKEND.md "Data model", "Shared zod schemas", "API"
- **Files:** `packages/shared/src/schemas/`
- **Done when:** every collection and every request/response in BACKEND.md "API" has a zod schema and an inferred type, and BE has approved them.

### F5. Fixtures and API helper
- **Size:** S · **Depends on:** F4 · **Owner:** FE2 · **shared**
- **Read:** FRONTEND.md "Rules every app follows"
- **Files:** `packages/shared/src/fixtures/`, each app's `src/lib/api.ts`
- **Do:**
  - Fixtures for shops, products and variants, including a sold-out variant, a variant with `buy_limit`, and a hidden variant (`visible_to_online: false`).
  - One API helper per app that reads `NEXT_PUBLIC_API_URL`. An environment flag switches between fixtures and the real API.
- **Done when:** each app can render its first page from fixtures.

### F6. Admin auth and CORS
- **Size:** S · **Depends on:** F3 · **Owner:** DO
- **Read:** BACKEND.md "Auth details"
- **Files:** `apps/server/src/app/middleware/Auth.ts`, `src/app/middleware/Security.ts`
- **Done when:** every `/admin/*` route answers `401` without a valid `ADMIN_ACCESS_TOKEN`, and only the origins in `CORS_ORIGINS` are allowed.

### F7. POS token forwarding
- **Size:** S · **Depends on:** F2, F6 · **Owner:** DO · **Sprint:** 2
- **Read:** FRONTEND.md "apps/pos"; BACKEND.md "Auth details"
- **Files:** `apps/pos/src/app/api/[...path]/route.ts`, `apps/pos/.env.example`
- **Do:** the POS browser calls its own Next.js server, which adds `ADMIN_ACCESS_TOKEN` from the VM's env and forwards the call to `apps/server`. The token is never a `NEXT_PUBLIC_` variable.
- **Done when:** the token does not appear in any file the browser downloads.

### F8. Base components
- **Size:** S · **Depends on:** F2 · **Owner:** FE3 · **shared**
- **Read:** FRONTEND.md "Shared components", "Design direction"
- **Files:** `packages/ui/src/` (Button, Input, Select, Dialog, QuantityStepper, Price)
- **Done when:** each has a visible focus ring and works with the keyboard, and `Price` formats whole baht.

---

## Sprint 1: one online purchase

### 1.1 ProductCard, ProductPopup, CartSummary, CartTicket
- **Size:** M · **Depends on:** F5, F8 · **Owner:** FE1 · **shared**
- **Read:** FRONTEND.md "Shared components", "The one bold element: the cart ticket"; POC page 1 (screens A, B)
- **Files:** `packages/ui/src/ProductCard.tsx`, `ProductPopup.tsx`, `CartSummary.tsx`, `CartTicket.tsx`
- **Do:** props only, no data fetching. Stock comes from a `stockOf(variant)` prop, so the client passes `online_stock` and the POS passes `pos_stock`.
- **Done when:**
  - The popup caps the amount by `buy_limit` (0 = no limit) and by stock.
  - A sold-out variant can't be added.
  - A test covers the cap.

### 1.2 Cart
- **Size:** S · **Depends on:** F4 · **Owner:** FE1 · **shared**
- **Files:** `packages/ui/src/useCart.ts`, `packages/shared/src/cart.ts`
- **Done when:** `useCart` adds, changes and removes lines, and `cartSubtotal()` has a test.

### 1.3 Page: Shop list
- **Size:** S · **Depends on:** 1.1, 1.2 · **Owner:** FE1
- **Read:** POC page 1, screen A
- **Files:** `apps/client/src/app/page.tsx`
- **Done when:** it shows one section per shop with only `visible_to_online` variants, and the cart ticket at the bottom.

### 1.4 Page: Checkout
- **Size:** S · **Depends on:** 1.3 · **Owner:** FE1
- **Read:** POC page 1, screen C
- **Files:** `apps/client/src/app/checkout/page.tsx`
- **Do:** items, shipping, total and steps ①–③. Step ① is a plain form in sprint 1 (no Google sign-in, no lookup).
- **Done when:** Back returns to the shop list with the cart unchanged.

### 1.5 Checkout: payment and order
- **Size:** S · **Depends on:** 1.4, 1.6, 1.7, S5 · **Owner:** FE1
- **Read:** FRONTEND.md "Rules every app follows", "Copy"
- **Files:** `apps/client/src/app/checkout/`
- **Do:**
  - Show `PaymentQR` with the total from `POST /quote`.
  - "Upload slip" reads the slip's QR. If it can't be read, the order can't be placed (D5).
  - "Place order" calls `POST /orders`, then shows the success popup.
- **Done when:** duplicate slip, out of stock and unreadable QR each show their message from FRONTEND.md "Copy".

### 1.6 PromptPay QR
- **Size:** M · **Depends on:** F8 · **Owner:** FE3 · **shared**
- **Files:** `packages/shared/src/promptpay.ts`, `packages/ui/src/PaymentQR.tsx`
- **Done when:** the payload builder has a test, and a Thai banking app scans the QR and shows the right amount.

### 1.7 Slip QR reader
- **Size:** M · **Depends on:** F1 · **Owner:** FE3 · **shared**
- **Files:** `packages/ui/src/slipQr.ts`
- **Do:** read the QR from an uploaded image (client) and from camera frames (POS). Return the payload string, or null.
- **Done when:** it reads real slips from at least two Thai banks.

### 1.8 Dashboard: sign-in and layout
- **Size:** S · **Depends on:** F2, F6 · **Owner:** FE2
- **Read:** FRONTEND.md "apps/dashboard"; POC page 3
- **Files:** `apps/dashboard/src/app/`
- **Done when:** a wrong token shows an error, the right one opens the sidebar (Dashboard, Products, Orders, POS), and Dashboard shows its empty state.

### 1.9 Dashboard: Products page
- **Size:** M · **Depends on:** 1.8, S2 · **Owner:** FE2
- **Read:** POC page 3, Products
- **Files:** `apps/dashboard/src/app/products/`
- **Done when:** an admin can create a shop, a product with two variants, and add stock. Images are URL inputs.

---

## Sprint 2: buyer details, back office, POS

### 2.1 Checkout: Google sign-in
- **Size:** S · **Depends on:** 1.4, S6, I6 · **Owner:** FE1
- **Files:** `apps/client/src/app/checkout/`
- **Done when:** step ② can't be reached without signing in or choosing to type the details (D23), the form is filled from `GET /me` when signed in, and the email field is read-only then.

### 2.2 Postcode lookup endpoint
- **Size:** M · **Depends on:** F3 · **Owner:** FE1 (BE reviews)
- **Files:** `apps/server/src/app/routes/address.route.ts`, `src/app/controllers/address.controller.ts`, `src/app/helpers/postcode.helper.ts`
- **Do:** choose the source: a free external API, otherwise a bundled dataset. **Now (D16):** the live `api/latest` files of kongvut/thai-province-data, no bundled data. `GET /address/postcode/:code` returns `[{ tambon, amphoe, province }]`.
- **Done when:** a postcode that covers several tambons returns all of them.

### 2.3 Checkout: details form
- **Size:** M · **Depends on:** 2.1, 2.2, 2.4 · **Owner:** FE1
- **Read:** POC page 1, "Address lookup"
- **Done when:**
  - The form has first name, last name, nickname, phone, LINE ID and email.
  - Postcode → tambon dropdown → amphoe and province fill in.
  - A missing tambon or a bad phone number blocks Next.
  - The address preview uses `formatThaiAddress()`.

### 2.4 Thai address format
- **Size:** S · **Depends on:** F4 · **Owner:** FE1 · **shared**
- **Files:** `packages/shared/src/address.ts`
- **Done when:** a test covers a Bangkok address (แขวง/เขต) and a non-Bangkok one (ตำบล/อำเภอ).

### 2.5 Emails
- **Size:** S · **Depends on:** F3, 2.4, I6 · **Owner:** FE3 (BE reviews)
- **Read:** BACKEND.md "Emails"
- **Files:** `apps/server/src/app/helpers/email.helper.ts`
- **Done when:** the order confirmation (items, total, address) and the shipping update (tracking ID) both arrive in a real inbox. A failed send is logged and never fails the order.

### 2.6 POS: sell screen
- **Size:** M · **Depends on:** 1.1, 1.2, F7, S8 · **Owner:** FE3
- **Read:** POC page 2, screen 1
- **Files:** `apps/pos/src/app/`
- **Done when:** portrait shows the rotate prompt, the POS location is remembered on the device, and products show with `pos_stock`.

### 2.7 POS: pay screen
- **Size:** M · **Depends on:** 2.6, 1.6, 1.7, S9 · **Owner:** FE3
- **Read:** POC page 2, screen 2
- **Done when:** the camera scan, "Manual verify" and "Cash" (D24) each save a sale and return to an empty sell screen.

### 2.8 Dashboard: Orders page
- **Size:** M · **Depends on:** 1.8, S7, 2.4 · **Owner:** FE2
- **Read:** POC page 3, Orders
- **Done when:** the list shows the new-order badge, the detail shows buyer and address, and saving a tracking ID changes the status to SHIPPING.
- **If D10 is accepted:** the detail shows the transaction reference from `slip_qr_data` and the expected total, with Verify and Reject buttons; the tracking field is disabled until the order is verified. Reject asks for confirmation first: a rejection can't be undone, and the buyer can't reuse that slip.

### 2.9 Dashboard: POS page
- **Size:** M · **Depends on:** 1.9, S8 · **Owner:** FE2
- **Read:** POC page 3, POS
- **Done when:** an admin can create a POS (one or more shops), transfer stock to it, and end the sale, which empties its stock table.

### 2.10 CEO walkthrough
- **Size:** S · **Depends on:** 2.8, 2.9 · **Owner:** FE2
- **Done when:** the walkthrough is done and the feedback is written down.

---

## Across both sprints

### X1. Device check
- **Size:** S per sprint · **Owner:** FE1 (client on phones), FE3 (POS on the real tablets)
- **Done when:** every page from that sprint works at 360px wide, and the POS camera works on the devices TCOS will use.

### X2. Accessibility check
- **Size:** S per sprint · **Owner:** each FE for their app
- **Read:** FRONTEND.md "Quality floor"
- **Done when:** every image has `alt`, every control works with the keyboard, reduced motion stops the ticket flash, and text contrast passes.

### X3. Switch to the real API
- **Size:** S per page · **Depends on:** the page's endpoint
- **Done when:** the page renders from the real API with the fixture flag off.

---

## Server

### S1. Models and indexes
- **Size:** S · **Sprint:** 1 · **Depends on:** F3, F4, D1 · **Owner:** BE · **shared**
- **Read:** BACKEND.md "Data model"
- **Done when:**
  - the models load (including `users`, with the draft schema as changed in BACKEND.md "Data model");
  - `users.email` has a unique index, and `slip_qr_data` a unique **partial** index: two purchases without `slip_qr_data` both save, two with the same value don't;
  - a smoke check against `wrangler dev` runs one transaction on the cluster.

### S2. Admin catalog API
- **Size:** M · **Sprint:** 1 · **Depends on:** S1, F6 · **Owner:** BE
- **Read:** BACKEND.md "API"
- **Done when:** shops, products and variants have CRUD, and adding stock uses an atomic `$inc`. `DELETE` archives instead of removing and answers `409 IN_USE` while the item has stock. Each route has a test.

### S3. Public catalog
- **Size:** S · **Sprint:** 1 · **Depends on:** S2 · **Owner:** BE
- **Done when:** `GET /catalog` returns only `visible_to_online` variants, each with a `sold_out` flag.

### S4. Pricing and quote
- **Size:** S · **Sprint:** 1 · **Depends on:** S1 · **Owner:** BE · **shared** (`helpers/pricing.helper.ts`)
- **Read:** BACKEND.md "Business rules" 1, 2
- **Done when:** `POST /quote` returns subtotal, shipping and total from database prices for both channels (`ONLINE` with shipping, `POS` without), lines for the same variant are merged, and a test shows client-sent prices are ignored.

### S5. Create order
- **Size:** M · **Sprint:** 1 · **Depends on:** S4 · **Owner:** BE
- **Read:** BACKEND.md "Business rules"
- **Done when:** tests cover:
  - a duplicate slip returns `409 DUPLICATE_SLIP`;
  - two orders for the last item: only one succeeds, the other gets `409 OUT_OF_STOCK` (use `withTransaction`, which retries write conflicts);
  - `buy_limit` is enforced, also when a variant is split over two lines;
  - an order without `slip_qr_data` is rejected (D5);
  - the order copies product and variant names, and starts as `payment_status: PENDING_CHECK` (D10).

### S6. Google sign-in
- **Size:** M · **Sprint:** 2 · **Depends on:** S1, I6 · **Owner:** BE
- **Read:** BACKEND.md "Auth details"
- **Do:**
  - `POST /auth/google` verifies the ID token and sets the session cookie. Check that `google-auth-library` runs on Workers.
  - With no user for that email, create one in the merch `users` collection with the email and the name from Google (D4). Fields the merch site doesn't collect stay empty.
  - Placing an order saves the buyer's details (name, nickname, phone, LINE ID, address) to their user, so the next sign-in autofills them.
  - `GET /me` returns the autofill fields. `POST /orders` uses the session when there is one (D23: without one, the typed email and no user).
  - Session routes accept only `application/json` and an `Origin` from `CORS_ORIGINS` (CSRF).
- **Done when:** a non-JSON or foreign-origin request to `POST /orders` is rejected, an expired or forged token is rejected, a first sign-in gives an empty form apart from the name and email, and a second sign-in gives the details from the last order.

### S7. Admin orders
- **Size:** M (S, plus the payment check if D10 is accepted) · **Sprint:** 2 · **Depends on:** S5 · **Owner:** BE
- **Done when:**
  - orders can be listed by status and by payment status, and counted;
  - `PATCH /admin/orders/:id/payment` sets `VERIFIED` or `REJECTED`; rejecting returns the stock in a transaction;
  - `PATCH /admin/orders/:id/tracking` sets status `SHIPPING`, and answers `409 NOT_VERIFIED` before verification. A POS sale can't get a tracking ID.

### S8. POS management API
- **Size:** M · **Sprint:** 2 · **Depends on:** S2 · **Owner:** BE
- **Done when:** a POS can be created, stock transferred to it, and its sale ended. A test shows total stock (online plus every POS) never changes.

### S9. POS sales
- **Size:** S · **Sprint:** 2 · **Depends on:** S8, S4 · **Owner:** BE
- **Done when:** the same tests as S5 pass against `pos_stock`, a variant outside the POS's shops is rejected, no shipping is charged, and "Manual verify" and "Cash" (D24) save `verify_method: MANUAL` / `CASH` with no `slip_qr_data` (two manual sales in a row both save).

### S10. Email calls
- **Size:** S · **Sprint:** 2 · **Depends on:** 2.5, S7 · **Owner:** BE
- **Done when:** the confirmation is sent once per order, and the shipping update once per tracking save.

### S11. Seed
- **Size:** S · **Sprint:** 2 · **Depends on:** S2 · **Owner:** BE
- **Done when:** one command loads the current TCOS products for demos.

---

## Infrastructure

### I1. Repo rules and current apps
- **Size:** S · **Sprint:** 1 · **Owner:** DO
- **Do:**
  - Commit `apps/client`, `apps/pos` and `apps/server`, the `api/` removal and the dashboard upgrade.
  - Protect `main`: pull requests with a review.
- **Done when:** a fresh clone has all four apps, and nobody can push straight to `main`.

### I2. Atlas
- **Size:** S · **Sprint:** 1 · **Owner:** DO
- **Do:**
  - Create a new Atlas project with a free (M0) cluster and the merch database (`TODO(names)`), under the TCOS account.
  - Create a database user for `apps/server` with read and write on the merch database only.
  - A second database (or cluster) for tests and staging, so tests never touch real orders.
  - Network access for Workers. Workers don't have fixed outgoing IPs, so check what Atlas needs to allow them.
  - Check that M0's limits suit the server (for example the number of connections from Workers).
- **Done when:** F3's health route reads from the new cluster.

### I3. CI
- **Size:** S · **Sprint:** 2 · **Depends on:** F1 · **Owner:** DO
- **Done when:** on every pull request, install, lint, type check, tests and the build of all four apps run (`TODO(CI platform)`), and a failure blocks the merge.

### I4. Cloudflare: client and server
- **Size:** S · **Sprint:** 1 · **Depends on:** F3 · **Owner:** DO
- **Do:** set the secrets with `npx wrangler secret put`, deploy `apps/server` and `apps/client` to a staging environment, choose the Workers plan (`TODO(Workers plan)`).
- **Done when:** the sprint 1 demo runs on staging.

### I5. VM: dashboard and POS
- **Size:** M · **Sprint:** 2 · **Depends on:** F7 · **Owner:** DO
- **Do:**
  - Run `apps/dashboard` and `apps/pos` under `pm2`, restarting on reboot.
  - Reachable only over Tailscale.
  - HTTPS for the POS: browsers only allow the camera on HTTPS (or localhost).
  - The POS's `ADMIN_ACCESS_TOKEN` in its env on the VM.
- **Done when:** a tablet on Tailscale opens the POS and its camera; a device off Tailscale can't reach either app.

### I6. External accounts and domains
- **Size:** S · **Sprint:** 1 · **Owner:** DO
- **Do:**
  - Google OAuth client in the TCOS Google Cloud project, with local, staging and production origins (D3).
  - Resend with the sending domain verified.
  - Domains for the client and the server under one parent domain (`TODO(domains)`). The session cookie is only sent when both share it.
- **Done when:** FE1 can sign in with Google on staging, and Resend sends from the real domain.

### I7. Backups, logs, uptime
- **Size:** S · **Sprint:** 2 · **Owner:** DO
- **Done when:**
  - The merch database is backed up and one restore into a scratch database has worked. Check what M0 offers for backups; otherwise a scheduled `mongodump`.
  - Logs from the server can be searched.
  - An uptime check on `/health` alerts DO.

### I8. Cutover plan
- **Size:** S · **Sprint:** 2 · **Owner:** DO
- **Done when:** a plan in `docs/` covers when the Google Form stops taking orders, who watches the first day, and how to roll back. The CEO has agreed to it.

### I9. Production release
- **Size:** S · **Sprint:** 2 · **Depends on:** all · **Owner:** DO
- **Done when:** one real order and one POS sale go through in production.

---

## Load

Rough days per person (S = 1, M = 2.5), against 5 working days per sprint:

| Owner | Sprint 1 | Sprint 2 | Total (of 10) |
|---|---|---|---|
| DO | F1, F2, F3, F6, I1, I2, I4, I6 ≈ 9.5 | F7, I3, I5, I7, I8, I9 ≈ 7.5 | ≈ 17 |
| BE | S1, S2, S3, S4, S5 ≈ 8 | S6, S7, S8, S9, S10, S11 ≈ 9 | ≈ 17 |
| FE1 | 1.1–1.5 ≈ 6.5 | 2.1–2.4 ≈ 7 | ≈ 13.5 |
| FE2 | F4, F5, 1.8, 1.9 ≈ 7 | 2.8, 2.9, 2.10 ≈ 6 | ≈ 13 |
| FE3 | F8, 1.6, 1.7 ≈ 6 | 2.5, 2.6, 2.7 ≈ 6 | ≈ 12 |

**By these sizes, the work is about 72 days against 50 available.** DO and BE are the most overloaded. Options:

1. **Add a third sprint**, as the portfolio project has.
2. **Cut, in this order, until it fits:** emails (2.5, S10), the postcode lookup (2.2; use plain address fields), CI (I3; check builds by hand), the dashboard POS page (2.9; transfer stock from the Products page only).
3. **Move work to FE3, who has the most room:** for example F6 or S11.

**BE's proposal (needs DO's OK):** S7 grows by about 1.5 days for the payment check (D10), which matters more for money than emails do. To make room: S11 moves to FE3, and S10 moves to a third sprint (or is cut with 2.5). BE's sprint 2 then stays at about 9 days.

**Critical path:** I1 → F1 → F3 → S1 → S4 → S5 → 1.5 (sprint 1 demo), then S8 → S9 → 2.7 (POS).

## Out of scope (marked in the POC)
Sales dashboard, % or ฿-off promotions, shipping-fee setting, tracking provider and link, order statuses beyond `ORDERED` / `SHIPPING` / `ARRIVED`.
