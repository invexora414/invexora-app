const express = require("express");
const app = express();
app.use(express.json());

const users = {}; // চাইলে SQLite/MongoDB-এ বদলে নেবে

function getClientIp(req) {
  const xf = req.headers["x-forwarded-for"];
  if (typeof xf === "string" && xf.length) return xf.split(",")[0].trim();
  return req.socket?.remoteAddress || "unknown";
}

app.post("/api/auth/verify-otp", (req, res) => {
  const email = String(req.body.email || "").toLowerCase().trim();
  if (!email) return res.status(400).json({ error: "Email required" });
  const ip = getClientIp(req);
  const u = users[email] || { uid: "IX-" + Date.now().toString().slice(-6), name: req.body.name || "Member", email, available: 0, pending: 0, kyc: "Not Verified", referrals: 0, loginHistory: [] };
  u.lastIp = ip;
  u.lastLogin = new Date().toISOString();
  u.loginHistory.unshift({ ip, at: new Date().toISOString() });
  u.loginHistory = u.loginHistory.slice(0, 30);
  users[email] = u;
  res.json({ ok: true, ip, user: u });
});

app.post("/api/state/sync", (req, res) => {
  const email = String(req.body.email || "").toLowerCase().trim();
  if (!email || !req.body.user) return res.status(400).json({ error: "Invalid payload" });
  const prev = users[email] || {};
  users[email] = { ...prev, ...req.body.user, email, lastIp: prev.lastIp || getClientIp(req), loginHistory: prev.loginHistory || [] };
  res.json({ ok: true });
});

app.get("/api/admin/users", (req, res) => {
  if (req.headers["x-admin-pass"] !== "raktim") return res.status(401).json({ error: "Unauthorized" });
  res.json({ users: Object.values(users) });
});

app.listen(3000, () => console.log("INVEXORA server running on :3000"));
