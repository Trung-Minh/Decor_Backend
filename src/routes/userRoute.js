// server/src/routes/userRoute.js
import express from "express";

import { ADDRESS_SCHEMA } from "../models/userModel.js";
import { userController } from "../controllers/userController.js";
import { validateBody } from "../middlewares/validationMiddleware.js";
import { verifyToken, verifyAdmin } from "../middlewares/authMiddleware.js";

const router = express.Router();

router.use(verifyToken);

router.post(
  "/profile/addresses",
  validateBody(ADDRESS_SCHEMA),
  userController.addAddress,
);
router.put(
  "/profile/addresses/:addressId",
  validateBody(ADDRESS_SCHEMA),
  userController.updateAddress,
);
router.put(
  "/profile/addresses/:addressId/default",
  userController.setDefaultAddress,
);
router.put("/cart", userController.syncCart);
router.get("/profile", userController.getProfile);
router.put("/profile", userController.updateProfile);
router.delete("/profile/addresses/:addressId", userController.deleteAddress);

router.use(verifyAdmin);
router.get("/admin/all", userController.getAllUsersAdmin);
router.get("/admin/:id", userController.getUserByIdAdmin);
router.put("/admin/:id/role", userController.updateUserRole);
router.put("/admin/:id/status", userController.updateUserStatus);

export const userRoute = router;
