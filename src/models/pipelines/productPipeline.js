// server/src/models/pipelines/productPipeline.js
import { COLLECTIONS } from "../../utils/constants.js";

// Đóng gói logic tính toán khuyến mãi và giá giảm
export const buildPromotionAndPricePipeline = (now = new Date()) => {
  return [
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
                              $ifNull: ["$$promo.applicable_category_id", null],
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
      $addFields: { active_promo: "$best_promo_item.promo" },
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
                                { $min: [90, "$active_promo.discount_value"] },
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
};
