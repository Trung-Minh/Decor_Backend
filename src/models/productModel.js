// server/src/models/productModel.js
import Joi from "joi";
import { ObjectId } from "mongodb";
import { GET_DB } from "../config/mongodb.js";
import { COLLECTIONS } from "../utils/constants.js";
import { toObjectId } from "../utils/dbHelpers.js";

// Custom validation cho ObjectId
const objectIdValidator = (value, helpers) => {
  if (!ObjectId.isValid(value)) return helpers.error("any.invalid");
  return new ObjectId(value);
};

// Định nghĩa schema bám sát LDM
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
    .items(
      Joi.object({
        name: Joi.string().required(),
      }),
    )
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
    // Transform ObjectIds
    validData.category._id = toObjectId(validData.category._id);
    if (validData.brand?._id)
      validData.brand._id = toObjectId(validData.brand._id);
    if (validData.promotion_ids?.length) {
      validData.promotion_ids = validData.promotion_ids.map((id) =>
        toObjectId(id),
      );
    }

    const result = await GET_DB()
      .collection(COLLECTIONS.PRODUCTS)
      .insertOne(validData);
    return result;
  } catch (error) {
    throw new Error(error);
  }
};

const getAllProducts = async (filters = {}) => {
  try {
    const matchStage = {};
    const now = new Date();

    if (filters.status === "deleted") {
      matchStage.is_deleted = true;
    } else if (filters.status === "all") {
    } else {
      matchStage.is_deleted = false;
    }

    if (filters.category_id)
      matchStage["category._id"] = toObjectId(filters.category_id);
    if (filters.search)
      matchStage.name = { $regex: filters.search, $options: "i" };
    if (filters.exclude) matchStage._id = { $ne: toObjectId(filters.exclude) };

    const pipeline = [
      { $match: matchStage },
      // 🛠️ LỚP BẢO VỆ 1: Ép kiểu price sang Number trong DB trước khi tính toán
      {
        $addFields: {
          price: { $toDouble: { $ifNull: ["$price", 0] } },
        },
      },
      {
        $lookup: {
          from: COLLECTIONS.REVIEWS,
          localField: "_id",
          foreignField: "product_id",
          as: "product_reviews",
        },
      },
      {
        $lookup: {
          from: COLLECTIONS.PROMOTIONS,
          localField: "promotion_ids",
          foreignField: "_id",
          as: "promotions_data",
        },
      },
      {
        $addFields: {
          valid_promotions: {
            $map: {
              input: {
                $filter: {
                  input: "$promotions_data",
                  as: "promo",
                  cond: {
                    $and: [
                      { $eq: ["$$promo.is_deleted", false] },
                      { $lte: ["$$promo.start_date", now] },
                      { $gte: ["$$promo.end_date", now] },
                      {
                        $or: [
                          {
                            $eq: [
                              {
                                $ifNull: [
                                  "$$promo.applicable_category_id",
                                  null,
                                ],
                              },
                              null,
                            ],
                          },
                          {
                            $eq: [
                              "$$promo.applicable_category_id",
                              "$category._id",
                            ],
                          },
                        ],
                      },
                    ],
                  },
                },
              },
              as: "p",
              in: {
                promo: "$$p",
                discount_amount: {
                  $cond: {
                    if: { $eq: ["$$p.discount_type", "percent"] },
                    then: {
                      $multiply: [
                        "$price",
                        { $divide: ["$$p.discount_value", 100] },
                      ],
                    },
                    else: "$$p.discount_value",
                  },
                },
              },
            },
          },
        },
      },
      {
        $addFields: {
          reviewCount: { $size: "$product_reviews" },
          rating: {
            $cond: {
              if: { $gt: [{ $size: "$product_reviews" }, 0] },
              then: { $avg: "$product_reviews.rating" },
              else: 5,
            },
          },
          sorted_promos: {
            $sortArray: {
              input: "$valid_promotions",
              sortBy: { discount_amount: -1 },
            },
          },
        },
      },
      {
        $addFields: {
          best_promo_item: { $arrayElemAt: ["$sorted_promos", 0] },
        },
      },
      {
        $addFields: {
          active_promo: "$best_promo_item.promo",
        },
      },
      {
        $addFields: {
          originalPrice: "$price",
          price: {
            $cond: {
              if: { $not: ["$active_promo"] },
              then: "$price",
              else: {
                $max: [
                  { $multiply: ["$price", 0.1] },
                  {
                    $cond: {
                      if: { $eq: ["$active_promo.discount_type", "percent"] },
                      then: {
                        $subtract: [
                          "$price",
                          {
                            $divide: [
                              {
                                $multiply: [
                                  "$price",
                                  {
                                    $min: [90, "$active_promo.discount_value"],
                                  },
                                ],
                              },
                              100,
                            ],
                          },
                        ],
                      },
                      else: {
                        $subtract: ["$price", "$active_promo.discount_value"],
                      },
                    },
                  },
                ],
              },
            },
          },
          discountRate: {
            $cond: {
              if: { $not: ["$active_promo"] },
              then: 0,
              else: {
                $min: [
                  90,
                  {
                    $cond: {
                      if: { $eq: ["$active_promo.discount_type", "percent"] },
                      then: "$active_promo.discount_value",
                      else: {
                        $round: [
                          {
                            $multiply: [
                              {
                                $divide: [
                                  "$active_promo.discount_value",
                                  "$price",
                                ],
                              },
                              100,
                            ],
                          },
                          0,
                        ],
                      },
                    },
                  },
                ],
              },
            },
          },
        },
      },
      {
        $project: {
          product_reviews: 0,
          promotions_data: 0,
          valid_promotions: 0,
          sorted_promos: 0,
          best_promo_item: 0,
          active_promo: 0,
        },
      },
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
    const now = new Date();

    const pipeline = [
      {
        $match: {
          _id: toObjectId(id),
          is_deleted: false,
        },
      },
      {
        $addFields: {
          price: { $toDouble: { $ifNull: ["$price", 0] } },
        },
      },
      {
        $lookup: {
          from: COLLECTIONS.REVIEWS,
          localField: "_id",
          foreignField: "product_id",
          as: "product_reviews",
        },
      },
      {
        $lookup: {
          from: COLLECTIONS.PROMOTIONS,
          localField: "promotion_ids",
          foreignField: "_id",
          as: "promotions_data",
        },
      },
      {
        $addFields: {
          valid_promotions: {
            $map: {
              input: {
                $filter: {
                  input: "$promotions_data",
                  as: "promo",
                  cond: {
                    $and: [
                      { $eq: ["$$promo.is_deleted", false] },
                      { $lte: ["$$promo.start_date", now] },
                      { $gte: ["$$promo.end_date", now] },
                      {
                        $or: [
                          {
                            $eq: [
                              {
                                $ifNull: [
                                  "$$promo.applicable_category_id",
                                  null,
                                ],
                              },
                              null,
                            ],
                          },
                          {
                            $eq: [
                              "$$promo.applicable_category_id",
                              "$category._id",
                            ],
                          },
                        ],
                      },
                    ],
                  },
                },
              },
              as: "p",
              in: {
                promo: "$$p",
                discount_amount: {
                  $cond: {
                    if: { $eq: ["$$p.discount_type", "percent"] },
                    then: {
                      $multiply: [
                        "$price",
                        { $divide: ["$$p.discount_value", 100] },
                      ],
                    },
                    else: "$$p.discount_value",
                  },
                },
              },
            },
          },
        },
      },
      {
        $addFields: {
          reviewCount: { $size: "$product_reviews" },
          rating: {
            $cond: {
              if: { $gt: [{ $size: "$product_reviews" }, 0] },
              then: { $avg: "$product_reviews.rating" },
              else: 5,
            },
          },
          sorted_promos: {
            $sortArray: {
              input: "$valid_promotions",
              sortBy: { discount_amount: -1 },
            },
          },
        },
      },
      {
        $addFields: {
          best_promo_item: { $arrayElemAt: ["$sorted_promos", 0] },
        },
      },
      {
        $addFields: {
          active_promo: "$best_promo_item.promo",
        },
      },
      {
        $addFields: {
          originalPrice: "$price",
          price: {
            $cond: {
              if: { $not: ["$active_promo"] },
              then: "$price",
              else: {
                $max: [
                  { $multiply: ["$price", 0.1] },
                  {
                    $cond: {
                      if: { $eq: ["$active_promo.discount_type", "percent"] },
                      then: {
                        $subtract: [
                          "$price",
                          {
                            $divide: [
                              {
                                $multiply: [
                                  "$price",
                                  {
                                    $min: [90, "$active_promo.discount_value"],
                                  },
                                ],
                              },
                              100,
                            ],
                          },
                        ],
                      },
                      else: {
                        $subtract: ["$price", "$active_promo.discount_value"],
                      },
                    },
                  },
                ],
              },
            },
          },
          discountRate: {
            $cond: {
              if: { $not: ["$active_promo"] },
              then: 0,
              else: {
                $min: [
                  90,
                  {
                    $cond: {
                      if: { $eq: ["$active_promo.discount_type", "percent"] },
                      then: "$active_promo.discount_value",
                      else: {
                        $round: [
                          {
                            $multiply: [
                              {
                                $divide: [
                                  "$active_promo.discount_value",
                                  "$price",
                                ],
                              },
                              100,
                            ],
                          },
                          0,
                        ],
                      },
                    },
                  },
                ],
              },
            },
          },
        },
      },
      {
        $project: {
          product_reviews: 0,
          promotions_data: 0,
          valid_promotions: 0,
          sorted_promos: 0,
          best_promo_item: 0,
          active_promo: 0,
        },
      },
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
    if (updateData.category?._id) {
      updateData.category._id = toObjectId(updateData.category._id);
    }
    if (updateData.brand?._id) {
      updateData.brand._id = toObjectId(updateData.brand._id);
    }
    if (updateData.promotion_ids?.length) {
      updateData.promotion_ids = updateData.promotion_ids.map((promoId) =>
        toObjectId(promoId),
      );
    }

    const updateDoc = {
      $set: {
        ...updateData,
        updated_at: new Date(),
      },
    };

    const result = await GET_DB()
      .collection(COLLECTIONS.PRODUCTS)
      .findOneAndUpdate({ _id: toObjectId(id), is_deleted: false }, updateDoc, {
        returnDocument: "after",
      });
    return result;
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
    const result = await GET_DB()
      .collection(COLLECTIONS.PRODUCTS)
      .updateOne(
        { _id: toObjectId(id), is_deleted: false },
        {
          $set: {
            is_deleted: true,
            updated_at: new Date(),
          },
        },
      );
    return result;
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
    const now = new Date();
    const vectorPipeline = [
      {
        $vectorSearch: {
          index: "vector_index",
          path: "vector",
          queryVector: queryVector,
          numCandidates: 100,
          limit: 50, // Lấy ra 50 ứng viên gần nhất
        },
      },
      {
        $addFields: {
          searchScore: { $meta: "vectorSearchScore" }, // MongoDB tự tính điểm giống nhau
        },
      },
      {
        $group: {
          _id: "$product_id",
          score: { $max: "$searchScore" },
        },
      },

      // BỘ LỌC NGƯỠNG (THRESHOLD)
      {
        $match: {
          score: { $gte: 0.85 },
        },
      },

      { $sort: { score: -1 } },
      { $limit: 10 }, // Sau khi lọc ngưỡng, chỉ lấy tối đa 10 cái tốt nhất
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

      {
        $addFields: {
          price: { $toDouble: { $ifNull: ["$price", 0] } },
        },
      },
      {
        $lookup: {
          from: COLLECTIONS.REVIEWS || "reviews",
          localField: "_id",
          foreignField: "product_id",
          as: "product_reviews",
        },
      },
      {
        $lookup: {
          from: COLLECTIONS.PROMOTIONS || "promotions",
          localField: "promotion_ids",
          foreignField: "_id",
          as: "promotions_data",
        },
      },
      {
        $addFields: {
          valid_promotions: {
            $map: {
              input: {
                $filter: {
                  input: "$promotions_data",
                  as: "promo",
                  cond: {
                    $and: [
                      { $eq: ["$$promo.is_deleted", false] },
                      { $lte: ["$$promo.start_date", now] },
                      { $gte: ["$$promo.end_date", now] },
                      {
                        $or: [
                          {
                            $eq: [
                              {
                                $ifNull: [
                                  "$$promo.applicable_category_id",
                                  null,
                                ],
                              },
                              null,
                            ],
                          },
                          {
                            $eq: [
                              "$$promo.applicable_category_id",
                              "$category._id",
                            ],
                          },
                        ],
                      },
                    ],
                  },
                },
              },
              as: "p",
              in: {
                promo: "$$p",
                discount_amount: {
                  $cond: {
                    if: { $eq: ["$$p.discount_type", "percent"] },
                    then: {
                      $multiply: [
                        "$price",
                        { $divide: ["$$p.discount_value", 100] },
                      ],
                    },
                    else: "$$p.discount_value",
                  },
                },
              },
            },
          },
        },
      },
      {
        $addFields: {
          reviewCount: { $size: "$product_reviews" },
          rating: {
            $cond: {
              if: { $gt: [{ $size: "$product_reviews" }, 0] },
              then: { $avg: "$product_reviews.rating" },
              else: 5,
            },
          },
          sorted_promos: {
            $sortArray: {
              input: "$valid_promotions",
              sortBy: { discount_amount: -1 },
            },
          },
        },
      },
      {
        $addFields: {
          best_promo_item: { $arrayElemAt: ["$sorted_promos", 0] },
        },
      },
      { $addFields: { active_promo: "$best_promo_item.promo" } },
      {
        $addFields: {
          originalPrice: "$price",
          price: {
            $cond: {
              if: { $not: ["$active_promo"] },
              then: "$price",
              else: {
                $max: [
                  { $multiply: ["$price", 0.1] },
                  {
                    $cond: {
                      if: { $eq: ["$active_promo.discount_type", "percent"] },
                      then: {
                        $subtract: [
                          "$price",
                          {
                            $divide: [
                              {
                                $multiply: [
                                  "$price",
                                  {
                                    $min: [90, "$active_promo.discount_value"],
                                  },
                                ],
                              },
                              100,
                            ],
                          },
                        ],
                      },
                      else: {
                        $subtract: ["$price", "$active_promo.discount_value"],
                      },
                    },
                  },
                ],
              },
            },
          },
          discountRate: {
            $cond: {
              if: { $not: ["$active_promo"] },
              then: 0,
              else: {
                $min: [
                  90,
                  {
                    $cond: {
                      if: { $eq: ["$active_promo.discount_type", "percent"] },
                      then: "$active_promo.discount_value",
                      else: {
                        $round: [
                          {
                            $multiply: [
                              {
                                $divide: [
                                  "$active_promo.discount_value",
                                  "$price",
                                ],
                              },
                              100,
                            ],
                          },
                          0,
                        ],
                      },
                    },
                  },
                ],
              },
            },
          },
          image: "$images",
        },
      },
      {
        $project: {
          product_reviews: 0,
          promotions_data: 0,
          valid_promotions: 0,
          sorted_promos: 0,
          best_promo_item: 0,
          active_promo: 0,
        },
      },
    ];

    const collectionName = COLLECTIONS.PRODUCT_VECTORS || "product_vectors";
    const searchResults = await GET_DB()
      .collection(collectionName)
      .aggregate(vectorPipeline)
      .toArray();

    return searchResults;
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
};
