import express from "express";
import { orderController } from "../controllers/orderController.js";
import { verifyToken } from "../middlewares/authMiddleware.js";

const router = express.Router();

router.post("/shipping-fee", verifyToken, orderController.calculateShippingFee);
router.post("/", verifyToken, orderController.createOrder);
router.post("/webhook/momo", orderController.momoWebhook);

export const orderRoute = router;
