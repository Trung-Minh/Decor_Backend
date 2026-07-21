import { userModel } from "../models/userModel.js";
import { orderModel } from "../models/orderModel.js";
import { productModel } from "../models/productModel.js";
import { voucherModel } from "../models/voucherModel.js";
import { paymentService } from "../services/paymentService.js";

const createOrderOnGHN = async (orderData) => {
  // 1. Tính toán tổng cân nặng từ DB để gửi GHN
  let total_weight = 0;
  for (const item of orderData.items) {
    const product = await productModel.getProductById(
      item.product_id || item.id,
    );
    if (product) {
      total_weight += (product.weight || 500) * item.quantity;
    } else {
      total_weight += 500 * item.quantity;
    }
  }

  // 2. Cấu trúc Payload theo chuẩn GHN
  const ghnPayload = {
    payment_type_id: 1,
    note: "Đơn hàng từ hệ thống",
    required_note: "KHONGCHOXEMHANG",
    to_name: orderData.delivery_address.receiver_name,
    to_phone: orderData.delivery_address.receiver_phone,
    to_address: orderData.delivery_address.street_detail,
    to_ward_name: orderData.delivery_address.ward.name,
    to_district_name: orderData.delivery_address.district.name,
    to_province_name: orderData.delivery_address.province.name,
    weight: Math.round(total_weight),
    length: 10,
    width: 10,
    height: 10,
    service_type_id: 2,
    items: orderData.items.map((item) => ({
      name: item.name,
      quantity: item.quantity,
      price: Math.round(item.price), // Tránh lỗi số thập phân
    })),
  };

  const response = await fetch(
    "https://dev-online-gateway.ghn.vn/shiip/public-api/v2/shipping-order/create",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Token: process.env.GHN_API_TOKEN,
        ShopId: process.env.GHN_SHOP_ID,
      },
      body: JSON.stringify(ghnPayload),
    },
  );

  const data = await response.json();

  if (data.code !== 200) {
    throw new Error(
      data.message_display || data.message || "Lỗi tạo đơn trên hệ thống GHN",
    );
  }

  return data.data;
};

const createOrder = async (req, res) => {
  try {
    const {
      items,
      delivery_address,
      payment_method,
      shipping_fee,
      applied_voucher,
      applied_freeship_voucher,
    } = req.body;

    // Tính tổng tiền hàng (subtotal)
    const subtotal = items.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0,
    );

    // LOGIC VOUCHER
    let discount_amount = 0;
    let freeship_discount_amount = 0;

    // 1. Kiểm tra Voucher Đơn hàng
    if (applied_voucher) {
      const vOrder = await voucherModel.getVoucherByCode(applied_voucher);
      if (
        vOrder &&
        vOrder.usage_limit > 0 &&
        subtotal >= vOrder.min_order_amount
      ) {
        discount_amount =
          vOrder.discount_type === "percent"
            ? (subtotal * vOrder.discount_value) / 100
            : vOrder.discount_value;
        if (discount_amount > subtotal) discount_amount = subtotal;
      }
    }

    // 2. Kiểm tra Voucher Freeship
    if (applied_freeship_voucher) {
      const vShip = await voucherModel.getVoucherByCode(
        applied_freeship_voucher,
      );
      if (
        vShip &&
        vShip.usage_limit > 0 &&
        subtotal >= vShip.min_order_amount
      ) {
        freeship_discount_amount =
          vShip.discount_type === "percent"
            ? (shipping_fee * vShip.discount_value) / 100
            : vShip.discount_value;
        if (freeship_discount_amount > shipping_fee)
          freeship_discount_amount = shipping_fee;
      }
    }

    const total_amount = subtotal - discount_amount + shipping_fee;

    const orderPayload = {
      user_id: req.user._id,
      items,
      total_amount,
      shipping_fee,
      applied_voucher: applied_voucher || null,
      applied_freeship_voucher: applied_freeship_voucher || null,
      discount_amount,
      freeship_discount_amount,
      delivery_address,
      payment: { method: payment_method, status: "pending" },
    };

    let trackingNumber = null;
    try {
      const ghnData = await createOrderOnGHN(orderPayload);
      trackingNumber = ghnData.order_code;
    } catch (ghnError) {
      console.error("Lỗi đồng bộ GHN:", ghnError);
      return res
        .status(400)
        .json({ message: "Lỗi kết nối Giao Hàng Nhanh: " + ghnError.message });
    }

    orderPayload.shipment = {
      status: "preparing",
      tracking_number: trackingNumber,
    };

    const createdOrder = await orderModel.createNew(orderPayload);
    const orderId = createdOrder.insertedId.toString();

    if (applied_voucher) await voucherModel.decreaseUsage(applied_voucher);

    if (applied_freeship_voucher)
      await voucherModel.decreaseUsage(applied_freeship_voucher);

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

const ghnWebhook = async (req, res) => {
  try {
    const payload = req.body;

    // GHN sẽ gửi về mã vận đơn (OrderCode) và trạng thái hiện tại (Status)
    const trackingNumber = payload.OrderCode;
    const ghnStatus = payload.Status;

    if (!trackingNumber || !ghnStatus) {
      return res.status(400).json({ message: "Invalid payload" });
    }

    let systemStatus = "";
    let shipmentStatus = "";
    let paymentStatus = null;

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
        paymentStatus = "paid";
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

    await orderModel.updateShipmentStatus(
      trackingNumber,
      systemStatus,
      shipmentStatus,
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
