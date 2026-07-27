// server/src/controllers/productController.js
import { productModel } from "../models/productModel.js";

const createProduct = async (req, res) => {
  try {
    const result = await productModel.createNew(req.body);
    res.status(201).json({
      message: "Tạo sản phẩm thành công",
      productId: result.insertedId,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getProducts = async (req, res) => {
  try {
    const filters = {
      category_id: req.query.category_id,
      search: req.query.search,
      limit: req.query.limit,
      exclude: req.query.exclude,
    };
    const products = await productModel.getAllProducts(filters);
    res.status(200).json(products);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getProductDetails = async (req, res) => {
  try {
    const product = await productModel.getProductById(req.params.id);
    if (!product) {
      return res.status(404).json({ message: "Không tìm thấy sản phẩm!" });
    }
    res.status(200).json(product);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const updateProductDetails = async (req, res) => {
  try {
    const productId = req.params.id;
    const updateData = req.body;

    delete updateData._id;
    delete updateData.is_deleted;

    const updatedProduct = await productModel.updateProduct(
      productId,
      updateData,
    );

    if (!updatedProduct) {
      return res
        .status(404)
        .json({ message: "Không tìm thấy sản phẩm hoặc sản phẩm đã bị xóa!" });
    }

    res.status(200).json({
      message: "Cập nhật sản phẩm thành công",
      product: updatedProduct,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const deleteProduct = async (req, res) => {
  try {
    const productId = req.params.id;
    const result = await productModel.softDeleteProduct(productId);

    if (result.modifiedCount === 0) {
      return res.status(404).json({
        message: "Không tìm thấy sản phẩm hoặc sản phẩm đã được xóa!",
      });
    }

    res.status(200).json({ message: "Đã xóa sản phẩm thành công." });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const restoreProduct = async (req, res) => {
  try {
    const productId = req.params.id;
    const result = await productModel.restoreProduct(productId);

    if (result.modifiedCount === 0) {
      return res
        .status(404)
        .json({ message: "Sản phẩm không hợp lệ hoặc chưa bị xóa!" });
    }
    res.status(200).json({ message: "Khôi phục sản phẩm thành công." });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const productController = {
  createProduct,
  getProducts,
  getProductDetails,
  updateProductDetails,
  deleteProduct,
  restoreProduct,
};
