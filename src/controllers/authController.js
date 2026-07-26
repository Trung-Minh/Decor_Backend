import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { userModel } from "../models/userModel.js";

// Đăng ký thường
const register = async (req, res) => {
  try {
    const { email, password, fullname, phone } = req.body;

    const existingUser = await userModel.findByEmail(email);
    if (existingUser)
      return res.status(400).json({ message: "Email đã được sử dụng!" });

    const saltRounds = 10;
    const password_hash = await bcrypt.hash(password, saltRounds);

    const newUser = { email, password_hash, fullname, phone, role: "customer" };
    await userModel.createNew(newUser);

    res.status(201).json({ message: "Đăng ký tài khoản thành công." });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Đăng nhập thường
const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await userModel.findByEmail(email);
    if (!user)
      return res
        .status(404)
        .json({ message: "Tài khoản hoặc mật khẩu không chính xác!" });

    if (!user.password_hash)
      return res.status(400).json({
        message:
          "Tài khoản này được liên kết với Google. Vui lòng đăng nhập bằng Google!",
      });

    const validPassword = await bcrypt.compare(password, user.password_hash);
    if (!validPassword)
      return res
        .status(401)
        .json({ message: "Tài khoản hoặc mật khẩu không chính xác!" });

    if (user.status === "banned") {
      return res.status(403).json({
        message: "Tài khoản của bạn đã bị khóa! Vui lòng liên hệ hỗ trợ.",
      });
    }
    if (user.status === "inactive") {
      return res
        .status(403)
        .json({ message: "Tài khoản của bạn hiện đang vô hiệu hóa!" });
    }

    if (!user.password_hash)
      return res.status(400).json({
        message:
          "Tài khoản này được liên kết với Google. Vui lòng đăng nhập bằng Google!",
      });

    const tokens = generateTokens(user);

    await userModel.updateRefreshToken(user._id, tokens.refreshToken);

    const userClean = {
      _id: user._id,
      email: user.email,
      fullname: user.fullname,
      role: user.role,
      avatar_url: user.avatar_url,
      cart_items: user.cart_items || [],
    };

    delete user.password_hash;

    res.status(200).json({
      message: "Đăng nhập thành công",
      user: userClean,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const generateTokens = (user) => {
  // Access Token: Sống 15 phút, chứa nhiều thông tin để UI hiển thị
  // Refresh Token: Sống 1 ngày
  const accessToken = jwt.sign(
    {
      _id: user._id,
      email: user.email,
      role: user.role,
      fullname: user.fullname,
      avatar_url: user.avatar_url,
    },
    process.env.JWT_SECRET,
    { expiresIn: "100d" },
  );
  const refreshToken = jwt.sign({ _id: user._id }, process.env.JWT_SECRET, {
    expiresIn: "100d",
  });
  return { accessToken, refreshToken };
};

// Google Callback (Sau khi Google xác thực xong, sinh Token và Redirect về Client)
const googleCallback = async (req, res) => {
  const user = req.user;
  const clientURL = process.env.CLIENT_URL;

  if (user.status === "banned" || user.status === "inactive") {
    return res.redirect(`${clientURL}/login?error=account_locked`);
  }

  // Tạo 2 Token
  const tokens = generateTokens(user);
  await userModel.updateRefreshToken(user._id, tokens.refreshToken);

  const userClean = {
    _id: user._id,
    email: user.email,
    fullname: user.fullname,
    role: user.role,
    avatar_url: user.avatar_url,
  };
  const userString = encodeURIComponent(JSON.stringify(userClean));

  // Redirect mang theo CẢ 2 TOKEN
  res.redirect(
    `${clientURL}/login?accessToken=${tokens.accessToken}&refreshToken=${tokens.refreshToken}&user=${userString}`,
  );
};

const refreshToken = async (req, res) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken)
      return res.status(401).json({ message: "Không tìm thấy Refresh Token!" });

    // Giải mã Refresh Token
    const decoded = jwt.verify(refreshToken, process.env.JWT_SECRET);

    // Kiểm tra trạng thái tài khoản khi làm mới Token
    if (user.status === "banned" || user.status === "inactive") {
      return res.status(403).json({
        message:
          "Tài khoản của bạn đã bị khóa, không thể gia hạn phiên đăng nhập!",
      });
    }

    // Tìm user và đối chiếu Token trong DB xem có khớp/bị thu hồi chưa
    const user = await userModel.findById(decoded._id);
    if (!user || user.refresh_token !== refreshToken) {
      return res
        .status(403)
        .json({ message: "Refresh Token không hợp lệ hoặc đã bị thu hồi!" });
    }

    // Cấp phát lại cặp Token mới
    const tokens = generateTokens(user);
    await userModel.updateRefreshToken(user._id, tokens.refreshToken);

    res.status(200).json(tokens);
  } catch (error) {
    res.status(403).json({ message: "Refresh Token đã hết hạn!" });
  }
};

export const authController = {
  register,
  login,
  googleCallback,
  refreshToken,
};
