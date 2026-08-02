import express from "express";
import multer from "multer";
import { productController } from "../controllers/productController.js";
import {
  verifyToken,
  verifyStaffOrAdmin,
} from "../middlewares/authMiddleware.js";

const router = express.Router();

const upload = multer({ storage: multer.memoryStorage() });

router.get("/", productController.getProducts);
router.get("/:id", productController.getProductDetails);
router.post(
  "/search/image",
  upload.single("image"),
  productController.searchByImage,
);

router.use(verifyToken, verifyStaffOrAdmin);

router.post(
  "/",
  upload.array("image_files", 10),
  productController.createProduct,
);
router.put(
  "/:id",
  upload.array("image_files", 10),
  productController.updateProductDetails,
);

router.delete("/:id", productController.deleteProduct);
router.patch("/:id/restore", productController.restoreProduct);

export const productRoute = router;
