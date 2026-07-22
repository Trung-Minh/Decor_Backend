import express from "express";
import { voucherController } from "../controllers/voucherController.js";
import { verifyToken, verifyAdmin } from "../middlewares/authMiddleware.js";

const router = express.Router();

router.use(verifyToken);

router.get("/", voucherController.getAvailableVouchers);
router.post("/apply", voucherController.applyVoucher);
router.post("/", verifyAdmin, voucherController.createVoucher);

export const voucherRoute = router;
