// server/src/routes/userRoute.js
import express from "express";
import multer from "multer";

import {
  verifyToken,
  verifyAdmin,
  verifyStaffOrAdmin,
  verifyActiveCustomer,
} from "../middlewares/authMiddleware.js";
import { ADDRESS_SCHEMA } from "../models/userModel.js";
import { userController } from "../controllers/userController.js";
import { validateBody } from "../middlewares/validationMiddleware.js";

const router = express.Router();

const upload = multer({ storage: multer.memoryStorage() });

router.use(verifyToken);

// ----------------------------------------------------
// KHU VỰC KHÁCH HÀNG (CUSTOMER)
// ----------------------------------------------------
router.put("/cart", userController.syncCart);
router.get("/profile", userController.getProfile);
router.post("/contact", userController.sendContactEmail);

router.put(
  "/profile",
  verifyActiveCustomer,
  upload.single("avatar_file"),
  userController.updateProfile,
);
router.post(
  "/profile/addresses",
  verifyActiveCustomer,
  validateBody(ADDRESS_SCHEMA),
  userController.addAddress,
);
router.put(
  "/profile/addresses/:addressId",
  verifyActiveCustomer,
  validateBody(ADDRESS_SCHEMA),
  userController.updateAddress,
);
router.put(
  "/profile/addresses/:addressId/default",
  verifyActiveCustomer,
  userController.setDefaultAddress,
);
router.delete(
  "/profile/addresses/:addressId",
  verifyActiveCustomer,
  userController.deleteAddress,
);

// ----------------------------------------------------
// KHU VỰC ADMIN & STAFF
// ----------------------------------------------------

// Staff & Admin được xem danh sách và chi tiết
router.get("/admin/all", verifyStaffOrAdmin, userController.getAllUsersAdmin);
router.get("/admin/:id", verifyStaffOrAdmin, userController.getUserByIdAdmin);

router.put("/admin/:id/role", verifyAdmin, userController.updateUserRole);

router.put(
  "/admin/:id/status",
  verifyStaffOrAdmin,
  userController.updateUserStatus,
);

export const userRoute = router;
