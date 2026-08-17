// server/src/services/ghnService.js
import { productModel } from "../models/productModel.js";

// Tính tổng cân nặng của đơn hàng
const calculateTotalWeight = async (items) => {
  let totalWeight = 0;
  for (const item of items) {
    const product = await productModel.getProductById(
      item.product_id || item.id,
    );
    if (product) {
      totalWeight += (product.weight || 500) * item.quantity;
    } else {
      totalWeight += 500 * item.quantity;
    }
  }
  return Math.round(totalWeight);
};

// Tính tổng giá trị đơn hàng (dùng cho bảo hiểm hàng hóa)
const calculateTotalValue = async (items) => {
  let totalValue = 0;
  for (const item of items) {
    const product = await productModel.getProductById(
      item.product_id || item.id,
    );
    if (product) {
      totalValue += product.price * item.quantity;
    }
  }
  return Math.round(totalValue);
};

// Gửi API Tạo Đơn lên GHN
export const createOrderOnGHN = async (orderData) => {
  try {
    const total_weight = await calculateTotalWeight(orderData.items);

    const ghnPayload = {
      payment_type_id: 1, // Người gửi trả phí ship
      cod_amount:
        orderData.payment.method === "cod" ? orderData.total_amount : 0,
      note: "Đơn hàng từ hệ thống",
      required_note: "KHONGCHOXEMHANG",
      to_name: orderData.delivery_address.receiver_name,
      to_phone: orderData.delivery_address.receiver_phone,
      to_address: orderData.delivery_address.street_detail,
      to_ward_name: orderData.delivery_address.ward.name,
      to_district_name: orderData.delivery_address.district.name,
      to_province_name: orderData.delivery_address.province.name,
      weight: total_weight,
      length: 10,
      width: 10,
      height: 10,
      service_type_id: 2, // Giao chuẩn
      items: orderData.items.map((item) => ({
        name: item.name,
        quantity: item.quantity,
        price: Math.round(item.price),
      })),
    };

    const response = await fetch(
      "https://dev-online-gateway.ghn.vn/shiip/public-api/v2/shipping-order/create",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Token: process.env.GHN_API_TOKEN,
          ShopId: process.env.GHN_SHOP_ID,
        },
        body: JSON.stringify(ghnPayload),
      },
    );

    const data = await response.json();

    if (data.code !== 200) {
      throw new Error(
        data.message_display || data.message || "Lỗi tạo đơn trên hệ thống GHN",
      );
    }

    return data.data;
  } catch (error) {
    throw new Error(error.message);
  }
};

// Gửi API Tính phí Ship của GHN
export const calculateFeeGHN = async (items, to_ward_code, to_district_id) => {
  try {
    const total_weight = await calculateTotalWeight(items);
    const insurance_value = await calculateTotalValue(items);

    const ghnPayload = {
      service_type_id: 2,
      from_district_id: parseInt(process.env.SHOP_DISTRICT_ID, 10),
      from_ward_code: String(process.env.SHOP_WARD_CODE),
      to_district_id: parseInt(to_district_id, 10),
      to_ward_code: String(to_ward_code),
      weight: total_weight,
      insurance_value: insurance_value,
    };

    const response = await fetch(
      "https://dev-online-gateway.ghn.vn/shiip/public-api/v2/shipping-order/fee",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Token: process.env.GHN_API_TOKEN,
        },
        body: JSON.stringify(ghnPayload),
      },
    );

    const data = await response.json();

    if (data.code === 200) {
      return data.data.total;
    } else {
      console.error("Lỗi từ GHN:", data);
      return 30000;
    }
  } catch (error) {
    throw new Error(error.message);
  }
};
