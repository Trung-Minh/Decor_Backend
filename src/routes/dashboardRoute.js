// server/src/routes/dashboardRoute.js
import express from "express";

import {
  verifyToken,
  verifyStaffOrAdmin,
} from "../middlewares/authMiddleware.js";
import { dashboardController } from "../controllers/dashboardController.js";

const router = express.Router();

router.use(verifyToken, verifyStaffOrAdmin);

router.get("/stats", dashboardController.getStats);

export const dashboardRoute = router;
