// TODO(POS Thai copy): the POC words these screens in English and FRONTEND.md "Copy" has no POS
// rows yet, so the new lines are English until the team gives the Thai. Lines FRONTEND.md has
// (ชำระเงิน, กลับ, ใส่ตะกร้า, สินค้าหมด) are used as written.
export const copy = {
  rotate: "Please rotate the device to landscape",
  location: "POS location",
  chooseLocation: "Choose POS instance",
  loading: "Loading…",
  empty: "ยังไม่มีสินค้าในตะกร้า",
  scan: "Scan the slip QR with the camera",
  noCamera: "The camera can't be used here. It needs HTTPS and the camera permission.",
  manual: "Manual verify",
  cash: "Cash",
  manualConfirm: "Staff have checked the slip image themselves. Save this sale?",
  cashConfirm: "Cash received in full. Save this sale?",
  confirm: "Save sale",
  cancel: "Cancel",
  saved: "Sale saved",
  next: "Next sale",
  noQr: "No payment QR: the total is 0 ฿.",
  DUPLICATE_SLIP: "This slip has already been used.",
  OUT_OF_STOCK: "Not enough stock at this POS. Go back and change the cart.",
  BUY_LIMIT: "Over the buy limit. Go back and change the cart.",
} as const;
