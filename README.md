# ⚙️ KaThoDe Decor - Backend RESTful API

Chào mừng bạn đến với kho lưu trữ mã nguồn Backend của dự án **KaThoDe Decor**. Đây là hệ thống máy chủ cung cấp các RESTful API phục vụ cho nền tảng thương mại điện tử chuyên cung cấp đồ trang trí nội thất.

Hệ thống được thiết kế theo mô hình kiến trúc MVC (Model - View - Controller), kết hợp với Native MongoDB Driver (thay vì Mongoose) để tối ưu hóa triệt để tốc độ truy vấn bằng Aggregation Pipeline, đáp ứng khả năng mở rộng cao.

---

## 🌐 Trải nghiệm trực tiếp (Live Demo)

Hệ thống Frontend hiện đang được triển khai trực tiếp trên môi trường thực tế:

- **🔗 Website:** [https://kathode-decor.vercel.app/](https://kathode-decor.vercel.app/)
- **✨ Các tính năng Backend hỗ trợ:**
  - **Xử lý Dữ liệu:** Quản lý kho hàng, sản phẩm, đánh giá và người dùng.
  - **Tích hợp API:** Tự động tính phí vận chuyển với GHN, Thanh toán trực tuyến với ZaloPay.
  - **Xác thực an toàn:** Đăng nhập, Đăng ký, Quản lý Token (JWT) và Đăng nhập nhanh bằng tài khoản Google (OAuth2).
  - **Email tự động:** Gửi mã xác thực (OTP), thông báo đơn hàng qua NodeMailer / Brevo.

---

## 🚀 Công nghệ sử dụng (Tech Stack)

### Core Framework & Database

- **[Node.js](https://nodejs.org/):** Môi trường chạy JavaScript phía máy chủ, xử lý luồng bất đồng bộ non-blocking I/O.
- **[Express.js](https://expressjs.com/):** Web framework linh hoạt giúp xây dựng API Routing nhanh chóng.
- **[MongoDB (Native Driver)](https://www.mongodb.com/docs/drivers/node/current/):** Cơ sở dữ liệu NoSQL hiệu suất cao.

### Authentication & Security

- **[JSON Web Token (JWT)](https://jwt.io/):** Quản lý phiên đăng nhập và phân quyền bằng Token mã hóa.
- **[Bcrypt](https://www.npmjs.com/package/bcrypt):** Băm (hashing) mật khẩu người dùng để bảo mật trong DB.
- **[Google OAuth2](https://developers.google.com/identity/protocols/oauth2):** Hỗ trợ đăng nhập nhanh bằng tài khoản Google.

### Tích hợp Dịch vụ Đám mây (Cloud Services)

- **[Cloudinary](https://cloudinary.com/):** Lưu trữ, tối ưu hóa và quản lý hình ảnh sản phẩm / avatar.
- **[Brevo (Sendinblue) / NodeMailer](https://nodemailer.com/):** Dịch vụ gửi email thông báo (Quên mật khẩu, Xác nhận đơn hàng).

### Tích hợp Đối tác (3rd-Party APIs)

- **[Giao Hàng Nhanh (GHN) API](https://api.ghn.vn/):** Cập nhật trạng thái đơn qua Webhook và tính phí vận chuyển tự động.
- **[ZaloPay API Sandbox](https://docs.zalopay.vn/):** Khởi tạo cổng thanh toán trực tuyến.

---

## 📂 Cấu trúc thư mục (Folder Structure)

Dự án tuân thủ nguyên tắc Clean Code và chia lớp rõ ràng:

```text
server/
├── node_modules/           # Thư viện phụ thuộc
├── src/
│   ├── config/             # Cấu hình kết nối Database, môi trường
│   ├── controllers/        # Điều phối request/response từ Client
│   ├── middlewares/        # Hàm trung gian (Xác thực JWT, Bắt lỗi, Upload File)
│   ├── models/             # Định nghĩa Schema (Joi) và tương tác với DB (MongoDB)
│   ├── routes/             # Định nghĩa các Endpoints (API endpoints)
│   ├── services/           # Xử lý logic tích hợp API bên ngoài (GHN, ZaloPay, Cloudinary)
│   ├── utils/              # Các hàm tiện ích (Constants, Helpers)
│   └── server.js           # Điểm khởi chạy của Backend Server
├── .babelrc                # Cấu hình biên dịch code ES6+
├── .env                    # File biến môi trường chứa API Keys (Không push lên Git)
├── .env.example            # Mẫu file .env cho người mới clone dự án
├── .eslintrc.cjs           # Cấu hình kiểm tra cú pháp và format code
├── .gitignore              # Bỏ qua các file không cần commit
├── package-lock.json       # Khóa phiên bản thư viện
└── package.json            # Chứa scripts chạy dự án và danh sách thư viện
```

---

## ⚙️ Hướng dẫn cài đặt chi tiết

### 1. Yêu cầu hệ thống

- **Node.js**: Phiên bản `v18.x` trở lên.
- **MongoDB**: Đã cài đặt cục bộ hoặc sử dụng [MongoDB Atlas](https://www.mongodb.com/atlas).

### 2. Clone dự án và Cài đặt

```bash
git clone [https://github.com/your-username/kathode-decor.git](https://github.com/your-username/kathode-decor.git)
cd kathode-decor/server
npm install
```

### 3. Thiết lập Biến môi trường (.env)

Tạo file `.env` tại thư mục gốc của `server` và sao chép cấu trúc từ file `.env.example`. Dưới đây là cách lấy các khóa API tương ứng:

```env
PORT=5000
DATABASE_NAME=decor_ecommerce
# 🔑 Lấy tại MongoDB Atlas -> Database -> Connect -> Drivers -> Copy chuỗi kết nối
MONGODB_URI=mongodb+srv://<username>:<password>@cluster.mongodb.net/
# 🔑 Tự tạo một chuỗi ngẫu nhiên (VD dùng lệnh Node: require('crypto').randomBytes(64).toString('hex'))
JWT_SECRET=your_jwt_secret_string

# Cấu hình Đường dẫn (Localhost)
API_BASE_URL=http://localhost:5000/api/v1
SERVER_URL=http://localhost:5000
CLIENT_URL=http://localhost:5173
AI_URL=http://localhost:7860/api/ai
GOOGLE_URL=http://localhost:5000/api/v1/auth/google/callback

# Cấu hình GHN
# 🔑 Đăng ký tài khoản tại [https://khachhang.ghn.vn/](https://khachhang.ghn.vn/) -> Cài đặt hệ thống -> Tích hợp API -> Copy Token & Shop ID
GHN_API_TOKEN=your_ghn_token
GHN_SHOP_ID=your_ghn_shop_id
SHOP_WARD_CODE=your_ward_code
SHOP_DISTRICT_ID=your_district_id

# Google OAuth Configuration
# 🔑 Lấy tại [https://console.cloud.google.com/](https://console.cloud.google.com/) -> APIs & Services -> Credentials -> Create OAuth client ID
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret

# CẤU HÌNH THANH TOÁN ZALOPAY (MÔI TRƯỜNG TEST)
# 🔑 Lấy tại [https://docs.zalopay.vn/v2/start/](https://docs.zalopay.vn/v2/start/) -> Thông tin Test
ZALOPAY_APP_ID=2553
ZALOPAY_KEY1=PcY4iZIKFCIdgZvA6ueMcMHHUbRLYjPL
ZALOPAY_KEY2=kLtgPl8YESD1Tj1eEgjeA85k893fXyL7
ZALOPAY_API_URL=[https://sb-openapi.zalopay.vn/v2/create](https://sb-openapi.zalopay.vn/v2/create)

# CẤU HÌNH CLOUDINARY
# 🔑 Đăng ký tài khoản tại [https://cloudinary.com/](https://cloudinary.com/) -> Dashboard -> Copy Cloud Name, API Key, API Secret
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_cloudinary_key
CLOUDINARY_API_SECRET=your_cloudinary_secret
CLOUDINARY_URL=cloudinary://<API_KEY>:<API_SECRET>@<CLOUD_NAME>

# CẤU HÌNH GỬI EMAIL
# 🔑 Brevo: Đăng ký tại [https://brevo.com/](https://brevo.com/) -> SMTP & API -> Create a new API key
EMAIL_USER=your_email@gmail.com
BREVO_API_KEY=your_brevo_api_key
```

### 4. Khởi chạy Server

Khởi chạy Server trong môi trường Development (Tự động tải lại khi lưu code bằng Nodemon):

```bash
npm run dev
```

Khi thấy Terminal hiện `Server is running on port 5000` và `Connected to MongoDB successfully!`, tức là Backend đã sẵn sàng xử lý yêu cầu.

---

## 📚 Tài liệu tham khảo (References)

Dưới đây là danh sách các tài liệu kỹ thuật chính thức được sử dụng để phát triển Backend:

1. **Express.js API Reference:** [https://expressjs.com/en/4x/api.html](https://expressjs.com/en/4x/api.html)
2. **MongoDB Node.js Driver:** [https://www.mongodb.com/docs/drivers/node/current/](https://www.mongodb.com/docs/drivers/node/current/)
3. **Mô hình Aggregation Pipeline trong MongoDB:** [https://www.mongodb.com/docs/manual/core/aggregation-pipeline/](https://www.mongodb.com/docs/manual/core/aggregation-pipeline/)
4. **ZaloPay Documentation (Tích hợp thanh toán):** [https://docs.zalopay.vn/v2/start/](https://docs.zalopay.vn/v2/start/)
5. **Giao Hàng Nhanh API (Quản lý vận đơn):** [https://api.ghn.vn/home/docs/detail](https://api.ghn.vn/home/docs/detail)
6. **Cloudinary Node.js SDK:** [https://cloudinary.com/documentation/node_integration](https://cloudinary.com/documentation/node_integration)
7. **Google Identity (OAuth2 Login):** [https://developers.google.com/identity/protocols/oauth2](https://developers.google.com/identity/protocols/oauth2)
8. **Nodemailer (Xử lý gửi thư tự động):** [https://nodemailer.com/about/](https://nodemailer.com/about/)

---

_Được phát triển với ❤️ bởi Team KaThoDe Decor._
