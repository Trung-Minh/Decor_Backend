// server/src/models/promotionModel.js
import Joi from "joi";
import { ObjectId } from "mongodb";
import { GET_DB } from "../config/mongodb.js";
import { COLLECTIONS } from "../utils/constants.js";
import { toObjectId } from "../utils/dbHelpers.js";

const objectIdValidator = (value, helpers) => {
  if (value && !ObjectId.isValid(value)) return helpers.error("any.invalid");
  return value;
};

// Định nghĩa Schema
const PROMOTION_COLLECTION_SCHEMA = Joi.object({
  code: Joi.string().required().min(3).max(50).uppercase(),
  discount_value: Joi.number().required().min(0),
  discount_type: Joi.string().valid("percent", "fixed").required(),
  start_date: Joi.date().timestamp("javascript").required(),
  end_date: Joi.date().timestamp("javascript").required(),

  applicable_category_id: Joi.string()
    .custom(objectIdValidator)
    .allow(null, "")
    .default(null),

  created_at: Joi.date().default(() => new Date()),
  updated_at: Joi.date().default(() => new Date()),
  is_deleted: Joi.boolean().default(false),
});

const validateBeforeCreate = async (data) => {
  return await PROMOTION_COLLECTION_SCHEMA.validateAsync(data, {
    abortEarly: false,
  });
};

const createNew = async (data) => {
  try {
    const validData = await validateBeforeCreate(data);

    if (validData.applicable_category_id) {
      validData.applicable_category_id = toObjectId(
        validData.applicable_category_id,
      );
    } else {
      validData.applicable_category_id = null;
    }

    const result = await GET_DB()
      .collection(COLLECTIONS.PROMOTIONS)
      .insertOne(validData);
    return result;
  } catch (error) {
    throw new Error(error);
  }
};

const getAllPromotions = async () => {
  try {
    return await GET_DB()
      .collection(COLLECTIONS.PROMOTIONS)
      .find({ is_deleted: false })
      .sort({ created_at: -1 })
      .toArray();
  } catch (error) {
    throw new Error(error);
  }
};

const updatePromotion = async (id, updateData) => {
  try {
    if (updateData.applicable_category_id) {
      updateData.applicable_category_id = toObjectId(
        updateData.applicable_category_id,
      );
    } else if (
      updateData.applicable_category_id === "" ||
      updateData.applicable_category_id === null
    ) {
      updateData.applicable_category_id = null;
    }

    const updateDoc = {
      $set: { ...updateData, updated_at: new Date() },
    };

    const result = await GET_DB()
      .collection(COLLECTIONS.PROMOTIONS)
      .findOneAndUpdate({ _id: toObjectId(id), is_deleted: false }, updateDoc, {
        returnDocument: "after",
      });
    return result;
  } catch (error) {
    throw new Error(error);
  }
};

const deletePromotion = async (id) => {
  try {
    return await GET_DB()
      .collection(COLLECTIONS.PROMOTIONS)
      .updateOne(
        { _id: toObjectId(id), is_deleted: false },
        { $set: { is_deleted: true, updated_at: new Date() } },
      );
  } catch (error) {
    throw new Error(error);
  }
};

export const promotionModel = {
  createNew,
  getAllPromotions,
  updatePromotion,
  deletePromotion,
};
