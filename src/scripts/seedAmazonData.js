import fs from "fs";
import path from "path";
import { MongoClient, ObjectId } from "mongodb";
import { v2 as cloudinary } from "cloudinary";
import dotenv from "dotenv";

dotenv.config();

// 1. Cấu hình Cloudinary
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const MONGO_URI = process.env.MONGODB_URI;
const DB_NAME = process.env.DATABASE_NAME;

const AI_SERVICE_DIR = path.join(process.cwd(), "../ai_service");
const VECTORS_FILE = path.join(AI_SERVICE_DIR, "image_vectors.json");
const METADATA_DIR = path.join(AI_SERVICE_DIR, "metadata");
const IMAGES_DIR = path.join(AI_SERVICE_DIR, "dataset_decor_nobg");

// Hàm hỗ trợ upload 1 ảnh lên Cloudinary
async function uploadToCloudinary(filePath, folderName) {
  try {
    const result = await cloudinary.uploader.upload(filePath, {
      folder: `kathode_products/${folderName}`,
    });
    return result.secure_url;
  } catch (error) {
    console.error(`[!] Lỗi upload ảnh ${filePath}:`, error.message);
    return null;
  }
}

async function seedData() {
  const client = new MongoClient(MONGO_URI);

  try {
    await client.connect();
    const db = client.db(DB_NAME);
    const productsCol = db.collection("products");
    const vectorsCol = db.collection("product_vectors");

    console.log("-> Đang đọc file image_vectors.json...");
    const vectorsData = JSON.parse(fs.readFileSync(VECTORS_FILE, "utf-8"));
    const validSpinIds = Object.keys(vectorsData);

    console.log(`-> Tìm thấy ${validSpinIds.length} spin_id hợp lệ.`);

    const metadataFiles = fs
      .readdirSync(METADATA_DIR)
      .filter((f) => f.endsWith(".json"));
    let importedCount = 0;

    for (const file of metadataFiles) {
      const filePath = path.join(METADATA_DIR, file);
      const fileContent = fs.readFileSync(filePath, "utf-8");
      const lines = fileContent
        .split("\n")
        .filter((line) => line.trim() !== "");

      for (const line of lines) {
        const item = JSON.parse(line);
        const spin_id = item.spin_id;

        if (spin_id && validSpinIds.includes(spin_id)) {
          console.log(`\n>>> Đang xử lý sản phẩm: ${spin_id}`);

          const enNameObj = item.item_name?.find(
            (n) => n.language_tag === "en_US" || n.language_tag === "en_GB",
          );
          const productName = enNameObj
            ? enNameObj.value
            : "Sản phẩm Trang trí Nhập khẩu";

          // Khởi tạo khung dữ liệu sản phẩm
          const newProduct = {
            name: productName,
            overview: item.bullet_point
              ? item.bullet_point.map((b) => b.value).join(". ")
              : "",
            description:
              "Sản phẩm cao cấp nhập khẩu nguyên chiếc. " +
              (item.product_description
                ? item.product_description[0].value
                : ""),
            price: Math.floor(Math.random() * 50 + 10) * 100000,
            stock_quantity: 100,
            weight: 1500,
            category: { _id: new ObjectId(), name: "Đồ Trang Trí" },
            spin_id_reference: spin_id,
            images: [],
            created_at: new Date(),
            updated_at: new Date(),
            is_deleted: false,
          };

          const newProductId = new ObjectId();
          newProduct._id = newProductId;

          // XỬ LÝ UPLOAD ẢNH VÀ VECTOR
          const imageVectors = vectorsData[spin_id];
          const vectorDocs = [];
          let isThumbnail = true;

          for (const imgName of Object.keys(imageVectors)) {
            const localImgPath = path.join(IMAGES_DIR, spin_id, imgName);

            if (fs.existsSync(localImgPath)) {
              console.log(`    Đang upload: ${imgName}...`);
              const cloudUrl = await uploadToCloudinary(localImgPath, spin_id);

              if (cloudUrl) {
                newProduct.images.push({
                  image_url: cloudUrl,
                  display_order: newProduct.images.length,
                  is_thumbnail: isThumbnail,
                });
                isThumbnail = false;

                vectorDocs.push({
                  product_id: newProductId,
                  spin_id: spin_id,
                  image_url: cloudUrl,
                  vector: imageVectors[imgName],
                });
              }
            }
          }

          // Insert vào Database sau khi đã có link Cloudinary
          if (newProduct.images.length > 0) {
            await productsCol.insertOne(newProduct);
            await vectorsCol.insertMany(vectorDocs);
            console.log(
              `[+] Đã lưu xong sản phẩm và ${vectorDocs.length} vector.`,
            );
            importedCount++;
          }

          validSpinIds.splice(validSpinIds.indexOf(spin_id), 1);
        }
      }
    }

    console.log(`\n=== HOÀN TẤT ===`);
    console.log(`- Đã upload và lưu thành công ${importedCount} sản phẩm.`);
  } catch (error) {
    console.error("Lỗi:", error);
  } finally {
    await client.close();
  }
}

seedData();
