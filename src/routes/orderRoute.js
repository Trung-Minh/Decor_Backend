import express from "express";
import { orderController } from "../controllers/orderController.js";
import { verifyToken } from "../middlewares/authMiddleware.js";

const router = express.Router();

router.post("/webhook/ghn", orderController.ghnWebhook);
router.post("/webhook/momo", orderController.momoWebhook);

router.use(verifyToken);

router.post("/", orderController.createOrder);
router.get("/me", orderController.getMyOrders);
router.patch("/:id/cancel", orderController.cancelOrder);
router.get("/momo-return", orderController.handleMoMoReturn);
router.get("/zalopay-return", orderController.handleZaloPayReturn);
router.post("/shipping-fee", orderController.calculateShippingFee);

export const orderRoute = router;
