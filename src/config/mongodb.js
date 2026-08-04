// server/src/config/mongodb.js

import { MongoClient, ServerApiVersion } from "mongodb";
import "dotenv/config";

// Khởi tạo một đối tượng dbInstance ban đầu là null
let dbInstance = null;

// Khởi tạo một client instance để kết nối tới MongoDB
const mongoClientInstance = new MongoClient(process.env.MONGODB_URI, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: false,
    deprecationErrors: true,
  },
});

// Hàm kết nối đến Database
export const CONNECT_DB = async () => {
  try {
    // Thực hiện kết nối
    await mongoClientInstance.connect();

    // Gán database đã kết nối vào dbInstance
    dbInstance = mongoClientInstance.db(process.env.DATABASE_NAME);

    console.log(
      `Successfully connected to MongoDB. Database: ${process.env.DATABASE_NAME}`,
    );
  } catch (error) {
    console.error("Failed to connect to MongoDB:", error);
    process.exit(1); // Dừng app nếu không thể kết nối DB
  }
};

// Hàm lấy ra database instance để sử dụng ở các models/services
export const GET_DB = () => {
  if (!dbInstance) throw new Error("Must connect to Database first!");
  return dbInstance;
};

// Hàm đóng kết nối (dùng khi dọn dẹp hoặc test)
export const CLOSE_DB = async () => {
  await mongoClientInstance.close();
};
