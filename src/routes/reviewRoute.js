import multer from "multer";
import express from "express";

import {
  verifyToken,
  optionalToken,
  verifyStaffOrAdmin,
} from "../middlewares/authMiddleware.js";
import { reviewController } from "../controllers/reviewController.js";

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

router.get("/:productId", optionalToken, reviewController.getProductReviews);

router.use(verifyToken);

router.post("/", upload.array("images", 5), reviewController.createReview);

router.use(verifyStaffOrAdmin);

router.put("/admin/:id/reply", reviewController.replyToReviewAdmin);
router.get("/admin/all", reviewController.getAllReviewsAdmin);
router.delete("/admin/:id", reviewController.deleteReviewAdmin);

export const reviewRoute = router;
