import express from "express";
import { orderController } from "../controllers/orderController.js";
import {
  verifyToken,
  verifyStaffOrAdmin,
  verifyActiveCustomer,
} from "../middlewares/authMiddleware.js";

const router = express.Router();

router.post("/webhook/ghn", orderController.ghnWebhook);
router.post("/webhook/momo", orderController.momoWebhook);

router.use(verifyToken);

router.post("/", verifyActiveCustomer, orderController.createOrder);
router.get("/me", orderController.getMyOrders);
router.patch("/:id/cancel", orderController.cancelOrder);
router.get("/momo-return", orderController.handleMoMoReturn);
router.get("/zalopay-return", orderController.handleZaloPayReturn);
router.post("/shipping-fee", orderController.calculateShippingFee);

router.use(verifyStaffOrAdmin);

router.get("/admin/all", orderController.getAllOrdersAdmin);
router.get("/admin/:id", orderController.getOrderByIdAdmin);
router.put("/admin/:id/status", orderController.updateOrderStatus);

export const orderRoute = router;
