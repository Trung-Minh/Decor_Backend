import Joi from "joi";
import { ObjectId } from "mongodb";
import { GET_DB } from "../config/mongodb.js";
import { COLLECTIONS } from "../utils/constants.js";

// Schema bám sát 100% LDM
const USER_SCHEMA = Joi.object({
  email: Joi.string().email().required(),
  password_hash: Joi.string().allow(null, ""),
  fullname: Joi.string().required(),
  avatar_url: Joi.string().allow(null, "").default(null),
  phone: Joi.string().allow(null, "").default(null),
  role: Joi.string().valid("guest", "customer", "admin").default("customer"),

  status: Joi.string().valid("active", "inactive", "banned").default("active"),
  refresh_token: Joi.string().allow(null, "").default(null),

  // Mảng địa chỉ nhúng (Embedded array)
  addresses: Joi.array()
    .items(
      Joi.object({
        _id: Joi.string().default(() => new ObjectId().toString()),
        street_detail: Joi.string().required(),
        ward: Joi.object({
          code: Joi.string().required(),
          name: Joi.string().required(),
        }),
        province: Joi.object({
          code: Joi.string().required(),
          name: Joi.string().required(),
        }),
        is_default: Joi.boolean().default(false),
        created_at: Joi.date().timestamp("javascript").default(Date.now),
        updated_at: Joi.date().timestamp("javascript").default(Date.now),
      }),
    )
    .default([]),

  created_at: Joi.date().timestamp("javascript").default(Date.now),
  updated_at: Joi.date().timestamp("javascript").default(Date.now),
  is_deleted: Joi.boolean().default(false),
});

const validateData = async (data) => {
  return await USER_SCHEMA.validateAsync(data, { abortEarly: false });
};

// ================= NATIVE DRIVER QUERIES =================

const createNew = async (data) => {
  try {
    const validData = await validateData(data);
    const result = await GET_DB()
      .collection(COLLECTIONS.USERS)
      .insertOne(validData);
    return result;
  } catch (error) {
    throw new Error(error);
  }
};

const findByEmail = async (email) => {
  try {
    return await GET_DB()
      .collection(COLLECTIONS.USERS)
      .findOne({ email: email, is_deleted: false });
  } catch (error) {
    throw new Error(error);
  }
};

const findById = async (id) => {
  try {
    return await GET_DB()
      .collection(COLLECTIONS.USERS)
      .findOne({ _id: new ObjectId(id), is_deleted: false });
  } catch (error) {
    throw new Error(error);
  }
};

const updateProfile = async (userId, data) => {
  try {
    const updateDoc = {
      $set: {
        fullname: data.fullname,
        phone: data.phone,
        avatar_url: data.avatar_url,
        updated_at: Date.now(),
      },
    };
    const result = await GET_DB()
      .collection(COLLECTIONS.USERS)
      .findOneAndUpdate(
        { _id: new ObjectId(userId), is_deleted: false },
        updateDoc,
        { returnDocument: "after" },
      );
    return result;
  } catch (error) {
    throw new Error(error);
  }
};

const updateRefreshToken = async (userId, refreshToken) => {
  try {
    await GET_DB()
      .collection(COLLECTIONS.USERS)
      .updateOne(
        { _id: new ObjectId(userId) },
        { $set: { refresh_token: refreshToken } },
      );
  } catch (error) {
    throw new Error(error);
  }
};

const addAddress = async (userId, addressData) => {
  try {
    const db = GET_DB().collection(COLLECTIONS.USERS);

    // Kiểm tra xem user đã có địa chỉ nào chưa, nếu chưa thì auto set là default
    const user = await db.findOne({ _id: new ObjectId(userId) });
    const isFirstAddress = !user.addresses || user.addresses.length === 0;

    const newAddress = {
      _id: new ObjectId().toString(), // Tạo ID chuỗi ngẫu nhiên cho address
      street_detail: addressData.street_detail,
      ward: {
        code: addressData.ward_code || "W_MOCK",
        name: addressData.ward_name,
      },
      province: {
        code: addressData.province_code || "P_MOCK",
        name: addressData.province_name,
      },
      is_default: isFirstAddress ? true : false,
      created_at: Date.now(),
      updated_at: Date.now(),
    };

    const result = await db.findOneAndUpdate(
      { _id: new ObjectId(userId) },
      { $push: { addresses: newAddress } },
      { returnDocument: "after" },
    );
    return result;
  } catch (error) {
    throw new Error(error);
  }
};

const setDefaultAddress = async (userId, addressId) => {
  try {
    const db = GET_DB().collection(COLLECTIONS.USERS);

    await db.updateOne(
      { _id: new ObjectId(userId) },
      { $set: { "addresses.$[].is_default": false } },
    );

    const result = await db.findOneAndUpdate(
      { _id: new ObjectId(userId), "addresses._id": addressId },
      {
        $set: {
          "addresses.$.is_default": true,
          updated_at: Date.now(),
        },
      },
      { returnDocument: "after" },
    );
    return result;
  } catch (error) {
    throw new Error(error);
  }
};

export const userModel = {
  createNew,
  findByEmail,
  findById,
  updateProfile,
  addAddress,
  setDefaultAddress,
  updateRefreshToken,
};
