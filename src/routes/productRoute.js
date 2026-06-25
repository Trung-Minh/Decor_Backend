// server/src/routes/productRoute.js
import express from "express";
import { productController } from "../controllers/productController.js";

const router = express.Router();

router.get("/", productController.getProducts);
router.get("/:id", productController.getProductDetails);
router.post("/", productController.createProduct);
router.put("/:id", productController.updateProductDetails);
router.delete("/:id", productController.deleteProduct);

export const productRoute = router;
