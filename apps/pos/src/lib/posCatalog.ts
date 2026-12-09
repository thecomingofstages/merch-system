/** What the sell screen shows: the POS's live products and sets, each variant with its `pos_stock`. */
import type { Pos, Product, Promotion, Variant } from "@merch/shared";
import type { ShopProduct, ShopPromotion } from "@merch/ui";

export type PosVariant = Variant & { pos_stock: number };
export type PosProduct = ShopProduct<PosVariant>;
export type PosPromotion = ShopPromotion<PosVariant>;

export function posCatalog(pos: Pos, products: Product[], promotions: Promotion[]): { products: PosProduct[]; promotions: PosPromotion[] } {
  const held = new Map(pos.products.flatMap((p) => p.variants.map((v) => [v.variants_id, v.pos_stock] as const)));
  const mine = products
    .filter((p) => !p.archived && pos.shop_ids.includes(p.shop_id))
    .map((p) => ({ ...p, variants: p.variants.filter((v) => !v.archived).map((v) => ({ ...v, pos_stock: held.get(v._id) ?? 0 })) }))
    .filter((p) => p.variants.length > 0);
  const byId = new Map(mine.map((p) => [p._id, p]));
  const sets = promotions
    // A set sells at a POS only when every item's shop is one of the POS's shops (BACKEND.md rule 11).
    .filter((s) => s.active && !s.archived && s.items.every((i) => byId.has(i.product_id)))
    .map((s) => ({
      ...s,
      items: s.items.map((i) => {
        const product = byId.get(i.product_id)!;
        return { product_id: i.product_id, product_name: product.name, count: i.count, variants: product.variants.filter((v) => i.variant_ids.includes(v._id)) };
      }),
    }));
  return { products: mine, promotions: sets };
}
