/**
 * The id the server uses to tell a repeat of a sale from a new one (D25). It is made once per
 * cart on one POS and kept for the tab's session, so pressing Confirm again after a lost reply,
 * going Back and paying again, or reloading all send the same id. Another cart, or another POS,
 * gets a new one; after a saved sale it is forgotten.
 */
const KEY = "pos-sale";

export function saleIdFor(signature: string): string {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    if (saved && typeof saved === "object" && (saved as { sig?: unknown }).sig === signature && typeof (saved as { id?: unknown }).id === "string") {
      return (saved as { id: string }).id;
    }
  } catch {
    // blocked storage or bad JSON: make a new one
  }
  // getRandomValues, not randomUUID: that one needs HTTPS, and a LAN test server isn't.
  const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ sig: signature, id }));
  } catch {
    // the id still works for this page; only a reload would make a new one
  }
  return id;
}

export function forgetSaleId() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // nothing to forget
  }
}
