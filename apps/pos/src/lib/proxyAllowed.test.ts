import { describe, expect, it } from "vitest";
import { proxyAllowed } from "./proxyAllowed";

const id = "64e000000000000000000001";

describe("proxyAllowed", () => {
  it("lets the calls the POS makes through", () => {
    for (const [method, path] of [["GET", ["admin", "pos"]], ["GET", ["admin", "pos", id]], ["GET", ["admin", "products"]], ["GET", ["admin", "promotions"]], ["POST", ["quote"]], ["POST", ["pos", id, "sales"]]] as const) {
      expect(proxyAllowed(method, [...path])).toBe(true);
    }
  });

  it("refuses everything else the admin token could do", () => {
    for (const [method, path] of [
      ["POST", ["admin", "pos", id, "end-sale"]],
      ["POST", ["admin", "pos", id, "transfer"]],
      ["POST", ["admin", "pos"]],
      ["GET", ["admin", "orders"]],
      ["PATCH", ["admin", "orders", id, "payment"]],
      ["DELETE", ["admin", "pos", id]],
      ["GET", ["admin", "pos", id, "x"]],
      ["GET", ["admin", "pos", ".."]],
      ["GET", ["quote"]],
    ] as const) {
      expect(proxyAllowed(method, [...path])).toBe(false);
    }
  });
});
