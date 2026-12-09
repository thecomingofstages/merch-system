// What the POS's own server forwards with the admin token (F7). Ids are written `:id`.
const allowed = new Set(["GET admin/pos", "GET admin/pos/:id", "GET admin/products", "GET admin/promotions", "POST quote", "POST pos/:id/sales"]);

export const proxyAllowed = (method: string, path: string[]) =>
  allowed.has(`${method} ${path.map((s) => (/^[0-9a-f]{24}$/i.test(s) ? ":id" : s)).join("/")}`);
