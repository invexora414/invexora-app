const express = require("express");
const fs = require("fs");
const path = require("path");

const app = express();
app.set("trust proxy", true);
app.use(express.json());

const ADMIN_PASS = process.env.ADMIN_PASS || "raktim";
const DB_FILE = path.join(__dirname, "db.json");

let state = {
  users: {},
  otps: {},
  notifications: [],
  support: []
};

if (fs.existsSync(DB_FILE)) {
  try {
    const parsed = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
    state = Object.assign({ users: {}, otps: {}, notifications: [], support: [] }, parsed);
  } catch {}
}

function saveDb() {
  fs.writeFileSync(DB_FILE, JSON.stringify(state, null, 2));
}

function getClientIp(req) {
  const xf = req.headers["x-forwarded-for"];
  if (typeof xf === "string" && xf.trim()) return xf.split(",")[0].trim();
  const xr = req.headers["x-real-ip"];
  if (typeof xr === "string" && xr.trim()) return xr.trim();
  return (req.ip || req.socket?.remoteAddress || "unknown").replace("::ffff:", "");
}

function parseDevice(ua = "") {
  const s = String(ua);
  const os = /android/i.test(s) ? "Android"
    : /iphone|ipad|ios/i.test(s) ? "iOS"
    : /windows/i.test(s) ? "Windows"
    : /mac os/i.test(s) ? "macOS"
    : /linux/i.test(s) ? "Linux" : "Unknown OS";
  const br = /edg/i.test(s) ? "Edge"
    : /opr|opera/i.test(s) ? "Opera"
    : /chrome/i.test(s) ? "Chrome"
    : /firefox/i.test(s) ? "Firefox"
    : /safari/i.test(s) ? "Safari" : "Browser";
  return `${os} • ${br}`;
}

function ensureUser(email, name = "Member", req = null) {
  const k = String(email || "").toLowerCase().trim();
  if (!state.users[k]) {
    const uid = "IX-" + Math.abs([...k].reduce((a, c) => ((a * 31) + c.charCodeAt(0)) | 0, 7)).toString().slice(0, 6);
    state.users[k] = {
      uid,
      refCode: "INVX-" + uid,
      name: name || k.split("@")[0] || "Member",
      email: k,
      available: 0,
      pending: 0,
      vaultBalance: 0,
      vaultItems: [],
      totalDeposited: 0,
      hasDeposited: false,
      lastSpinAt: 0,
      kycRefundable: 0,
      kyc: "Not Verified",
      kycProof: "",
      status: "Active",
      referrals: 0,
      referredBy: "",
      plans: [],
      tx: [],
      otcTrades: [],
      lastIp: req ? getClientIp(req) : "unknown",
      lastDevice: req ? parseDevice(req.headers["user-agent"]) : "Unknown",
      lastLogin: new Date().toISOString(),
      loginHistory: []
    };
  }
  const u = state.users[k];
  if (!Array.isArray(u.vaultItems)) u.vaultItems = [];
  if (typeof u.vaultBalance !== "number") u.vaultBalance = 0;
  if (!Array.isArray(u.otcTrades)) u.otcTrades = [];
  if (typeof u.totalDeposited !== "number") u.totalDeposited = 0;
  if (typeof u.hasDeposited !== "boolean") u.hasDeposited = u.totalDeposited > 0;
  if (typeof u.lastSpinAt !== "number") u.lastSpinAt = 0;
  return u;
}

function pushNotif(type, email, amount, meta = "") {
  state.notifications.unshift({
    id: "NTF-" + Date.now() + "-" + Math.floor(Math.random() * 999),
    type,
    email: String(email || "").toLowerCase().trim(),
    amount: Number(amount || 0),
    meta,
    status: "Pending",
    createdAt: new Date().toISOString()
  });
  state.notifications = state.notifications.slice(0, 250);
}

app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, x-admin-pass");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

if (fs.existsSync(path.join(__dirname, "index.html"))) {
  app.get("/", (req, res) => res.sendFile(path.join(__dirname, "index.html")));
}

app.post("/api/auth/request-otp", (req, res) => {
  const email = String(req.body.email || "").toLowerCase().trim();
  if (!email.includes("@")) return res.status(400).json({ error: "Valid email required" });
  const code = String(Math.floor(100000 + Math.random() * 900000));
  state.otps[email] = { code, expiresAt: Date.now() + 5 * 60 * 1000 };
  saveDb();
  console.log(`[OTP] ${email} => ${code}`);
  res.json({ ok: true });
});

app.post("/api/auth/verify-otp", (req, res) => {
  const email = String(req.body.email || "").toLowerCase().trim();
  const code = String(req.body.code || "").trim();
  const refCode = String(req.body.refCode || "").toUpperCase().trim();
  if (!email) return res.status(400).json({ error: "Email required" });

  const rec = state.otps[email];
  const devBypass = process.env.ALLOW_DEV_OTP === "true" && /^\d{6}$/.test(code);
  if (!devBypass && (!rec || rec.code !== code || Date.now() > rec.expiresAt)) {
    return res.status(400).json({ error: "Invalid or expired OTP" });
  }
  delete state.otps[email];

  const ip = getClientIp(req);
  const device = parseDevice(req.headers["user-agent"]);
  const u = ensureUser(email, req.body.name || email.split("@")[0], req);

  if (refCode && !u.referredBy && refCode !== u.refCode) {
    const referrer = Object.values(state.users).find(x => x.refCode === refCode && x.email !== email);
    if (referrer) {
      u.referredBy = refCode;
      referrer.referrals = Number(referrer.referrals || 0) + 1;
      referrer.available = +(Number(referrer.available || 0) + 2).toFixed(2);
      referrer.tx.unshift({ label: `Referral Bonus from ${u.uid}`, amt: 2 });
      for (const p of referrer.plans || []) {
        p.bonusCommissionPct = +(Number(p.bonusCommissionPct || 0) + 2).toFixed(2);
      }
    }
  }

  u.lastIp = ip;
  u.lastDevice = device;
  u.lastLogin = new Date().toISOString();
  u.loginHistory.unshift({ ip, device, at: u.lastLogin });
  u.loginHistory = u.loginHistory.slice(0, 40);
  saveDb();

  res.json({ ok: true, ip, device, user: u });
});

app.get("/api/state/user", (req, res) => {
  const email = String(req.query.email || "").toLowerCase().trim();
  if (!email) return res.status(400).json({ error: "Email required" });
  const u = ensureUser(email);
  const tickets = state.support.filter(t => t.email === email);
  res.json({ user: u, support: tickets });
});

app.post("/api/state/sync", (req, res) => {
  const email = String(req.body.email || "").toLowerCase().trim();
  const incoming = req.body.user;
  if (!email || !incoming) return res.status(400).json({ error: "Invalid payload" });

  const prev = ensureUser(email, incoming.name, req);

  if (Array.isArray(req.body.newNotifications)) {
    for (const n of req.body.newNotifications) {
      if (n && n.type) pushNotif(n.type, email, n.amount, n.meta);
    }
  }

  const code = String(incoming.referredBy || "").toUpperCase().trim();
  if (code && !prev.referredBy && code !== prev.refCode) {
    const referrer = Object.values(state.users).find(x => x.refCode === code && x.email !== email);
    if (referrer) {
      incoming.referredBy = code;
      referrer.referrals = Number(referrer.referrals || 0) + 1;
      referrer.available = +(Number(referrer.available || 0) + 2).toFixed(2);
      referrer.tx.unshift({ label: `Referral Bonus from ${prev.uid}`, amt: 2 });
      for (const p of referrer.plans || []) {
        p.bonusCommissionPct = +(Number(p.bonusCommissionPct || 0) + 2).toFixed(2);
      }
    }
  }

  const kycFinal = prev.kyc === "Approved" && incoming.kyc !== "Pending Review" ? "Approved" : (incoming.kyc || prev.kyc);
  const safeAvailable = (Number(incoming.available || 0) === 0 && Number(prev.available || 0) > 0 && (incoming.tx || []).length === 0)
    ? prev.available
    : Number(incoming.available ?? prev.available);
  const safePlans = (Array.isArray(incoming.plans) && incoming.plans.length > 0) ? incoming.plans : prev.plans;
  const safeVaultItems = Array.isArray(incoming.vaultItems) ? incoming.vaultItems : prev.vaultItems;
  const safeVaultBalance = typeof incoming.vaultBalance === "number"
    ? incoming.vaultBalance
    : +safeVaultItems.reduce((s, x) => s + Number(x.amount || 0), 0).toFixed(2);

  const prevOtc = Array.isArray(prev.otcTrades) ? prev.otcTrades : [];
  const incOtc = Array.isArray(incoming.otcTrades) ? incoming.otcTrades : [];
  const otcMap = new Map();
  for (const t of [...prevOtc, ...incOtc]) {
    if (!t || !t.id) continue;
    const old = otcMap.get(t.id);
    if (!old || (old.status === "OPEN" && t.status !== "OPEN")) otcMap.set(t.id, t);
  }
  const safeOtcTrades = [...otcMap.values()]
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
    .slice(0, 60);

  const totalDeposited = Math.max(Number(prev.totalDeposited || 0), Number(incoming.totalDeposited || 0));
  const hasDeposited = Boolean(prev.hasDeposited || totalDeposited > 0);
  const lastSpinAt = Math.max(Number(prev.lastSpinAt || 0), Number(incoming.lastSpinAt || 0));

  state.users[email] = {
    ...prev,
    ...incoming,
    email,
    uid: prev.uid,
    refCode: prev.refCode,
    available: safeAvailable,
    vaultItems: safeVaultItems,
    vaultBalance: safeVaultBalance,
    plans: safePlans,
    otcTrades: safeOtcTrades,
    totalDeposited,
    hasDeposited,
    lastSpinAt,
    kyc: kycFinal,
    lastIp: prev.lastIp,
    lastDevice: prev.lastDevice,
    lastLogin: prev.lastLogin,
    loginHistory: prev.loginHistory
  };
  saveDb();
  res.json({ ok: true, user: state.users[email] });
});

app.get("/api/support", (req, res) => {
  const email = String(req.query.email || "").toLowerCase().trim();
  const list = email ? state.support.filter(t => t.email === email) : state.support;
  res.json({ tickets: list });
});

app.post("/api/support", (req, res) => {
  const email = String(req.body.email || "").toLowerCase().trim();
  const subject = String(req.body.subject || "General Support").trim();
  const message = String(req.body.message || "").trim();
  if (!email || !message) return res.status(400).json({ error: "Email and message required" });
  const ticket = {
    id: "SUP-" + Date.now().toString().slice(-6),
    email,
    subject,
    message,
    reply: "",
    status: "Open",
    createdAt: new Date().toISOString()
  };
  state.support.unshift(ticket);
  state.support = state.support.slice(0, 300);
  saveDb();
  res.json({ ok: true, ticket });
});

app.get("/api/admin/overview", (req, res) => {
  if (req.headers["x-admin-pass"] !== ADMIN_PASS) return res.status(401).json({ error: "Unauthorized" });
  res.json({
    users: Object.values(state.users),
    notifications: state.notifications,
    support: state.support
  });
});

app.post("/api/admin/mutate", (req, res) => {
  if (req.headers["x-admin-pass"] !== ADMIN_PASS) return res.status(401).json({ error: "Unauthorized" });
  const { email, action, balance, status, referrals, notifId, ticketId, reply } = req.body || {};

  if (action === "reply_support" && ticketId) {
    const t = state.support.find(x => x.id === ticketId);
    if (t) {
      t.reply = String(reply || "").trim();
      t.status = "Answered";
      saveDb();
    }
    return res.json({ ok: true, support: state.support });
  }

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
  } else if (action === "settle_vault") {
    const vb = Number(target.vaultBalance || 0);
    if (vb > 0) {
      target.available = +(Number(target.available || 0) + vb).toFixed(2);
      target.vaultBalance = 0;
      target.vaultItems = [];
      target.tx.unshift({ label: "Admin Settled Vault → Real Balance", amt: vb });
    }
  } else if (action === "add_ref") {
    target.referrals = Number(target.referrals || 0) + 1;
    target.available = +(Number(target.available || 0) + 2).toFixed(2);
  } else if (action === "toggle_ban") {
    target.status = target.status === "Banned" ? "Active" : "Banned";
  } else if (action === "approve_notif" && notifId) {
    const n = state.notifications.find(x => x.id === notifId);
    if (n && n.status === "Pending") {
      n.status = "Approved";
      if (n.type === "DEPOSIT") {
        target.pending = Math.max(0, Number(target.pending || 0) - n.amount);
        target.available = +(Number(target.available || 0) + n.amount).toFixed(2);
        target.totalDeposited = +(Number(target.totalDeposited || 0) + Number(n.amount || 0)).toFixed(2);
        target.hasDeposited = true;
        target.tx.unshift({ label: `Deposit Approved (${n.meta || ""})`, amt: n.amount });
      } else if (n.type === "WITHDRAWAL") {
        if (!target.hasDeposited && Number(target.totalDeposited || 0) <= 0) {
          n.status = "Rejected";
          target.available = +(Number(target.available || 0) + n.amount).toFixed(2);
        } else {
          target.tx.unshift({ label: `Withdrawal Approved (${n.meta || ""})`, amt: -n.amount });
        }
      } else if (n.type === "KYC") {
        const refund = Number(target.kycRefundable || 10);
        target.kyc = "Approved";
        target.pending = Math.max(0, Number(target.pending || 0) - refund);
        target.available = +(Number(target.available || 0) + refund).toFixed(2);
        target.kycRefundable = 0;
        target.tx.unshift({ label: "KYC Approved ($10 Credited Back)", amt: refund });
      }
    }
  } else if (action === "reject_notif" && notifId) {
    const n = state.notifications.find(x => x.id === notifId);
    if (n && n.status === "Pending") {
      n.status = "Rejected";
      if (n.type === "DEPOSIT") target.pending = Math.max(0, Number(target.pending || 0) - n.amount);
      if (n.type === "WITHDRAWAL") target.available = +(Number(target.available || 0) + n.amount).toFixed(2);
    }
  }

  if (status) target.status = status;
  if (typeof referrals === "number") target.referrals = referrals;

  saveDb();
  res.json({ ok: true, user: target, notifications: state.notifications, support: state.support });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`INVEXORA server running on :${PORT}`));
