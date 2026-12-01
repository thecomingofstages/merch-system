import { Router } from "express";
import { WebhookController } from "../controllers/webhook.controller";

export const webhookRoute = Router();

// Called by Resend, not a browser: no Origin check, the signature is the check (D23).
webhookRoute.post("/webhooks/resend", WebhookController.resend);
