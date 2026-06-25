// server/src/routes/userRoute.js
import express from "express";
import { userController } from "../controllers/userController.js";
import { verifyToken } from "../middlewares/authMiddleware.js";

const router = express.Router();

// Tất cả các route bên dưới đều bắt buộc phải có Token đăng nhập hợp lệ
router.use(verifyToken);

router.get("/profile", userController.getProfile);
router.put("/profile", userController.updateProfile);

router.post("/profile/addresses", userController.addAddress);
router.put(
  "/profile/addresses/:addressId/default",
  userController.setDefaultAddress,
);

export const userRoute = router;
