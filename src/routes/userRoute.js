// server/src/routes/userRoute.js
import express from "express";
import { userController } from "../controllers/userController.js";
import { verifyToken } from "../middlewares/authMiddleware.js";
import { validateBody } from "../middlewares/validationMiddleware.js";
import { ADDRESS_SCHEMA } from "../models/userModel.js";

const router = express.Router();

// Tất cả các route bên dưới đều bắt buộc phải có Token đăng nhập hợp lệ
router.use(verifyToken);

router.get("/profile", userController.getProfile);
router.put("/profile", userController.updateProfile);

router.post(
  "/profile/addresses",
  verifyToken,
  validateBody(ADDRESS_SCHEMA),
  userController.addAddress,
);

router.put(
  "/profile/addresses/:addressId",
  verifyToken,
  validateBody(ADDRESS_SCHEMA),
  userController.updateAddress,
);

router.delete("/profile/addresses/:addressId", userController.deleteAddress);

router.put(
  "/profile/addresses/:addressId/default",
  userController.setDefaultAddress,
);

router.put("/cart", userController.syncCart);

export const userRoute = router;
