// server/src/models/brandModel.js
import Joi from "joi";
import { ObjectId } from "mongodb";
import { GET_DB } from "../config/mongodb.js";
import { COLLECTIONS } from "../utils/constants.js";

const BRAND_SCHEMA = Joi.object({
  name: Joi.string().required().min(2).max(50),
  description: Joi.string().allow(null, "").default(""),
  created_at: Joi.date().default(() => new Date()),
  updated_at: Joi.date().default(() => new Date()),
  is_deleted: Joi.boolean().default(false),
});

const createNew = async (data) => {
  try {
    const validData = await BRAND_SCHEMA.validateAsync(data, {
      abortEarly: false,
    });
    return await GET_DB().collection(COLLECTIONS.BRANDS).insertOne(validData);
  } catch (error) {
    throw new Error(error);
  }
};

const getAll = async () => {
  try {
    return await GET_DB()
      .collection(COLLECTIONS.BRANDS)
      .find({ is_deleted: false })
      .sort({ created_at: -1 })
      .toArray();
  } catch (error) {
    throw new Error(error);
  }
};

const updateBrand = async (id, data) => {
  try {
    const updateDoc = {
      $set: {
        ...data,
        updated_at: new Date(),
      },
    };
    return await GET_DB()
      .collection(COLLECTIONS.BRANDS)
      .findOneAndUpdate(
        { _id: new ObjectId(id), is_deleted: false },
        updateDoc,
        { returnDocument: "after" },
      );
  } catch (error) {
    throw new Error(error);
  }
};

const softDelete = async (id) => {
  try {
    return await GET_DB()
      .collection(COLLECTIONS.BRANDS)
      .findOneAndUpdate(
        { _id: new ObjectId(id) },
        { $set: { is_deleted: true, updated_at: new Date() } },
        { returnDocument: "after" },
      );
  } catch (error) {
    throw new Error(error);
  }
};

export const brandModel = { createNew, getAll, updateBrand, softDelete };
