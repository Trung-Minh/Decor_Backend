// src/routes/brandRoute.js
import express from "express";
import { brandController } from "../controllers/brandController.js";
import {
  verifyToken,
  verifyStaffOrAdmin,
} from "../middlewares/authMiddleware.js";

const router = express.Router();

router.get("/", brandController.getAllBrands);

// Protected routes cho Staff & Admin
router.use(verifyToken, verifyStaffOrAdmin);
router.post("/", brandController.createBrand);
router.put("/:id", brandController.updateBrand);
router.delete("/:id", brandController.deleteBrand);

export const brandRoute = router;
