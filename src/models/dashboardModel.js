// server/src/models/dashboardModel.js
import { GET_DB } from "../config/mongodb.js";
import { COLLECTIONS } from "../utils/constants.js";

const getMonthlyStats = async (startDate, endDate) => {
  try {
    const db = GET_DB();

    // 1. Tính Tổng doanh thu và Tổng số đơn hàng
    const orderStats = await db
      .collection(COLLECTIONS.ORDERS)
      .aggregate([
        {
          $match: {
            created_at: { $gte: startDate, $lte: endDate },
            status: "delivered",
          },
        },
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: "$total_amount" },
            totalOrders: { $sum: 1 },
          },
        },
      ])
      .toArray();

    const pendingOrders = await db
      .collection(COLLECTIONS.ORDERS)
      .countDocuments({
        created_at: { $gte: startDate, $lte: endDate },
        status: { $nin: ["delivered", "cancelled"] },
      });

    // 2. Đếm số lượng Khách hàng mới
    const newCustomers = await db.collection(COLLECTIONS.USERS).countDocuments({
      created_at: { $gte: startDate, $lte: endDate },
      role: "customer",
      is_deleted: false,
    });

    // 3. Truy vấn Top 10 Sản phẩm bán chạy nhất
    const topProducts = await db
      .collection(COLLECTIONS.ORDERS)
      .aggregate([
        {
          $match: {
            created_at: { $gte: startDate, $lte: endDate },
            status: "delivered",
          },
        },
        { $unwind: "$items" },
        {
          $group: {
            _id: "$items.product_id",
            name: { $first: "$items.name" },
            image: { $first: "$items.image" },
            totalSold: { $sum: "$items.quantity" },
            revenue: {
              $sum: { $multiply: ["$items.price", "$items.quantity"] },
            },
          },
        },
        { $sort: { totalSold: -1 } },
        { $limit: 10 },
      ])
      .toArray();

    return {
      totalRevenue: orderStats[0]?.totalRevenue || 0,
      totalOrders: orderStats[0]?.totalOrders || 0,
      pendingOrders,
      newCustomers,
      topProducts,
    };
  } catch (error) {
    throw new Error(error);
  }
};

export const dashboardModel = { getMonthlyStats };
