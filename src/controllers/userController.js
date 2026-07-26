// server/src/controllers/userController.js
import { userModel } from "../models/userModel.js";
import { orderModel } from "../models/orderModel.js";

const getProfile = async (req, res) => {
  try {
    const user = await userModel.findById(req.user._id);
    if (!user)
      return res.status(404).json({ message: "Không tìm thấy người dùng." });

    delete user.password_hash; // Bảo mật: không trả về password
    res.status(200).json(user);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const updateProfile = async (req, res) => {
  try {
    const { fullname, phone, avatar_url } = req.body;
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

    if (!["customer", "staff", "admin"].includes(role)) {
      return res.status(400).json({ message: "Quyền không hợp lệ!" });
    }

    const updatedUser = await userModel.updateUserRole(id, role);
    if (!updatedUser) {
      return res.status(404).json({ message: "Không tìm thấy người dùng!" });
    }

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

    if (!["active", "inactive", "banned"].includes(status)) {
      return res.status(400).json({ message: "Trạng thái không hợp lệ!" });
    }

    const updatedUser = await userModel.updateUserStatus(id, status);
    if (!updatedUser) {
      return res.status(404).json({ message: "Không tìm thấy người dùng!" });
    }

    delete updatedUser.password_hash;
    res
      .status(200)
      .json({ message: "Cập nhật trạng thái thành công!", user: updatedUser });
  } catch (error) {
    res.status(500).json({ message: error.message });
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
};
