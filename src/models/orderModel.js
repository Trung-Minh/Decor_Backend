import Joi from "joi";

import { ObjectId } from "mongodb";

import { voucherModel } from "./voucherModel.js";

import { GET_DB } from "../config/mongodb.js";
import { COLLECTIONS } from "../utils/constants.js";

const ORDER_SCHEMA = Joi.object({
  user_id: Joi.string().required(),
  items: Joi.array()
    .items(
      Joi.object({
        product_id: Joi.string().required(),
        image: Joi.string().allow(null, ""),
        name: Joi.string().required(),
        price: Joi.number().required(),
        quantity: Joi.number().required(),
        color: Joi.string().allow(null, ""),
        size: Joi.string().allow(null, ""),
      }),
    )
    .min(1)
    .required(),

  total_amount: Joi.number().required(),
  shipping_fee: Joi.number().default(0),

  applied_voucher: Joi.string().allow(null, "").default(null),
  discount_amount: Joi.number().default(0),
  applied_freeship_voucher: Joi.string().allow(null, "").default(null),
  freeship_discount_amount: Joi.number().default(0),

  delivery_address: Joi.object({
    receiver_name: Joi.string().required(),
    receiver_phone: Joi.string().required(),
    street_detail: Joi.string().required(),
    ward: Joi.object({ code: Joi.string(), name: Joi.string() }),
    district: Joi.object({ code: Joi.string(), name: Joi.string() }),
    province: Joi.object({ code: Joi.string(), name: Joi.string() }),
  }).required(),

  payment: Joi.object({
    method: Joi.string().valid("cod", "momo", "zalopay").required(),
    status: Joi.string()
      .valid("pending", "paid", "failed", "refunded")
      .default("pending"),
    transaction_id: Joi.string().allow(null, "").default(null),
  }).required(),

  shipment: Joi.object({
    status: Joi.string()
      .valid("preparing", "delivering", "delivered", "returned", "cancelled")
      .default("preparing"),
    tracking_number: Joi.string().allow(null, "").default(null),
  }).default(),

  status: Joi.string()
    .valid("pending", "processing", "shipped", "delivered", "cancelled")
    .default("pending"),
  created_at: Joi.date().default(() => new Date()),
  updated_at: Joi.date().default(() => new Date()),
});

const createNew = async (data) => {
  try {
    const validData = await ORDER_SCHEMA.validateAsync(data, {
      abortEarly: false,
    });
    validData.user_id = new ObjectId(validData.user_id);
    validData.items = validData.items.map((item) => ({
      ...item,
      product_id: new ObjectId(item.product_id),
    }));

    return await GET_DB().collection(COLLECTIONS.ORDERS).insertOne(validData);
  } catch (error) {
    throw new Error(error);
  }
};

const updatePaymentStatus = async (
  orderId,
  paymentStatus,
  transactionId = null,
) => {
  try {
    return await GET_DB()
      .collection(COLLECTIONS.ORDERS)
      .findOneAndUpdate(
        { _id: new ObjectId(orderId) },
        {
          $set: {
            "payment.status": paymentStatus,
            "payment.transaction_id": transactionId,
            status: paymentStatus === "paid" ? "processing" : "pending",
          },
        },
        { returnDocument: "after" },
      );
  } catch (error) {
    throw new Error(error);
  }
};

const getOrdersByUserId = async (userId) => {
  try {
    return await GET_DB()
      .collection(COLLECTIONS.ORDERS)
      .find({ user_id: new ObjectId(userId) })
      .sort({ created_at: -1 })
      .toArray();
  } catch (error) {
    throw new Error(error);
  }
};

const cancelOrder = async (orderId, userId) => {
  try {
    return await GET_DB()
      .collection(COLLECTIONS.ORDERS)
      .findOneAndUpdate(
        {
          _id: new ObjectId(orderId),
          user_id: new ObjectId(userId),
          status: "pending",
        },
        {
          $set: { status: "cancelled" },
        },
        { returnDocument: "after" },
      );
  } catch (error) {
    throw new Error(error);
  }
};

const updateShipmentStatus = async (
  trackingNumber,
  systemStatus,
  shipmentStatus,
  paymentStatus = null,
) => {
  try {
    const updateFields = {
      status: systemStatus,
      "shipment.status": shipmentStatus,
    };

    if (paymentStatus) {
      updateFields["payment.status"] = paymentStatus;
    }

    return await GET_DB()
      .collection(COLLECTIONS.ORDERS)
      .findOneAndUpdate(
        { "shipment.tracking_number": trackingNumber },
        { $set: updateFields },
        { returnDocument: "after" },
      );
  } catch (error) {
    throw new Error(error);
  }
};

const checkUserPurchasedProduct = async (userId, productId) => {
  try {
    const order = await GET_DB()
      .collection(COLLECTIONS.ORDERS)
      .findOne({
        user_id: new ObjectId(userId),
        status: "delivered",
        "items.product_id": new ObjectId(productId),
      });

    return !!order;
  } catch (error) {
    throw new Error(error);
  }
};

const getOrderById = async (orderId) => {
  try {
    return await GET_DB()
      .collection(COLLECTIONS.ORDERS)
      .findOne({ _id: new ObjectId(orderId) });
  } catch (error) {
    throw new Error(error);
  }
};

const updateTrackingNumber = async (orderId, trackingNumber) => {
  try {
    return await GET_DB()
      .collection(COLLECTIONS.ORDERS)
      .findOneAndUpdate(
        { _id: new ObjectId(orderId) },
        { $set: { "shipment.tracking_number": trackingNumber } },
        { returnDocument: "after" },
      );
  } catch (error) {
    throw new Error(error);
  }
};

const deleteOrder = async (orderId) => {
  try {
    return await GET_DB()
      .collection(COLLECTIONS.ORDERS)
      .deleteOne({ _id: new ObjectId(orderId) });
  } catch (error) {
    throw new Error(error);
  }
};

// Hàm lấy toàn bộ đơn hàng cho Admin
const getAllOrders = async () => {
  try {
    return await GET_DB()
      .collection(COLLECTIONS.ORDERS)
      .find({})
      .sort({ created_at: -1 })
      .toArray();
  } catch (error) {
    throw new Error(error);
  }
};

// Hàm cập nhật trạng thái qua ID
const updateOrderStatusById = async (
  orderId,
  systemStatus,
  shipmentStatus,
  paymentStatus = null,
) => {
  try {
    const updateFields = {
      status: systemStatus,
      "shipment.status": shipmentStatus,
      updated_at: new Date(),
    };

    if (paymentStatus) {
      updateFields["payment.status"] = paymentStatus;
    }

    return await GET_DB()
      .collection(COLLECTIONS.ORDERS)
      .findOneAndUpdate(
        { _id: new ObjectId(orderId) },
        { $set: updateFields },
        { returnDocument: "after" },
      );
  } catch (error) {
    throw new Error(error);
  }
};

const getOrderByTrackingNumber = async (trackingNumber) => {
  try {
    return await GET_DB()
      .collection(COLLECTIONS.ORDERS)
      .findOne({ "shipment.tracking_number": trackingNumber });
  } catch (error) {
    throw new Error(error);
  }
};

export const orderModel = {
  createNew,
  getOrdersByUserId,
  getOrderById,
  getAllOrders,
  updatePaymentStatus,
  updateShipmentStatus,
  updateTrackingNumber,
  updateOrderStatusById,
  checkUserPurchasedProduct,
  cancelOrder,
  deleteOrder,
  getOrderByTrackingNumber,
};
