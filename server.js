const express = require("express");
const nodemailer = require("nodemailer");
const crypto = require("crypto");
const path = require("path");

const app = express();
app.use(express.json());
app.use(express.static(__dirname));

const otpStore = new Map(); // email -> { code, expiresAt, mode, name, passHash }

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.GMAIL_USER,
    pass: process.env.GMAIL_APP_PASSWORD
  }
});

function hashPass(pass) {
  return crypto.createHash("sha256").update(String(pass || "")).digest("hex");
}

app.get("/api/health", (req, res) => {
  res.json({ ok: true, mailerConfigured: Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) });
});

app.post("/api/auth/request-otp", async (req, res) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    const name = String(req.body?.name || "").trim();
    const mode = req.body?.mode === "signup" ? "signup" : "signin";

    if (!email.includes("@")) return res.status(400).json({ error: "Valid Gmail required" });
    if (password.length < 6) return res.status(400).json({ error: "Password must be at least 6 chars" });
    if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
      return res.status(500).json({ error: "SMTP env variables missing on server" });
    }

    const code = String(crypto.randomInt(100000, 999999));
    otpStore.set(email, {
      code,
      mode,
      name,
      passHash: hashPass(password),
      expiresAt: Date.now() + 5 * 60 * 1000
    });

    await transporter.sendMail({
      from: `"INVEXORA Auth" <${process.env.GMAIL_USER}>`,
      to: email,
      subject: "INVEXORA Verification Code",
      text: `Your 6-digit OTP is ${code}. It expires in 5 minutes.`
    });

    res.json({ ok: true, message: "OTP sent" });
  } catch (err) {
    console.error("OTP send error:", err);
    res.status(500).json({ error: "Failed to send Gmail OTP" });
  }
});

app.post("/api/auth/verify-otp", (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const code = String(req.body?.code || "").trim();
  const entry = otpStore.get(email);

  if (!entry) return res.status(400).json({ error: "No OTP requested for this email" });
  if (Date.now() > entry.expiresAt) {
    otpStore.delete(email);
    return res.status(400).json({ error: "OTP expired" });
  }
  if (entry.code !== code) return res.status(400).json({ error: "Invalid OTP code" });

  otpStore.delete(email);
  res.json({ ok: true, email, mode: entry.mode });
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log("Server running on", PORT));
