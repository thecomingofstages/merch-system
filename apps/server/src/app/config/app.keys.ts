/**
 * App secrets: set with `npx wrangler secret put <NAME>`, and in .dev.vars locally.
 * Never log these or put them in an error message.
 */
import { isPromptpayId } from "@merch/shared";
import { z } from "zod";

export const appKeysSchema = z.object({
  /** Shared by the dashboard and the POS for every /admin/* route (D6, F6). */
  ADMIN_ACCESS_TOKEN: z.string().min(32, "use at least 32 random characters"),
  /** The PromptPay ID every shop is paid to; sent with each quote for the QR (S4). */
  PROMPTPAY_ID: z.string().trim().refine(isPromptpayId, "use a 10-digit phone number or a 13-digit ID (promptpay.io takes no e-wallet IDs)"),
  /** The name on that PromptPay account, shown under the QR so buyers can check who they pay (D14). */
  PROMPTPAY_NAME: z.string().trim().min(1),
  /** The audience every Google ID token must be for (S6). */
  GOOGLE_CLIENT_ID: z.string().trim().min(1),
  /** Signs the session cookie (S6). Rotating it signs everyone out. */
  SESSION_SECRET: z.string().min(32, "use at least 32 random characters"),
  /** Sends the buyer's emails (2.5, S10). */
  RESEND_API_KEY: z.string().trim().min(1),
  /** Checks Resend's bounce webhook (D23). Optional, so a deploy before it is set still starts; the webhook answers 503 until then. */
  RESEND_WEBHOOK_SECRET: z.string().trim().min(1).optional(),
});
