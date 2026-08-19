// server/src/controllers/productController.js
import axios from "axios";

import { productModel } from "../models/productModel.js";
import { cloudinaryService } from "../services/cloudinaryService.js";

const generateVectorsForImages = async (
  formattedImages,
  existingVectors = [],
) => {
  const imageVectorPairs = [];
  const aiBaseUrl = process.env.AI_URL || "http://localhost:8000/api/ai";

  const existingVectorMap = {};
  for (const item of existingVectors) {
    existingVectorMap[item.image_url] = item.vector;
  }

  const imagesToExtract = formattedImages.filter(
    (img) => img.is_extract_vector !== false,
  );

  for (const img of imagesToExtract) {
    try {
      if (existingVectorMap[img.image_url]) {
        imageVectorPairs.push({
          image_url: img.image_url,
          vector: existingVectorMap[img.image_url],
        });
        continue;
      }

      const aiRes = await axios.post(`${aiBaseUrl}/extract-vector`, {
        image_url: img.image_url,
      });

      if (aiRes.data?.success && aiRes.data?.vector) {
        imageVectorPairs.push({
          image_url: img.image_url,
          vector: aiRes.data.vector,
        });
      } else {
        throw new Error("Phản hồi từ AI Server không hợp lệ!");
      }
    } catch (err) {
      console.error(
        `Lỗi trích xuất vector cho ảnh ${img.image_url}:`,
        err.message,
      );
      throw new Error(
        `Không thể trích xuất đặc trưng ảnh mới. Lỗi AI Server: ${err.message}`,
      );
    }
  }

  return imageVectorPairs;
};

const processAndUploadImages = async (files, reqBody) => {
  const finalImages = [];
  const imagesInfoStr = reqBody.images_info;

  if (imagesInfoStr) {
    let parsedInfo = [];
    try {
      parsedInfo = JSON.parse(imagesInfoStr);
    } catch {
      parsedInfo = [];
    }

    for (const item of parsedInfo) {
      let uploadedUrl = "";

      if (item.is_file && files && files[item.file_index]) {
        const file = files[item.file_index];
        uploadedUrl = await cloudinaryService.uploadFromBuffer(file.buffer);
      } else if (item.image_url) {
        if (item.image_url.includes("cloudinary.com")) {
          uploadedUrl = item.image_url;
        } else {
          uploadedUrl = await cloudinaryService.uploadFromUrl(item.image_url);
        }
      }

      if (uploadedUrl) {
        finalImages.push({
          image_url: uploadedUrl,
          display_order: Number(item.display_order) || 0,
          is_thumbnail: Boolean(item.is_thumbnail),
          is_extract_vector: item.is_extract_vector !== false,
        });
      }
    }

    return finalImages;
  }

  const imageUrlsStr = reqBody.image_urls;
  if (imageUrlsStr) {
    let parsedUrls = [];
    try {
      parsedUrls =
        typeof imageUrlsStr === "string"
          ? JSON.parse(imageUrlsStr)
          : imageUrlsStr;
    } catch {
      parsedUrls = [imageUrlsStr];
    }
    for (const url of parsedUrls) {
      const uploadedUrl = url.includes("cloudinary.com")
        ? url
        : await cloudinaryService.uploadFromUrl(url);
      finalImages.push({
        image_url: uploadedUrl,
        display_order: finalImages.length,
        is_thumbnail: finalImages.length === 0,
        is_extract_vector: true,
      });
    }
  }

  if (files && files.length > 0) {
    for (const file of files) {
      const uploadedUrl = await cloudinaryService.uploadFromBuffer(file.buffer);
      finalImages.push({
        image_url: uploadedUrl,
        display_order: finalImages.length,
        is_thumbnail: finalImages.length === 0,
        is_extract_vector: true,
      });
    }
  }

  return finalImages;
};

const createProduct = async (req, res) => {
  try {
    const productData = { ...req.body };

    if (productData.price !== undefined)
      productData.price = Number(productData.price) || 0;
    if (productData.stock_quantity !== undefined)
      productData.stock_quantity = Number(productData.stock_quantity) || 0;
    if (productData.weight !== undefined)
      productData.weight = Number(productData.weight) || 0;

    if (typeof productData.category === "string")
      productData.category = JSON.parse(productData.category);
    if (typeof productData.brand === "string")
      productData.brand = JSON.parse(productData.brand);
    if (typeof productData.colors === "string")
      productData.colors = JSON.parse(productData.colors);
    if (typeof productData.sizes === "string")
      productData.sizes = JSON.parse(productData.sizes);
    if (typeof productData.promotion_ids === "string")
      productData.promotion_ids = JSON.parse(productData.promotion_ids);

    const formattedImages = await processAndUploadImages(req.files, req.body);

    if (formattedImages.length === 0) {
      return res
        .status(400)
        .json({ message: "Vui lòng cung cấp ít nhất 1 hình ảnh sản phẩm!" });
    }

    const imageVectorPairs = await generateVectorsForImages(formattedImages);

    productData.images = formattedImages;
    delete productData.image_urls;
    delete productData.images_info;

    const result = await productModel.createNew(productData);
    const newProductId = result.insertedId;

    await productModel.saveProductVectors(newProductId, imageVectorPairs);

    res.status(201).json({
      message: "Tạo sản phẩm thành công",
      productId: newProductId,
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
      status: req.query.status,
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
    const updateData = { ...req.body };

    delete updateData._id;
    delete updateData.is_deleted;

    if (updateData.price !== undefined)
      updateData.price = Number(updateData.price) || 0;
    if (updateData.stock_quantity !== undefined)
      updateData.stock_quantity = Number(updateData.stock_quantity) || 0;
    if (updateData.weight !== undefined)
      updateData.weight = Number(updateData.weight) || 0;

    if (typeof updateData.category === "string")
      updateData.category = JSON.parse(updateData.category);
    if (typeof updateData.brand === "string")
      updateData.brand = JSON.parse(updateData.brand);
    if (typeof updateData.colors === "string")
      updateData.colors = JSON.parse(updateData.colors);
    if (typeof updateData.sizes === "string")
      updateData.sizes = JSON.parse(updateData.sizes);
    if (typeof updateData.promotion_ids === "string")
      updateData.promotion_ids = JSON.parse(updateData.promotion_ids);

    let imagesChanged = false;
    let imageVectorPairs = [];

    if (req.files?.length > 0 || updateData.images_info) {
      const formattedImages = await processAndUploadImages(req.files, req.body);

      if (formattedImages.length > 0) {
        const existingVectors = await productModel.getProductVectors(productId);

        imageVectorPairs = await generateVectorsForImages(
          formattedImages,
          existingVectors,
        );

        updateData.images = formattedImages;
        imagesChanged = true;
      }
    }

    delete updateData.image_urls;
    delete updateData.images_info;

    const updatedProduct = await productModel.updateProduct(
      productId,
      updateData,
    );

    if (!updatedProduct) {
      return res
        .status(404)
        .json({ message: "Không tìm thấy sản phẩm hoặc sản phẩm đã bị xóa!" });
    }

    if (imagesChanged) {
      await productModel.deleteProductVectors(productId);
      await productModel.saveProductVectors(productId, imageVectorPairs);
    }

    res.status(200).json({
      message: "Cập nhật sản phẩm thành công",
      product: updatedProduct,
    });
  } catch (error) {
    console.error("Lỗi khi cập nhật sản phẩm:", error.message);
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

const searchByImage = async (req, res) => {
  try {
    if (!req.file)
      return res
        .status(400)
        .json({ message: "Vui lòng tải lên một hình ảnh!" });

    const aiBaseUrl = process.env.AI_URL || "http://localhost:8000/api/ai";
    const FormData = (await import("form-data")).default;
    const form = new FormData();
    form.append("file", req.file.buffer, req.file.originalname);

    const aiRes = await axios.post(`${aiBaseUrl}/extract-vector-file`, form, {
      headers: { ...form.getHeaders() },
    });

    if (!aiRes.data?.success || !aiRes.data?.vector) {
      return res.status(500).json({ message: "Lỗi phân tích hình ảnh từ AI" });
    }

    const queryVector = aiRes.data.vector;
    const products = await productModel.searchProductsByVector(queryVector);

    res.status(200).json(products);
  } catch (error) {
    console.error("Lỗi tìm kiếm hình ảnh:", error);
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
  searchByImage,
};
