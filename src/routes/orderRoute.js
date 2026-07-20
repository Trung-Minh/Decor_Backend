import express from "express";
import { orderController } from "../controllers/orderController.js";
import { verifyToken } from "../middlewares/authMiddleware.js";

const router = express.Router();

router.post("/shipping-fee", verifyToken, orderController.calculateShippingFee);
router.post("/", verifyToken, orderController.createOrder);
router.post("/webhook/momo", orderController.momoWebhook);
router.post("/webhook/ghn", orderController.ghnWebhook);

router.get("/me", verifyToken, orderController.getMyOrders);
router.patch("/:id/cancel", verifyToken, orderController.cancelOrder);

export const orderRoute = router;
