/**
 * POST /webhooks/resend (D23): when an email to a buyer bounces, or Resend won't send to that
 * address any more, the order gets email_invalid, and the dashboard shows "Invalid Email".
 */
import type { RequestHandler } from "express";
import { Types } from "mongoose";
import { Resend } from "resend";
import type { RawBody } from "../middleware/Security";
import { ApiError } from "../utils/ApiError";
import { getConfig } from "../utils/config";
import { withModels } from "../utils/models";

const UNDELIVERABLE = new Set(["email.bounced", "email.suppressed"]);

export const WebhookController = {
  resend: (async (req, res) => {
    const config = getConfig(req);
    const secret = config.RESEND_WEBHOOK_SECRET;
    if (!secret) throw ApiError.unavailable("RESEND_WEBHOOK_SECRET is not set");
    let event;
    try {
      event = new Resend(config.RESEND_API_KEY).webhooks.verify({
        payload: (req as RawBody).rawBody?.toString("utf8") ?? "",
        headers: { id: req.get("svix-id") ?? "", timestamp: req.get("svix-timestamp") ?? "", signature: req.get("svix-signature") ?? "" },
        webhookSecret: secret,
      });
    } catch {
      throw new ApiError(401, "UNAUTHORIZED", "Bad webhook signature");
    }
    const orderId = "data" in event && "tags" in event.data ? event.data.tags?.order_id : undefined;
    if (UNDELIVERABLE.has(event.type) && orderId && Types.ObjectId.isValid(orderId)) {
      await withModels(req, (m) => m.Purchase.updateOne({ _id: orderId }, { $set: { email_invalid: true } }));
    }
    // 200 for every other event too, or Resend keeps retrying it.
    res.json({ ok: true });
  }) satisfies RequestHandler,
};
