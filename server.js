const express = require("express");
const fs = require("fs");
const path = require("path");

const app = express();
app.set("trust proxy", true);
app.use(express.json());

const DB_FILE = path.join(__dirname, "db.json");
let state = { users: {}, otps: {} };
if (fs.existsSync(DB_FILE)) {
  try { state = JSON.parse(fs.readFileSync(DB_FILE, "utf8")); } catch {}
}
const saveDb = () => fs.writeFileSync(DB_FILE, JSON.stringify(state, null, 2));

function getClientIp(req) {
  const xf = req.headers["x-forwarded-for"];
  if (typeof xf === "string" && xf.length) return xf.split(",")[0].trim();
  return req.ip || req.socket?.remoteAddress || "unknown";
}

function ensureUser(email, name = "Member") {
  const k = String(email || "").toLowerCase().trim();
  if (!state.users[k]) {
    state.users[k] = {
      uid: "IX-" + Math.abs([...k].reduce((a, c) => ((a * 31) + c.charCodeAt(0)) | 0, 7)).toString().slice(0, 6),
      name,
      email: k,
      available: 0,
      pending: 0,
      kycRefundable: 0,
      kyc: "Not Verified",
      kycProof: "",
      status: "Active",
      referrals: 0,
      referredBy: "",
      plans: [],
      tx: [],
      lastIp: "unknown",
      lastLogin: null,
      loginHistory: []
    };
  }
  return state.users[k];
}

// চাইলে একই ফোল্ডারে index.html থাকলে সার্ভ করবে
if (fs.existsSync(path.join(__dirname, "index.html"))) {
  app.get("/", (req, res) => res.sendFile(path.join(__dirname, "index.html")));
}

app.post("/api/auth/request-otp", (req, res) => {
  const email = String(req.body.email || "").toLowerCase().trim();
  if (!email.includes("@")) return res.status(400).json({ error: "Valid email required" });
  const code = String(Math.floor(100000 + Math.random() * 900000));
  state.otps[email] = { code, expiresAt: Date.now() + 5 * 60 * 1000 };
  saveDb();
  console.log(`OTP for ${email}: ${code}`); // প্রোডাকশনে Nodemailer দিয়ে Gmail-এ পাঠাবে
  res.json({ ok: true });
});

app.post("/api/auth/verify-otp", (req, res) => {
  const email = String(req.body.email || "").toLowerCase().trim();
  const code = String(req.body.code || "").trim();
  if (!email) return res.status(400).json({ error: "Email required" });

  const rec = state.otps[email];
  if (!rec || rec.code !== code || Date.now() > rec.expiresAt) {
    return res.status(400).json({ error: "Invalid or expired OTP" });
  }
  delete state.otps[email];

  const ip = getClientIp(req);
  const u = ensureUser(email, req.body.name || email.split("@")[0]);
  u.lastIp = ip;
  u.lastLogin = new Date().toISOString();
  u.loginHistory.unshift({ ip, at: new Date().toISOString() });
  u.loginHistory = u.loginHistory.slice(0, 30);
  saveDb();

  res.json({ ok: true, ip, user: u });
});

app.get("/api/state/user", (req, res) => {
  const email = String(req.query.email || "").toLowerCase().trim();
  if (!email || !state.users[email]) return res.status(404).json({ error: "User not found" });
  res.json({ user: state.users[email] });
});

app.post("/api/state/sync", (req, res) => {
  const email = String(req.body.email || "").toLowerCase().trim();
  if (!email || !req.body.user) return res.status(400).json({ error: "Invalid payload" });

  const prev = ensureUser(email, req.body.user.name);
  const incoming = req.body.user;

  // রেফারাল কোড থাকলে সার্ভার সাইডেও ক্রেডিট করো
  if (incoming.referredBy && !prev.referredBy) {
    const code = String(incoming.referredBy).toUpperCase();
    const referrer = Object.values(state.users).find(x => "INVX-" + x.uid === code && x.email !== email);
    if (referrer) {
      referrer.referrals = Number(referrer.referrals || 0) + 1;
      referrer.available = +(Number(referrer.available || 0) + 2).toFixed(2);
      referrer.tx.unshift({ label: `20% Referral Bonus from ${prev.uid}`, amt: 2 });
    }
  }

  state.users[email] = {
    ...prev,
    ...incoming,
    email,
    uid: prev.uid,
    lastIp: prev.lastIp,
    lastLogin: prev.lastLogin,
    loginHistory: prev.loginHistory
  };
  saveDb();
  res.json({ ok: true, user: state.users[email] });
});

app.get("/api/admin/users", (req, res) => {
  if (req.headers["x-admin-pass"] !== "raktim") return res.status(401).json({ error: "Unauthorized" });
  res.json({ users: Object.values(state.users) });
});

app.post("/api/admin/mutate", (req, res) => {
  if (req.headers["x-admin-pass"] !== "raktim") return res.status(401).json({ error: "Unauthorized" });
  const { email, action, balance, status, referrals } = req.body || {};
  const target = state.users[String(email || "").toLowerCase().trim()];
  if (!target) return res.status(404).json({ error: "Target user not found" });

  if (action === "approve_kyc") {
    const refund = Number(target.kycRefundable || 10);
    target.kyc = "Approved";
    target.pending = Math.max(0, Number(target.pending || 0) - refund);
    target.available = +(Number(target.available || 0) + refund).toFixed(2);
    target.kycRefundable = 0;
    target.tx.unshift({ label: "KYC Approved ($10 Credited Back)", amt: refund });
  } else if (action === "set_balance") {
    target.available = Math.max(0, Number(balance || 0));
  } else if (action === "add_ref") {
    target.referrals = Number(target.referrals || 0) + 1;
    target.available = +(Number(target.available || 0) + 2).toFixed(2);
  } else if (action === "toggle_ban" || action === "toggle_block") {
    target.status = status || (target.status === "Active" ? "Banned" : "Active");
  }
  if (typeof referrals === "number") target.referrals = referrals;

  saveDb();
  res.json({ ok: true, user: target });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`INVEXORA server running on :${PORT}`));
