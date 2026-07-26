import express from "express";
import { promotionController } from "../controllers/promotionController.js";
import {
  verifyToken,
  verifyStaffOrAdmin,
} from "../middlewares/authMiddleware.js";

const router = express.Router();

router.get("/", promotionController.getPromotions);

router.use(verifyToken, verifyStaffOrAdmin);

router.post("/", promotionController.createPromotion);
router.put("/:id", promotionController.updatePromotion);
router.delete("/:id", promotionController.deletePromotion);

export const promotionRoute = router;
