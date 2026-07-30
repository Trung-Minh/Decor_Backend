import express from "express";

import {
  verifyToken,
  verifyStaffOrAdmin,
} from "../middlewares/authMiddleware.js";
import { voucherController } from "../controllers/voucherController.js";

const router = express.Router();

router.use(verifyToken);

router.get("/", voucherController.getAvailableVouchers);
router.post("/apply", voucherController.applyVoucher);

router.use(verifyStaffOrAdmin);

router.post("/", voucherController.createVoucher);
router.get("/admin", voucherController.getAllVouchersAdmin);
router.put("/admin/:id", voucherController.updateVoucher);
router.delete("/admin/:id", voucherController.deleteVoucher);

export const voucherRoute = router;
