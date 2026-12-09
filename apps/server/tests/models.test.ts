import mongoose from "mongoose";
import { describe, expect, it } from "vitest";
import { models } from "../src/app/models";
import { purchaseSchema } from "../src/app/models/purchase.model";
import { userSchema } from "../src/app/models/user.model";

describe("models (S1)", () => {
  it("load on a connection", () => {
    const db = mongoose.createConnection();
    expect(Object.keys(models(db)).sort()).toEqual(["AnalyticsConsent", "AnalyticsEvent", "Pos", "Product", "Promotion", "Purchase", "Setting", "Shop", "User"]);
  });

  it("users.gender takes only the enrollment values, or null", async () => {
    const User = models(mongoose.createConnection()).User;
    for (const gender of ["Male", "Female", "LGBTQ+", "Unspecified", null]) {
      await expect(new User({ email: "a@example.com", gender }).validate()).resolves.toBeUndefined();
    }
    await expect(new User({ email: "a@example.com", gender: "Other" }).validate()).rejects.toThrow();
  });

  it("users.email is unique", () => {
    expect(userSchema.indexes()).toContainEqual([{ email: 1 }, expect.objectContaining({ unique: true })]);
  });

  it("slip_qr_data is unique only for strings, so sales without a slip never collide", () => {
    expect(purchaseSchema.indexes()).toContainEqual([
      { slip_qr_data: 1 },
      expect.objectContaining({ unique: true, partialFilterExpression: { slip_qr_data: { $type: "string" } } }),
    ]);
  });

  it("sale_id is unique only for strings, so online orders and old sales never collide (D25)", () => {
    expect(purchaseSchema.indexes()).toContainEqual([
      { sale_id: 1 },
      expect.objectContaining({ unique: true, partialFilterExpression: { sale_id: { $type: "string" } } }),
    ]);
  });

  it("a manual POS sale leaves slip_qr_data out", () => {
    const Purchase = models(mongoose.createConnection()).Purchase;
    const sale = new Purchase({ products: [], original_price: 0, shipping_fee: 0, verify_method: "MANUAL" });
    expect(sale.toObject()).not.toHaveProperty("slip_qr_data");
  });
});
