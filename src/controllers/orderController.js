import { userModel } from "../models/userModel.js";
import { orderModel } from "../models/orderModel.js";
import { productModel } from "../models/productModel.js";
import { voucherModel } from "../models/voucherModel.js";
import { paymentService } from "../services/paymentService.js";

const createOrderOnGHN = async (orderData) => {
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

  const ghnPayload = {
    payment_type_id: 1,
    cod_amount: orderData.payment.method === "cod" ? orderData.total_amount : 0,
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
      price: Math.round(item.price),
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

    // 1. KIỂM TRA TỒN KHO
    for (const item of items) {
      const product = await productModel.getProductById(
        item.product_id || item.id,
      );
      if (!product) {
        return res
          .status(404)
          .json({ message: `Sản phẩm không tồn tại trong hệ thống!` });
      }
      if (product.stock_quantity < item.quantity) {
        return res.status(400).json({
          message: `Sản phẩm "${product.name}" chỉ còn lại ${product.stock_quantity} sản phẩm trong kho!`,
        });
      }
    }

    const subtotal = items.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0,
    );
    let discount_amount = 0;
    let freeship_discount_amount = 0;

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
      shipment: { status: "preparing", tracking_number: null },
    };

    // 2. LƯU ĐƠN HÀNG VÀO DATABASE
    const createdOrder = await orderModel.createNew(orderPayload);
    const orderId = createdOrder.insertedId.toString();

    // 3. TRỪ KHO VÀ VOUCHER NGAY LẬP TỨC
    for (const item of items) {
      await productModel.decreaseStock(
        item.product_id || item.id,
        item.quantity,
      );
    }
    if (applied_voucher) await voucherModel.decreaseUsage(applied_voucher);
    if (applied_freeship_voucher)
      await voucherModel.decreaseUsage(applied_freeship_voucher);

    // Dọn giỏ hàng
    await userModel.syncCart(req.user._id, []);

    // 4. NẾU LÀ COD -> ĐẨY GHN NGAY
    if (payment_method === "cod") {
      try {
        const ghnData = await createOrderOnGHN(orderPayload);
        await orderModel.updateTrackingNumber(orderId, ghnData.order_code);
      } catch (ghnError) {
        console.error("Lỗi đồng bộ GHN (COD):", ghnError);
      }
      return res
        .status(201)
        .json({ message: "Đặt hàng thành công", orderId, payUrl: null });
    }

    // 5. NẾU LÀ ONLINE -> TẠO LINK THANH TOÁN
    try {
      const orderInfo = `Thanh toan don hang ${orderId} tai KaThoDe`;
      let payUrl = null;

      if (payment_method === "momo") {
        payUrl = await paymentService.createMoMoPayment(
          orderId,
          total_amount,
          orderInfo,
        );
      } else if (payment_method === "zalopay") {
        payUrl = await paymentService.createZaloPayPayment(
          orderId,
          total_amount,
          orderInfo,
        );
      }
      return res
        .status(201)
        .json({ message: "Redirecting...", orderId, payUrl });
    } catch (paymentError) {
      // HOÀN TRẢ NẾU LỖI TẠO LINK
      for (const item of items) {
        await productModel.increaseStock(
          item.product_id || item.id,
          item.quantity,
        );
      }
      if (applied_voucher) await voucherModel.increaseUsage(applied_voucher);
      if (applied_freeship_voucher)
        await voucherModel.increaseUsage(applied_freeship_voucher);

      await orderModel.deleteOrder(orderId);
      throw paymentError;
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const momoWebhook = async (req, res) => {
  try {
    const { orderId, resultCode, transId } = req.body;
    const orderData = await orderModel.getOrderById(orderId);
    if (!orderData) return res.status(200).json({ message: "Order not found" });

    // 1. THANH TOÁN THÀNH CÔNG
    if (resultCode === 0) {
      await orderModel.updatePaymentStatus(orderId, "paid", transId);
      if (orderData && !orderData.shipment?.tracking_number) {
        try {
          const ghnData = await createOrderOnGHN(orderData);
          await orderModel.updateTrackingNumber(orderId, ghnData.order_code);
        } catch (err) {
          console.error("Lỗi đẩy GHN từ Webhook:", err);
        }
      }
    }
    // 2. THANH TOÁN THẤT BẠI
    else {
      if (orderData && orderData.payment.status === "pending") {
        // HOÀN TRẢ KHO & VOUCHER KHI HỦY
        for (const item of orderData.items) {
          await productModel.increaseStock(item.product_id, item.quantity);
        }
        if (orderData.applied_voucher)
          await voucherModel.increaseUsage(orderData.applied_voucher);
        if (orderData.applied_freeship_voucher)
          await voucherModel.increaseUsage(orderData.applied_freeship_voucher);

        const restoredCart = orderData.items.map((item) => ({
          id: item.product_id.toString(),
          name: item.name,
          price: item.price,
          quantity: item.quantity,
          color: item.color,
          size: item.size,
          image: item.image,
        }));
        await userModel.syncCart(orderData.user_id, restoredCart);
        await orderModel.deleteOrder(orderId);
      }
    }
    return res.status(200).json({ message: "Received" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const handleMoMoReturn = async (req, res) => {
  try {
    const { orderId, resultCode, transId } = req.query;
    if (!orderId || !resultCode)
      return res.status(400).json({ message: "Thiếu tham số" });

    const orderData = await orderModel.getOrderById(orderId);
    if (!orderData || orderData.payment.status !== "pending") {
      return res.status(200).json({ message: "Đơn hàng đã được xử lý" });
    }

    if (resultCode === "0") {
      await orderModel.updatePaymentStatus(orderId, "paid", transId);
      if (!orderData.shipment?.tracking_number) {
        try {
          const ghnData = await createOrderOnGHN(orderData);
          await orderModel.updateTrackingNumber(orderId, ghnData.order_code);
        } catch (err) {
          console.error("Lỗi đẩy GHN:", err);
        }
      }
      return res.status(200).json({ message: "Thành công!" });
    } else {
      // HOÀN TRẢ KHI HỦY GIAO DỊCH
      for (const item of orderData.items) {
        await productModel.increaseStock(item.product_id, item.quantity);
      }
      if (orderData.applied_voucher)
        await voucherModel.increaseUsage(orderData.applied_voucher);
      if (orderData.applied_freeship_voucher)
        await voucherModel.increaseUsage(orderData.applied_freeship_voucher);

      const restoredCart = orderData.items.map((item) => ({
        id: item.product_id.toString(),
        name: item.name,
        price: item.price,
        quantity: item.quantity,
        color: item.color,
        size: item.size,
        image: item.image,
      }));
      await userModel.syncCart(orderData.user_id, restoredCart);
      await orderModel.deleteOrder(orderId);

      return res
        .status(200)
        .json({ message: "Giao dịch thất bại.", restored_cart: restoredCart });
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const handleZaloPayReturn = async (req, res) => {
  try {
    const { orderId, status, apptransid } = req.query;
    if (!orderId || !status)
      return res.status(400).json({ message: "Thiếu tham số" });

    const orderData = await orderModel.getOrderById(orderId);
    if (!orderData || orderData.payment.status !== "pending") {
      return res.status(200).json({ message: "Đơn hàng đã được xử lý" });
    }

    if (status === "1") {
      await orderModel.updatePaymentStatus(orderId, "paid", apptransid);
      if (!orderData.shipment?.tracking_number) {
        try {
          const ghnData = await createOrderOnGHN(orderData);
          await orderModel.updateTrackingNumber(orderId, ghnData.order_code);
        } catch (err) {
          console.error("Lỗi đẩy GHN:", err);
        }
      }
      return res.status(200).json({ message: "Thành công!" });
    } else {
      // HOÀN TRẢ KHI HỦY GIAO DỊCH
      for (const item of orderData.items) {
        await productModel.increaseStock(item.product_id, item.quantity);
      }
      if (orderData.applied_voucher)
        await voucherModel.increaseUsage(orderData.applied_voucher);
      if (orderData.applied_freeship_voucher)
        await voucherModel.increaseUsage(orderData.applied_freeship_voucher);

      const restoredCart = orderData.items.map((item) => ({
        id: item.product_id.toString(),
        name: item.name,
        price: item.price,
        quantity: item.quantity,
        color: item.color,
        size: item.size,
        image: item.image,
      }));
      await userModel.syncCart(orderData.user_id, restoredCart);
      await orderModel.deleteOrder(orderId);

      return res
        .status(200)
        .json({ message: "Giao dịch thất bại.", restored_cart: restoredCart });
    }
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

    // 1. Tìm đơn hàng trước để lấy thông tin sản phẩm và voucher
    const orderToCancel = await orderModel.getOrderById(orderId);
    if (!orderToCancel || orderToCancel.status === "cancelled") {
      return res
        .status(400)
        .json({ message: "Đơn hàng không tồn tại hoặc đã bị hủy!" });
    }

    // 2. Chuyển trạng thái sang cancelled
    const updatedOrder = await orderModel.cancelOrder(orderId, userId);
    if (!updatedOrder) {
      return res
        .status(400)
        .json({ message: "Không thể hủy! Đơn hàng đã được xử lý." });
    }

    // 3. HOÀN TRẢ KHO & VOUCHER KHI KHÁCH CHỦ ĐỘNG HỦY TRONG PROFILE
    for (const item of orderToCancel.items) {
      await productModel.increaseStock(item.product_id, item.quantity);
    }
    if (orderToCancel.applied_voucher) {
      await voucherModel.increaseUsage(orderToCancel.applied_voucher);
    }
    if (orderToCancel.applied_freeship_voucher) {
      await voucherModel.increaseUsage(orderToCancel.applied_freeship_voucher);
    }

    return res.status(200).json({
      message: "Hủy đơn hàng thành công, đã hoàn lại kho và voucher",
      order: updatedOrder,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const ghnWebhook = async (req, res) => {
  try {
    const payload = req.body;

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
        systemStatus = "processing";
        shipmentStatus = "preparing";
        break;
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
        shipmentStatus = "returned";
        break;
      default:
        return res.status(200).json({ message: "Status ignored" });
    }

    const orderToUpdate =
      await orderModel.getOrderByTrackingNumber(trackingNumber);

    if (orderToUpdate) {
      if (
        systemStatus === "cancelled" &&
        orderToUpdate.status !== "cancelled"
      ) {
        for (const item of orderToUpdate.items) {
          await productModel.increaseStock(item.product_id, item.quantity);
        }
        if (orderToUpdate.applied_voucher) {
          await voucherModel.increaseUsage(orderToUpdate.applied_voucher);
        }
        if (orderToUpdate.applied_freeship_voucher) {
          await voucherModel.increaseUsage(
            orderToUpdate.applied_freeship_voucher,
          );
        }
      }

      // 🛠️ CẬP NHẬT TRẠNG THÁI MỚI VÀO DATABASE
      await orderModel.updateShipmentStatus(
        trackingNumber,
        systemStatus,
        shipmentStatus,
        paymentStatus,
      );
    }

    return res.status(200).json({ code: 200, message: "Success" });
  } catch (error) {
    console.error("Lỗi GHN Webhook:", error);
    res.status(500).json({ message: error.message });
  }
};

// Lấy tất cả đơn hàng (Admin)
const getAllOrdersAdmin = async (req, res) => {
  try {
    const orders = await orderModel.getAllOrders();
    res.status(200).json(orders);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Xem chi tiết 1 đơn hàng (Admin)
const getOrderByIdAdmin = async (req, res) => {
  try {
    const orderId = req.params.id;
    const order = await orderModel.getOrderById(orderId);
    if (!order) {
      return res.status(404).json({ message: "Không tìm thấy đơn hàng!" });
    }
    res.status(200).json(order);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Cập nhật trạng thái bằng cách GIẢ LẬP GHN WEBHOOK (Admin)
const updateOrderStatus = async (req, res) => {
  try {
    const orderId = req.params.id;
    const { ghnStatus } = req.body; // Vd: "ready_to_pick", "delivered", "returned"

    if (!ghnStatus) {
      return res
        .status(400)
        .json({ message: "Vui lòng cung cấp mã trạng thái (ghnStatus)" });
    }

    const orderToUpdate = await orderModel.getOrderById(orderId);
    if (!orderToUpdate) {
      return res.status(404).json({ message: "Đơn hàng không tồn tại!" });
    }

    let systemStatus = "";
    let shipmentStatus = "";
    let paymentStatus = null;

    // Giả lập ánh xạ trạng thái như webhook thực tế
    switch (ghnStatus) {
      case "ready_to_pick":
        systemStatus = "processing";
        shipmentStatus = "preparing";
        break;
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
        return res.status(400).json({ message: "Trạng thái không hợp lệ!" });
    }

    // Nếu chuyển sang trạng thái HỦY, và trước đó chưa bị hủy -> Thực hiện hoàn kho và Voucher
    if (systemStatus === "cancelled" && orderToUpdate.status !== "cancelled") {
      for (const item of orderToUpdate.items) {
        await productModel.increaseStock(item.product_id, item.quantity);
      }
      if (orderToUpdate.applied_voucher) {
        await voucherModel.increaseUsage(orderToUpdate.applied_voucher);
      }
      if (orderToUpdate.applied_freeship_voucher) {
        await voucherModel.increaseUsage(
          orderToUpdate.applied_freeship_voucher,
        );
      }
    }

    const updatedOrder = await orderModel.updateOrderStatusById(
      orderId,
      systemStatus,
      shipmentStatus,
      paymentStatus,
    );

    return res.status(200).json({
      message: "Cập nhật trạng thái đơn hàng thành công!",
      order: updatedOrder,
    });
  } catch (error) {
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
  handleMoMoReturn,
  handleZaloPayReturn,
  getAllOrdersAdmin,
  getOrderByIdAdmin,
  updateOrderStatus,
};
