import { userModel } from "../models/userModel.js";
import { orderModel } from "../models/orderModel.js";
import { productModel } from "../models/productModel.js";
import { paymentService } from "../services/paymentService.js";

const createOrder = async (req, res) => {
  try {
    const { items, delivery_address, payment_method, shipping_fee } = req.body;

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

    const createdOrder = await orderModel.createNew(orderPayload);
    const orderId = createdOrder.insertedId.toString();

    await userModel.syncCart(req.user._id, []);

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

const momoWebhook = async (req, res) => {
  try {
    const { orderId, resultCode, transId } = req.body;
    if (resultCode === 0) {
      await orderModel.updatePaymentStatus(orderId, "paid", transId);
    } else {
      await orderModel.updatePaymentStatus(orderId, "failed", transId);
    }
    return res.status(200).json({ message: "Received" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const calculateShippingFee = async (req, res) => {
  try {
    const { items, to_ward_code, to_district_id } = req.body;

    if (!to_ward_code || !to_district_id || !items || items.length === 0) {
      return res
        .status(400)
        .json({ message: "Dữ liệu tính phí ship không hợp lệ" });
    }

    let total_weight = 0;
    let total_value = 0;

    for (const item of items) {
      const product = await productModel.getProductById(
        item.product_id || item.id,
      );
      if (product) {
        total_weight += (product.weight || 500) * item.quantity;
        total_value += product.price * item.quantity;
      }
    }

    const ghnPayload = {
      service_type_id: 2,
      from_district_id: parseInt(process.env.SHOP_DISTRICT_ID, 10),
      from_ward_code: String(process.env.SHOP_WARD_CODE),
      to_district_id: parseInt(to_district_id, 10),
      to_ward_code: String(to_ward_code),
      weight: total_weight,
      insurance_value: Math.round(total_value),
    };

    const response = await fetch(
      "https://dev-online-gateway.ghn.vn/shiip/public-api/v2/shipping-order/fee",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Token: process.env.GHN_API_TOKEN,
        },
        body: JSON.stringify(ghnPayload),
      },
    );

    const data = await response.json();

    if (data.code === 200) {
      return res.status(200).json({ shipping_fee: data.data.total });
    } else {
      console.error("Lỗi từ GHN:", data);
      return res.status(200).json({ shipping_fee: 30000 });
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getMyOrders = async (req, res) => {
  try {
    const userId = req.user._id;

    const orders = await orderModel.getOrdersByUserId(userId);

    return res.status(200).json(orders);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const cancelOrder = async (req, res) => {
  try {
    const orderId = req.params.id;
    const userId = req.user._id;

    const updatedOrder = await orderModel.cancelOrder(orderId, userId);

    if (!updatedOrder) {
      return res.status(400).json({
        message: "Không thể hủy! Đơn hàng không tồn tại hoặc đã được xử lý.",
      });
    }

    return res.status(200).json({
      message: "Hủy đơn hàng thành công",
      order: updatedOrder,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Webhook xử lý cập nhật trạng thái từ Giao Hàng Nhanh
const ghnWebhook = async (req, res) => {
  try {
    const payload = req.body;

    // GHN sẽ gửi về mã vận đơn (OrderCode) và trạng thái hiện tại (Status)
    const trackingNumber = payload.OrderCode;
    const ghnStatus = payload.Status;

    if (!trackingNumber || !ghnStatus) {
      return res.status(400).json({ message: "Invalid payload" });
    }

    // 1. Dịch trạng thái GHN sang trạng thái hệ thống
    let systemStatus = "";
    let shipmentStatus = "";

    switch (ghnStatus) {
      case "ready_to_pick":
      case "picking":
        systemStatus = "processing";
        shipmentStatus = "preparing";
        break;
      case "picked":
      case "delivering":
        systemStatus = "shipped";
        shipmentStatus = "delivering";
        break;
      case "delivered":
        systemStatus = "delivered";
        shipmentStatus = "delivered";
        break;
      case "cancel":
      case "return":
      case "returned":
        systemStatus = "cancelled";
        shipmentStatus = "preparing";
        break;
      default:
        return res.status(200).json({ message: "Status ignored" });
    }

    // 2. Cập nhật vào Database dựa trên mã vận đơn (tracking_number)
    await orderModel
      .GET_DB()
      .collection(COLLECTIONS.ORDERS)
      .findOneAndUpdate(
        { "shipment.tracking_number": trackingNumber },
        {
          $set: {
            status: systemStatus,
            "shipment.status": shipmentStatus,
          },
        },
      );

    // GHN yêu cầu HTTP 200 để xác nhận đã nhận thành công, nếu không họ sẽ gửi lại liên tục
    return res.status(200).json({ code: 200, message: "Success" });
  } catch (error) {
    console.error("Lỗi GHN Webhook:", error);
    res.status(500).json({ message: error.message });
  }
};

export const orderController = {
  createOrder,
  momoWebhook,
  ghnWebhook,
  calculateShippingFee,
  getMyOrders,
  cancelOrder,
};
