import express from "express";
import { reviewController } from "../controllers/reviewController.js";
import {
  verifyToken,
  verifyStaffOrAdmin,
} from "../middlewares/authMiddleware.js";

const router = express.Router();

router.get("/:productId", reviewController.getProductReviews);

router.use(verifyToken, verifyStaffOrAdmin);

router.post("/", reviewController.createReview);
router.put("/admin/:id/reply", reviewController.replyToReviewAdmin);
router.get("/admin/all", reviewController.getAllReviewsAdmin);
router.delete("/admin/:id", reviewController.deleteReviewAdmin);

export const reviewRoute = router;
