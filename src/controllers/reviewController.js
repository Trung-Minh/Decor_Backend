// server/src/controllers/reviewController.js
import { orderModel } from "../models/orderModel.js";
import { reviewModel } from "../models/reviewModel.js";
import { cloudinaryService } from "../services/cloudinaryService.js";

const createReview = async (req, res) => {
  try {
    const { product_id, order_id, rating, comment } = req.body;
    const user_id = req.user._id;

    if (!product_id || !rating || !comment) {
      return res
        .status(400)
        .json({ message: "Vui lòng điền đủ điểm đánh giá và bình luận!" });
    }

    const hasPurchased = await orderModel.checkUserPurchasedProduct(
      user_id,
      product_id,
    );

    if (!hasPurchased) {
      return res.status(403).json({
        message:
          "Bạn chỉ có thể đánh giá sản phẩm này sau khi đã mua và nhận hàng thành công!",
      });
    }

    const hasReviewed = await reviewModel.checkUserReviewedProduct(
      user_id,
      product_id,
    );

    if (hasReviewed) {
      return res.status(400).json({
        message:
          "Bạn đã đánh giá sản phẩm này rồi! Mỗi sản phẩm chỉ được đánh giá 1 lần.",
      });
    }

    let uploadedImageUrls = [];
    if (req.files && req.files.length > 0) {
      for (const file of req.files) {
        const url = await cloudinaryService.uploadFromBuffer(file.buffer);
        uploadedImageUrls.push(url);
      }
    }

    const payload = {
      user_id,
      product_id,
      order_id: order_id || null,
      rating: Number(rating),
      comment,
      images: uploadedImageUrls,
    };

    const createdReview = await reviewModel.createNew(payload);

    return res.status(201).json({
      message: "Đánh giá sản phẩm thành công!",
      reviewId: createdReview.insertedId,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getProductReviews = async (req, res) => {
  try {
    const { productId } = req.params;
    const userId = req.user?._id;

    // Lấy danh sách đánh giá & thống kê
    const reviews = await reviewModel.getReviewsByProductId(productId);
    const stats = await reviewModel.getProductRatingStats(productId);

    // Kiểm tra xem user hiện tại có quyền viết đánh giá hay không
    let user_can_review = false;
    if (userId) {
      const hasPurchased = await orderModel.checkUserPurchasedProduct(
        userId,
        productId,
      );
      const hasReviewed = await reviewModel.checkUserReviewedProduct(
        userId,
        productId,
      );
      // Chỉ cho phép nếu ĐÃ MUA HÀNG và CHƯA ĐÁNH GIÁ
      user_can_review = Boolean(hasPurchased && !hasReviewed);
    }

    return res.status(200).json({
      reviews,
      stats: {
        average: Number(stats.average_rating.toFixed(1)),
        total: stats.total_reviews,
      },
      user_can_review,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getAllReviewsAdmin = async (req, res) => {
  try {
    const reviews = await reviewModel.getAllReviews();
    res.status(200).json(reviews);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const deleteReviewAdmin = async (req, res) => {
  try {
    const { id } = req.params;
    const result = await reviewModel.deleteReview(id);

    if (result.deletedCount === 0) {
      return res
        .status(404)
        .json({ message: "Không tìm thấy đánh giá hoặc đã bị xóa trước đó!" });
    }

    res.status(200).json({ message: "Đã xóa đánh giá vi phạm thành công!" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const replyToReviewAdmin = async (req, res) => {
  try {
    const { id } = req.params;
    const { reply_comment } = req.body;

    if (!reply_comment || reply_comment.trim() === "") {
      return res
        .status(400)
        .json({ message: "Vui lòng nhập nội dung phản hồi!" });
    }

    const updatedReview = await reviewModel.replyToReview(id, reply_comment);

    if (!updatedReview) {
      return res.status(404).json({ message: "Không tìm thấy đánh giá này!" });
    }

    res
      .status(200)
      .json({ message: "Đã gửi phản hồi thành công!", review: updatedReview });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const reviewController = {
  createReview,
  getProductReviews,
  getAllReviewsAdmin,
  deleteReviewAdmin,
  replyToReviewAdmin,
};
