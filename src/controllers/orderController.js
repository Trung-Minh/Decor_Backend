import { orderModel } from "../models/orderModel.js";
import { paymentService } from "../services/paymentService.js";
import { userModel } from "../models/userModel.js";

const createOrder = async (req, res) => {
  try {
    const { items, delivery_address, payment_method, shipping_fee } = req.body;

    // Server tự tính toán lại tổng tiền để tránh bị Frontend hack
    const subtotal = items.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0,
    );
    const total_amount = subtotal + shipping_fee;

    const orderPayload = {
      user_id: req.user._id,
      items,
      total_amount,
      shipping_fee,
      delivery_address,
      payment: { method: payment_method, status: "pending" },
    };

    // 1. Lưu Order vào Database
    const createdOrder = await orderModel.createNew(orderPayload);
    const orderId = createdOrder.insertedId.toString();

    // Tùy chọn: Xóa giỏ hàng của User trong bảng Users sau khi tạo đơn thành công
    await userModel.syncCart(req.user._id, []);

    // 2. Chuyển hướng thanh toán
    if (payment_method === "cod") {
      return res
        .status(201)
        .json({ message: "Đặt hàng thành công", orderId, payUrl: null });
    }

    const orderInfo = `Thanh toan don hang ${orderId} tai KaThoDe`;

    if (payment_method === "momo") {
      const payUrl = await paymentService.createMoMoPayment(
        orderId,
        total_amount,
        orderInfo,
      );
      return res
        .status(201)
        .json({ message: "Redirecting to MoMo...", orderId, payUrl });
    }

    if (payment_method === "zalopay") {
      const order_url = await paymentService.createZaloPayPayment(
        orderId,
        total_amount,
        orderInfo,
      );
      return res.status(201).json({
        message: "Redirecting to ZaloPay...",
        orderId,
        payUrl: order_url,
      });
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Webhook MoMo gọi khi user quét mã xong
const momoWebhook = async (req, res) => {
  try {
    // Logic xác thực chữ ký (Bạn có thể tra tài liệu IPN MoMo để verify lại signature)
    const { orderId, resultCode, transId } = req.body;

    if (resultCode === 0) {
      // Thành công
      await orderModel.updatePaymentStatus(orderId, "paid", transId);
    } else {
      await orderModel.updatePaymentStatus(orderId, "failed", transId);
    }
    return res.status(200).json({ message: "Received" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const orderController = { createOrder, momoWebhook };
