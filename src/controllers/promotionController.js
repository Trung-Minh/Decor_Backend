// server/src/controllers/promotionController.js
import { promotionModel } from "../models/promotionModel.js";

const createPromotion = async (req, res) => {
  try {
    const result = await promotionModel.createNew(req.body);
    res.status(201).json({
      message: "Tạo chương trình khuyến mãi thành công!",
      promotionId: result.insertedId,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getPromotions = async (req, res) => {
  try {
    const promotions = await promotionModel.getAllPromotions();
    res.status(200).json(promotions);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const updatePromotion = async (req, res) => {
  try {
    const updatedPromotion = await promotionModel.updatePromotion(
      req.params.id,
      req.body,
    );
    if (!updatedPromotion) {
      return res.status(404).json({ message: "Không tìm thấy khuyến mãi!" });
    }
    res
      .status(200)
      .json({ message: "Cập nhật thành công!", promotion: updatedPromotion });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const deletePromotion = async (req, res) => {
  try {
    const result = await promotionModel.deletePromotion(req.params.id);
    if (result.modifiedCount === 0) {
      return res.status(404).json({ message: "Không tìm thấy khuyến mãi!" });
    }
    res.status(200).json({ message: "Xóa khuyến mãi thành công!" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const promotionController = {
  createPromotion,
  getPromotions,
  updatePromotion,
  deletePromotion,
};
