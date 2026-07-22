// server/src/routes/productRoute.js
import express from "express";
import { productController } from "../controllers/productController.js";
import { verifyToken, verifyAdmin } from "../middlewares/authMiddleware.js";

const router = express.Router();

router.get("/", productController.getProducts);
router.get("/:id", productController.getProductDetails);

router.use(verifyToken, verifyAdmin);

router.post("/", productController.createProduct);
router.put("/:id", productController.updateProductDetails);
router.delete("/:id", productController.deleteProduct);

export const productRoute = router;
