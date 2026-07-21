import express from "express";
import { voucherController } from "../controllers/voucherController.js";
import { verifyToken, verifyAdmin } from "../middlewares/authMiddleware.js";

const router = express.Router();

router.get("/", verifyToken, voucherController.getAvailableVouchers);
router.post("/apply", verifyToken, voucherController.applyVoucher);
router.post("/", verifyToken, verifyAdmin, voucherController.createVoucher);

export const voucherRoute = router;
