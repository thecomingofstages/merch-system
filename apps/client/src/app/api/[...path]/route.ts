/**
 * The shop's browser calls /api/*; this forwards each call to apps/server. The session cookie
 * then belongs to the shop's own address, so the browser sends it on every call, wherever the
 * shop runs (a custom domain, workers.dev, localhost). Called directly, apps/server on another
 * site never got the cookie back (SameSite=Lax), and placing an order came back "signed out".
 * CSRF stays with apps/server: it checks the forwarded Origin on every cookie route.
 * Orders are limited per network here (D23): only the shop sees the buyer's address; apps/server
 * sees the shop's.
 */
import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { NextRequest } from "next/server";

const fail = (status: number, code: string, message: string) => Response.json({ error: { code, message } }, { status });
const FORWARDED = ["content-type", "cookie", "origin"];

async function forward(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  if (path.some((s) => s === ".." || s === ".")) return fail(404, "NOT_FOUND", "Not found");
  if (req.method === "POST" && isOrders(path) && !(await underOrderLimit(req))) {
    return fail(429, "RATE_LIMITED", "Too many orders from this network, try again later");
  }
  const base = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/+$/, "");
  if (!base) return fail(500, "INTERNAL", "Set NEXT_PUBLIC_API_URL to apps/server's address");

  const headers = new Headers();
  for (const name of FORWARDED) {
    const value = req.headers.get(name);
    if (value) headers.set(name, value);
  }
  let res: Response;
  try {
    res = await fetch(`${base}/${path.map(encodeURIComponent).join("/")}${req.nextUrl.search}`, {
      method: req.method,
      headers,
      body: req.method === "GET" ? undefined : await req.arrayBuffer(),
      cache: "no-store",
      redirect: "manual",
    });
  } catch {
    return fail(502, "UNAVAILABLE", "Cannot reach the shop's server");
  }
  const out = new Headers({ "Content-Type": res.headers.get("content-type") ?? "application/json" });
  for (const cookie of res.headers.getSetCookie()) out.append("Set-Cookie", cookie); // the session, now on the shop's address
  return new Response(res.body, { status: res.status, headers: out });
}

// Express matches paths without case or a trailing slash, so this must too.
const isOrders = (path: string[]) => path.filter(Boolean).join("/").toLowerCase() === "orders";

/**
 * shortcut: Cloudflare's limiter counts per location, and only per minute; many buyers on one
 * mobile network (CGNAT) share an address, hence 5 a minute, not a few an hour. Calls straight to
 * apps/server skip it; add a check there with a shared secret if that is ever abused.
 */
async function underOrderLimit(req: NextRequest): Promise<boolean> {
  let limiter: RateLimit | undefined;
  try {
    limiter = getCloudflareContext().env.ORDER_LIMIT;
  } catch {
    return true; // outside Workers (tests, next dev without bindings)
  }
  const ip = req.headers.get("cf-connecting-ip");
  if (!limiter || !ip) return true;
  return (await limiter.limit({ key: ip })).success;
}

export { forward as GET, forward as POST };
