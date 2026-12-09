# BACKEND

`apps/server`: Express + Mongoose + TypeScript, on Cloudflare Workers. Serves `apps/client`, `apps/pos` and `apps/dashboard` over REST. Tasks are in [TASKS.md](TASKS.md).

## Stack
| Concern | Choice |
|---|---|
| HTTP | Express on Cloudflare Workers (`nodejs_compat`) |
| Database | MongoDB Atlas (new project, free M0 cluster), via Mongoose (if Mongoose doesn't work on Workers, the official `mongodb` driver; F3 checks) |
| Validation and types | zod schemas in `packages/shared`, reused by all apps |
| Buyer auth | Google ID token verified on the server (`google-auth-library`; S6 checks it runs on Workers), then an httpOnly session cookie |
| Admin auth | `Authorization: Bearer <ADMIN_ACCESS_TOKEN>` |
| Email | Resend |
| Tests | vitest with `@cloudflare/vitest-plugin` (already in apps/server) against a separate test database (`MONGODB_URI_TEST`) |

## Hosting
| App | Where | How it runs |
|---|---|---|
| `apps/server` | Cloudflare Workers | `npx wrangler deploy`; secrets with `npx wrangler secret put` |
| `apps/client` | Cloudflare Workers | OpenNext (already configured) |
| `apps/dashboard` | Private VM, Tailscale only | `pm2` |
| `apps/pos` | Private VM, Tailscale only | `pm2`, served over HTTPS (needed for the camera) |

- The client and the server must be on **one parent domain** (for example two subdomains of the same domain). Otherwise the browser won't send the session cookie with the client's requests.
- Workers don't have fixed outgoing IPs, so Atlas network access has to allow them (I2).
- The dashboard and the POS on the VM call the server on Workers over the internet, with `ADMIN_ACCESS_TOKEN`.

## Database
- A **new Atlas project** with a **free (M0) cluster**, separate from the enrollment site. Every Atlas cluster is a replica set, so transactions work.
- The merch server never connects to the enrollment cluster. The merch `users` collection keeps the draft schema and starts empty (D4).
- `apps/server`'s database user: read and write on the merch database only.
- Tests and staging use their own database (`MONGODB_URI_TEST`), never the production one.
- **Collections and indexes are not created by the server.** `withDb` opens a connection per request, so Mongoose's `autoIndex` and `autoCreate` are off. Run `npm run db:sync -w apps/server` once for each database (with its `MONGODB_URI`), and again after any index change. Without it, the unique index on `slip_qr_data` doesn't exist and `DUPLICATE_SLIP` never fires.

## Folder layout
Same layout as the portfolio website's `apps/server`.
```
apps/server/src/
  index.ts              Worker entry point: config → app → listen
  app/
    server.ts           buildApp: Security, routes, NotFound, ErrorHandler
    config/             init.ts reads and checks the environment with zod (fail fast on start);
                        app.conf.ts (vars), app.keys.ts (secrets), db.conf.ts, db.keys.ts
    database/db.ts      the database connection, withDb (F3)
    models/             Mongoose models: <name>.model.ts
    routes/             init.ts mounts them; <name>.route.ts: public, auth, order, address, pos; admin/*.route.ts
    controllers/        <name>.controller.ts: read the request, call a helper, send the answer
    helpers/            business logic: pricing.helper.ts (quote), stock.helper.ts, email.helper.ts, postcode.helper.ts
    middleware/         Security.ts (helmet, CORS, JSON limit), Auth.ts (admin token), Session.ts, ErrorHandler.ts
    utils/              ApiError.ts, config.ts
```
Request bodies are checked with the zod schemas from `@merch/shared` (see "Shared zod schemas"), so there is no `schemas/` folder.

## Environment
Production settings are set in the Cloudflare dashboard (merch-server → Settings → **Variables and Secrets**, the runtime section, not the one under Build), and in `.dev.vars` locally; `.dev.vars.example` lists every key with empty values. The visible ones (`CORS_ORIGINS`, `SHIPPING_FEE`, `EMAIL_FROM`, `PROMPTPAY_ID`, `PROMPTPAY_NAME`, `IMAGES_PUBLIC_URL`) are **Text** variables, so they can be read back; `wrangler.jsonc` has `"keep_vars": true`, so deploys keep them. Everything else (`MONGODB_URI`, `ADMIN_ACCESS_TOKEN`, `SESSION_SECRET`, `GOOGLE_CLIENT_ID`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`) is a **Secret** (or `npx wrangler secret put`).

| Key | Used for |
|---|---|
| `MONGODB_URI` | The merch database on the new cluster |
| `ADMIN_ACCESS_TOKEN` | Dashboard and POS (D6) |
| `PROMPTPAY_ID` | Shared by all shops; sent with each quote for the QR |
| `PROMPTPAY_NAME` | The name on that PromptPay account; sent with each quote and shown under the QR (D14) |
| `GOOGLE_CLIENT_ID` | Verifying ID tokens |
| `SESSION_SECRET` | Signing the session cookie |
| `RESEND_API_KEY`, `EMAIL_FROM` | Emails |
| `RESEND_WEBHOOK_SECRET` | Optional: checks Resend's bounce webhook (D23). In Resend → Webhooks, add `https://<server>/webhooks/resend` with `email.bounced` and `email.suppressed`, then put its signing secret (`whsec_…`) here as a Secret |
| `CORS_ORIGINS` | Comma-separated origins of the three apps |
| `SHIPPING_FEE` | Flat fee per order for now (shortcut until the per-shop setting is built) |
| `IMAGES_PUBLIC_URL` | The custom domain of the R2 images bucket, e.g. `https://images.thecomingofstages.com`; image URLs are built from it (D17) |
| `IMAGES` | Not a setting: the R2 bucket binding (`merch-images`) in `wrangler.jsonc` (D17) |

## Data model
From the draft schema plus the additions on POC page 4. D1 (proposed by BE): a separate `products` collection with variants embedded, so one stock deduction touches one document per product.

| Collection | Fields |
|---|---|
| `users` | The draft schema (the enrollment site's fields), in the merch database, minus `password_hash` (merch only signs in with Google). A user is created on first Google sign-in; fields the merch site doesn't collect stay empty. Add `line_id: string \| null`. `address` is **replaced** by `{ details, tambon, amphoe, province, postal_code }` (the collection starts empty, D4, so nothing to migrate). Only the buyer's own submissions change these fields. |
| `shops` | `shop_name`, `archived` |
| `products` | `shop_id`, `name`, `description`, `image: string[]`, `archived`, `variants: [{ _id, name, price, image, online_stock, buy_limit, visible_to_online, archived }]` |
| `analytics_events` | `visitor_id`, `session_id`, `type: 'impression' \| 'view' \| 'add_to_cart' \| 'checkout' \| 'purchase'`, `product_id`, `at` (D21; indexes on `at` and `product_id, at`) |
| `analytics_consents` | `visitor_id` (random UUID made by the browser on a yes; unique), `accepted`, `version` (PRIVACY_VERSION), `accepted_at`, `withdrawn_at` (D20: the record of each usage-statistics consent) |
| `purchases` | `users: ObjectId \| null` (null = POS, or an online order typed by hand, D23; `pos_id` tells them apart), `products: [{ products_id, product_name, variants: [{ variants_id, variant_name, count, unit_price }] }]`, `promotions: [{ promotions_id, promotion_name, price, variants: [{ products_id, product_name, variants_id, variant_name, count }] }]` (sets bought, D13), `original_price` (before any discount), `discount` (D22; missing on older orders = 0), `shipping_fee` (0 when free), `recipient: { first_name, last_name, nickname, phone, line_id, email }`, `shipping_address`, `privacy_accepted: { version, at } | null` (online orders: the privacy policy version the buyer ticked, and when, D20; null on POS sales), `slip_qr_data?: string` (exactly as the QR was read, never trimmed, so an admin can scan it again; unique, partial: only string values; **left out**, never `null`, when there is no slip), `sale_id?: string` (POS sales: the 32-hex id the POS made for the sale, D25; unique, partial like the slip index, left out when absent), `verify_method: 'QR' \| 'MANUAL' \| 'CASH'` (`CASH`: a POS sale paid in cash, D24), `payment_status: 'PENDING_CHECK' \| 'VERIFIED' \| 'REJECTED' \| 'REFUND_DUE'`, `verified_at`, `pos_id: ObjectId \| null`, `tracking_provider`, `tracking_id`, `email_invalid: boolean` (an email to `recipient.email` bounced, D23; missing on older orders = false), `status: 'ORDERED' \| 'SHIPPING' \| 'ARRIVED'`, `created_at` |
| `pos` | `name`, `shop_ids: ObjectId[]`, `products: [{ product_id, variants: [{ variants_id, pos_stock }] }]`, `stock_log: [{ product_id, variant_id, amount, direction: 'TO_POS' \| 'TO_MAIN', at }]` |
| `settings` | One document, `_id: "shop"` (D22): `free_shipping_enabled`, `free_shipping_min` (whole baht, ≥ 1). Missing = free shipping off. |
| `promotions` | `name`, `description`, `image: string \| null`, `price` (the set's one price), `discount_percent` (0–100, D22), `free_shipping` (D22), `active` (on/off switch), `archived`, `items: [{ product_id, variant_ids: ObjectId[], count }]`. Items can come from any shop; a buyer mixes an item's `variant_ids` freely (D13). |

- `unit_price`, `product_name` and `variant_name` per line are copied at order time, so a later price change, rename or archive can't alter old orders. `original_price` stays as the order subtotal.
- **Nothing that orders or stock point at is deleted. Deleting a product (or a shop, which deletes its products) archives every set holding it; deleting a variant removes it from the sets, and archives a set whose item has no variant left (D13). The dashboard lists those sets before the admin confirms.** `DELETE` on a shop, product or variant sets `archived: true`, which hides it from the catalog and the POS. It answers `409 IN_USE` while the item still has `online_stock` or any POS holds stock of it.
- **Why the slip index is partial, not sparse:** a sparse index still indexes an explicit `null`, so the second manual POS sale would hit the unique index. The index is `{ unique: true, partialFilterExpression: { slip_qr_data: { $type: "string" } } }`.

## Business rules (the reason this system exists)
1. **The server decides every amount.** Prices, subtotal and shipping always come from the database (`helpers/pricing.helper.ts`). Totals sent by a client are ignored. `POST /quote`, `POST /orders` and `POST /pos/:id/sales` call the same function, so the QR amount equals the charged amount. It takes a channel:
   - `ONLINE`: only `visible_to_online` variants, `online_stock`, plus `SHIPPING_FEE` once per order.
   - `POS` (with `pos_id`): only variants of that POS's `shop_ids`, `pos_stock`, no shipping.
   `POST /orders` always prices as `ONLINE` and `POST /pos/:id/sales` as `POS`; the server sets the channel, never the client.
2. **Lines are merged first.** Lines for the same variant are added together before any check, and `count` must be a positive integer. Otherwise splitting a variant over two lines gets around `buy_limit`.
3. **Stock can't go negative.** Inside `session.withTransaction()` (which retries write conflicts), each line is `updateOne` with `$inc: { "variants.$[v].online_stock": -count }` and `arrayFilters: [{ "v._id": variant_id, "v.online_stock": { $gte: count } }]`. If `modifiedCount !== 1` for any line, the whole order fails with `409 OUT_OF_STOCK`. Check `modifiedCount`, not `matchedCount`: the product still matches when the variant is short. Transactions need a replica set (D2).
4. **One slip pays one order.** `slip_qr_data` has a unique partial index (see "Data model"). A duplicate (E11000 on that index) returns `409 DUPLICATE_SLIP`.
5. **Every online order needs `slip_qr_data`** (D5). Thai bank slips all carry a QR code, so an order whose QR couldn't be read is rejected.
6. **A slip is not proof of payment.** The slip's QR holds the bank and a transaction reference, not the amount or the receiver, so the server can only stop a slip being reused. Every online order starts as `payment_status: PENDING_CHECK`; an admin checks the slip against the bank account and sets `VERIFIED` or `REJECTED`. `REJECTED` returns the stock in a transaction. A tracking ID can only be saved on a `VERIFIED` order. POS sales are `VERIFIED` when saved (staff saw the payment). `TODO(CEO question 21)`: a paid slip-check API could set `VERIFIED` automatically later.
7. **`buy_limit`** (0 = no limit) is checked per order, on the merged lines. Whether it should apply per person is still open.
8. **Stock moves are logged.** Transfer to POS and end-of-sale returns write `stock_log` entries in the same transaction as the stock change.
9. **Orders keep a copy** of recipient and address at order time, so later edits to the user record don't change past orders.
10. **A paid order that runs out of stock is kept as `REFUND_DUE`** (D11). The buyer pays before ordering, so when `POST /orders` fails with `OUT_OF_STOCK` the server saves the attempt, stock untouched, with `payment_status: REFUND_DUE`, then still answers `409 OUT_OF_STOCK`. It holds the slip, so that slip can't pay another order. The admin refunds the buyer over LINE, outside the system, then sets `REJECTED`, which returns no stock (none was taken).
11. **Promotion sets** (D13) cost their own `price`, whatever their pieces cost. `priceCart` checks each set in the cart (`priceSets` in `@merch/shared`): every item filled, each item's picks adding up to its `count`, only that item's live `variant_ids`. Sets ignore `buy_limit` and `visible_to_online` (a set may hold a gift not sold alone). Single lines and set pieces share the stock: rule 3 deducts their sum per variant (`stockDemand`). At a POS a set sells only when every item's shop is one of the POS's shops. Rejecting an order returns set pieces too.
12. **Images live in R2** (D17). Uploads go to `POST /admin/images` (the dashboard shrinks photos to 1600 px WebP first). Any other image link in a product, variant or set is downloaded and copied into R2 when the record is saved (up to 5 MB; links are not resized). Files are named by a random key and served from `IMAGES_PUBLIC_URL` with a one-year cache. When a save replaces an image, or a product, variant, shop or set is archived (cascades included), its files are deleted from R2, unless another live product, variant or set still uses the same URL.
13. **Import is all or nothing** (D19). `POST /admin/import` reuses a live shop with the same name and creates the others. A product name listed twice, or one the shop already has, refuses the whole import with the names, so importing a sheet twice can't double the catalog. Image links are copied into R2 first (rule 12); shops and products are then saved in one transaction, and the copies are released if it fails. Variants get their starting `online_stock` directly, since nothing has moved yet. The JSON limit (100 KB) fits a few hundred variants; split a bigger sheet.
14. **An online order needs the accepted privacy policy** (D20). `POST /orders` requires `privacy_version` (the `PRIVACY_VERSION` the buyer saw) and stores it with the time as `privacy_accepted`.
15. **Set perks and free shipping** (D22). `priceExtras` in `@merch/shared`, called by `priceCart`, so the quote, the order and the POS sale agree. `discount` = the **best single** set's `discount_percent` of the whole subtotal (lines and sets), rounded down; sets never add up. Online shipping is free when any set in the cart has `free_shipping`, or when `settings.free_shipping_enabled` and `subtotal - discount >= free_shipping_min`. The POS charges no shipping, so there only the discount counts. `total = subtotal - discount + shipping_fee`.

## API

Errors use `{ error: { code, message } }` with codes like `VALIDATION`, `UNAUTHORIZED`, `OUT_OF_STOCK`, `DUPLICATE_SLIP`, `NOT_FOUND`, `IN_USE`, `NOT_VERIFIED`, `BUY_LIMIT`, `FORBIDDEN`, `NOT_PENDING`. A malformed id in a path answers `404` like an unknown one.

| Method & path | Auth | Used by | Task |
|---|---|---|---|
| `GET /health` | – | ops | F3 |
| `GET /catalog` → `{ free_shipping_over: number \| null, promotions: [{ _id, name, description, image, price, discount_percent, free_shipping, sold_out, items: [{ product_id, product_name, count, variants: [{ _id, name, image, online_stock }] }] }], shops: [{ _id, shop_name, products: [{ ..., variants: [{ ..., online_stock, buy_limit, sold_out }] }] }] }` | – | client | S3 |
| `POST /quote` `{ channel, pos_id?, items, promotions? }` → `{ lines, promotions, subtotal, discount, shipping_fee, total, promptpay_id, promptpay_name }` | – | client, POS | S4 |
| `POST /auth/google` `{ id_token }` | – | client | S6 |
| `GET /me` → autofill fields | session | client | S6 |
| `GET /address/postcode/:code` → `[{ tambon, amphoe, province }]`, from the live `api/latest` files of [kongvut/thai-province-data](https://github.com/kongvut/thai-province-data) (MIT; DOPA names, Thailand Post postcodes), each answer cached at the edge for a day; `503 UNAVAILABLE` while the source is unreachable (D16) | – | client | 2.2 |
| `POST /orders` `{ items, promotions?, recipient, shipping_address, slip_qr_data }` → `{ _id, status, payment_status, subtotal, discount, shipping_fee, total, created_at }`. Same-origin JSON. With a session the email is the signed-in one; without one, the typed one (D23). The shop's proxy answers `429 RATE_LIMITED` past 5 a minute per network | session or none | client | S5, S6, D23 |
| `POST /webhooks/resend`: Resend's events, checked with `RESEND_WEBHOOK_SECRET` (`401` bad signature, `503` while unset). `email.bounced` and `email.suppressed` set `email_invalid` on the order in the email's `order_id` tag; every event gets `200` | signature | Resend | D23 |
| `POST /analytics/consent` `{ visitor_id, accepted, version }` → `{ ok: true }`: records a usage-statistics yes, or the withdrawal of one (D20). Same-origin JSON only, no sign-in | – | client | D20 |
| `POST /analytics/events` `{ visitor_id, session_id, events: [{ type, product_id }] }` (1–50) → `{ ok: true }`: usage statistics (D21). Same-origin JSON only; `409 NO_CONSENT` unless that visitor has a recorded yes | – | client | D21 |
| `GET /admin/analytics?from&to` (Thailand days, both included) → `{ totals: { visitors, sessions, purchased_sessions }, products: [{ product_id, product_name, impression, view, add_to_cart, checkout, purchase }] }`, each step `{ hits, sessions, visitors }` | admin | dashboard | D21 |
| `GET /admin/analytics/:productId/daily?from&to` → `{ days: [{ date, …steps }] }` | admin | dashboard | D21 |
| `DELETE /admin/analytics?before=YYYY-MM-DD` (or all) → `{ deleted }`: consent records stay | admin | dashboard | D21 |
| `GET/POST/PATCH/DELETE /admin/shops[/:id]` (`?archived=true` lists archived too) | admin | dashboard | S2 |
| `GET/POST/PATCH/DELETE /admin/products[/:id]` (`?shop_id=`, `?archived=true`) | admin | dashboard | S2 |
| `POST/PATCH/DELETE /admin/products/:id/variants[/:vid]` | admin | dashboard | S2 |
| `POST /admin/products/:id/variants/:vid/stock` `{ amount }`: a non-zero whole number; negative removes stock but never below 0 (`409 OUT_OF_STOCK`) | admin | dashboard | S2 |
| `GET /admin/orders?status=&payment_status=&page=`: online orders only, 20 per page; rejected orders only with `payment_status=REJECTED` | admin | dashboard | S7 |
| `GET /admin/orders/count?status=ORDERED&payment_status=`: online orders only, not rejected ones unless asked | admin | dashboard | S7 |
| `GET /admin/orders/:id` | admin | dashboard | S7 |
| `PATCH /admin/orders/:id/payment` `{ payment_status: 'VERIFIED' \| 'REJECTED' }`: only from `PENDING_CHECK`, once (`409 NOT_PENDING`); a `REFUND_DUE` order only to `REJECTED`, with no stock returned | admin | dashboard | S7 |
| `PATCH /admin/orders/:id/tracking` `{ tracking_id }` (`409 NOT_VERIFIED` unless verified) | admin | dashboard | S7 |
| `GET/POST /admin/pos`, `GET /admin/pos/:id` | admin | dashboard, POS | S8 |
| `POST /admin/pos/:id/transfer` `{ product_id, variant_id, amount }` | admin | dashboard | S8 |
| `POST /admin/pos/:id/end-sale` | admin | dashboard | S8 |
| `POST /pos/:id/sales` `{ items, promotions?, verify_method, slip_qr_data?, sale_id? }`. A `sale_id` already saved for this POS answers with that sale (same body) and saves nothing and takes no stock, so a retry after a lost reply can't sell twice (D25) | admin (D6) | POS | S9 |
| `GET/PATCH /admin/settings` `{ free_shipping_enabled, free_shipping_min }` (PATCH, not PUT: the dashboard proxy forwards only DELETE, GET, PATCH, POST) | admin | dashboard | D22 |
| `GET/POST /admin/promotions`, `PATCH/DELETE /admin/promotions/:id` (`DELETE` archives) | admin | dashboard | D13 |
| `POST /admin/images`: the image bytes as the body (`Content-Type` `image/webp`, `image/jpeg` or `image/png`, up to 5 MB) → `{ url }` in R2 | admin | dashboard | D17 |
| `POST /admin/import` `{ shops: [{ shop_name, products: [{ name, description, image, variants: [{ name, price, online_stock, buy_limit, visible_to_online, image }] }] }] }` → `{ shops_created, products_created, variants_created }`: all or nothing (D19) | admin | dashboard | D19 |

## Shared zod schemas
`packages/shared/src/schemas/` holds one file per collection (`common`, `shop`, `product`, `catalog` and `quote` exist, written by BE with S2–S4; F4 adds the rest) (`shop`, `product`, `purchase`, `pos`, `user`) plus request bodies (`QuoteRequest`, `CreateOrderRequest`, `CreatePosSaleRequest`, `TransferRequest`). Express validates each body with them, and the apps import the inferred types. FE2 writes the first version (F4) and BE reviews it. After that, a change to a schema is a change to the API contract, so BE and the FE leads review it.

## Auth details
- **Buyer:** the client sends the Google ID token to `POST /auth/google`. The server verifies the audience (`GOOGLE_CLIENT_ID`) and `email_verified`, looks up `users` by email, and sets an httpOnly, `Secure`, `SameSite=Lax` cookie. Routes that use the session accept only `Content-Type: application/json` (`415` otherwise) and an `Origin` from `CORS_ORIGINS`: a cross-site form can't send JSON without a CORS preflight, so this closes CSRF. With no user for that email, the server creates one with the email and name from Google (D4). Placing an order saves the buyer's details to their user, so the next sign-in autofills them; the order's `recipient.email` is always the signed-in email. Without a session (D23) the order keeps the typed email and no user is created or changed. The cookie is signed with `SESSION_SECRET` and lasts 30 days; nothing is stored on the server, so rotating the secret signs everyone out. The client and the server must be on one parent domain, or the cookie isn't sent (see Hosting).
- **Admin:** constant-time comparison of the bearer token with `ADMIN_ACCESS_TOKEN`. Rotating it means `npx wrangler secret put` on the server and updating the POS's env on the VM.
- **Dashboard (D15):** like the POS: `ADMIN_ACCESS_TOKEN` is in the dashboard's env on the VM, and its own Next.js server adds it to `/api/admin/*` calls before forwarding them. There is no sign-in screen, so anyone who reaches the dashboard over Tailscale is an admin.
- **POS (D6):** `ADMIN_ACCESS_TOKEN` is set in the POS's env on the VM. The POS browser calls the POS's own Next.js server, which adds the token and forwards the call (F7). The token never reaches the tablet's browser. Because the POS uses the admin token, anyone with access to the POS VM has full admin access; Tailscale is what limits that.

## Emails (2.5, S10)
`helpers/email.helper.ts` exposes `sendOrderConfirmation(order, config, m)` and `sendShippingUpdate(order, config, m)`. The confirmation is sent once per order, after the transaction commits; the shipping update once per tracking save. They come from "TCOS Merchandise" (added to `EMAIL_FROM` when it has no name), with the subjects "ยืนยันคำสั่งซื้อ : Order #2A9950" and "สินค้าอยู่ระหว่างการจัดส่ง : Order #2A9950" (`shortOrderId`, the code the shop and dashboard show). The first line is "คุณ <first last> เราได้รับคำสั่งซื้อแล้ว" / "คุณ <first last> คำสั่งซื้ออยู่ระหว่างการจัดส่ง". The body is the shop's dark look in tables (mail apps need inline styles, so the token colours are copied into the helper): items with each variant's picture (its own, else its product's first, read when the email goes out; a failed read sends it without pictures), sets with their pieces, the totals, the address, and the tracking ID in the shipping update. The logo travels inside the email as an inline image (`cid:logo`, `assets/emailLogo.ts`, a 160 px copy of the shop's logo), as the server knows no public address for the shop. All wording is Thai, in `emailCopy`; a plain-text version goes with it. Buyer-supplied text is HTML-escaped, and the log names the order, never the email address. A failed send is logged and never rolls back the order. Each email carries the tag `order_id`, so a bounce reported by Resend's webhook marks that order `email_invalid` (D23). The tracking link is not included yet (tracking provider is still open).

## Tests that must exist
- Pricing: client-sent prices ignored; shipping added once per online order and never on a POS sale.
- Orders and POS sales: duplicate slip rejected; two parallel orders for the last item, only one succeeds (with `409 OUT_OF_STOCK`, not a write-conflict error); `buy_limit` enforced, also when a variant is split over two lines; two manual POS sales in a row both save.
- Payment check: a rejected order returns its stock; tracking can't be saved before `VERIFIED`.
- Archive: archiving an item with stock answers `409 IN_USE`; old orders still show the item's name.
- Transfer and end sale: total stock (online + all POS) unchanged.
- Admin routes return 401 without the token.
- Workers: the Node tests (supertest) don't prove the server runs on Workers. One smoke check against `wrangler dev` runs a transaction (S1) and verifies a Google ID token (S6).
