// server/src/controllers/categoryController.js
import { categoryModel } from "../models/categoryModel.js";

const getAllCategories = async (req, res) => {
  try {
    const categories = await categoryModel.getAll();
    res.status(200).json(categories);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const createCategory = async (req, res) => {
  try {
    const result = await categoryModel.createNew(req.body);
    res.status(201).json({
      message: "Tạo danh mục thành công",
      categoryId: result.insertedId,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const updateCategory = async (req, res) => {
  try {
    const updated = await categoryModel.updateCategory(req.params.id, req.body);
    if (!updated)
      return res.status(404).json({ message: "Không tìm thấy danh mục" });
    res.status(200).json({ message: "Cập nhật thành công", category: updated });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const deleteCategory = async (req, res) => {
  try {
    const deleted = await categoryModel.softDelete(req.params.id);
    if (!deleted)
      return res.status(404).json({ message: "Không tìm thấy danh mục" });
    res.status(200).json({ message: "Xóa danh mục thành công" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const categoryController = {
  getAllCategories,
  createCategory,
  updateCategory,
  deleteCategory,
};
