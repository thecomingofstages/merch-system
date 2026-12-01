import { Router } from "express";
import { OrderController } from "../controllers/order.controller";
import { OptionalSession, SameOriginJson } from "../middleware/Session";

export const orderRoute = Router();

// Signed in or not (D23); the shop's /api proxy limits how many orders one network sends.
orderRoute.post("/orders", SameOriginJson, OptionalSession, OrderController.create);
