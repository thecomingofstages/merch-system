/**
 * Online orders (S5). One transaction: price from the database, take the stock, save
 * the order, save the buyer's details. If any step fails, nothing is kept (docs/BACKEND.md "Business rules").
 * Without a session (D23) the order keeps the typed email and no user changes: an unchecked
 * email must never fill someone else's autofill.
 */
import { stockDemand, type CreateOrderRequest, type CreateOrderResponse, type QuoteLine, type QuotePromotion } from "@merch/shared";
import type { Connection } from "mongoose";
import type { z } from "zod";
import type { Config } from "../config/init";
import type { Models } from "../models";
import { ApiError } from "../utils/ApiError";
import { sendOrderConfirmation } from "./email.helper";
import { priceCart } from "./pricing.helper";
import { deductOnlineStock } from "./stock.helper";

type Order = z.output<typeof CreateOrderRequest>;

export async function createOrder(
  m: Models,
  db: Connection,
  userId: string | null,
  body: Order,
  config: Pick<Config, "SHIPPING_FEE" | "RESEND_API_KEY" | "EMAIL_FROM">,
): Promise<CreateOrderResponse> {
  try {
    // withTransaction retries the whole callback on a write conflict, so when two
    // orders race for the last item the loser re-runs, finds no stock, and gets 409.
    const { response, order } = await db.transaction(async (session) => {
      const user = userId ? await m.User.findById(userId).session(session) : null;
      if (userId && !user) throw ApiError.unauthorized("Please sign in");
      const priced = await priceCart(m, { channel: "ONLINE", items: body.items, promotions: body.promotions }, config, session);
      await deductOnlineStock(m, stockDemand(priced.lines, priced.promotions), session);
      const [order] = await m.Purchase.create(
        [
          {
            users: user?._id ?? null,
            products: groupByProduct(priced.lines),
            promotions: purchaseSets(priced.promotions),
            original_price: priced.subtotal,
            discount: priced.discount,
            shipping_fee: priced.shipping_fee,
            recipient: recipientOf(body, user),
            shipping_address: body.shipping_address,
            slip_qr_data: body.slip_qr_data,
            privacy_accepted: { version: body.privacy_version, at: new Date() },
            verify_method: "QR",
          },
        ],
        { session },
      );
      // Autofill for the next sign-in. Only the buyer's own order changes these (S6).
      if (user) {
        const { first_name, last_name, nickname, phone, line_id } = body.recipient;
        user.set({ first_name, last_name, nickname, phone, line_id, address: body.shipping_address });
        await user.save({ session });
      }
      const response: CreateOrderResponse = {
        _id: String(order!._id),
        status: "ORDERED",
        payment_status: "PENDING_CHECK",
        subtotal: priced.subtotal,
        discount: priced.discount,
        shipping_fee: priced.shipping_fee,
        total: priced.total,
        created_at: order!.created_at.toISOString(),
      };
      return { response, order: order!.toObject() };
    });
    // After the commit, so a retried transaction can't send it twice (S10). Never throws.
    await sendOrderConfirmation(order, config, m);
    return response;
  } catch (err) {
    if (err instanceof ApiError && err.code === "OUT_OF_STOCK") await saveRefundDue(m, userId, body, config);
    if (isDuplicateSlip(err)) throw duplicateSlip();
    throw err;
  }
}

/** Signed in, the email is the Google one, whatever was sent (the form's field is read-only). */
const recipientOf = (body: Order, user: { email: string } | null) => ({ ...body.recipient, email: user?.email ?? body.recipient.email });

const duplicateSlip = () => ApiError.conflict("DUPLICATE_SLIP", "This slip has already been used for an order");

/**
 * The buyer pays before ordering (D5), so an order that loses the race for the last item
 * has already been paid. Keep it, stock untouched, as REFUND_DUE: the admin refunds over
 * LINE (D11). It holds the slip, so the same slip can't pay another order.
 */
async function saveRefundDue(m: Models, userId: string | null, body: Order, config: Pick<Config, "SHIPPING_FEE">) {
  try {
    const user = userId ? await m.User.findById(userId).lean() : null;
    if (userId && !user) return;
    const priced = await priceCart(m, { channel: "ONLINE", items: body.items, promotions: body.promotions }, config, null, false);
    await m.Purchase.create({
      users: user?._id ?? null,
      products: groupByProduct(priced.lines),
      promotions: purchaseSets(priced.promotions),
      original_price: priced.subtotal,
      discount: priced.discount,
      shipping_fee: priced.shipping_fee,
      recipient: recipientOf(body, user),
      shipping_address: body.shipping_address,
      slip_qr_data: body.slip_qr_data,
      verify_method: "QR",
      payment_status: "REFUND_DUE",
    });
  } catch (err) {
    if (isDuplicateSlip(err)) throw duplicateSlip();
    // The buyer still gets OUT_OF_STOCK; the log is what the admin has left to find them.
    console.error("Could not save a REFUND_DUE order", { slip_qr_data: body.slip_qr_data, err });
  }
}

/** The order's `products` shape: one entry per product, its variants inside. */
export function groupByProduct(lines: QuoteLine[]) {
  const products = new Map<string, { products_id: string; product_name: string; variants: object[] }>();
  for (const l of lines) {
    const p = products.get(l.product_id) ?? { products_id: l.product_id, product_name: l.product_name, variants: [] };
    p.variants.push({ variants_id: l.variant_id, variant_name: l.variant_name, count: l.count, unit_price: l.unit_price });
    products.set(l.product_id, p);
  }
  return [...products.values()];
}

/** The order's `promotions` shape (D13): each set's price and the pieces chosen, names copied. */
export const purchaseSets = (sets: QuotePromotion[]) =>
  sets.map((s) => ({
    promotions_id: s.promotion_id,
    promotion_name: s.name,
    price: s.price,
    variants: s.picks.flat().map((p) => ({
      products_id: p.product_id,
      product_name: p.product_name,
      variants_id: p.variant_id,
      variant_name: p.variant_name,
      count: p.count,
    })),
  }));

export const isDuplicateKey = (err: unknown, field: string) =>
  (err as { code?: number })?.code === 11000 && field in ((err as { keyPattern?: object }).keyPattern ?? {});

export const isDuplicateSlip = (err: unknown) => isDuplicateKey(err, "slip_qr_data");
