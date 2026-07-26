import Joi from "joi";

import { ObjectId } from "mongodb";

import { GET_DB } from "../config/mongodb.js";
import { COLLECTIONS } from "../utils/constants.js";

// Khai báo cấu trúc chuẩn của Voucher dựa trên ERD
const VOUCHER_SCHEMA = Joi.object({
  code: Joi.string().trim().uppercase().required(),
  category: Joi.string().valid("order", "shipping").default("order"),
  discount_value: Joi.number().required(),
  discount_type: Joi.string().valid("percent", "fixed").required(),
  min_order_amount: Joi.number().default(0),
  usage_limit: Joi.number().min(0).default(0),
  start_date: Joi.date().timestamp("javascript").required(),
  end_date: Joi.date().timestamp("javascript").required(),
  is_public: Joi.boolean().default(true),

  created_at: Joi.date().default(() => new Date()),
  updated_at: Joi.date().default(() => new Date()),
  is_deleted: Joi.boolean().default(false),
});

// Hàm tạo mới Voucher (Dùng cho Admin)
const createNew = async (data) => {
  try {
    const validData = await VOUCHER_SCHEMA.validateAsync(data, {
      abortEarly: false,
    });
    return await GET_DB().collection(COLLECTIONS.VOUCHERS).insertOne(validData);
  } catch (error) {
    throw new Error(error);
  }
};

// Hàm lấy thông tin Voucher qua mã code
const getVoucherByCode = async (code) => {
  try {
    return await GET_DB().collection(COLLECTIONS.VOUCHERS).findOne({
      code: code.trim().toUpperCase(),
      is_deleted: false,
    });
  } catch (error) {
    throw new Error(error);
  }
};

// Hàm trừ số lượng sử dụng của Voucher đi 1
const decreaseUsage = async (code) => {
  try {
    return await GET_DB()
      .collection(COLLECTIONS.VOUCHERS)
      .findOneAndUpdate(
        { code: code.trim().toUpperCase() },
        {
          $inc: { usage_limit: -1 },
          $set: { updated_at: new Date() },
        },
        { returnDocument: "after" },
      );
  } catch (error) {
    throw new Error(error);
  }
};

const getAvailableVouchers = async () => {
  try {
    const now = new Date();
    return await GET_DB()
      .collection(COLLECTIONS.VOUCHERS)
      .find({
        is_deleted: false,
        is_public: true,
        usage_limit: { $gt: 0 },
        start_date: { $lte: now },
        end_date: { $gte: now },
      })
      .sort({ created_at: -1 })
      .toArray();
  } catch (error) {
    throw new Error(error);
  }
};

// Hàm cộng lại số lượng sử dụng của Voucher đi 1 (Dùng khi hủy đơn)
const increaseUsage = async (code) => {
  try {
    return await GET_DB()
      .collection(COLLECTIONS.VOUCHERS)
      .findOneAndUpdate(
        { code: code.trim().toUpperCase() },
        {
          $inc: { usage_limit: 1 },
          $set: { updated_at: new Date() },
        },
        { returnDocument: "after" },
      );
  } catch (error) {
    throw new Error(error);
  }
};

const getAllVouchers = async () => {
  try {
    return await GET_DB()
      .collection(COLLECTIONS.VOUCHERS)
      .find({ is_deleted: false })
      .sort({ created_at: -1 })
      .toArray();
  } catch (error) {
    throw new Error(error);
  }
};

const updateVoucher = async (id, data) => {
  try {
    // Không cho phép update trực tiếp _id hoặc is_deleted
    delete data._id;
    delete data.is_deleted;

    return await GET_DB()
      .collection(COLLECTIONS.VOUCHERS)
      .findOneAndUpdate(
        { _id: new ObjectId(id), is_deleted: false },
        { $set: { ...data, updated_at: new Date() } },
        { returnDocument: "after" },
      );
  } catch (error) {
    throw new Error(error);
  }
};

const deleteVoucher = async (id) => {
  try {
    return await GET_DB()
      .collection(COLLECTIONS.VOUCHERS)
      .findOneAndUpdate(
        { _id: new ObjectId(id), is_deleted: false },
        { $set: { is_deleted: true, updated_at: new Date() } },
        { returnDocument: "after" },
      );
  } catch (error) {
    throw new Error(error);
  }
};

export const voucherModel = {
  createNew,
  getVoucherByCode,
  decreaseUsage,
  getAvailableVouchers,
  increaseUsage,
  getAllVouchers,
  updateVoucher,
  deleteVoucher,
};
