import Joi from "joi";
import { ObjectId } from "mongodb";
import { GET_DB } from "../config/mongodb.js";
import { COLLECTIONS } from "../utils/constants.js";

export const ADDRESS_SCHEMA = Joi.object({
  receiver_name: Joi.string().required().trim().min(4).max(50),
  receiver_phone: Joi.string()
    .pattern(/^(0[3|5|7|8|9])[0-9]{8}$/)
    .required()
    .messages({
      "string.pattern.base": "Số điện thoại người nhận không hợp lệ!",
    }),
  street_detail: Joi.string().required().trim().min(4).max(100).messages({
    "string.min": "Địa chỉ chi tiết phải có ít nhất 4 ký tự!",
    "string.max": "Địa chỉ chi tiết không được vượt quá 100 ký tự!",
  }),
  ward: Joi.object({
    code: Joi.string().required(),
    name: Joi.string().required(),
  }),
  district: Joi.object({
    code: Joi.string().required(),
    name: Joi.string().required(),
  }),
  province: Joi.object({
    code: Joi.string().required(),
    name: Joi.string().required(),
  }),
});

const USER_SCHEMA = Joi.object({
  email: Joi.string()
    .email()
    .required()
    .regex(/^[a-zA-Z0-9._%+-]+@gmail\.com$/)
    .messages({
      "string.pattern.base": "Email không hợp lệ!",
    }),
  password_hash: Joi.string()
    .min(8)
    .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .messages({
      "string.pattern.base":
        "Mật khẩu phải chứa ít nhất 8 ký tự, bao gồm chữ hoa, chữ thường và số!",
    })
    .allow(null, ""),
  fullname: Joi.string().required().trim().min(4).max(50),
  avatar_url: Joi.string().uri().allow(null, "").default(null),
  phone: Joi.string()
    .pattern(/^(0[3|5|7|8|9])[0-9]{8}$/)
    .allow(null, "")
    .default(null)
    .messages({
      "string.pattern.base":
        "Số điện thoại không đúng định dạng 10 số tại Việt Nam!",
    }),
  role: Joi.string().valid("customer", "staff", "admin").default("customer"),
  cart_items: Joi.array().default([]),
  status: Joi.string().valid("active", "inactive", "banned").default("active"),
  refresh_token: Joi.string().allow(null, "").default(null),
  addresses: Joi.array().items(ADDRESS_SCHEMA).default([]),
  created_at: Joi.date().default(() => new Date()),
  updated_at: Joi.date().default(() => new Date()),
  is_deleted: Joi.boolean().default(false),
});

const validateData = async (data) => {
  return await USER_SCHEMA.validateAsync(data, { abortEarly: false });
};

const createNew = async (data) => {
  try {
    const validData = await validateData(data);
    return await GET_DB().collection(COLLECTIONS.USERS).insertOne(validData);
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

const getAllUsers = async () => {
  try {
    return await GET_DB()
      .collection(COLLECTIONS.USERS)
      .find({ is_deleted: false })
      .project({ password_hash: 0, refresh_token: 0, cart_items: 0 })
      .sort({ created_at: -1 })
      .toArray();
  } catch (error) {
    throw new Error(error);
  }
};

const updateUserRole = async (userId, role) => {
  try {
    return await GET_DB()
      .collection(COLLECTIONS.USERS)
      .findOneAndUpdate(
        { _id: new ObjectId(userId), is_deleted: false },
        { $set: { role: role, updated_at: new Date() } },
        { returnDocument: "after" },
      );
  } catch (error) {
    throw new Error(error);
  }
};

const updateUserStatus = async (userId, status) => {
  try {
    return await GET_DB()
      .collection(COLLECTIONS.USERS)
      .findOneAndUpdate(
        { _id: new ObjectId(userId), is_deleted: false },
        { $set: { status: status, updated_at: new Date() } },
        { returnDocument: "after" },
      );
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
        updated_at: new Date(),
      },
    };
    return await GET_DB()
      .collection(COLLECTIONS.USERS)
      .findOneAndUpdate(
        { _id: new ObjectId(userId), is_deleted: false },
        updateDoc,
        { returnDocument: "after" },
      );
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
    const user = await db.findOne({ _id: new ObjectId(userId) });
    const isFirstAddress = !user.addresses || user.addresses.length === 0;

    const newAddress = {
      _id: new ObjectId().toString(),
      receiver_name: addressData.receiver_name,
      receiver_phone: addressData.receiver_phone,
      street_detail: addressData.street_detail,
      ward: { code: addressData.ward.code, name: addressData.ward.name },
      district: {
        code: addressData.district.code,
        name: addressData.district.name,
      },
      province: {
        code: addressData.province.code,
        name: addressData.province.name,
      },
      is_default: isFirstAddress,
      created_at: new Date(),
      updated_at: new Date(),
    };

    return await db.findOneAndUpdate(
      { _id: new ObjectId(userId) },
      { $push: { addresses: newAddress } },
      { returnDocument: "after" },
    );
  } catch (error) {
    throw new Error(error);
  }
};

const updateAddress = async (userId, addressId, addressData) => {
  try {
    return await GET_DB()
      .collection(COLLECTIONS.USERS)
      .findOneAndUpdate(
        { _id: new ObjectId(userId), "addresses._id": addressId },
        {
          $set: {
            "addresses.$.receiver_name": addressData.receiver_name,
            "addresses.$.receiver_phone": addressData.receiver_phone,
            "addresses.$.street_detail": addressData.street_detail,
            "addresses.$.ward": addressData.ward,
            "addresses.$.district": addressData.district,
            "addresses.$.province": addressData.province,
            "addresses.$.updated_at": new Date(),
          },
        },
        { returnDocument: "after" },
      );
  } catch (error) {
    throw new Error(error);
  }
};

const deleteAddress = async (userId, addressId) => {
  try {
    const db = GET_DB().collection(COLLECTIONS.USERS);
    let result = await db.findOneAndUpdate(
      { _id: new ObjectId(userId) },
      { $pull: { addresses: { _id: addressId } } },
      { returnDocument: "after" },
    );

    if (result && result.addresses && result.addresses.length > 0) {
      const hasDefault = result.addresses.some((addr) => addr.is_default);
      if (!hasDefault) {
        const firstAddressId = result.addresses[0]._id;
        result = await db.findOneAndUpdate(
          { _id: new ObjectId(userId), "addresses._id": firstAddressId },
          { $set: { "addresses.$.is_default": true } },
          { returnDocument: "after" },
        );
      }
    }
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

    return await db.findOneAndUpdate(
      { _id: new ObjectId(userId), "addresses._id": addressId },
      { $set: { "addresses.$.is_default": true, updated_at: new Date() } },
      { returnDocument: "after" },
    );
  } catch (error) {
    throw new Error(error);
  }
};

const syncCart = async (userId, payload) => {
  try {
    const db = GET_DB().collection(COLLECTIONS.USERS);
    const { action, item, cartItems } = payload;

    if (action === "SYNC_ALL") {
      return await db.findOneAndUpdate(
        { _id: new ObjectId(userId) },
        { $set: { cart_items: cartItems, updated_at: new Date() } },
        { returnDocument: "after" },
      );
    }

    if (action === "ADD") {
      let result = await db.findOneAndUpdate(
        {
          _id: new ObjectId(userId),
          cart_items: {
            $elemMatch: { id: item.id, color: item.color, size: item.size },
          },
        },
        {
          $inc: { "cart_items.$.quantity": item.quantity },
          $set: { updated_at: new Date() },
        },
        { returnDocument: "after" },
      );

      if (!result) {
        result = await db.findOneAndUpdate(
          { _id: new ObjectId(userId) },
          { $push: { cart_items: item }, $set: { updated_at: new Date() } },
          { returnDocument: "after" },
        );
      }
      return result;
    }

    if (action === "UPDATE_QUANTITY") {
      return await db.findOneAndUpdate(
        {
          _id: new ObjectId(userId),
          cart_items: {
            $elemMatch: { id: item.id, color: item.color, size: item.size },
          },
        },
        {
          $set: {
            "cart_items.$.quantity": item.quantity,
            updated_at: new Date(),
          },
        },
        { returnDocument: "after" },
      );
    }

    if (action === "REMOVE") {
      return await db.findOneAndUpdate(
        { _id: new ObjectId(userId) },
        {
          $pull: {
            cart_items: { id: item.id, color: item.color, size: item.size },
          },
          $set: { updated_at: new Date() },
        },
        { returnDocument: "after" },
      );
    }

    if (action === "CLEAR") {
      return await db.findOneAndUpdate(
        { _id: new ObjectId(userId) },
        { $set: { cart_items: [], updated_at: new Date() } },
        { returnDocument: "after" },
      );
    }
  } catch (error) {
    throw new Error(error);
  }
};

export const userModel = {
  createNew,
  addAddress,
  findByEmail,
  findById,
  getAllUsers,
  updateAddress,
  updateProfile,
  updateRefreshToken,
  updateUserRole,
  updateUserStatus,
  setDefaultAddress,
  syncCart,
  deleteAddress,
};
