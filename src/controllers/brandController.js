// server/src/controllers/brandController.js
import { brandModel } from "../models/brandModel.js";

const getAllBrands = async (req, res) => {
  try {
    const brands = await brandModel.getAll();
    res.status(200).json(brands);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const createBrand = async (req, res) => {
  try {
    const result = await brandModel.createNew(req.body);
    res.status(201).json({
      message: "Tạo thương hiệu thành công",
      brandId: result.insertedId,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const updateBrand = async (req, res) => {
  try {
    const updated = await brandModel.updateBrand(req.params.id, req.body);
    if (!updated)
      return res.status(404).json({ message: "Không tìm thấy thương hiệu!" });
    res.status(200).json({ message: "Cập nhật thành công", brand: updated });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const deleteBrand = async (req, res) => {
  try {
    const deleted = await brandModel.softDelete(req.params.id);
    if (!deleted)
      return res.status(404).json({ message: "Không tìm thấy thương hiệu!" });
    res.status(200).json({ message: "Xóa thương hiệu thành công" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const brandController = {
  createBrand,
  getAllBrands,
  updateBrand,
  deleteBrand,
};
