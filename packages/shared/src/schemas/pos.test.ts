import { describe, expect, it } from "vitest";
import { CreatePosSaleRequest } from "./pos";

describe("POS sale request (D24)", () => {
  const base = { items: [] };

  it("takes a slip only for QR", () => {
    expect(CreatePosSaleRequest.safeParse({ ...base, verify_method: "QR", slip_qr_data: "x" }).success).toBe(true);
    expect(CreatePosSaleRequest.safeParse({ ...base, verify_method: "QR" }).success).toBe(false);
    for (const verify_method of ["MANUAL", "CASH"]) {
      expect(CreatePosSaleRequest.safeParse({ ...base, verify_method }).success).toBe(true);
      expect(CreatePosSaleRequest.safeParse({ ...base, verify_method, slip_qr_data: "x" }).success).toBe(false);
    }
  });

  it("takes a 32-hex sale_id, or none (D25)", () => {
    const ok = { ...base, verify_method: "CASH" };
    expect(CreatePosSaleRequest.safeParse({ ...ok, sale_id: "0123456789abcdef0123456789abcdef" }).success).toBe(true);
    expect(CreatePosSaleRequest.safeParse(ok).success).toBe(true);
    for (const sale_id of ["", "abc", "0123456789ABCDEF0123456789ABCDEF", "g".repeat(32), "a".repeat(33)]) {
      expect(CreatePosSaleRequest.safeParse({ ...ok, sale_id }).success).toBe(false);
    }
  });
});
