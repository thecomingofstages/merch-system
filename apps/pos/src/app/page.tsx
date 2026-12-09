"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { CartLine, Pos, PosSummary } from "@merch/shared";
import { Button, CartTicket, maxCount, ProductCard, ProductPopup, PromotionCard, PromotionPopup, Select, useCart } from "@merch/ui";
import { posApi } from "../lib/api";
import { copy } from "../lib/copy";
import { POS_KEY } from "../lib/posKey";
import { posCatalog, type PosProduct, type PosPromotion, type PosVariant } from "../lib/posCatalog";

export default function Sell() {
  const router = useRouter();
  const cart = useCart();
  const [list, setList] = useState<PosSummary[] | null>(null);
  const [posId, setPosId] = useState("");
  const [data, setData] = useState<{ pos: Pos; catalog: ReturnType<typeof posCatalog> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeProduct, setActiveProduct] = useState<PosProduct | null>(null);
  const [buying, setBuying] = useState(false);
  const [activeSet, setActiveSet] = useState<PosPromotion | null>(null);

  // The POS this device sells for is remembered; one that no longer exists is forgotten.
  useEffect(() => {
    posApi.getPosList().then(
      (all) => {
        setList(all);
        const saved = localStorage.getItem(POS_KEY);
        if (saved && all.some((p) => p._id === saved)) setPosId(saved);
      },
      (cause: unknown) => setError(cause instanceof Error ? cause.message : String(cause)),
    );
  }, []);

  // Fresh stock each time this screen opens, and when the POS changes.
  useEffect(() => {
    if (!posId) return;
    let cancelled = false;
    Promise.all([posApi.getPos(posId), posApi.getProducts(), posApi.getPromotions()]).then(
      ([pos, products, promotions]) => {
        if (cancelled) return;
        setError(null);
        setData({ pos, catalog: posCatalog(pos, products, promotions) });
      },
      (cause: unknown) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : String(cause));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [posId]);

  const catalog = data && data.pos._id === posId ? data.catalog : null;

  // Single lines and set pieces share the stock (D13).
  const inSingles = (variantId: string) => cart.lines.find((l) => l.variant_id === variantId)?.count ?? 0;
  const inSets = useMemo(() => {
    const n = new Map<string, number>();
    for (const p of cart.sets.flatMap((s) => s.picks.flat())) n.set(p.variant_id, (n.get(p.variant_id) ?? 0) + p.count);
    return (variantId: string) => n.get(variantId) ?? 0;
  }, [cart.sets]);

  function addToCart(variantId: string, count: number) {
    const variant = activeProduct?.variants.find((v) => v._id === variantId);
    if (!activeProduct || !variant) return;
    const line: CartLine = {
      product_id: activeProduct._id,
      product_name: activeProduct.name,
      variant_id: variant._id,
      variant_name: variant.name,
      count,
      unit_price: variant.price,
    };
    cart.add(line, maxCount(variant.buy_limit, variant.pos_stock - inSets(variant._id)));
    setActiveProduct(null);
  }

  return (
    <>
      <main className="mx-auto max-w-6xl px-6 pb-28 pt-6">
        <h1 className="sr-only">TCOS merch: POS</h1>
        <div className="mb-6 max-w-sm">
          <Select
            label={copy.location}
            value={posId}
            onChange={(e) => {
              cart.clear(); // another POS holds other stock: the cart doesn't carry over
              localStorage.setItem(POS_KEY, e.target.value);
              setPosId(e.target.value);
            }}
          >
            <option value="" disabled>
              {list ? copy.chooseLocation : copy.loading}
            </option>
            {list?.map((p) => (
              <option key={p._id} value={p._id}>
                {p.name}
              </option>
            ))}
          </Select>
        </div>

        {error ? <p role="alert" className="text-danger">{error}</p> : null}
        {posId && !catalog && !error ? <p>{copy.loading}</p> : null}

        {catalog?.promotions.length ? (
          <section aria-labelledby="promotions" className="mb-10">
            <h2 id="promotions" className="mb-4 text-h3 text-fg">
              โปรโมชัน
            </h2>
            <div className="grid grid-cols-3 gap-x-4 gap-y-6 lg:grid-cols-4 xl:grid-cols-5">
              {catalog.promotions.map((promotion) => (
                <PromotionCard<PosVariant>
                  key={promotion._id}
                  promotion={promotion}
                  stockOf={(v) => v.pos_stock}
                  inCart={cart.sets.filter((s) => s.promotion_id === promotion._id).length}
                  onOpen={() => setActiveSet(promotion)}
                  onBuy={() => setActiveSet(promotion)}
                />
              ))}
            </div>
          </section>
        ) : null}

        {catalog?.products.length ? (
          <div className="grid grid-cols-3 gap-x-4 gap-y-6 lg:grid-cols-4 xl:grid-cols-5">
            {catalog.products.map((product) => (
              <ProductCard<PosVariant>
                key={product._id}
                product={product}
                stockOf={(v) => v.pos_stock - inSets(v._id)}
                inCart={cart.lines.filter((l) => l.product_id === product._id).reduce((n, l) => n + l.count, 0)}
                onOpen={() => {
                  setBuying(false);
                  setActiveProduct(product);
                }}
                onBuy={() => {
                  setBuying(true);
                  setActiveProduct(product);
                }}
              />
            ))}
          </div>
        ) : null}
      </main>

      {cart.count > 0 && posId ? (
        <div className="fixed inset-x-0 bottom-0 z-40 px-6 pb-4 motion-safe:animate-rise">
          <div className="mx-auto max-w-6xl shadow-xl shadow-sunk/60">
            <CartTicket
              count={cart.count}
              total={cart.subtotal}
              action={
                <Button variant="secondary" onClick={() => router.push("/pay")}>
                  ชำระเงิน
                </Button>
              }
            />
          </div>
        </div>
      ) : null}

      <ProductPopup<PosVariant>
        product={activeProduct}
        stockOf={(v) => v.pos_stock - inSets(v._id)}
        inCart={inSingles}
        onAdd={addToCart}
        focusAdd={buying}
        onClose={() => setActiveProduct(null)}
      />

      <PromotionPopup<PosVariant>
        promotion={activeSet}
        stockOf={(v) => v.pos_stock - inSingles(v._id) - inSets(v._id)}
        onAdd={(set) => {
          cart.addSet(set);
          setActiveSet(null);
        }}
        onClose={() => setActiveSet(null)}
      />
    </>
  );
}
