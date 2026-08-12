import express from "express";
import { authController } from "../controllers/authController.js";
import passport from "../config/passport.js";

const router = express.Router();

const frontendURL = process.env.CLIENT_URL || "http://localhost:5173";

router.post("/register", authController.register);
router.post("/login", authController.login);
router.post("/refresh-token", authController.refreshToken);

// Mở luồng Google OAuth
router.get(
  "/google",
  passport.authenticate("google", {
    scope: ["profile", "email"],
    session: false,
  }),
);

// Callback nhận kết quả từ Google
router.get(
  "/google/callback",
  passport.authenticate("google", {
    failureRedirect: `${frontendURL}/login`,
    session: false,
  }),
  authController.googleCallback,
);

// Quên mật khẩu
router.post("/forgot-password", authController.forgotPassword);
router.post("/reset-password", authController.resetPassword);

export const authRoute = router;
