"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { setRequest, type CreatePosSaleRequest, type QuoteResponse } from "@merch/shared";
import { Button, CartSummary, Dialog, PaymentQR, Price, useCart } from "@merch/ui";
import { ApiError, posApi } from "../../lib/api";
import { copy } from "../../lib/copy";
import { POS_KEY } from "../../lib/posKey";
import { forgetSaleId, saleIdFor } from "../../lib/saleId";
import { useSlipQrCamera } from "../../lib/useSlipQrCamera";

type Sale = Omit<CreatePosSaleRequest, "items" | "promotions">;

const noSubscribe = () => () => {};

const errorText = (cause: unknown) =>
  cause instanceof ApiError && cause.code in copy ? copy[cause.code as keyof typeof copy] : cause instanceof Error ? cause.message : String(cause);

export default function Pay() {
  const router = useRouter();
  const cart = useCart();
  // No localStorage on the server: null until the browser has taken over.
  const posId = useSyncExternalStore(noSubscribe, () => localStorage.getItem(POS_KEY), () => null);
  const [quote, setQuote] = useState<QuoteResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<"MANUAL" | "CASH" | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<number | null>(null);
  const busy = useRef(false);
  const lastSlip = useRef<string | null>(null);
  const video = useRef<HTMLVideoElement>(null);

  // The amount comes from POST /quote, so it follows the cart and the server's prices.
  useEffect(() => {
    if (!posId || (cart.lines.length === 0 && cart.sets.length === 0)) return;
    let cancelled = false;
    posApi.quote({ channel: "POS", pos_id: posId, items: cart.lines.map(({ product_id, variant_id, count }) => ({ product_id, variant_id, count })), promotions: cart.sets.map(setRequest) }).then(
      (q) => {
        if (cancelled) return;
        setError(null);
        setQuote(q);
      },
      (cause: unknown) => {
        if (cancelled) return;
        setQuote(null);
        setError(errorText(cause));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [posId, cart.lines, cart.sets]);

  async function save(sale: Sale) {
    if (!posId || !quote || busy.current) return;
    busy.current = true; // the camera can read the same slip again before this returns
    setSaving(true);
    setConfirming(null);
    try {
      const items = cart.lines.map(({ product_id, variant_id, count }) => ({ product_id, variant_id, count }));
      const promotions = cart.sets.map(setRequest);
      // The same cart keeps its id, so a retry after a lost reply is answered with the saved sale (D25).
      const sale_id = saleIdFor(JSON.stringify({ posId, items, promotions }));
      const done = await posApi.createSale(posId, { items, promotions, sale_id, ...sale });
      forgetSaleId();
      cart.clear(); // at once, so a reload can't sell the same cart twice
      setSaved(done.total);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  // The same slip stays in front of the camera after a refusal: send each payload once, or it loops.
  const cameraError = useSlipQrCamera(
    video,
    (slip_qr_data) => {
      if (busy.current || slip_qr_data === lastSlip.current) return;
      lastSlip.current = slip_qr_data;
      void save({ verify_method: "QR", slip_qr_data });
    },
    !quote || saved !== null || confirming !== null,
  );

  const empty = cart.lines.length === 0 && cart.sets.length === 0;

  return (
    <main className="mx-auto grid max-w-6xl grid-cols-2 gap-8 px-6 py-6">
      <section aria-labelledby="summary">
        <h1 id="summary" className="mb-4 font-display text-h3">
          ชำระเงิน
        </h1>
        {!posId ? (
          <p>
            <Link href="/" className="underline underline-offset-2">
              {copy.chooseLocation}
            </Link>
          </p>
        ) : empty ? (
          <p>{copy.empty}</p>
        ) : (
          <CartSummary lines={quote?.lines ?? cart.lines} sets={quote?.promotions ?? cart.sets} discount={quote?.discount} total={quote?.total} />
        )}
        <div className="mt-6 flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => router.push("/")} disabled={saving}>
            กลับ
          </Button>
          <Button variant="secondary" onClick={() => setConfirming("MANUAL")} disabled={!quote || saving}>
            {copy.manual}
          </Button>
          <Button variant="secondary" onClick={() => setConfirming("CASH")} disabled={!quote || saving}>
            {copy.cash}
          </Button>
        </div>
        {error ? <p role="alert" className="mt-4 text-danger">{error}</p> : null}
      </section>

      <section aria-label="QR" className="flex flex-col items-center gap-4">
        {quote && quote.total > 0 ? <PaymentQR promptpayId={quote.promptpay_id} name={quote.promptpay_name} amount={quote.total} /> : quote ? <p>{copy.noQr}</p> : null}
        <p>{copy.scan}</p>
        {cameraError ? <p role="alert" className="text-danger">{copy.noCamera}</p> : <video ref={video} muted playsInline className="aspect-video w-full max-w-sm rounded-lg bg-sunk" />}
      </section>

      <Dialog open={confirming !== null} onClose={() => setConfirming(null)} title={confirming === "CASH" ? copy.cash : copy.manual}>
        <p className="mb-4">{confirming === "CASH" ? copy.cashConfirm : copy.manualConfirm}</p>
        <p className="mb-6 font-display text-h3">{quote ? <Price amount={quote.total} /> : null}</p>
        <div className="flex gap-3">
          <Button variant="secondary" onClick={() => setConfirming(null)}>
            {copy.cancel}
          </Button>
          <Button onClick={() => confirming && void save({ verify_method: confirming })} data-autofocus>
            {copy.confirm}
          </Button>
        </div>
      </Dialog>

      <Dialog open={saved !== null} onClose={() => router.replace("/")} title={copy.saved}>
        <p className="mb-6 font-display text-h3">{saved !== null ? <Price amount={saved} /> : null}</p>
        <Link href="/" replace className="inline-flex min-h-11 items-center justify-center rounded-lg bg-gold px-4 font-medium text-canvas hover:bg-gold-hover">
          {copy.next}
        </Link>
      </Dialog>
    </main>
  );
}
