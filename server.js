import express from "express";
import cors from "cors";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(
  cors({
    origin: [
      "https://lao-topup-server-staging.b12sites.com",
      "https://lao-topup-server.b12sites.com",
    ],
  })
);
app.use(express.json());

// เช็กว่าเซิร์ฟเวอร์ทำงานอยู่ไหม
app.get("/", (req, res) => {
  res.json({
    status: "ok",
    service: "linno1-topup-api",
    hasApiKey: Boolean(process.env.MEGAME_API_KEY),
  });
});

// จุดรับคำสั่งเติมเกม (ยังไม่ยิงเติมจริงจนกว่าจะมีระบบตรวจเช็กการชำระเงินคั่นกลาง)
app.post("/api/topup", async (req, res) => {
  const { game, playerId, packageId, paymentVerified } = req.body;

  if (!game || !playerId || !packageId) {
    return res.status(400).json({ error: "กรุณาระบุข้อมูลให้ครบถ้วน" });
  }

  if (!paymentVerified) {
    return res.status(403).json({
      error: "ยังไม่ได้ยืนยันการชำระเงิน จึงยังไม่ส่งคำสั่งเติมเกม",
    });
  }

  return res.json({
    status: "pending_megame_integration",
    message: "รับคำสั่งเรียบร้อย รอเชื่อมต่อคำสั่งเรียก MegaMe Topup API",
    data: { game, playerId, packageId },
  });
});

app.listen(PORT, () => {
  console.log(`Linno1 API running on port ${PORT}`);
});
