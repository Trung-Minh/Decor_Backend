// server/src/controllers/orderController.js
import { userModel } from "../models/userModel.js";
import { orderModel } from "../models/orderModel.js";
import { productModel } from "../models/productModel.js";
import { voucherModel } from "../models/voucherModel.js";
import { paymentService } from "../services/paymentService.js";

// 🛠️ Import GHN Service vừa tách
import { createOrderOnGHN, calculateFeeGHN } from "../services/ghnService.js";

// ================= HÀM TIỆN ÍCH DÙNG CHUNG (ROLLBACK) =================
const rollbackStockAndVoucher = async (orderData) => {
  for (const item of orderData.items) {
    await productModel.increaseStock(item.product_id || item.id, item.quantity);
  }
  if (orderData.applied_voucher) {
    await voucherModel.increaseUsage(orderData.applied_voucher);
  }
  if (orderData.applied_freeship_voucher) {
    await voucherModel.increaseUsage(orderData.applied_freeship_voucher);
  }
};

const syncRestoredCart = async (userId, items) => {
  const restoredCart = items.map((item) => ({
    id: (item.product_id || item.id).toString(),
    name: item.name,
    price: item.price,
    quantity: item.quantity,
    color: item.color,
    size: item.size,
    image: item.image,
  }));
  await userModel.syncCart(userId, restoredCart);
  return restoredCart;
};

// ================= CONTROLLER CHÍNH =================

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
      if (!product)
        return res.status(404).json({ message: "Sản phẩm không tồn tại!" });
      if (product.stock_quantity < item.quantity) {
        return res.status(400).json({
          message: `Sản phẩm "${product.name}" chỉ còn ${product.stock_quantity} cái!`,
        });
      }
    }

    const subtotal = items.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0,
    );
    let discount_amount = 0;
    let freeship_discount_amount = 0;

    // TÍNH GIẢM GIÁ
    if (applied_voucher) {
      const vOrder = await voucherModel.getVoucherByCode(applied_voucher);
      if (vOrder?.usage_limit > 0 && subtotal >= vOrder.min_order_amount) {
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
      if (vShip?.usage_limit > 0 && subtotal >= vShip.min_order_amount) {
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

    await userModel.syncCart(req.user._id, []);

    // 4. NẾU LÀ COD -> ĐẨY GHN NGAY
    if (payment_method === "cod") {
      try {
        const ghnData = await createOrderOnGHN(orderPayload);
        await orderModel.updateTrackingNumber(orderId, ghnData.order_code);
      } catch (err) {
        console.error("Lỗi đồng bộ GHN:", err);
      }
      return res
        .status(201)
        .json({ message: "Đặt hàng thành công", orderId, payUrl: null });
    }

    // 5. NẾU LÀ ONLINE -> TẠO LINK THANH TOÁN
    try {
      const orderInfo = `Thanh toan don hang ${orderId} tai KaThoDe`;
      let payUrl =
        payment_method === "momo"
          ? await paymentService.createMoMoPayment(
              orderId,
              total_amount,
              orderInfo,
            )
          : await paymentService.createZaloPayPayment(
              orderId,
              total_amount,
              orderInfo,
            );

      return res
        .status(201)
        .json({ message: "Redirecting...", orderId, payUrl });
    } catch (error) {
      await rollbackStockAndVoucher(orderPayload);
      await orderModel.deleteOrder(orderId);
      throw error;
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const calculateShippingFee = async (req, res) => {
  try {
    const { items, to_ward_code, to_district_id } = req.body;
    if (!to_ward_code || !to_district_id || !items?.length) {
      return res
        .status(400)
        .json({ message: "Dữ liệu tính phí ship không hợp lệ" });
    }

    // Gọi thẳng sang Service
    const shipping_fee = await calculateFeeGHN(
      items,
      to_ward_code,
      to_district_id,
    );
    return res.status(200).json({ shipping_fee });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const momoWebhook = async (req, res) => {
  try {
    const { orderId, resultCode, transId } = req.body;
    const orderData = await orderModel.getOrderById(orderId);
    if (!orderData) return res.status(200).json({ message: "Order not found" });

    if (resultCode === 0) {
      await orderModel.updatePaymentStatus(orderId, "paid", transId);
      if (!orderData.shipment?.tracking_number) {
        try {
          const ghnData = await createOrderOnGHN(orderData);
          await orderModel.updateTrackingNumber(orderId, ghnData.order_code);
        } catch (err) {
          console.error("Lỗi đẩy GHN:", err);
        }
      }
    } else {
      if (orderData.payment.status === "pending") {
        await rollbackStockAndVoucher(orderData);
        await syncRestoredCart(orderData.user_id, orderData.items);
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
      await rollbackStockAndVoucher(orderData);
      const restoredCart = await syncRestoredCart(
        orderData.user_id,
        orderData.items,
      );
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
      await rollbackStockAndVoucher(orderData);
      const restoredCart = await syncRestoredCart(
        orderData.user_id,
        orderData.items,
      );
      await orderModel.deleteOrder(orderId);
      return res
        .status(200)
        .json({ message: "Giao dịch thất bại.", restored_cart: restoredCart });
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const ghnWebhook = async (req, res) => {
  try {
    const { OrderCode: trackingNumber, Status: ghnStatus } = req.body;
    if (!trackingNumber || !ghnStatus)
      return res.status(400).json({ message: "Invalid payload" });

    let systemStatus = "",
      shipmentStatus = "",
      paymentStatus = null;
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
        await rollbackStockAndVoucher(orderToUpdate);
      }
      await orderModel.updateShipmentStatus(
        trackingNumber,
        systemStatus,
        shipmentStatus,
        paymentStatus,
      );
    }
    return res.status(200).json({ code: 200, message: "Success" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const cancelOrder = async (req, res) => {
  try {
    const orderToCancel = await orderModel.getOrderById(req.params.id);
    if (!orderToCancel || orderToCancel.status === "cancelled") {
      return res
        .status(400)
        .json({ message: "Đơn hàng không tồn tại hoặc đã hủy!" });
    }

    const updatedOrder = await orderModel.cancelOrder(
      req.params.id,
      req.user._id,
    );
    if (!updatedOrder)
      return res.status(400).json({ message: "Không thể hủy đơn hàng này." });

    await rollbackStockAndVoucher(orderToCancel);
    return res
      .status(200)
      .json({ message: "Hủy đơn hàng thành công", order: updatedOrder });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const updateOrderStatus = async (req, res) => {
  try {
    const { ghnStatus } = req.body;
    if (!ghnStatus) return res.status(400).json({ message: "Thiếu ghnStatus" });

    const orderToUpdate = await orderModel.getOrderById(req.params.id);
    if (!orderToUpdate)
      return res.status(404).json({ message: "Đơn hàng không tồn tại!" });

    let systemStatus = "",
      shipmentStatus = "",
      paymentStatus = null;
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

    if (systemStatus === "cancelled" && orderToUpdate.status !== "cancelled") {
      await rollbackStockAndVoucher(orderToUpdate);
    }
    const updatedOrder = await orderModel.updateOrderStatusById(
      req.params.id,
      systemStatus,
      shipmentStatus,
      paymentStatus,
    );
    return res
      .status(200)
      .json({ message: "Cập nhật thành công", order: updatedOrder });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getMyOrders = async (req, res) => {
  try {
    res.status(200).json(await orderModel.getOrdersByUserId(req.user._id));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getAllOrdersAdmin = async (req, res) => {
  try {
    res.status(200).json(await orderModel.getAllOrders());
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getOrderByIdAdmin = async (req, res) => {
  try {
    const order = await orderModel.getOrderById(req.params.id);
    if (!order) return res.status(404).json({ message: "Không tìm thấy!" });
    res.status(200).json(order);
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
