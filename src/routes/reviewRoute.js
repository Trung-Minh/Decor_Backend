import express from "express";
import { reviewController } from "../controllers/reviewController.js";
import { verifyToken } from "../middlewares/authMiddleware.js";

const router = express.Router();

router.get("/product/:productId", reviewController.getProductReviews);

router.post("/", verifyToken, reviewController.createReview);

export const reviewRoute = router;
