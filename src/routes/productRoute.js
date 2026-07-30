import express from "express";
import { productController } from "../controllers/productController.js";
import {
  verifyToken,
  verifyStaffOrAdmin,
} from "../middlewares/authMiddleware.js";

const router = express.Router();

router.get("/", productController.getProducts);
router.get("/:id", productController.getProductDetails);

router.use(verifyToken, verifyStaffOrAdmin);

router.post("/", productController.createProduct);
router.put("/:id", productController.updateProductDetails);
router.delete("/:id", productController.deleteProduct);
router.put("/:id/restore", productController.restoreProduct);

export const productRoute = router;
