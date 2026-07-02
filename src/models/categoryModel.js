// server/src/models/categoryModel.js
import Joi from "joi";
import { ObjectId } from "mongodb";
import { GET_DB } from "../config/mongodb.js";
import { COLLECTIONS } from "../utils/constants.js";

const CATEGORY_SCHEMA = Joi.object({
  name: Joi.string().required().min(2).max(50),
  description: Joi.string().allow(null, "").default(""),
  created_at: Joi.date().timestamp("javascript").default(Date.now),
  updated_at: Joi.date().timestamp("javascript").default(Date.now),
  is_deleted: Joi.boolean().default(false),
});

const createNew = async (data) => {
  try {
    const validData = await CATEGORY_SCHEMA.validateAsync(data, {
      abortEarly: false,
    });
    return await GET_DB()
      .collection(COLLECTIONS.CATEGORIES)
      .insertOne(validData);
  } catch (error) {
    throw new Error(error);
  }
};

const getAll = async () => {
  try {
    return await GET_DB()
      .collection(COLLECTIONS.CATEGORIES)
      .aggregate([
        { $match: { is_deleted: false } },
        {
          $lookup: {
            from: COLLECTIONS.PRODUCTS,
            localField: "_id",
            foreignField: "category._id",
            as: "products",
          },
        },
        {
          $addFields: { itemCount: { $size: "$products" } },
        },
        { $project: { products: 0 } },
        { $sort: { created_at: -1 } },
      ])
      .toArray();
  } catch (error) {
    throw new Error(error);
  }
};

const updateCategory = async (id, data) => {
  try {
    const updateDoc = {
      $set: {
        ...data,
        updated_at: Date.now(),
      },
    };
    return await GET_DB()
      .collection(COLLECTIONS.CATEGORIES)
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
      .collection(COLLECTIONS.CATEGORIES)
      .findOneAndUpdate(
        { _id: new ObjectId(id) },
        { $set: { is_deleted: true, updated_at: Date.now() } },
        { returnDocument: "after" },
      );
  } catch (error) {
    throw new Error(error);
  }
};

export const categoryModel = { createNew, getAll, updateCategory, softDelete };
