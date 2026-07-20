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

export const orderController = {
  createOrder,
  momoWebhook,
  calculateShippingFee,
};
