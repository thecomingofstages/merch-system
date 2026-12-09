/**
 * POS API helper. The POS browser never calls apps/server and never holds ADMIN_ACCESS_TOKEN:
 * it calls its own Next.js server at /api/*, which adds the token and forwards the call (F7, D6).
 */
import {
  CreatePosSaleResponse,
  ErrorBody,
  type ErrorCode,
  Pos,
  PosSummary,
  Product,
  Promotion,
  QuoteResponse,
  type CreatePosSaleRequest,
  type QuoteRequest,
} from "@merch/shared";
import { z } from "zod";

export type PosErrorCode = ErrorCode | "UNKNOWN" | "NETWORK";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: PosErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(endpoint: string, schema: z.ZodType<T, z.ZodTypeDef, unknown>, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${endpoint}`, {
      ...init,
      headers: { ...(init.body ? { "Content-Type": "application/json" } : {}) },
    });
  } catch (err) {
    throw new ApiError(0, "NETWORK", err instanceof Error ? err.message : `Network error on ${endpoint}`);
  }
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const body = ErrorBody.safeParse(json);
    if (body.success) throw new ApiError(res.status, body.data.error.code, body.data.error.message);
    throw new ApiError(res.status, "UNKNOWN", `Request to ${endpoint} failed with status ${res.status}`);
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) throw new Error(`Invalid response from ${endpoint}: ${parsed.error.message}`);
  return parsed.data;
}

const post = (body: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(body) });

export const posApi = {
  getPosList: () => request("/admin/pos", z.array(PosSummary)),
  getPos: (id: string) => request(`/admin/pos/${encodeURIComponent(id)}`, Pos),
  getProducts: () => request("/admin/products", z.array(Product)),
  getPromotions: () => request("/admin/promotions", z.array(Promotion)),
  /** The amount to pay always comes from here, never from the browser's own sum. */
  quote: (body: Extract<QuoteRequest, { channel: "POS" }>) => request("/quote", QuoteResponse, post(body)),
  createSale: (posId: string, body: CreatePosSaleRequest) => request(`/pos/${encodeURIComponent(posId)}/sales`, CreatePosSaleResponse, post(body)),
};
