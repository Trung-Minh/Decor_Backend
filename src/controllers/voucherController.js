import { voucherModel } from "../models/voucherModel.js";

// Tạo voucher mới (Admin)
const createVoucher = async (req, res) => {
  try {
    const newVoucher = await voucherModel.createNew(req.body);
    return res
      .status(201)
      .json({ message: "Tạo voucher thành công!", voucher: newVoucher });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Khách hàng kiểm tra và áp dụng mã giảm giá ở trang Thanh toán
const applyVoucher = async (req, res) => {
  try {
    const { code, order_amount, shipping_fee = 0 } = req.body;

    if (!code || !order_amount) {
      return res
        .status(400)
        .json({ message: "Vui lòng nhập mã và giá trị đơn hàng!" });
    }

    const voucher = await voucherModel.getVoucherByCode(code);

    if (!voucher) {
      return res.status(404).json({ message: "Mã giảm giá không tồn tại!" });
    }

    const now = new Date();

    // Kiểm tra ngày bắt đầu
    if (now < new Date(voucher.start_date).getTime()) {
      return res
        .status(400)
        .json({ message: "Mã giảm giá chưa đến thời gian sử dụng!" });
    }

    // Kiểm tra ngày hết hạn
    if (now > new Date(voucher.end_date).getTime()) {
      return res.status(400).json({ message: "Mã giảm giá đã hết hạn!" });
    }

    // Kiểm tra lượt sử dụng
    if (voucher.usage_limit <= 0) {
      return res
        .status(400)
        .json({ message: "Mã giảm giá đã hết lượt sử dụng!" });
    }

    // Kiểm tra giá trị đơn hàng tối thiểu
    if (order_amount < voucher.min_order_amount) {
      return res.status(400).json({
        message: `Đơn hàng tối thiểu ${voucher.min_order_amount.toLocaleString("vi-VN")}đ để sử dụng mã này!`,
      });
    }

    // Tính toán số tiền được giảm
    let discount_amount = 0;

    if (voucher.category === "shipping") {
      // Voucher Freeship: chỉ giảm tối đa bằng đúng tiền phí vận chuyển
      if (voucher.discount_type === "percent") {
        discount_amount = (shipping_fee * voucher.discount_value) / 100;
      } else {
        discount_amount = voucher.discount_value;
      }
      if (discount_amount > shipping_fee) {
        discount_amount = shipping_fee;
      }
    } else {
      // Voucher Đơn hàng (Order)
      if (voucher.discount_type === "percent") {
        discount_amount = (order_amount * voucher.discount_value) / 100;
      } else {
        discount_amount = voucher.discount_value;
      }
      if (discount_amount > order_amount) {
        discount_amount = order_amount;
      }
    }

    return res.status(200).json({
      message: "Áp dụng mã giảm giá thành công!",
      voucher: {
        code: voucher.code,
        category: voucher.category || "order",
        discount_type: voucher.discount_type,
        discount_value: voucher.discount_value,
        discount_amount,
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getAvailableVouchers = async (req, res) => {
  try {
    const vouchers = await voucherModel.getAvailableVouchers();
    return res.status(200).json(vouchers);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getAllVouchersAdmin = async (req, res) => {
  try {
    const vouchers = await voucherModel.getAllVouchers();
    res.status(200).json(vouchers);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const updateVoucher = async (req, res) => {
  try {
    const { id } = req.params;
    const updatedVoucher = await voucherModel.updateVoucher(id, req.body);

    if (!updatedVoucher) {
      return res.status(404).json({ message: "Không tìm thấy mã giảm giá!" });
    }

    res.status(200).json({
      message: "Cập nhật mã giảm giá thành công!",
      voucher: updatedVoucher,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const deleteVoucher = async (req, res) => {
  try {
    const { id } = req.params;
    const deletedVoucher = await voucherModel.deleteVoucher(id);

    if (!deletedVoucher) {
      return res.status(404).json({ message: "Không tìm thấy mã giảm giá!" });
    }

    res.status(200).json({ message: "Đã xóa mã giảm giá thành công!" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const voucherController = {
  createVoucher,
  getAvailableVouchers,
  getAllVouchersAdmin,
  applyVoucher,
  updateVoucher,
  deleteVoucher,
};
