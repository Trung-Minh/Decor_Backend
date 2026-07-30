import Joi from "joi";

import { ObjectId } from "mongodb";

import { GET_DB } from "../config/mongodb.js";
import { COLLECTIONS } from "../utils/constants.js";

const REVIEW_SCHEMA = Joi.object({
  user_id: Joi.string().required(),
  product_id: Joi.string().required(),
  order_id: Joi.string().allow(null, "").default(null),
  rating: Joi.number().min(1).max(5).required(),
  comment: Joi.string().trim().min(3).required(),
  images: Joi.array().items(Joi.string()).default([]),

  // Shop có thể phản hồi lại đánh giá
  shop_reply: Joi.object({
    comment: Joi.string().required(),
    replied_at: Joi.date().default(() => new Date()),
  }).default(null),

  created_at: Joi.date().default(() => new Date()),
  updated_at: Joi.date().default(() => new Date()),
});

const createNew = async (data) => {
  try {
    const validData = await REVIEW_SCHEMA.validateAsync(data, {
      abortEarly: false,
    });

    validData.user_id = new ObjectId(validData.user_id);
    validData.product_id = new ObjectId(validData.product_id);
    if (validData.order_id) {
      validData.order_id = new ObjectId(validData.order_id);
    }

    return await GET_DB().collection(COLLECTIONS.REVIEWS).insertOne(validData);
  } catch (error) {
    throw new Error(error);
  }
};

const getReviewsByProductId = async (productId) => {
  try {
    return await GET_DB()
      .collection(COLLECTIONS.REVIEWS)
      .aggregate([
        { $match: { product_id: new ObjectId(productId) } },
        { $sort: { created_at: -1 } },
        // Lookup lấy thông tin user
        {
          $lookup: {
            from: COLLECTIONS.USERS,
            localField: "user_id",
            foreignField: "_id",
            as: "user_info",
          },
        },
        { $unwind: "$user_info" },
        {
          $project: {
            _id: 1,
            user_id: 1,
            product_id: 1,
            order_id: 1,
            rating: 1,
            comment: 1,
            images: 1,
            shop_reply: 1,
            created_at: 1,
            updated_at: 1,
            // Chỉ lấy đúng id, tên và avatar của user
            "user_info._id": 1,
            "user_info.fullname": 1,
            "user_info.full_name": 1,
            "user_info.username": 1,
            "user_info.name": 1,
            "user_info.avatar_url": 1,
          },
        },
      ])
      .toArray();
  } catch (error) {
    throw new Error(error);
  }
};

// Lấy thống kê số sao trung bình của 1 sản phẩm
const getProductRatingStats = async (productId) => {
  try {
    const stats = await GET_DB()
      .collection(COLLECTIONS.REVIEWS)
      .aggregate([
        { $match: { product_id: new ObjectId(productId) } },
        {
          $group: {
            _id: "$product_id",
            average_rating: { $avg: "$rating" },
            total_reviews: { $sum: 1 },
          },
        },
      ])
      .toArray();

    return stats[0] || { average_rating: 0, total_reviews: 0 };
  } catch (error) {
    throw new Error(error);
  }
};

const checkUserReviewedProduct = async (userId, productId) => {
  try {
    const review = await GET_DB()
      .collection(COLLECTIONS.REVIEWS)
      .findOne({
        user_id: new ObjectId(userId),
        product_id: new ObjectId(productId),
      });

    return !!review; // Trả về true nếu đã đánh giá
  } catch (error) {
    throw new Error(error);
  }
};

// hàm lấy tất cả đánh giá cho Admin/Staff
const getAllReviews = async () => {
  try {
    return await GET_DB()
      .collection(COLLECTIONS.REVIEWS)
      .aggregate([
        { $sort: { created_at: -1 } },
        // Lấy thông tin người dùng
        {
          $lookup: {
            from: COLLECTIONS.USERS,
            localField: "user_id",
            foreignField: "_id",
            as: "user_info",
          },
        },
        { $unwind: { path: "$user_info", preserveNullAndEmptyArrays: true } },
        // Lấy thông tin sản phẩm để biết đang đánh giá cái gì
        {
          $lookup: {
            from: COLLECTIONS.PRODUCTS,
            localField: "product_id",
            foreignField: "_id",
            as: "product_info",
          },
        },
        {
          $unwind: { path: "$product_info", preserveNullAndEmptyArrays: true },
        },
        {
          $project: {
            // Lọc bớt dữ liệu thừa
            "user_info.password_hash": 0,
            "user_info.refresh_token": 0,
            "user_info.cart_items": 0,
            "user_info.addresses": 0,
            "product_info.description": 0,
          },
        },
      ])
      .toArray();
  } catch (error) {
    throw new Error(error);
  }
};

// Bổ sung hàm xóa đánh giá vi phạm
const deleteReview = async (reviewId) => {
  try {
    return await GET_DB()
      .collection(COLLECTIONS.REVIEWS)
      .deleteOne({ _id: new ObjectId(reviewId) });
  } catch (error) {
    throw new Error(error);
  }
};

const replyToReview = async (reviewId, replyComment) => {
  try {
    const updateDoc = {
      $set: {
        shop_reply: {
          comment: replyComment,
          replied_at: new Date(),
        },
        updated_at: new Date(),
      },
    };

    return await GET_DB()
      .collection(COLLECTIONS.REVIEWS)
      .findOneAndUpdate({ _id: new ObjectId(reviewId) }, updateDoc, {
        returnDocument: "after",
      });
  } catch (error) {
    throw new Error(error);
  }
};

export const reviewModel = {
  createNew,
  getAllReviews,
  getProductRatingStats,
  getReviewsByProductId,
  checkUserReviewedProduct,
  deleteReview,
  replyToReview,
};
