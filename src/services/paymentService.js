import crypto from "crypto";
import axios from "axios";

// Hàm tạo chữ ký HMAC SHA256
const createHmacSha256 = (secretKey, rawData) => {
  return crypto.createHmac("sha256", secretKey).update(rawData).digest("hex");
};

const createMoMoPayment = async (orderId, amount, orderInfo) => {
  const partnerCode = process.env.MOMO_PARTNER_CODE;
  const accessKey = process.env.MOMO_ACCESS_KEY;
  const secretKey = process.env.MOMO_SECRET_KEY;
  const apiUrl = process.env.MOMO_API_URL;
  const redirectUrl = `${process.env.CLIENT_URL}/profile`;
  const ipnUrl = `${process.env.SERVER_URL}/api/v1/orders/webhook/momo`;

  const requestId = orderId;
  const requestType = "captureWallet";
  const extraData = "";

  const rawSignature = `accessKey=${accessKey}&amount=${amount}&extraData=${extraData}&ipnUrl=${ipnUrl}&orderId=${orderId}&orderInfo=${orderInfo}&partnerCode=${partnerCode}&redirectUrl=${redirectUrl}&requestId=${requestId}&requestType=${requestType}`;
  const signature = createHmacSha256(secretKey, rawSignature);

  const requestBody = {
    partnerCode,
    accessKey,
    requestId,
    amount,
    orderId,
    orderInfo,
    redirectUrl,
    ipnUrl,
    extraData,
    requestType,
    signature,
    lang: "vi",
  };

  const response = await axios.post(apiUrl, requestBody);
  return response.data.payUrl; // URL này để frontend redirect
};

const createZaloPayPayment = async (orderId, amount, orderInfo) => {
  const appId = parseInt(process.env.ZALOPAY_APP_ID, 10);
  const key1 = process.env.ZALOPAY_KEY1;
  const apiUrl = process.env.ZALOPAY_API_URL;

  const embed_data = JSON.stringify({
    redirecturl: `${process.env.CLIENT_URL}/profile?partnerCode=ZALOPAY&orderId=${orderId}`,
  });
  const items = JSON.stringify([{}]);
  const transID = Math.floor(Math.random() * 1000000);
  const app_trans_id = `${new Date().toISOString().slice(2, 10).replace(/-/g, "")}_${transID}`;
  const app_time = Date.now();

  const app_user = "KaThoDe_Store";

  const rawSignature = `${appId}|${app_trans_id}|${app_user}|${amount}|${app_time}|${embed_data}|${items}`;
  const mac = createHmacSha256(key1, rawSignature);

  const requestBody = {
    app_id: appId,
    app_user: app_user,
    app_time,
    amount,
    app_trans_id,
    embed_data,
    item: items,
    description: orderInfo,
    bank_code: "",
    mac,
  };

  const response = await axios.post(apiUrl, requestBody);

  if (response.data.return_code !== 1) {
    throw new Error(
      `Lỗi ZaloPay: ${response.data.sub_return_message || response.data.return_message}`,
    );
  }

  return response.data.order_url;
};

export const paymentService = {
  createMoMoPayment,
  createZaloPayPayment,
  createHmacSha256,
};
