// server/src/middlewares/authMiddleware.js
import jwt from "jsonwebtoken";
import { userModel } from "../models/userModel.js";

export const optionalToken = (req, res, next) => {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];

  if (!token) {
    req.user = null;
    return next();
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
  } catch (error) {
    req.user = null;
  }

  next();
};

export const verifyToken = (req, res, next) => {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];

  if (!token) {
    return res.status(401).json({ message: "Không tìm thấy Access Token!" });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch (error) {
    if (error.name === "TokenExpiredError") {
      return res.status(401).json({ message: "Token đã hết hạn!" });
    }
    return res.status(401).json({ message: "Token không hợp lệ!" });
  }
};

export const verifyActiveCustomer = async (req, res, next) => {
  try {
    const currentUser = await userModel.findById(req.user._id);

    if (!currentUser) {
      return res
        .status(404)
        .json({ message: "Tài khoản không tồn tại!", forceLogout: true });
    }
    if (currentUser.status === "banned") {
      return res
        .status(403)
        .json({ message: "Tài khoản của bạn đã bị khóa!", forceLogout: true });
    }
    if (currentUser.status === "inactive") {
      return res.status(403).json({
        message:
          "Tài khoản đang bị vô hiệu hóa, không thể thực hiện thao tác này!",
      });
    }
    next();
  } catch (error) {
    return res
      .status(500)
      .json({ message: "Lỗi kiểm tra trạng thái tài khoản!" });
  }
};

export const verifyAdmin = (req, res, next) => {
  verifyToken(req, res, async () => {
    try {
      const currentUser = await userModel.findById(req.user._id);

      if (!currentUser)
        return res
          .status(404)
          .json({ message: "Tài khoản không tồn tại!", forceLogout: true });
      if (currentUser.status === "banned")
        return res.status(403).json({
          message: "Tài khoản của bạn đã bị khóa!",
          forceLogout: true,
        });

      if (currentUser.role === "admin") {
        req.user.role = currentUser.role;
        next();
      } else {
        return res.status(403).json({
          message: "Quyền truy cập hết hạn, hệ thống đã đăng xuất!",
          forceLogout: true,
        });
      }
    } catch (error) {
      return res.status(500).json({ message: "Lỗi xác thực quyền truy cập!" });
    }
  });
};

export const verifyStaffOrAdmin = (req, res, next) => {
  verifyToken(req, res, async () => {
    try {
      const currentUser = await userModel.findById(req.user._id);

      if (!currentUser)
        return res
          .status(404)
          .json({ message: "Tài khoản không tồn tại!", forceLogout: true });
      if (currentUser.status === "banned")
        return res.status(403).json({
          message: "Tài khoản của bạn đã bị khóa!",
          forceLogout: true,
        });

      if (currentUser.role === "admin" || currentUser.role === "staff") {
        if (currentUser.status === "inactive" && req.method !== "GET") {
          return res.status(403).json({
            message:
              "Tài khoản của bạn đang bị vô hiệu hóa. Bạn chỉ có quyền XEM dữ liệu!",
          });
        }

        req.user.role = currentUser.role;
        next();
      } else {
        return res.status(403).json({
          message: "Quyền truy cập hết hạn, hệ thống đã đăng xuất!",
          forceLogout: true,
        });
      }
    } catch (error) {
      return res.status(500).json({ message: "Lỗi xác thực quyền truy cập!" });
    }
  });
};
