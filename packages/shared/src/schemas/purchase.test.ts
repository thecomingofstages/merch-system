import { describe, expect, it } from "vitest";
import { CreateOrderRequest, Recipient } from "./purchase";

describe("order recipient (D23)", () => {
  const ok = { first_name: "A", last_name: "B", nickname: "C", phone: "0812345678", email: "a@example.com" };

  const recipient = CreateOrderRequest.shape.recipient;

  it("caps the names that go into the email anyone can now send to any address", () => {
    expect(recipient.safeParse({ ...ok, first_name: "ก".repeat(64), line_id: "x".repeat(50) }).success).toBe(true);
    for (const long of [{ first_name: "ก".repeat(65) }, { last_name: "x".repeat(65) }, { nickname: "x".repeat(65) }, { line_id: "x".repeat(51) }]) {
      expect(recipient.safeParse({ ...ok, ...long }).success).toBe(false);
    }
  });

  it("still reads stored orders with longer names", () => {
    expect(Recipient.safeParse({ ...ok, first_name: "ก".repeat(65) }).success).toBe(true);
  });
});
