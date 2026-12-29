const KEY = "invexora_clean_v2";
const PLANS = [
  { id: "p20", name: "Starter Plan", price: 20, daily: 1 },
  { id: "p50", name: "Growth Plan", price: 50, daily: 2.5 },
  { id: "p100", name: "Institutional Plan", price: 100, daily: 5 }
];

function newUser(email, name) {
  const clean = (email || "guest@invexora.local").toLowerCase();
  return {
    uid: "IX-" + Math.abs([...clean].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7)).toString().slice(0, 6),
    name: name || "Member",
    email: clean,
    available: 0, pending: 0, kyc: "Not Verified",
    referrals: 0, tradesCount: 0, plans: [], tx: [], otcTrades: [],
    visitedCrash: false, visitedKyc: false, copiedRef: false,
    claimedMissions: {}, spinDone: false
  };
}

let db = { view: "landing", activeEmail: "guest@invexora.local", users: {} };
try { db = Object.assign(db, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch {}
if (!db.users[db.activeEmail]) db.users[db.activeEmail] = newUser(db.activeEmail, "Member");
const u = () => db.users[db.activeEmail] || (db.users[db.activeEmail] = newUser(db.activeEmail, "Member"));
const save = () => localStorage.setItem(KEY, JSON.stringify(db));
const fmt = (n) => "$" + Number(n || 0).toFixed(2);
const toast = (m) => {
  const t = document.getElementById("toast");
  t.textContent = m;
  t.classList.remove("hidden");
  clearTimeout(toast.id);
  toast.id = setTimeout(() => t.classList.add("hidden"), 2600);
};

function go(view) {
  db.view = view;
  const usr = u();
  if (view === "crash") usr.visitedCrash = true;
  if (view === "kyc") usr.visitedKyc = true;
  save();
  document.querySelectorAll(".page").forEach(p => p.classList.add("hidden"));
  (document.getElementById("view-" + view) || document.getElementById("view-landing")).classList.remove("hidden");
  document.getElementById("drawer-wrap").classList.add("hidden");
  render();
}

function render() {
  const usr = u();
  const initials = (usr.name || "MB").split(" ").map(s => s[0]).join("").slice(0, 2).toUpperCase();
  ["top-avatar-btn", "drawer-avatar", "p-avatar"].forEach(id => document.getElementById(id).textContent = initials);
  document.getElementById("drawer-name").textContent = usr.name;
  document.getElementById("hero-name").textContent = (usr.name.split(" ")[0] || "Member") + ".";
  document.getElementById("drawer-kyc-badge").textContent = usr.kyc === "Approved" ? "KYC ✓" : "KYC";
  document.getElementById("d-avail").textContent = fmt(usr.available);
  document.getElementById("d-pend").textContent = fmt(usr.pending);
  document.getElementById("d-kyc").textContent = usr.kyc;
  document.getElementById("d-refs").textContent = String(usr.referrals);
  document.getElementById("crash-bal").textContent = fmt(usr.available);
  document.getElementById("d-tx").innerHTML = usr.tx.length
    ? usr.tx.slice(0, 6).map(x => `<div class="flex justify-between border-b border-white/10 pb-1.5"><span>${x.label}</span><span class="mono text-white">${fmt(x.amt)}</span></div>`).join("")
    : "No transactions yet.";

  const refCode = "INVX-" + usr.uid;
  document.getElementById("aff-input").value = refCode;
  document.getElementById("aff-stats").textContent = `Verified Referrals: ${usr.referrals} • Milestone (10): ${usr.referrals >= 10 ? "Unlocked" : "Locked"}`;

  document.getElementById("p-title").textContent = usr.name;
  document.getElementById("p-email").textContent = usr.email;
  document.getElementById("p-uid").textContent = "UID: " + usr.uid;
  document.getElementById("p-kyc").textContent = usr.kyc;
  document.getElementById("p-trades").textContent = String(usr.tradesCount);
  document.getElementById("p-plans").textContent = String(usr.plans.length);
  if (document.activeElement !== document.getElementById("prof-name")) document.getElementById("prof-name").value = usr.name;

  const ok = usr.kyc === "Approved";
  document.getElementById("plans-gate-note").textContent = ok ? "KYC Approved — আপনি 30-Day Plans কিনতে পারবেন।" : "Plans কিনতে আগে $10 KYC Approved লাগবে।";
  document.getElementById("plans-cards").innerHTML = PLANS.map(p => `<div class="tile rounded-2xl p-5 space-y-3"><div class="font-bold text-white">${p.name}</div><div class="text-2xl font-extrabold text-amber-300 mono">${fmt(p.price)}</div><div class="text-xs text-slate-400">5% daily (${fmt(p.daily)}/day) × 30 days</div><button type="button" onclick="buyPlan('${p.id}')" class="w-full py-2.5 rounded-xl ${ok ? "bg-[#16a374] text-white" : "bg-amber-400 text-[#090a0c]"} text-xs font-extrabold">${ok ? "Buy Plan" : "Verify $10 KYC"}</button></div>`).join("");

  const missions = [
    { id: "m_crash", title: "Play Aviator Round", req: usr.visitedCrash, reward: 1.5 },
    { id: "m_kyc", title: "Submit $10 KYC Form", req: usr.visitedKyc, reward: 2 },
    { id: "m_ref", title: "Copy Referral Code", req: usr.copiedRef, reward: 2.5 }
  ];
  document.getElementById("missions-box").innerHTML = missions.map(m => {
    const done = !!usr.claimedMissions[m.id];
    return `<div class="tile rounded-2xl p-4 space-y-2"><div class="font-bold text-white text-sm">${m.title}</div><div class="text-xs text-amber-300 mono">+${fmt(m.reward)}</div><button type="button" onclick="claimMission('${m.id}',${m.reward})" ${done || !m.req ? "disabled" : ""} class="w-full py-2 rounded-xl text-xs font-bold ${done ? "bg-white/10 text-slate-400" : m.req ? "bg-[#16a374] text-white" : "bg-white/5 text-slate-500"}">${done ? "Claimed" : m.req ? "Claim Now" : "Locked"}</button></div>`;
  }).join("");
}

// Drawer & Auth
document.getElementById("menu-open-btn").onclick = () => document.getElementById("drawer-wrap").classList.remove("hidden");
document.getElementById("menu-close-btn").onclick = () => document.getElementById("drawer-wrap").classList.add("hidden");
document.getElementById("drawer-backdrop").onclick = () => document.getElementById("drawer-wrap").classList.add("hidden");
document.getElementById("brand-home-btn").onclick = () => go("landing");
document.getElementById("top-avatar-btn").onclick = () => go("profile");
document.querySelectorAll(".nav-item").forEach(b => b.onclick = () => go(b.dataset.go));
document.getElementById("drawer-signout-btn").onclick = () => { db.activeEmail = "guest@invexora.local"; save(); go("landing"); toast("Signed out"); };
document.getElementById("drawer-admin-btn").onclick = () => { if (prompt("Admin password:") === "raktim") go("admin"); else toast("Invalid password"); };

let isSignUp = false;
function resetAuthModal() {
  document.getElementById("otp-wrap").classList.add("hidden");
  document.getElementById("auth-otp").value = "";
  document.getElementById("auth-send-otp").disabled = false;
  document.getElementById("auth-send-otp").textContent = "Send Real Gmail OTP";
  document.getElementById("auth-verify-otp").disabled = false;
}

document.getElementById("top-auth-btn").onclick = () => {
  resetAuthModal();
  document.getElementById("auth-modal").classList.remove("hidden");
};
document.getElementById("auth-close-btn").onclick = () => document.getElementById("auth-modal").classList.add("hidden");

document.getElementById("tab-signin").onclick = () => {
  isSignUp = false;
  resetAuthModal();
  document.getElementById("signup-name-wrap").classList.add("hidden");
  document.getElementById("tab-signin").className = "py-2 rounded-lg bg-[#16a374] text-white";
  document.getElementById("tab-signup").className = "py-2 rounded-lg text-slate-300";
  document.getElementById("auth-verify-otp").textContent = "Verify Code & Sign In";
};

document.getElementById("tab-signup").onclick = () => {
  isSignUp = true;
  resetAuthModal();
  document.getElementById("signup-name-wrap").classList.remove("hidden");
  document.getElementById("tab-signup").className = "py-2 rounded-lg bg-[#16a374] text-white";
  document.getElementById("tab-signin").className = "py-2 rounded-lg text-slate-300";
  document.getElementById("auth-verify-otp").textContent = "Verify Code & Create Account";
};

async function requestGmailOtp() {
  const email = (document.getElementById("auth-email").value || "").trim().toLowerCase();
  const pass = (document.getElementById("auth-pass").value || "").trim();
  const name = (document.getElementById("auth-name").value || "").trim();

  if (!email.includes("@")) return toast("সঠিক Gmail ঠিকানা দাও");
  if (pass.length < 6) return toast("পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের দাও");
  if (isSignUp && !name) return toast("তোমার পুরো নাম লেখো");

  const btn = document.getElementById("auth-send-otp");
  btn.disabled = true;
  btn.textContent = "Sending OTP...";

  try {
    const res = await fetch("/api/auth/request-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: pass, name, mode: isSignUp ? "signup" : "signin" })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      btn.disabled = false;
      btn.textContent = "Send Real Gmail OTP";
      return toast(data.error || "OTP পাঠানো যায়নি, সার্ভার চেক করো");
    }
    document.getElementById("otp-wrap").classList.remove("hidden");
    document.getElementById("otp-status-msg").textContent = `6-digit code sent to ${email}`;
    btn.textContent = "OTP Sent ✓";
    toast("Gmail-এ OTP পাঠানো হয়েছে (Inbox/Spam চেক করো)");
  } catch (err) {
    btn.disabled = false;
    btn.textContent = "Send Real Gmail OTP";
    toast("সার্ভারের সাথে কানেক্ট করা যায়নি");
  }
}

document.getElementById("auth-send-otp").onclick = requestGmailOtp;
document.getElementById("auth-resend-otp").onclick = requestGmailOtp;

document.getElementById("auth-verify-otp").onclick = async () => {
  const email = (document.getElementById("auth-email").value || "").trim().toLowerCase();
  const pass = (document.getElementById("auth-pass").value || "").trim();
  const code = (document.getElementById("auth-otp").value || "").trim();
  const name = (document.getElementById("auth-name").value || "").trim() || email.split("@")[0];

  if (!/^\d{6}$/.test(code)) return toast("সঠিক ৬ সংখ্যার OTP কোড বসাও");

  const vBtn = document.getElementById("auth-verify-otp");
  vBtn.disabled = true;
  vBtn.textContent = "Verifying...";

  try {
    const res = await fetch("/api/auth/verify-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: pass, code, name, mode: isSignUp ? "signup" : "signin" })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      vBtn.disabled = false;
      vBtn.textContent = isSignUp ? "Verify Code & Create Account" : "Verify Code & Sign In";
      return toast(data.error || "ভুল বা মেয়াদোত্তীর্ণ OTP");
    }

    if (!db.users[email]) db.users[email] = newUser(email, name);
    else if (isSignUp) db.users[email].name = name;

    db.activeEmail = email;
    save();
    document.getElementById("auth-modal").classList.add("hidden");
    go("dashboard");
    toast("Welcome " + db.users[email].name);
  } catch (err) {
    vBtn.disabled = false;
    vBtn.textContent = isSignUp ? "Verify Code & Create Account" : "Verify Code & Sign In";
    toast("ভেরিফিকেশন এরর, আবার চেষ্টা করো");
  }
};

// Actions
window.buyPlan = (id) => {
  const usr = u(), p = PLANS.find(x => x.id === id);
  if (usr.kyc !== "Approved") { toast("আগে $10 KYC Approved লাগবে"); return go("kyc"); }
  if (usr.available < p.price) { toast("ব্যালেন্স কম, আগে Deposit করো"); return go("deposit"); }
  usr.available -= p.price; usr.plans.push(p); usr.tx.unshift({ label: "Buy " + p.name, amt: -p.price }); save(); render(); toast(p.name + " activated");
};
window.claimMission = (id, reward) => {
  const usr = u(); if (usr.claimedMissions[id]) return;
  usr.claimedMissions[id] = true; usr.available += reward; usr.tx.unshift({ label: "Mission Claim", amt: reward }); save(); render(); toast("+" + fmt(reward));
};
document.getElementById("aff-copy-btn").onclick = () => {
  const usr = u(); usr.copiedRef = true; navigator.clipboard?.writeText(document.getElementById("aff-input").value).catch(() => {}); save(); render(); toast("Referral copied");
};
document.getElementById("kyc-submit-btn").onclick = () => { const usr = u(); usr.kyc = "Pending Review"; usr.visitedKyc = true; usr.pending += 10; usr.tx.unshift({ label: "$10 KYC Queue", amt: 10 }); save(); render(); toast("$10 KYC submitted"); };
document.getElementById("dep-submit-btn").onclick = () => { const usr = u(), a = parseFloat(document.getElementById("dep-amt").value) || 0; if (a < 10) return toast("Min $10"); usr.pending += a; usr.tx.unshift({ label: "Deposit 1000095239", amt: a }); save(); render(); toast("Deposit queued"); };
document.getElementById("spin-btn").onclick = () => { const usr = u(); if (usr.spinDone) return toast("Used today"); usr.spinDone = true; usr.available += 1; document.getElementById("spin-out").textContent = "+$1.00"; save(); render(); toast("Won $1.00"); };
document.getElementById("prof-save-btn").onclick = () => { const usr = u(); usr.name = (document.getElementById("prof-name").value || usr.name).trim(); save(); render(); toast("Profile saved"); };
document.getElementById("adm-approve-kyc").onclick = () => { u().kyc = "Approved"; save(); render(); toast("KYC Approved"); };
document.getElementById("adm-set-bal").onclick = () => { u().available = Math.max(0, parseFloat(document.getElementById("adm-bal").value) || 0); save(); render(); toast("Balance updated"); };
document.getElementById("adm-add-ref").onclick = () => { u().referrals += 1; save(); render(); toast("+1 Referral"); };

// Quotex-Style Chart
let candles = Array.from({ length: 34 }, (_, i) => { const o = 1.084 + Math.sin(i * 0.4) * 0.002; const c = o + (Math.random() - 0.48) * 0.0018; return { o, c, h: Math.max(o, c) + 0.0007, l: Math.min(o, c) - 0.0007 }; });
function placeOtc(dir) {
  const usr = u(), amt = parseFloat(document.getElementById("otc-amt").value) || 0;
  if (amt <= 0 || usr.available < amt) return toast("ব্যালেন্স কম, আগে Deposit করো");
  usr.available -= amt; usr.tradesCount += 1;
  const win = Math.random() < 0.55;
  const payout = win ? +(amt * 1.87).toFixed(2) : 0;
  usr.available = +(usr.available + payout).toFixed(2);
  usr.otcTrades.unshift(`${document.getElementById("otc-pair").value} ${dir} $${amt} → ${win ? "WIN +$" + payout : "LOSS"}`);
  usr.tx.unshift({ label: `OTC ${dir}`, amt: win ? payout - amt : -amt });
  save(); render();
  document.getElementById("otc-trades").innerHTML = usr.otcTrades.slice(0, 5).map(x => `<div class="py-1 border-b border-white/5 text-slate-200">${x}</div>`).join("");
  toast(win ? `WIN +$${payout}` : "Trade closed");
}
document.getElementById("otc-call-btn").onclick = () => placeOtc("CALL");
document.getElementById("otc-put-btn").onclick = () => placeOtc("PUT");
setInterval(() => {
  const last = candles[candles.length - 1], o = last.c, c = +(o + (Math.random() - 0.49) * 0.0012).toFixed(5);
  candles.push({ o, c, h: Math.max(o, c) + 0.0006, l: Math.min(o, c) - 0.0006 }); candles.shift();
  document.getElementById("otc-price").textContent = c.toFixed(5);
  const oc = document.getElementById("otc-canvas"); if (!oc) return;
  const ctx = oc.getContext("2d"); ctx.clearRect(0, 0, oc.width, oc.height);
  const vals = candles.flatMap(x => [x.h, x.l]), min = Math.min(...vals), max = Math.max(...vals) || 1;
  const yOf = v => oc.height - 24 - ((v - min) / (max - min || 1)) * (oc.height - 48);
  candles.forEach((k, i) => {
    const x = 24 + i * ((oc.width - 48) / candles.length), up = k.c >= k.o;
    ctx.strokeStyle = up ? "#22c58b" : "#f43f5e"; ctx.fillStyle = up ? "#22c58b" : "#f43f5e";
    ctx.beginPath(); ctx.moveTo(x + 7, yOf(k.h)); ctx.lineTo(x + 7, yOf(k.l)); ctx.stroke();
    ctx.fillRect(x, Math.min(yOf(k.o), yOf(k.c)), 14, Math.max(3, Math.abs(yOf(k.c) - yOf(k.o))));
  });
}, 900);

// Aviator
let soundOn = true, actx = null, mult = 2.16, crashAt = 3.1, phase = "FLY", cd = 3, ray = 0;
let slots = { 1: { bet: 0, cashed: false }, 2: { bet: 0, cashed: false } };
let hist = [1.31, 2.19, 1.02, 1.29, 1.19, 2.41, 2.97, 4.78, 11.50, 1.82];
const bots = [["a***4",40,"1.50x","60.00"],["2***1",25,"-","0.00"],["f***4",20,"-","0.00"],["t***1",20,"-","0.00"],["9***6",20,"-","0.00"],["s***4",20,"2.04x","40.80"],["8***1",20,"2.04x","40.80"],["6***1",15,"1.20x","24.00"]];
function beep(f, d = 0.07) { if (!soundOn) return; const C = window.AudioContext || window.webkitAudioContext; if (!C) return; actx = actx || new C(); const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = f; g.gain.value = 0.05; o.connect(g); g.connect(actx.destination); o.start(); o.stop(actx.currentTime + d); }
document.getElementById("sound-btn").onclick = () => { soundOn = !soundOn; document.getElementById("sound-btn").textContent = soundOn ? "🔊 Sound ON" : "🔇 Sound OFF"; };
function handleSlot(s) {
  const usr = u();
  if (phase === "FLY" && slots[s].bet > 0 && !slots[s].cashed) {
    slots[s].cashed = true; const win = +(slots[s].bet * mult).toFixed(2); usr.available += win; usr.tx.unshift({ label: `Aviator #${s} Cashout`, amt: win }); save(); render(); beep(980, 0.14); return toast("Cash out " + fmt(win));
  }
  const amt = parseFloat(document.getElementById("c-stake-" + s).value) || 0;
  if (amt <= 0 || usr.available < amt) return toast("ব্যালেন্স কম");
  usr.available -= amt; slots[s] = { bet: amt, cashed: false }; usr.tx.unshift({ label: `Aviator #${s} Bet`, amt: -amt }); save(); render(); beep(520, 0.08);
}
document.getElementById("c-btn-1").onclick = () => handleSlot(1);
document.getElementById("c-btn-2").onclick = () => handleSlot(2);
const cc = document.getElementById("crash-canvas"), cctx = cc.getContext("2d");
setInterval(() => {
  ray = (ray + 0.04) % (Math.PI * 2);
  if (phase === "FLY") { mult = +(mult + 0.04).toFixed(2); if (mult >= crashAt) { phase = "BLAST"; cd = 3; hist.unshift(crashAt); hist = hist.slice(0, 12); slots = { 1: { bet: 0, cashed: false }, 2: { bet: 0, cashed: false } }; beep(130, 0.25); } }
  else if (phase === "BLAST") { phase = "CD"; }
  else if (--cd <= 0) { phase = "FLY"; mult = 1; crashAt = +(1.25 + Math.random() * 4.5).toFixed(2); }

  cctx.clearRect(0, 0, cc.width, cc.height);
  cctx.save(); cctx.translate(90, cc.height - 24); cctx.rotate(ray);
  for (let i = 0; i < 18; i++) { cctx.beginPath(); cctx.moveTo(0, 0); cctx.arc(0, 0, 900, (i * Math.PI * 2) / 18, ((i + 0.45) * Math.PI * 2) / 18); cctx.closePath(); cctx.fillStyle = i % 2 ? "rgba(139,92,246,0.08)" : "rgba(225,29,72,0.06)"; cctx.fill(); }
  cctx.restore();

  const t = Math.min(1, (mult - 1) / 3.2);
  const px = 90 + t * (cc.width - 170), py = cc.height - 34 - Math.pow(t, 0.8) * (cc.height - 110);
  cctx.beginPath(); cctx.moveTo(50, cc.height - 24); cctx.quadraticCurveTo(px * 0.65, cc.height - 24, px, py); cctx.lineTo(px, cc.height - 24); cctx.closePath(); cctx.fillStyle = "rgba(225,29,72,0.45)"; cctx.fill();
  cctx.strokeStyle = "#f43f5e"; cctx.lineWidth = 3.5; cctx.beginPath(); cctx.moveTo(50, cc.height - 24); cctx.quadraticCurveTo(px * 0.65, cc.height - 24, px, py); cctx.stroke();

  cctx.save(); cctx.translate(px, py); cctx.rotate(phase === "BLAST" ? 0.55 : -0.18);
  cctx.fillStyle = "#e11d48"; cctx.beginPath(); cctx.moveTo(36, 0); cctx.quadraticCurveTo(10, -10, -24, -7); cctx.lineTo(-34, -16); cctx.lineTo(-26, 2); cctx.lineTo(-32, 9); cctx.quadraticCurveTo(10, 10, 36, 0); cctx.closePath(); cctx.fill();
  cctx.fillStyle = "#38bdf8"; cctx.fillRect(6, -6, 12, 5);
  cctx.strokeStyle = "#fff"; cctx.lineWidth = 3; cctx.beginPath(); cctx.moveTo(38, -14 * Math.sin(ray * 14)); cctx.lineTo(38, 14 * Math.sin(ray * 14)); cctx.stroke();
  cctx.restore();

  document.getElementById("crash-mult-txt").textContent = phase === "CD" ? `${cd}s` : mult.toFixed(2) + "x";
  document.getElementById("crash-state-txt").textContent = phase === "FLY" ? "FLYING — CASH OUT" : phase === "BLAST" ? "FLEW AWAY" : `COOLDOWN ${cd}s`;
  document.getElementById("crash-history-strip").innerHTML = hist.slice(0, 8).map(x => `<span class="px-2 py-0.5 rounded-full ${x < 1.5 ? "bg-rose-500/20 text-rose-300" : "bg-purple-500/20 text-purple-200"}">${x.toFixed(2)}x</span>`).join("");
  [1, 2].forEach(s => { const b = document.getElementById("c-btn-" + s); b.textContent = (phase === "FLY" && slots[s].bet > 0 && !slots[s].cashed) ? `Cash Out ${fmt(slots[s].bet * mult)}` : slots[s].bet > 0 ? "Active" : `Bet ${s}`; });
  document.getElementById("crash-live-list").innerHTML = bots.map(r => `<div class="flex justify-between px-2.5 py-1.5 rounded-lg bg-[#12151d]"><span class="text-slate-200">${r[0]}</span><span class="text-slate-400">${r[1].toFixed(2)}</span><span class="text-[#22c58b]">${r[2]}</span><span class="text-white">${r[3]}</span></div>`).join("");
}, 180);

go(db.view || "landing");
