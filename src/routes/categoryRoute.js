// server/src/routes/categoryRoute.js
import express from "express";
import { categoryController } from "../controllers/categoryController.js";
import { verifyAdmin } from "../middlewares/authMiddleware.js";

const router = express.Router();

// Public route cho trang chủ
router.get("/", categoryController.getAllCategories);

router.post("/", verifyAdmin, categoryController.createCategory);
router.put("/:id", verifyAdmin, categoryController.updateCategory);
router.delete("/:id", verifyAdmin, categoryController.deleteCategory);

export const categoryRoute = router;
