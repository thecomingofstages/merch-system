/** POST /orders (S5): with the buyer's session (S6), or without one and the email typed by hand (D23). */
import { CreateOrderRequest } from "@merch/shared";
import type { RequestHandler } from "express";
import { createOrder } from "../helpers/order.helper";
import { getConfig } from "../utils/config";
import { withModels } from "../utils/models";

export const OrderController = {
  create: (async (req, res) => {
    const body = CreateOrderRequest.parse(req.body);
    const config = getConfig(req);
    res.status(201).json(await withModels(req, (m, db) => createOrder(m, db, res.locals.user_id, body, config)));
  }) satisfies RequestHandler,
};
