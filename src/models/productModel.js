// server/src/models/productModel.js
import Joi from "joi";
import { ObjectId } from "mongodb";
import { GET_DB } from "../config/mongodb.js";
import { COLLECTIONS } from "../utils/constants.js";
import { toObjectId } from "../utils/dbHelpers.js";

import { buildPromotionAndPricePipeline } from "./pipelines/productPipeline.js";

const objectIdValidator = (value, helpers) => {
  if (!ObjectId.isValid(value)) return helpers.error("any.invalid");
  return new ObjectId(value);
};

const PRODUCT_COLLECTION_SCHEMA = Joi.object({
  name: Joi.string().required().min(3).max(200),
  overview: Joi.string().allow("").default(""),
  description: Joi.string().required(),
  price: Joi.number().required().min(0),
  stock_quantity: Joi.number().integer().min(0).required(),
  weight: Joi.number().min(0).required(),
  category: Joi.object({
    _id: Joi.string().custom(objectIdValidator).required(),
    name: Joi.string().required(),
  }).required(),
  brand: Joi.object({
    _id: Joi.string().custom(objectIdValidator).allow(null, ""),
    name: Joi.string().allow(null, ""),
  }).optional(),
  images: Joi.array()
    .items(
      Joi.object({
        image_url: Joi.string().required(),
        display_order: Joi.number().default(0),
        is_thumbnail: Joi.boolean().default(false),
        is_extract_vector: Joi.boolean().default(true),
      }),
    )
    .default([]),
  colors: Joi.array()
    .items(
      Joi.object({
        name: Joi.string().required(),
        value: Joi.string().required(),
      }),
    )
    .default([]),
  sizes: Joi.array()
    .items(Joi.object({ name: Joi.string().required() }))
    .default([]),
  promotion_ids: Joi.array()
    .items(Joi.string().custom(objectIdValidator))
    .default([]),
  created_at: Joi.date().default(() => new Date()),
  updated_at: Joi.date().default(() => new Date()),
  is_deleted: Joi.boolean().default(false),
});

const validateBeforeCreate = async (data) => {
  return await PRODUCT_COLLECTION_SCHEMA.validateAsync(data, {
    abortEarly: false,
  });
};

// ================= NATIVE DRIVER QUERIES =================

const createNew = async (data) => {
  try {
    const validData = await validateBeforeCreate(data);
    validData.category._id = toObjectId(validData.category._id);
    if (validData.brand?._id)
      validData.brand._id = toObjectId(validData.brand._id);
    if (validData.promotion_ids?.length) {
      validData.promotion_ids = validData.promotion_ids.map((id) =>
        toObjectId(id),
      );
    }
    return await GET_DB().collection(COLLECTIONS.PRODUCTS).insertOne(validData);
  } catch (error) {
    throw new Error(error);
  }
};

const getAllProducts = async (filters = {}) => {
  try {
    const matchStage = {};
    if (filters.status === "deleted") {
      matchStage.is_deleted = true;
    } else if (filters.status !== "all") {
      matchStage.is_deleted = false;
    }
    if (filters.category_id)
      matchStage["category._id"] = toObjectId(filters.category_id);
    if (filters.search)
      matchStage.name = { $regex: filters.search, $options: "i" };
    if (filters.exclude) matchStage._id = { $ne: toObjectId(filters.exclude) };

    const pipeline = [
      { $match: matchStage },

      ...buildPromotionAndPricePipeline(new Date()),
      { $sort: { created_at: -1 } },
    ];

    if (filters.limit) pipeline.push({ $limit: Number(filters.limit) });

    return await GET_DB()
      .collection(COLLECTIONS.PRODUCTS)
      .aggregate(pipeline)
      .toArray();
  } catch (error) {
    throw new Error(error);
  }
};

const getProductById = async (id) => {
  try {
    const pipeline = [
      { $match: { _id: toObjectId(id), is_deleted: false } },

      ...buildPromotionAndPricePipeline(new Date()),
    ];
    const result = await GET_DB()
      .collection(COLLECTIONS.PRODUCTS)
      .aggregate(pipeline)
      .toArray();
    return result[0] || null;
  } catch (error) {
    throw new Error(error);
  }
};

const updateProduct = async (id, updateData) => {
  try {
    if (updateData.category?._id)
      updateData.category._id = toObjectId(updateData.category._id);
    if (updateData.brand?._id)
      updateData.brand._id = toObjectId(updateData.brand._id);
    if (updateData.promotion_ids?.length) {
      updateData.promotion_ids = updateData.promotion_ids.map((id) =>
        toObjectId(id),
      );
    }
    const updateDoc = { $set: { ...updateData, updated_at: new Date() } };
    return await GET_DB()
      .collection(COLLECTIONS.PRODUCTS)
      .findOneAndUpdate({ _id: toObjectId(id), is_deleted: false }, updateDoc, {
        returnDocument: "after",
      });
  } catch (error) {
    throw new Error(error);
  }
};

const decreaseStock = async (productId, quantity) => {
  try {
    return await GET_DB()
      .collection(COLLECTIONS.PRODUCTS)
      .updateOne(
        { _id: new ObjectId(productId) },
        { $inc: { stock_quantity: -quantity } },
      );
  } catch (error) {
    throw new Error(error);
  }
};

const increaseStock = async (productId, quantity) => {
  try {
    return await GET_DB()
      .collection(COLLECTIONS.PRODUCTS)
      .updateOne(
        { _id: new ObjectId(productId) },
        { $inc: { stock_quantity: quantity } },
      );
  } catch (error) {
    throw new Error(error);
  }
};

const softDeleteProduct = async (id) => {
  try {
    return await GET_DB()
      .collection(COLLECTIONS.PRODUCTS)
      .updateOne(
        { _id: toObjectId(id), is_deleted: false },
        { $set: { is_deleted: true, updated_at: new Date() } },
      );
  } catch (error) {
    throw new Error(error);
  }
};

const restoreProduct = async (id) => {
  try {
    return await GET_DB()
      .collection(COLLECTIONS.PRODUCTS)
      .updateOne(
        { _id: toObjectId(id), is_deleted: true },
        { $set: { is_deleted: false, updated_at: new Date() } },
      );
  } catch (error) {
    throw new Error(error);
  }
};

const saveProductVectors = async (productId, imageVectorPairs) => {
  try {
    if (!imageVectorPairs || imageVectorPairs.length === 0) return;
    const vectorDocs = imageVectorPairs.map((item) => ({
      product_id: toObjectId(productId),
      image_url: item.image_url,
      vector: item.vector,
      created_at: new Date(),
    }));
    return await GET_DB()
      .collection(COLLECTIONS.PRODUCT_VECTORS)
      .insertMany(vectorDocs);
  } catch (error) {
    throw new Error(error);
  }
};

const deleteProductVectors = async (productId) => {
  try {
    return await GET_DB()
      .collection(COLLECTIONS.PRODUCT_VECTORS)
      .deleteMany({ product_id: toObjectId(productId) });
  } catch (error) {
    throw new Error(error);
  }
};

const searchProductsByVector = async (queryVector) => {
  try {
    const vectorPipeline = [
      {
        $vectorSearch: {
          index: "vector_index",
          path: "vector",
          queryVector: queryVector,
          numCandidates: 100,
          limit: 50,
        },
      },
      { $addFields: { searchScore: { $meta: "vectorSearchScore" } } },
      { $group: { _id: "$product_id", score: { $max: "$searchScore" } } },
      { $match: { score: { $gte: 0.8 } } },
      { $sort: { score: -1 } },
      { $limit: 10 },
      {
        $lookup: {
          from: COLLECTIONS.PRODUCTS || "products",
          localField: "_id",
          foreignField: "_id",
          as: "product",
        },
      },
      { $unwind: "$product" },
      { $match: { "product.is_deleted": false } },
      {
        $replaceRoot: {
          newRoot: { $mergeObjects: ["$product", { searchScore: "$score" }] },
        },
      },

      ...buildPromotionAndPricePipeline(new Date()),
    ];

    const collectionName = COLLECTIONS.PRODUCT_VECTORS || "product_vectors";
    return await GET_DB()
      .collection(collectionName)
      .aggregate(vectorPipeline)
      .toArray();
  } catch (error) {
    throw new Error(error);
  }
};

const getProductVectors = async (productId) => {
  try {
    return await GET_DB()
      .collection(COLLECTIONS.PRODUCT_VECTORS || "product_vectors")
      .find({ product_id: toObjectId(productId) })
      .toArray();
  } catch (error) {
    throw new Error(error);
  }
};

export const productModel = {
  createNew,
  getAllProducts,
  getProductById,
  updateProduct,
  softDeleteProduct,
  decreaseStock,
  increaseStock,
  restoreProduct,
  saveProductVectors,
  deleteProductVectors,
  searchProductsByVector,
  getProductVectors,
};
