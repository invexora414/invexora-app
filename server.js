require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const jwt = require('jsonwebtoken');
const { createClient } = require('@libsql/client');

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASS = process.env.ADMIN_PASS || 'raktim';
const JWT_SECRET = process.env.JWT_SECRET || 'invexora-secret-change-me';

app.set('trust proxy', true);
app.use(cors());
app.use(express.json({ limit: '15mb' }));

const publicIndex = path.join(__dirname, 'public', 'index.html');
const rootIndex = path.join(__dirname, 'index.html');
const indexFile = fs.existsSync(publicIndex) ? publicIndex : rootIndex;

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.static(__dirname));

const db =
  process.env.TURSO_DATABASE_URL && process.env.TURSO_AUTH_TOKEN
    ? createClient({
        url: process.env.TURSO_DATABASE_URL,
        authToken: process.env.TURSO_AUTH_TOKEN
      })
    : null;

function getClientIp(req) {
  const xf = req.headers['x-forwarded-for'];
  if (typeof xf === 'string' && xf.length) return xf.split(',')[0].trim();
  return req.socket?.remoteAddress || 'unknown';
}

function parseDevice(ua = '') {
  const type = /android|iphone|ipad|mobile/i.test(ua) ? 'Mobile' : 'Desktop';
  let os = 'Other';
  if (/android/i.test(ua)) os = 'Android';
  else if (/iphone|ipad|ios/i.test(ua)) os = 'iOS';
  else if (/windows/i.test(ua)) os = 'Windows';
  else if (/mac os/i.test(ua)) os = 'macOS';
  else if (/linux/i.test(ua)) os = 'Linux';
  return `${type} / ${os}`;
}

async function initDb() {
  if (!db) return;
  await db.execute(`
    CREATE TABLE IF NOT EXISTS users (
      email TEXT PRIMARY KEY,
      name TEXT,
      available REAL DEFAULT 0,
      pending REAL DEFAULT 0,
      kyc TEXT DEFAULT 'Not Submitted',
      account_status TEXT DEFAULT 'Active',
      signup_ip TEXT,
      last_ip TEXT,
      device_info TEXT,
      created_at TEXT,
      last_seen_at TEXT
    )
  `);
  await db.execute(`
    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      email TEXT,
      kind TEXT,
      amount REAL,
      ref TEXT,
      status TEXT DEFAULT 'Pending',
      payload_json TEXT,
      created_at TEXT
    )
  `);
  await db.execute(`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      action TEXT,
      email TEXT,
      detail TEXT,
      ip TEXT,
      created_at TEXT
    )
  `);
}

function requireAdmin(req, res, next) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    if (payload?.role !== 'admin') return res.status(401).json({ ok: false });
    next();
  } catch {
    return res.status(401).json({ ok: false, error: 'Unauthorized' });
  }
}

app.get('/api/health', async (_req, res) => {
  res.json({ ok: true, dbConnected: Boolean(db) });
});

app.post('/api/auth/register', async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const name = String(req.body?.name || '').trim() || 'Real User';
  if (!email) return res.status(400).json({ ok: false, error: 'Email required' });

  const ip = getClientIp(req);
  const device = parseDevice(req.headers['user-agent']);
  const now = new Date().toISOString();

  if (db) {
    const existing = await db.execute({ sql: 'SELECT * FROM users WHERE email = ?', args: [email] });
    if (existing.rows.length) {
      const row = existing.rows[0];
      if (row.account_status === 'Banned') return res.status(403).json({ ok: false, error: 'Account Banned' });
      if (row.account_status === 'Blocked') return res.status(403).json({ ok: false, error: 'Account Blocked' });
      await db.execute({
        sql: 'UPDATE users SET last_ip = ?, device_info = ?, last_seen_at = ? WHERE email = ?',
        args: [ip, device, now, email]
      });
    } else {
      await db.execute({
        sql: `INSERT INTO users (email, name, available, pending, kyc, account_status, signup_ip, last_ip, device_info, created_at, last_seen_at)
              VALUES (?, ?, 0, 0, 'Not Submitted', 'Active', ?, ?, ?, ?, ?)`,
        args: [email, name, ip, ip, device, now, now]
      });
      await db.execute({
        sql: 'INSERT INTO audit_logs (id, action, email, detail, ip, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        args: [String(Date.now()), 'REGISTER', email, device, ip, now]
      });
    }
  }

  res.json({ ok: true, ip, device, createdAt: now });
});

app.post('/api/payments/submit', async (req, res) => {
  const { email, kind, amount, ref, proof, front, back, selfie, kycMeta } = req.body || {};
  const key = String(email || '').trim().toLowerCase();
  if (!key || !ref) return res.status(400).json({ ok: false, error: 'Missing email or ref' });

  const id = (kind || 'PAY') + '-' + Date.now().toString().slice(-6);
  const amt = Number(amount) || 0;
  const now = new Date().toISOString();

  if (db) {
    await db.execute({
      sql: 'INSERT INTO payments (id, email, kind, amount, ref, status, payload_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      args: [id, key, kind || 'DEPOSIT', amt, String(ref), 'Pending', JSON.stringify({ proof, front, back, selfie, kycMeta }), now]
    });
    await db.execute({
      sql: `UPDATE users SET pending = ROUND(pending + ?, 2), kyc = CASE WHEN ? = 'KYC_10' THEN 'Pending Review' ELSE kyc END WHERE email = ?`,
      args: [amt, kind || '', key]
    });
  }

  res.json({ ok: true, id, status: 'Pending' });
});

app.post('/api/admin/login', (req, res) => {
  if (String(req.body?.password || '') !== ADMIN_PASS) {
    return res.status(401).json({ ok: false, error: 'Invalid admin password' });
  }
  const token = jwt.sign({ role: 'admin' }, JWT_SECRET, { expiresIn: '24h' });
  res.json({ ok: true, token });
});

app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
  if (!db) return res.json({ ok: true, users: [], payments: [], auditLogs: [] });
  const usersRes = await db.execute('SELECT * FROM users ORDER BY created_at DESC');
  const payRes = await db.execute('SELECT * FROM payments ORDER BY created_at DESC');
  const logsRes = await db.execute('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100');

  const payments = payRes.rows.map((r) => {
    let payload = {};
    try { payload = JSON.parse(r.payload_json || '{}'); } catch {}
    return { ...r, ...payload };
  });

  res.json({ ok: true, users: usersRes.rows, payments, auditLogs: logsRes.rows });
});

app.post('/api/admin/payment-decision', requireAdmin, async (req, res) => {
  const { id, approve } = req.body || {};
  if (!db || !id) return res.status(400).json({ ok: false });

  const found = await db.execute({ sql: 'SELECT * FROM payments WHERE id = ?', args: [id] });
  if (!found.rows.length) return res.status(404).json({ ok: false });
  const p = found.rows[0];
  if (p.status !== 'Pending') return res.status(400).json({ ok: false, error: 'Already processed' });

  const status = approve ? 'Approved' : 'Rejected';
  await db.execute({ sql: 'UPDATE payments SET status = ? WHERE id = ?', args: [status, id] });

  const amt = Number(p.amount) || 0;
  if (p.kind === 'KYC_10') {
    await db.execute({
      sql: `UPDATE users SET pending = MAX(0, ROUND(pending - ?, 2)), kyc = ?, available = ROUND(available + ?, 2) WHERE email = ?`,
      args: [amt, approve ? 'Approved' : 'Rejected', approve ? amt : 0, p.email]
    });
  } else if (p.kind === 'DEPOSIT') {
    await db.execute({
      sql: `UPDATE users SET pending = MAX(0, ROUND(pending - ?, 2)), available = ROUND(available + ?, 2) WHERE email = ?`,
      args: [amt, approve ? amt : 0, p.email]
    });
  }

  res.json({ ok: true, status });
});

app.post('/api/admin/user-control', requireAdmin, async (req, res) => {
  const { email, account_status, available, kyc } = req.body || {};
  if (!db || !email) return res.status(400).json({ ok: false });

  if (account_status) {
    await db.execute({ sql: 'UPDATE users SET account_status = ? WHERE email = ?', args: [account_status, email] });
  }
  if (typeof available === 'number' && !Number.isNaN(available)) {
    await db.execute({ sql: 'UPDATE users SET available = ? WHERE email = ?', args: [Number(available.toFixed(2)), email] });
  }
  if (kyc) {
    await db.execute({ sql: 'UPDATE users SET kyc = ? WHERE email = ?', args: [kyc, email] });
  }
  res.json({ ok: true });
});

app.get('*', (_req, res) => {
  res.sendFile(indexFile);
});

initDb()
  .then(() => app.listen(PORT, () => console.log(`INVEXORA running on ${PORT}`)))
  .catch((e) => {
    console.error('DB init failed:', e);
    app.listen(PORT, () => console.log(`INVEXORA running on ${PORT}`));
  });
