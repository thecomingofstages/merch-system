import { beforeEach, describe, expect, it } from "vitest";
import { CreatePosSaleRequest } from "@merch/shared";
import { forgetSaleId, saleIdFor } from "./saleId";

beforeEach(() => {
  const store = new Map<string, string>();
  globalThis.sessionStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  } as Storage;
});

describe("saleIdFor (D25)", () => {
  it("makes an id the server accepts", () => {
    const sale_id = saleIdFor("cart");
    expect(CreatePosSaleRequest.safeParse({ items: [], verify_method: "CASH", sale_id }).success).toBe(true);
  });

  it("repeats for the same cart, so a retry or a reload is the same sale", () => {
    expect(saleIdFor("cart")).toBe(saleIdFor("cart"));
  });

  it("is new for another cart, and after a saved sale", () => {
    const first = saleIdFor("cart A");
    expect(saleIdFor("cart B")).not.toBe(first);
    const b = saleIdFor("cart B");
    forgetSaleId();
    expect(saleIdFor("cart B")).not.toBe(b);
  });

  it("still makes an id when the storage is blocked", () => {
    globalThis.sessionStorage = undefined as unknown as Storage;
    expect(saleIdFor("cart")).toMatch(/^[0-9a-f]{32}$/);
  });
});
