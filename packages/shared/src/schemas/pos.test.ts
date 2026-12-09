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
});
