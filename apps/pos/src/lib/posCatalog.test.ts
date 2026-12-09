import { describe, expect, it } from "vitest";
import type { Pos, Product, Promotion } from "@merch/shared";
import { posCatalog } from "./posCatalog";

const id = (n: number) => String(n).padStart(24, "0");
const variant = (n: number, extra = {}) => ({ _id: id(n), name: `v${n}`, price: 100, image: null, online_stock: 50, buy_limit: 0, visible_to_online: false, archived: false, ...extra });
const product = (n: number, shop: number, variants: ReturnType<typeof variant>[], extra = {}): Product => ({
  _id: id(n), shop_id: id(shop), name: `p${n}`, description: "", image: [], archived: false, variants, ...extra,
});
const pos: Pos = {
  _id: id(900), name: "A", shop_ids: [id(1)], stock_log: [],
  products: [{ product_id: id(10), variants: [{ variants_id: id(101), pos_stock: 3 }] }],
};
const set = (items: Promotion["items"], extra = {}): Promotion => ({
  _id: id(500), name: "set", description: "", image: null, price: 150, discount_percent: 0, free_shipping: false, active: true, archived: false, items, ...extra,
});

describe("posCatalog", () => {
  const products = [
    product(10, 1, [variant(101), variant(102), variant(103, { archived: true })]),
    product(11, 2, [variant(111)]),
    product(12, 1, [variant(121, { archived: true })]),
  ];

  it("keeps this POS's shops, live variants, and shows pos_stock (0 when none was moved)", () => {
    const { products: shown } = posCatalog(pos, products, []);
    expect(shown.map((p) => p._id)).toEqual([id(10)]);
    expect(shown[0]!.variants.map((v) => [v._id, v.pos_stock])).toEqual([[id(101), 3], [id(102), 0]]);
  });

  it("shows a set only when every item is sold here", () => {
    const here = { product_id: id(10), variant_ids: [id(101), id(102)], count: 1 };
    const elsewhere = { product_id: id(11), variant_ids: [id(111)], count: 1 };
    expect(posCatalog(pos, products, [set([here])]).promotions).toHaveLength(1);
    expect(posCatalog(pos, products, [set([here, elsewhere])]).promotions).toHaveLength(0);
    expect(posCatalog(pos, products, [set([here], { active: false })]).promotions).toHaveLength(0);
    expect(posCatalog(pos, products, [set([here], { archived: true })]).promotions).toHaveLength(0);
  });
});
