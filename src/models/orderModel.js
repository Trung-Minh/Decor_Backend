import Joi from "joi";
import { ObjectId } from "mongodb";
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
      .valid("preparing", "delivering", "delivered")
      .default("preparing"),
    tracking_number: Joi.string().allow(null, "").default(null),
  }).default(),

  status: Joi.string()
    .valid("pending", "processing", "shipped", "delivered", "cancelled")
    .default("pending"),
  created_at: Joi.date().timestamp("javascript").default(Date.now),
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

export const orderModel = {
  createNew,
  updatePaymentStatus,
  getOrdersByUserId,
  cancelOrder,
};
