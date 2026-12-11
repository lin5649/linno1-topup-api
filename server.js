import express from "express";
import cors from "cors";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const MEGAME_BASE = "https://megametopup.com/api/reseller/v1";
const MEGAME_KEY = process.env.MEGAME_API_KEY;

app.use(
  cors({
    origin: [
      "https://lao-topup-server-staging.b12sites.com",
      "https://lao-topup-server.b12sites.com",
    ],
  })
);
app.use(express.json());

async function callMegame(method, path, body = null, idempotencyKey = null) {
  if (!MEGAME_KEY) {
    throw new Error("MISSING_MEGAME_API_KEY");
  }

  const headers = {
    Authorization: `Bearer ${MEGAME_KEY}`,
    "Content-Type": "application/json",
  };

  if (body && idempotencyKey) {
    headers["X-Idempotency-Key"] = String(idempotencyKey);
  }

  const res = await fetch(`${MEGAME_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

// เช็กสถานะเซิร์ฟเวอร์
app.get("/", (req, res) => {
  res.json({
    status: "ok",
    service: "linno1-topup-api",
    hasApiKey: Boolean(MEGAME_KEY),
  });
});

// 1. ทดสอบเชื่อมต่อ MegaMe API
app.get("/api/ping", async (req, res) => {
  try {
    const result = await callMegame("GET", "/ping");
    res.status(result.status).json(result.data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2. ดึงรายชื่อเกม แพ็กเกจ และราคาจาก MegaMe
app.get("/api/catalog", async (req, res) => {
  try {
    const result = await callMegame("GET", "/catalog");
    res.status(result.status).json(result.data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3. ตรวจบัญชีผู้เล่น/เซิร์ฟเวอร์ก่อนสั่งซื้อ
app.post("/api/player-check", async (req, res) => {
  try {
    const result = await callMegame("POST", "/player-check", req.body);
    res.status(result.status).json(result.data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 4. สั่งซื้อแพ็กเกจเติมเกมผ่าน MegaMe
// ต้องส่ง: gameId, packageId, expectedPrice, accountFields, idempotencyKey (>= 8 ตัว)
// และควรยืนยันการชำระเงินจากฝั่งร้านก่อน (paymentVerified: true)
app.post("/api/topup", async (req, res) => {
  const {
    gameId,
    packageId,
    expectedPrice,
    accountFields,
    idempotencyKey,
    playerVerificationToken,
    playerServerId,
    playerRoleId,
    robloxConfirmedUserId,
    paymentVerified,
  } = req.body;

  if (!gameId || !packageId || expectedPrice === undefined || !accountFields || !idempotencyKey) {
    return res.status(400).json({
      error: "กรุณาระบุ gameId, packageId, expectedPrice, accountFields และ idempotencyKey ให้ครบ",
    });
  }

  if (String(idempotencyKey).length < 8) {
    return res.status(400).json({
      error: "idempotencyKey ต้องมีอย่างน้อย 8 ตัวอักษร",
    });
  }

  if (!paymentVerified) {
    return res.status(403).json({
      error: "ยังไม่ได้ยืนยันการชำระเงิน จึงยังไม่ส่งคำสั่งซื้อไปยัง MegaMe",
    });
  }

  const payload = {
    gameId,
    packageId,
    expectedPrice: Number(expectedPrice),
    accountFields,
    idempotencyKey: String(idempotencyKey),
    ...(playerVerificationToken ? { playerVerificationToken } : {}),
    ...(playerServerId ? { playerServerId } : {}),
    ...(playerRoleId ? { playerRoleId } : {}),
    ...(robloxConfirmedUserId ? { robloxConfirmedUserId } : {}),
  };

  try {
    const result = await callMegame("POST", "/orders", payload, idempotencyKey);
    res.status(result.status).json(result.data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 5. เช็กสถานะออร์เดอร์ตาม order id
app.get("/api/orders/:id", async (req, res) => {
  try {
    const orderId = encodeURIComponent(req.params.id);
    const result = await callMegame("GET", `/orders?id=${orderId}`);
    res.status(result.status).json(result.data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`Linno1 API running on port ${PORT}`);
});
