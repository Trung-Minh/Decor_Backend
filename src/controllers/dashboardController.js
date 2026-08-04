// server/src/controllers/dashboardController.js
import { dashboardModel } from "../models/dashboardModel.js";

const getStats = async (req, res) => {
  try {
    const now = new Date();

    const month = parseInt(req.query.month) || now.getMonth() + 1; // 1 - 12
    const year = parseInt(req.query.year) || now.getFullYear();

    const startDate = new Date(year, month - 1, 1, 0, 0, 0, 0);
    const endDate = new Date(year, month, 0, 23, 59, 59, 999);

    const stats = await dashboardModel.getMonthlyStats(startDate, endDate);

    res.status(200).json({
      ...stats,
      selectedMonth: month,
      selectedYear: year,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const dashboardController = { getStats };
