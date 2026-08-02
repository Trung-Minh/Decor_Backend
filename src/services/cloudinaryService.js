import { v2 as cloudinary } from "cloudinary";
import streamifier from "streamifier";
import dotenv from "dotenv";

dotenv.config();

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

// Upload từ file đính kèm (Buffer trong RAM)
const uploadFromBuffer = (buffer, folderName = "kathode_products") => {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder: folderName },
      (error, result) => {
        if (result) resolve(result.secure_url);
        else reject(error);
      },
    );
    streamifier.createReadStream(buffer).pipe(stream);
  });
};

// Upload trực tiếp từ một đường dẫn ảnh trên mạng (URL)
const uploadFromUrl = async (url, folderName = "kathode_products") => {
  try {
    const result = await cloudinary.uploader.upload(url, {
      folder: folderName,
    });
    return result.secure_url;
  } catch (error) {
    throw new Error(`Không thể upload từ URL: ${url}`);
  }
};

export const cloudinaryService = {
  uploadFromBuffer,
  uploadFromUrl,
};
