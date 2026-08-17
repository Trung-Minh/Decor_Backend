// server/src/controllers/userController.js
import axios from "axios";

import { userModel } from "../models/userModel.js";
import { orderModel } from "../models/orderModel.js";
import { cloudinaryService } from "../services/cloudinaryService.js";

const getProfile = async (req, res) => {
  try {
    const user = await userModel.findById(req.user._id);
    if (!user)
      return res.status(404).json({ message: "Không tìm thấy người dùng." });

    delete user.password_hash;
    res.status(200).json(user);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const updateProfile = async (req, res) => {
  try {
    const { fullname, phone } = req.body;
    let avatar_url = req.body.avatar_url;

    if (req.file) {
      avatar_url = await cloudinaryService.uploadFromBuffer(
        req.file.buffer,
        "kathode_avatars",
      );
    }

    const updatedUser = await userModel.updateProfile(req.user._id, {
      fullname,
      phone,
      avatar_url,
    });

    delete updatedUser.password_hash;
    res
      .status(200)
      .json({ message: "Cập nhật hồ sơ thành công", user: updatedUser });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const addAddress = async (req, res) => {
  try {
    const updatedUser = await userModel.addAddress(req.user._id, req.body);
    res.status(201).json({ message: "Đã thêm địa chỉ mới", user: updatedUser });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const updateAddress = async (req, res) => {
  try {
    const { addressId } = req.params;
    const updatedUser = await userModel.updateAddress(
      req.user._id,
      addressId,
      req.body,
    );

    if (!updatedUser)
      return res.status(404).json({ message: "Không tìm thấy địa chỉ!" });

    res
      .status(200)
      .json({ message: "Cập nhật địa chỉ thành công", user: updatedUser });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const deleteAddress = async (req, res) => {
  try {
    const { addressId } = req.params;
    const updatedUser = await userModel.deleteAddress(req.user._id, addressId);

    res
      .status(200)
      .json({ message: "Đã xóa địa chỉ thành công", user: updatedUser });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const setDefaultAddress = async (req, res) => {
  try {
    const { addressId } = req.params;
    const updatedUser = await userModel.setDefaultAddress(
      req.user._id,
      addressId,
    );

    res
      .status(200)
      .json({ message: "Đã cập nhật địa chỉ mặc định", user: updatedUser });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const syncCart = async (req, res) => {
  try {
    const payload = req.body;
    const updatedUser = await userModel.syncCart(req.user._id, payload);

    res.status(200).json({
      message: "Cập nhật giỏ hàng thành công",
      cart_items: updatedUser?.cart_items || [],
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Lấy tất cả người dùng
const getAllUsersAdmin = async (req, res) => {
  try {
    const users = await userModel.getAllUsers();
    res.status(200).json(users);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Lấy chi tiết user + lịch sử mua hàng
const getUserByIdAdmin = async (req, res) => {
  try {
    const { id } = req.params;

    // Lấy thông tin user
    const user = await userModel.findById(id);
    if (!user) {
      return res.status(404).json({ message: "Không tìm thấy người dùng!" });
    }

    // Bảo mật: Xóa các trường không cần thiết
    delete user.password_hash;
    delete user.refresh_token;

    // Lấy thêm toàn bộ lịch sử mua hàng của user này
    const orders = await orderModel.getOrdersByUserId(id);

    // Gộp data trả về
    res.status(200).json({ ...user, orders });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Phân quyền
const updateUserRole = async (req, res) => {
  try {
    const { id } = req.params;
    const { role } = req.body;
    const currentUserId = req.user._id;

    if (!["customer", "staff", "admin"].includes(role)) {
      return res.status(400).json({ message: "Quyền không hợp lệ!" });
    }

    // 1. Không tự đổi quyền của chính mình
    if (id === currentUserId) {
      return res
        .status(403)
        .json({ message: "Bạn không thể tự thay đổi quyền của chính mình!" });
    }

    // 2. Không được cấp quyền admin cho bất kỳ ai
    if (role === "admin") {
      return res.status(403).json({
        message:
          "Hệ thống không cho phép cấp quyền Quản trị viên mới từ Dashboard!",
      });
    }

    const targetUser = await userModel.findById(id);
    if (!targetUser) {
      return res.status(404).json({ message: "Không tìm thấy người dùng!" });
    }

    // 3. Không được hạ quyền của một Admin khác
    if (targetUser.role === "admin") {
      return res.status(403).json({
        message: "Bạn không thể thay đổi quyền của một Quản trị viên khác!",
      });
    }

    const updatedUser = await userModel.updateUserRole(id, role);
    delete updatedUser.password_hash;
    res
      .status(200)
      .json({ message: "Cập nhật phân quyền thành công!", user: updatedUser });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Khóa/Mở khóa tài khoản
const updateUserStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const currentUser = req.user;

    if (!["active", "inactive", "banned"].includes(status)) {
      return res.status(400).json({ message: "Trạng thái không hợp lệ!" });
    }

    // 1. Không tự khóa hoặc đổi trạng thái của chính mình
    if (id === currentUser._id) {
      return res.status(403).json({
        message: "Bạn không thể tự thay đổi trạng thái của chính mình!",
      });
    }

    const targetUser = await userModel.findById(id);
    if (!targetUser) {
      return res.status(404).json({ message: "Không tìm thấy người dùng!" });
    }

    // 2. Không một ai (kể cả Admin) được phép khóa Admin khác
    if (targetUser.role === "admin") {
      return res.status(403).json({
        message: "Không thể vô hiệu hóa hoặc khóa tài khoản của Quản trị viên!",
      });
    }

    // 3. Nếu người bấm là Staff, mục tiêu bắt buộc phải là Customer (Không được đụng tới Staff khác)
    if (currentUser.role === "staff" && targetUser.role !== "customer") {
      return res.status(403).json({
        message: "Nhân viên chỉ có quyền thay đổi trạng thái của Khách hàng!",
      });
    }

    const updatedUser = await userModel.updateUserStatus(id, status);
    delete updatedUser.password_hash;
    res
      .status(200)
      .json({ message: "Cập nhật trạng thái thành công!", user: updatedUser });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const sendContactEmail = async (req, res) => {
  try {
    const { name, phone, email, message } = req.body;

    if (!name || !phone || !email || !message) {
      return res
        .status(400)
        .json({ message: "Vui lòng cung cấp đầy đủ thông tin!" });
    }

    await axios.post(
      "https://api.brevo.com/v3/smtp/email",
      {
        sender: {
          name: "KaThoDe Decor",
          email: process.env.EMAIL_USER,
        },
        to: [
          {
            email: process.env.EMAIL_USER,
            name: "Ban Quản Trị KaThoDe",
          },
        ],
        replyTo: {
          email: email,
          name: name,
        },
        subject: `[KaThoDe] Yêu cầu hỗ trợ từ khách hàng: ${name}`,
        htmlContent: `
          <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
            <h3 style="color: #f97316;">Xin chào, bạn có một yêu cầu hỗ trợ mới từ Website!</h3>
            <p><strong>Khách hàng:</strong> ${name}</p>
            <p><strong>Số điện thoại:</strong> ${phone}</p>
            <p><strong>Email:</strong> ${email}</p>
            <p><strong>Nội dung chi tiết:</strong></p>
            <div style="background-color: #f5f5f5; padding: 15px; border-left: 4px solid #f97316; border-radius: 5px; margin-top: 10px;">
              ${message.replace(/\n/g, "<br>")}
            </div>
          </div>
        `,
      },
      {
        headers: {
          "api-key": process.env.BREVO_API_KEY,
          "Content-Type": "application/json",
          accept: "application/json",
        },
      },
    );

    res.status(200).json({ message: "Đã gửi tin nhắn liên hệ thành công!" });
  } catch (error) {
    console.error(
      "Lỗi gửi mail liên hệ qua Brevo:",
      error.response?.data || error.message,
    );
    res.status(500).json({
      message:
        error.response?.data?.message ||
        "Có lỗi xảy ra khi gửi tin nhắn, vui lòng thử lại sau!",
    });
  }
};

export const userController = {
  addAddress,
  getProfile,
  getAllUsersAdmin,
  getUserByIdAdmin,
  updateProfile,
  updateAddress,
  updateUserRole,
  updateUserStatus,
  setDefaultAddress,
  syncCart,
  deleteAddress,
  sendContactEmail,
};
