// server/src/routes/categoryRoute.js
import express from "express";
import { categoryController } from "../controllers/categoryController.js";
import { verifyToken, verifyAdmin } from "../middlewares/authMiddleware.js";

const router = express.Router();

// Public route cho trang chủ
router.get("/", categoryController.getAllCategories);

router.use(verifyToken, verifyAdmin);
router.post("/", categoryController.createCategory);
router.put("/:id", categoryController.updateCategory);
router.delete("/:id", categoryController.deleteCategory);

export const categoryRoute = router;
