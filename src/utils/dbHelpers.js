// server/src/utils/dbHelpers.js

import { ObjectId } from "mongodb";

/**
 * Chuyển đổi string sang ObjectId một cách an toàn.
 * Nếu string không hợp lệ, trả về null thay vì throw error làm sập hệ thống.
 */
export const toObjectId = (id) => {
  try {
    return new ObjectId(id);
  } catch (error) {
    return null;
  }
};
