// server/src/controllers/dashboardController.js
import { dashboardModel } from "../models/dashboardModel.js";

const getStats = async (req, res) => {
  try {
    // Xác định mốc thời gian: Từ ngày 1 đầu tháng đến ngày cuối cùng của tháng hiện tại
    const now = new Date();
    const startDate = new Date(now.getFullYear(), now.getMonth(), 1);
    const endDate = new Date(
      now.getFullYear(),
      now.getMonth() + 1,
      0,
      23,
      59,
      59,
      999,
    );

    const stats = await dashboardModel.getMonthlyStats(startDate, endDate);

    res.status(200).json(stats);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const dashboardController = { getStats };
