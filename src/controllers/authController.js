import axios from "axios";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";

import nodemailer from "nodemailer";

import { ObjectId } from "mongodb";

import { GET_DB } from "../config/mongodb.js";
import { COLLECTIONS } from "../utils/constants.js";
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
    { expiresIn: "15m" },
  );
  const refreshToken = jwt.sign({ _id: user._id }, process.env.JWT_SECRET, {
    expiresIn: "1d",
  });
  return { accessToken, refreshToken };
};

// Google Callback
const googleCallback = async (req, res) => {
  const user = req.user;

  // 🛠️ GIẢI PHÁP LOCAL/DEPLOY: Luôn lấy từ env, nếu quên cấu hình thì tự động fallback về localhost
  const clientURL = process.env.CLIENT_URL || "http://localhost:5173";

  if (user.status === "banned") {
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

    // 🛠️ FIX BUG SẬP SERVER: Phải tìm user trong Database trước rồi mới kiểm tra status
    const user = await userModel.findById(decoded._id);

    if (!user || user.refresh_token !== refreshToken) {
      return res
        .status(403)
        .json({ message: "Refresh Token không hợp lệ hoặc đã bị thu hồi!" });
    }

    // Kiểm tra trạng thái tài khoản khi làm mới Token
    if (user.status === "banned") {
      return res.status(403).json({
        message:
          "Tài khoản của bạn đã bị khóa, không thể gia hạn phiên đăng nhập!",
      });
    }

    // Cấp phát lại cặp Token mới
    const tokens = generateTokens(user);
    await userModel.updateRefreshToken(user._id, tokens.refreshToken);

    res.status(200).json(tokens);
  } catch (error) {
    res.status(403).json({ message: "Refresh Token đã hết hạn!" });
  }
};

// const forgotPassword = async (req, res) => {
//   try {
//     const { email } = req.body;

//     const user = await userModel.findByEmail(email);
//     if (!user) {
//       return res
//         .status(404)
//         .json({ message: "Không tìm thấy tài khoản với Email này!" });
//     }

//     if (!user.password_hash) {
//       return res.status(400).json({
//         message: "Tài khoản này đăng nhập bằng Google, không thể đổi mật khẩu!",
//       });
//     }

//     // Tạo token sống trong 15 phút
//     const resetToken = jwt.sign(
//       { _id: user._id, email: user.email },
//       process.env.JWT_SECRET,
//       { expiresIn: "15m" },
//     );

//     // Cấu hình Nodemailer gửi mail
//     const transporter = nodemailer.createTransport({
//       service: "gmail",
//       auth: {
//         user: process.env.EMAIL_USER,
//         pass: process.env.EMAIL_PASS,
//       },
//     });

//     const clientURL = process.env.CLIENT_URL || "http://localhost:5173";
//     const resetLink = `${clientURL}/reset-password?token=${resetToken}`;

//     await transporter.sendMail({
//       from: `"KaThoDe Decor" <${process.env.EMAIL_USER}>`,
//       to: email,
//       subject: "Khôi phục mật khẩu tài khoản KaThoDe",
//       html: `
//         <h3>Xin chào ${user.fullname},</h3>
//         <p>Chúng tôi nhận được yêu cầu khôi phục mật khẩu cho tài khoản của bạn.</p>
//         <p>Vui lòng click vào nút bên dưới để đặt lại mật khẩu (Liên kết này chỉ có hiệu lực trong 15 phút):</p>
//         <a href="${resetLink}" style="display:inline-block; padding:10px 20px; color:#fff; background-color:#f97316; text-decoration:none; border-radius:5px;">Đặt lại mật khẩu</a>
//         <p>Nếu bạn không yêu cầu, vui lòng bỏ qua email này.</p>
//       `,
//     });

//     res.status(200).json({ message: "Đã gửi email khôi phục thành công!" });
//   } catch (error) {
//     res.status(500).json({ message: error.message });
//   }
// };

const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;

    const user = await userModel.findByEmail(email);
    if (!user) {
      return res
        .status(404)
        .json({ message: "Không tìm thấy tài khoản với email này!" });
    }

    const resetToken = jwt.sign(
      { _id: user._id, email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: "15m" },
    );

    const frontendURL = process.env.CLIENT_URL || "http://localhost:5173";
    const resetLink = `${frontendURL}/reset-password?token=${resetToken}`;

    await axios.post(
      "https://api.brevo.com/v3/smtp/email",
      {
        sender: {
          name: "KaThoDe Decor",
          email: process.env.EMAIL_USER,
        },
        to: [{ email: email }],
        subject: "[KaThoDe] Khôi phục mật khẩu tài khoản",
        htmlContent: `
          <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
            <h3>Xin chào ${user.fullname || "bạn"},</h3>
            <p>Bạn vừa yêu cầu khôi phục mật khẩu tại website KaThoDe Decor.</p>
            <p>Vui lòng click vào nút bên dưới để đặt lại mật khẩu. Link sẽ hết hạn sau 15 phút.</p>
            <br/>
            <a href="${resetLink}" style="display: inline-block; padding: 12px 24px; color: #fff; background-color: #f97316; text-decoration: none; border-radius: 6px; font-weight: bold;">
              Đặt lại mật khẩu ngay
            </a>
            <br/><br/>
            <p>Nếu nút bấm không hoạt động, bạn có thể copy đường dẫn sau: <br> ${resetLink}</p>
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

    res.status(200).json({
      message: "Đã gửi email khôi phục thành công! Vui lòng kiểm tra hộp thư.",
    });
  } catch (error) {
    console.error("Lỗi gửi mail Brevo:", error.response?.data || error.message);
    res
      .status(500)
      .json({ message: "Lỗi dịch vụ gửi mail, vui lòng thử lại sau!" });
  }
};

const resetPassword = async (req, res) => {
  try {
    const { token, newPassword } = req.body;

    if (!token || !newPassword) {
      return res.status(400).json({ message: "Dữ liệu không hợp lệ!" });
    }

    // Giải mã token xem còn hạn không
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Hash mật khẩu mới
    const saltRounds = 10;
    const newPasswordHash = await bcrypt.hash(newPassword, saltRounds);

    await GET_DB()
      .collection(COLLECTIONS.USERS)
      .updateOne(
        { _id: new ObjectId(decoded._id) },
        { $set: { password_hash: newPasswordHash } },
      );

    res.status(200).json({ message: "Đặt lại mật khẩu thành công!" });
  } catch (error) {
    if (error.name === "TokenExpiredError") {
      return res
        .status(403)
        .json({ message: "Liên kết đã hết hạn, vui lòng gửi lại yêu cầu!" });
    }
    res.status(500).json({ message: "Token không hợp lệ hoặc lỗi server!" });
  }
};

export const authController = {
  register,
  login,
  googleCallback,
  refreshToken,
  forgotPassword,
  resetPassword,
};
