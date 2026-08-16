// src/server.js

import express from "express";
import cors from "cors";
import "dotenv/config";

import { CONNECT_DB, CLOSE_DB } from "./config/mongodb.js";

import passport from "./config/passport.js";

import { authRoute } from "./routes/authRoute.js";
import { userRoute } from "./routes/userRoute.js";
import { brandRoute } from "./routes/brandRoute.js";
import { orderRoute } from "./routes/orderRoute.js";
import { reviewRoute } from "./routes/reviewRoute.js";
import { productRoute } from "./routes/productRoute.js";
import { voucherRoute } from "./routes/voucherRoute.js";
import { categoryRoute } from "./routes/categoryRoute.js";
import { dashboardRoute } from "./routes/dashboardRoute.js";
import { promotionRoute } from "./routes/promotionRoute.js";

const START_SERVER = () => {
  const app = express();

  const corsOptions = {
    origin: [process.env.CLIENT_URL, "http://localhost:5173"],
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    credentials: true,
  };

  app.use(cors(corsOptions));

  // Middlewares cơ bản
  app.use(express.json());

  // Passport middleware
  app.use(passport.initialize());

  // Routes
  app.use("/api/v1/auth", authRoute);
  app.use("/api/v1/users", userRoute);
  app.use("/api/v1/brands", brandRoute);
  app.use("/api/v1/orders", orderRoute);
  app.use("/api/v1/reviews", reviewRoute);
  app.use("/api/v1/products", productRoute);
  app.use("/api/v1/vouchers", voucherRoute);
  app.use("/api/v1/categories", categoryRoute);
  app.use("/api/v1/dashboards", dashboardRoute);
  app.use("/api/v1/promotions", promotionRoute);

  // Test route
  app.get("/", (req, res) => {
    res.send("Decor E-commerce API is running...");
  });

  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => {
    console.log(`Server is running at ${process.env.SERVER_URL}`);
  });
};

// Bắt buộc kết nối DB thành công rồi mới start server
CONNECT_DB()
  .then(() => {
    START_SERVER();
  })
  .catch((error) => {
    console.error("Application failed to start:", error);
  });

process.on("SIGINT", async () => {
  console.log("\nShutting down server...");
  await CLOSE_DB();
  process.exit(0);
});
