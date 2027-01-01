const express = require("express");
const fs = require("fs");
const path = require("path");

const app = express();
app.set("trust proxy", true);
app.use(express.json({ limit: "2mb" }));

const ADMIN_PASS = process.env.ADMIN_PASS || "raktim";
const DB_FILE = path.join(__dirname, "db.json");

let state = { users: {}, otps: {}, notifications: [], support: [] };
if (fs.existsSync(DB_FILE)) {
  try {
    state = Object.assign(
      { users: {}, otps: {}, notifications: [], support: [] },
      JSON.parse(fs.readFileSync(DB_FILE, "utf8"))
    );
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
  if (!k || k === "guest@invexora.local") return null;
  if (!state.users[k]) {
    const uid = "IX-" + Math.abs([...k].reduce((a, c) => ((a * 31) + c.charCodeAt(0)) | 0, 7)).toString().slice(0, 6);
    state.users[k] = {
      uid, refCode: "INVX-" + uid, name: name || k.split("@")[0] || "Member", email: k,
      available: 0, pending: 0, vaultBalance: 0, vaultItems: [],
      totalDeposited: 0, hasDeposited: false, lastSpinAt: 0,
      kycRefundable: 0, kyc: "Not Verified", kycProof: "",
      status: "Active", referrals: 0, referredBy: "", plans: [], tx: [], otcTrades: [],
      lastIp: req ? getClientIp(req) : "unknown",
      lastDevice: req ? parseDevice(req.headers["user-agent"]) : "Unknown",
      lastLogin: new Date().toISOString(), loginHistory: []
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
  const cleanEmail = String(email || "").toLowerCase().trim();
  const amt = Number(amount || 0);
  state.notifications.unshift({
    id: "NTF-" + Date.now() + "-" + Math.floor(Math.random() * 999),
    type,
    email: cleanEmail,
    amount: amt,
    meta,
    status: "Pending",
    createdAt: new Date().toISOString()
  });
  state.notifications = state.notifications.slice(0, 300);
}

async function sendViaBrevo(toEmail, code) {
  const brevoKey = (process.env.BREVO_API_KEY || "").trim();
  const sender = (process.env.SENDER_EMAIL || process.env.GMAIL_USER || "").trim();
  if (!brevoKey || !sender) return { ok: false, error: "Brevo env missing" };

  const r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      accept: "application/json",
      "api-key": brevoKey,
      "content-type": "application/json"
    },
    body: JSON.stringify({
      sender: { name: "INVEXORA", email: sender },
      to: [{ email: toEmail }],
      subject: "Your INVEXORA OTP Code",
      textContent: `Your 6-digit OTP is ${code}. It expires in 5 minutes.`
    })
  });

  if (r.ok) return { ok: true, provider: "brevo" };
  const errText = await r.text();
  console.error("[BREVO ERROR]", r.status, errText);
  return { ok: false, error: `Brevo error (${r.status})` };
}

async function sendViaGmail(toEmail, code) {
  const user = (process.env.GMAIL_USER || "").trim();
  const pass = (process.env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "");
  if (!user || !pass) return { ok: false, error: "Gmail env missing" };

  const nodemailer = require("nodemailer");
  const mailer = nodemailer.createTransport({
    service: "gmail",
    auth: { user, pass }
  });
  await mailer.sendMail({
    from: `"INVEXORA" <${user}>`,
    to: toEmail,
    subject: "Your INVEXORA OTP Code",
    text: `Your 6-digit OTP is ${code}. It expires in 5 minutes.`
  });
  return { ok: true, provider: "gmail" };
}

async function sendOtpEmail(toEmail, code) {
  const prefer = (process.env.MAIL_PROVIDER || "auto").toLowerCase();

  if (prefer === "gmail") {
    const g = await sendViaGmail(toEmail, code);
    if (g.ok) return { sent: true, provider: g.provider };
    return { sent: false, error: g.error };
  }

  const b = await sendViaBrevo(toEmail, code);
  if (b.ok) return { sent: true, provider: b.provider };

  if (prefer === "brevo") {
    return { sent: false, error: b.error };
  }

  try {
    const g = await sendViaGmail(toEmail, code);
    if (g.ok) return { sent: true, provider: g.provider };
    return { sent: false, error: `${b.error}; ${g.error}` };
  } catch (err) {
    console.error("[GMAIL ERROR]", err.message);
    return { sent: false, error: `${b.error}; Gmail: ${err.message}` };
  }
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

app.post("/api/auth/request-otp", async (req, res) => {
  const email = String(req.body.email || "").toLowerCase().trim();
  if (!email.includes("@")) return res.status(400).json({ error: "Valid email required" });

  const code = String(Math.floor(100000 + Math.random() * 900000));
  state.otps[email] = { code, expiresAt: Date.now() + 5 * 60 * 1000 };
  saveDb();
  console.log(`[OTP] ${email} => ${code}`);

  try {
    const result = await sendOtpEmail(email, code);
    if (!result.sent) {
      if (process.env.ALLOW_DEV_OTP === "true") {
        return res.json({ ok: true, devMode: true, devOtp: code });
      }
      return res.status(500).json({ error: result.error || "Email provider not configured" });
    }
    console.log(`[OTP SENT] ${email} via ${result.provider}`);
    res.json({ ok: true, provider: result.provider });
  } catch (err) {
    console.error("[OTP MAIL ERROR]", err.message);
    res.status(500).json({ error: err.message || "Failed to send OTP email" });
  }
});

app.post("/api/auth/verify-otp", (req, res) => {
  const email = String(req.body.email || "").toLowerCase().trim();
  const code = String(req.body.code || "").trim();
  const refCode = String(req.body.refCode || "").toUpperCase().trim();
  if (!email || email === "guest@invexora.local") return res.status(400).json({ error: "Email required" });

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
      referrer.tx.unshift({ label: `Referral Bonus from ${u.uid}`, amt: 2, status: "Approved" });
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
  if (!email || email === "guest@invexora.local" || !state.users[email]) {
    return res.status(401).json({ error: "Authentication required" });
  }
  res.json({ user: state.users[email], support: state.support.filter(t => t.email === email) });
});

app.post("/api/state/sync", (req, res) => {
  const email = String(req.body.email || "").toLowerCase().trim();
  const incoming = req.body.user;
  if (!email || email === "guest@invexora.local" || !state.users[email] || !incoming) {
    return res.status(401).json({ error: "Authentication required" });
  }
  const prev = ensureUser(email, incoming.name, req);
  if (Array.isArray(req.body.newNotifications)) {
    for (const n of req.body.newNotifications) if (n && n.type) pushNotif(n.type, email, n.amount, n.meta);
  }
  const totalDeposited = Math.max(Number(prev.totalDeposited || 0), Number(incoming.totalDeposited || 0));
  state.users[email] = {
    ...prev, ...incoming, email, uid: prev.uid, refCode: prev.refCode,
    totalDeposited, hasDeposited: Boolean(prev.hasDeposited || totalDeposited > 0),
    lastSpinAt: Math.max(Number(prev.lastSpinAt || 0), Number(incoming.lastSpinAt || 0)),
    lastIp: prev.lastIp, lastDevice: prev.lastDevice, lastLogin: prev.lastLogin, loginHistory: prev.loginHistory
  };
  saveDb();
  res.json({ ok: true, user: state.users[email] });
});

app.post("/api/wallet/request", (req, res) => {
  const email = String(req.body.email || "").toLowerCase().trim();
  const type = String(req.body.type || "").toUpperCase().trim();
  const amount = Number(req.body.amount || 0);
  const meta = String(req.body.meta || "").trim();

  if (!email || !state.users[email]) return res.status(401).json({ error: "Authentication required" });
  if (!["DEPOSIT", "WITHDRAWAL", "KYC"].includes(type) || amount <= 0) {
    return res.status(400).json({ error: "Invalid request" });
  }

  const target = state.users[email];
  const reqId = "REQ-" + Date.now() + "-" + Math.floor(Math.random() * 999);

  if (type === "DEPOSIT") {
    target.pending = +(Number(target.pending || 0) + amount).toFixed(2);
    target.tx.unshift({ id: reqId, type: "DEPOSIT", status: "Pending", label: `Deposit Pending (${meta || "No Ref"})`, amt: amount, at: new Date().toISOString() });
  } else if (type === "WITHDRAWAL") {
    if (!target.hasDeposited && Number(target.totalDeposited || 0) <= 0) {
      return res.status(400).json({ error: "Deposit required before withdrawal" });
    }
    if (Number(target.available || 0) < amount) {
      return res.status(400).json({ error: "Insufficient balance" });
    }
    target.available = +(Number(target.available || 0) - amount).toFixed(2);
    target.pending = +(Number(target.pending || 0) + amount).toFixed(2);
    target.tx.unshift({ id: reqId, type: "WITHDRAWAL", status: "Pending", label: `Withdrawal Pending (${meta || "No Addr"})`, amt: -amount, at: new Date().toISOString() });
  } else if (type === "KYC") {
    target.kyc = "Pending Review";
    target.kycProof = meta;
    target.kycRefundable = 10;
    target.pending = +(Number(target.pending || 0) + 10).toFixed(2);
    target.tx.unshift({ id: reqId, type: "KYC", status: "Pending", label: `KYC Pending (${meta})`, amt: 10, at: new Date().toISOString() });
  }

  const notif = { id: reqId, type, email, amount, meta, status: "Pending", createdAt: new Date().toISOString() };
  state.notifications.unshift(notif);
  state.notifications = state.notifications.slice(0, 300);
  target.tx = target.tx.slice(0, 100);
  saveDb();

  res.json({ ok: true, notif, user: target, notifications: state.notifications });
});

app.post("/api/support", (req, res) => {
  const email = String(req.body.email || "").toLowerCase().trim();
  const subject = String(req.body.subject || "General Support").trim();
  const message = String(req.body.message || "").trim();
  if (!email || !message) return res.status(400).json({ error: "Email and message required" });
  const ticket = { id: "SUP-" + Date.now().toString().slice(-6), email, subject, message, reply: "", status: "Open", createdAt: new Date().toISOString() };
  state.support.unshift(ticket);
  state.support = state.support.slice(0, 300);
  saveDb();
  res.json({ ok: true, ticket });
});

app.get("/api/admin/overview", (req, res) => {
  if (req.headers["x-admin-pass"] !== ADMIN_PASS) return res.status(401).json({ error: "Unauthorized" });
  res.json({ users: Object.values(state.users), notifications: state.notifications, support: state.support });
});

app.post("/api/admin/import-users", (req, res) => {
  if (req.headers["x-admin-pass"] !== ADMIN_PASS) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  const incomingUsers = req.body?.users;
  if (!incomingUsers || typeof incomingUsers !== "object") {
    return res.status(400).json({ error: "Invalid users object" });
  }

  let imported = 0;
  for (const [email, usr] of Object.entries(incomingUsers)) {
    const k = String(email || "").toLowerCase().trim();
    if (!k || k === "guest@invexora.local" || !usr) continue;
    const existing = state.users[k] || {};
    state.users[k] = {
      ...existing,
      ...usr,
      email: k
    };
    imported += 1;
  }

  if (Array.isArray(req.body?.notifications) && req.body.notifications.length) {
    const map = new Map((state.notifications || []).map(n => [n.id, n]));
    for (const n of req.body.notifications) {
      if (n && n.id && !map.has(n.id)) map.set(n.id, n);
    }
    state.notifications = Array.from(map.values()).slice(0, 300);
  }

  saveDb();
  res.json({ ok: true, imported, totalUsers: Object.keys(state.users).length });
});

app.post("/api/admin/mutate", (req, res) => {
  if (req.headers["x-admin-pass"] !== ADMIN_PASS) return res.status(401).json({ error: "Unauthorized" });
  const { email, action, balance, status, referrals, notifId, ticketId, reply } = req.body || {};
  if (action === "reply_support" && ticketId) {
    const t = state.support.find(x => x.id === ticketId);
    if (t) { t.reply = String(reply || "").trim(); t.status = "Answered"; saveDb(); }
    return res.json({ ok: true, support: state.support });
  }
  const target = state.users[String(email || "").toLowerCase().trim()];
  if (!target) return res.status(404).json({ error: "Target user not found" });

  if (action === "set_balance") target.available = Math.max(0, Number(balance || 0));
  else if (action === "toggle_ban") target.status = target.status === "Banned" ? "Active" : "Banned";
  else if (action === "approve_notif" && notifId) {
    const n = state.notifications.find(x => x.id === notifId);
    if (n && n.status === "Pending") {
      n.status = "Approved";
      if (n.type === "DEPOSIT") {
        target.pending = Math.max(0, Number(target.pending || 0) - n.amount);
        target.available = +(Number(target.available || 0) + n.amount).toFixed(2);
        target.totalDeposited = +(Number(target.totalDeposited || 0) + Number(n.amount || 0)).toFixed(2);
        target.hasDeposited = true;
        target.tx.unshift({ id: n.id, type: "DEPOSIT", status: "Approved", label: `Deposit Approved (${n.meta || ""})`, amt: n.amount, at: new Date().toISOString() });
      } else if (n.type === "WITHDRAWAL") {
        if (!target.hasDeposited && Number(target.totalDeposited || 0) <= 0) {
          n.status = "Rejected";
          target.pending = Math.max(0, Number(target.pending || 0) - n.amount);
          target.available = +(Number(target.available || 0) + n.amount).toFixed(2);
        } else {
          target.pending = Math.max(0, Number(target.pending || 0) - n.amount);
          target.tx.unshift({ id: n.id, type: "WITHDRAWAL", status: "Approved", label: `Withdrawal Approved (${n.meta || ""})`, amt: -n.amount, at: new Date().toISOString() });
        }
      } else if (n.type === "KYC") {
        const refund = Number(target.kycRefundable || 10);
        target.kyc = "Approved";
        target.pending = Math.max(0, Number(target.pending || 0) - refund);
        target.available = +(Number(target.available || 0) + refund).toFixed(2);
        target.kycRefundable = 0;
        target.tx.unshift({ id: n.id, type: "KYC", status: "Approved", label: "KYC Approved ($10 Credited Back)", amt: refund, at: new Date().toISOString() });
      }
    }
  } else if (action === "reject_notif" && notifId) {
    const n = state.notifications.find(x => x.id === notifId);
    if (n && n.status === "Pending") {
      n.status = "Rejected";
      if (n.type === "DEPOSIT") target.pending = Math.max(0, Number(target.pending || 0) - n.amount);
      if (n.type === "WITHDRAWAL") {
        target.pending = Math.max(0, Number(target.pending || 0) - n.amount);
        target.available = +(Number(target.available || 0) + n.amount).toFixed(2);
      }
    }
  }

  if (status) target.status = status;
  if (typeof referrals === "number") target.referrals = referrals;
  saveDb();
  res.json({ ok: true, user: target, notifications: state.notifications, support: state.support });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`INVEXORA server running on :${PORT}`));
