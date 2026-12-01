import { Webhook } from "standardwebhooks";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app/server";
import { testConfig } from "./helpers/app";

const updateOne = vi.fn();
vi.mock("../src/app/utils/models", () => ({ withModels: (_req: unknown, fn: (m: unknown) => unknown) => fn({ Purchase: { updateOne } }) }));

const SECRET = `whsec_${Buffer.from("test-webhook-secret-0123456789").toString("base64")}`;
const ORDER = "6ae813798c7f84d1ab3f8beb";
const app = buildApp({ ...testConfig, RESEND_WEBHOOK_SECRET: SECRET });

/** Signed the way Resend signs (svix headers over the raw body). */
const post = (event: object, secret = SECRET, target = app) => {
  const body = JSON.stringify(event);
  const at = new Date();
  return request(target)
    .post("/webhooks/resend")
    .set({ "Content-Type": "application/json", "svix-id": "msg_1", "svix-timestamp": String(Math.floor(at.getTime() / 1000)), "svix-signature": new Webhook(secret).sign("msg_1", at, body) })
    .send(body);
};
const event = (type: string, tags: object | null = { order_id: ORDER }) => ({ type, created_at: "2026-12-02T00:00:00Z", data: { email_id: "e1", to: ["x@gmial.com"], tags } });

describe("POST /webhooks/resend (D23)", () => {
  beforeEach(() => updateOne.mockReset());

  it("marks the order's email invalid when it bounced or is suppressed", async () => {
    expect((await post(event("email.bounced"))).status).toBe(200);
    expect((await post(event("email.suppressed"))).status).toBe(200);
    expect(updateOne).toHaveBeenCalledTimes(2);
    expect(updateOne).toHaveBeenCalledWith({ _id: ORDER }, { $set: { email_invalid: true } });
  });

  it("answers 200 and changes nothing for other events, or without an order id", async () => {
    expect((await post(event("email.delivered"))).status).toBe(200);
    expect((await post(event("email.bounced", null))).status).toBe(200);
    expect((await post(event("email.bounced", { order_id: "not-an-id" }))).status).toBe(200);
    expect(updateOne).not.toHaveBeenCalled();
  });

  it("refuses a bad signature, and answers 503 while the secret is not set", async () => {
    const other = `whsec_${Buffer.from("another-secret-another-secret").toString("base64")}`;
    expect((await post(event("email.bounced"), other)).status).toBe(401);
    expect((await post(event("email.bounced"), SECRET, buildApp(testConfig))).status).toBe(503);
    expect(updateOne).not.toHaveBeenCalled();
  });
});
