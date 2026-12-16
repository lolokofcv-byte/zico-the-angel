"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT_DIR = __dirname;
const DATA_DIR = path.join(ROOT_DIR, "data");
const CONFIG_PATH = path.join(ROOT_DIR, "config.json");
const COOKIES_PATH = path.join(ROOT_DIR, "cookies.json");
const ACTIVE_COOKIES_DIR = path.join(DATA_DIR, "active_cookies");
const PANEL_STATE_PATH = path.join(DATA_DIR, "angel_panel_state.json");

const PANEL_PASSWORD = process.env.ANGELA_PANEL_PASS || "Holy Angel Zico";
const PANEL_PORT = Number(process.env.ANGELA_PANEL_PORT || 8080);

const sessions = new Map();

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (_) {
    return fallback;
  }
}

function writeJsonAtomic(filePath, obj) {
  ensureDir(path.dirname(filePath));
  const tmp = filePath + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), "utf8");
  fs.renameSync(tmp, filePath);
}

function normalizeCookieArray(rawText) {
  if (!rawText || typeof rawText !== "string") return null;
  const trimmed = rawText.trim();
  if (!trimmed) return null;
  try {
    const parsed = JSON.parse(trimmed);
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    const cleaned = parsed
      .map((c) => {
        if (!c || typeof c !== "object") return null;
        const key = c.key || c.name;
        const value = c.value;
        if (!key || value === undefined) return null;
        return {
          key: String(key),
          value: String(value),
          domain: c.domain || ".facebook.com",
          path: c.path || "/",
          hostOnly: Boolean(c.hostOnly),
          creation: c.creation || new Date().toISOString(),
          lastAccessed: c.lastAccessed || new Date().toISOString()
        };
      })
      .filter(Boolean);
    return cleaned.length > 0 ? cleaned : null;
  } catch (_) {
    return null;
  }
}

function createDefaultPanelState() {
  const cfg = readJsonSafe(CONFIG_PATH, {});
  const devs = Array.isArray(cfg.developers) ? cfg.developers.map(String) : [];
  const admins = Array.isArray(cfg.admins) ? cfg.admins.map(String) : [];
  const initialCookies = fs.existsSync(COOKIES_PATH) ? fs.readFileSync(COOKIES_PATH, "utf8") : "";

  const accounts = Array.from({ length: 10 }, (_, i) => ({
    slot: i + 1,
    label: i === 0 ? "ANGEL-01" : `WING-${String(i + 1).padStart(2, "0")}`,
    tag: i === 0 ? "𓆩 ANGELA 𓆪" : "",
    enabled: i === 0 && Boolean(normalizeCookieArray(initialCookies)),
    cookiesJson: i === 0 ? initialCookies : ""
  }));

  return {
    botRunning: true,
    defaultDelaySec: 3,
    accounts,
    developers: devs,
    admins: admins
  };
}

function loadPanelState() {
  const def = createDefaultPanelState();
  const saved = readJsonSafe(PANEL_STATE_PATH, null);
  if (!saved || typeof saved !== "object") {
    writeJsonAtomic(PANEL_STATE_PATH, def);
    return def;
  }

  const mergedAccounts = Array.from({ length: 10 }, (_, i) => {
    const existing = Array.isArray(saved.accounts) ? saved.accounts[i] : null;
    return {
      slot: i + 1,
      label: (existing && existing.label) || def.accounts[i].label,
      tag: (existing && typeof existing.tag === "string") ? existing.tag : def.accounts[i].tag,
      enabled: existing && typeof existing.enabled === "boolean" ? existing.enabled : false,
      cookiesJson: (existing && typeof existing.cookiesJson === "string") ? existing.cookiesJson : ""
    };
  });

  return {
    botRunning: typeof saved.botRunning === "boolean" ? saved.botRunning : true,
    defaultDelaySec: Number.isFinite(Number(saved.defaultDelaySec)) ? Number(saved.defaultDelaySec) : 3,
    accounts: mergedAccounts,
    developers: Array.isArray(saved.developers) ? saved.developers.map(String) : def.developers,
    admins: Array.isArray(saved.admins) ? saved.admins.map(String) : def.admins
  };
}

function getEnabledAccounts(state) {
  return (state.accounts || [])
    .map((acc) => ({
      slot: acc.slot,
      label: acc.label || `WING-${acc.slot}`,
      tag: String(acc.tag || "").trim(),
      enabled: Boolean(acc.enabled),
      appState: normalizeCookieArray(acc.cookiesJson)
    }))
    .filter((acc) => acc.enabled && Array.isArray(acc.appState) && acc.appState.length > 0);
}

function syncConfigAndCookies(state, runtime) {
  ensureDir(ACTIVE_COOKIES_DIR);

  const cfg = readJsonSafe(CONFIG_PATH, {});
  const activeAccounts = getEnabledAccounts(state);

  cfg.developers = Array.from(new Set(state.developers.map((x) => String(x).trim()).filter(Boolean)));
  cfg.admins = Array.from(new Set(state.admins.map((x) => String(x).trim()).filter(Boolean)));
  cfg.botEnabled = Boolean(state.botRunning);
  cfg.activeSlots = activeAccounts.map((a) => a.slot);
  writeJsonAtomic(CONFIG_PATH, cfg);

  // حفظ ملف كوكيز مستقل لكل حساب مفعّل
  for (let i = 1; i <= 10; i++) {
    const slotFile = path.join(ACTIVE_COOKIES_DIR, `slot_${i}.json`);
    const found = activeAccounts.find((a) => a.slot === i);
    if (found) {
      fs.writeFileSync(slotFile, JSON.stringify(found.appState, null, 2), "utf8");
    } else if (fs.existsSync(slotFile)) {
      try { fs.unlinkSync(slotFile); } catch (_) {}
    }
  }

  // تحديث cookies.json الرئيسي بأول حساب مفعّل للتوافق مع أي أداة تقرأه مباشرة
  if (activeAccounts.length > 0) {
    fs.writeFileSync(COOKIES_PATH, JSON.stringify(activeAccounts[0].appState, null, 2), "utf8");
  }

  if (runtime && runtime.config) {
    runtime.config.developers = cfg.developers;
    runtime.config.admins = cfg.admins;
    runtime.config.botEnabled = cfg.botEnabled;
    runtime.config.activeSlots = cfg.activeSlots;
  }

  if (runtime && typeof runtime.onAccountsSync === "function") {
    try {
      runtime.onAccountsSync(activeAccounts, state);
    } catch (err) {
      console.error("[MULTI-ACCOUNT SYNC ERROR]", err.message || err);
    }
  }
}

function parseCookies(req) {
  const header = req.headers.cookie || "";
  const out = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return out;
}

function isAuthenticated(req) {
  const cookies = parseCookies(req);
  const token = cookies.angela_session || req.headers["x-angela-token"];
  if (!token || !sessions.has(token)) return false;
  const exp = sessions.get(token);
  if (Date.now() > exp) {
    sessions.delete(token);
    return false;
  }
  return true;
}

function sendJson(res, statusCode, payload, extraHeaders) {
  res.writeHead(statusCode, Object.assign({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  }, extraHeaders || {}));
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk.toString("utf8");
      if (raw.length > 8 * 1024 * 1024) {
        reject(new Error("Payload too large"));
        req.destroy();
      }
    });
    req.on("end", () => resolve(raw));
    req.on("error", reject);
  });
}

function renderHtmlPage() {
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>ZICO THE ANGEL • Control Panel</title>
<style>
  :root {
    --bg-0: #04060c;
    --bg-1: #090e1a;
    --card: rgba(12, 19, 34, 0.85);
    --line: rgba(145, 214, 255, 0.22);
    --wing-glow: rgba(185, 236, 255, 0.36);
    --text: #f3f9ff;
    --muted: #98b4cc;
    --accent: #a8e4ff;
    --gold: #ffe6a3;
    --ok: #5ef2b6;
    --bad: #ff6b8b;
  }
  html { background: #000; color-scheme: dark; }
  * { box-sizing: border-box; font-family: system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif; }
  body {
    margin: 0;
    min-height: 100vh;
    color: var(--text);
    background:
      radial-gradient(circle at 50% -10%, rgba(168, 228, 255, 0.16), transparent 55%),
      linear-gradient(180deg, var(--bg-0), var(--bg-1));
    overflow-x: hidden;
  }
  .wings-bg {
    position: fixed;
    inset: 0;
    pointer-events: none;
    z-index: 0;
    opacity: 0.22;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .wings-svg {
    width: min(92vw, 980px);
    height: auto;
    filter: drop-shadow(0 0 28px var(--wing-glow));
    animation: wingFloat 6s ease-in-out infinite;
  }
  @keyframes wingFloat {
    0%, 100% { transform: translateY(0px) scale(1); }
    50% { transform: translateY(-10px) scale(1.015); }
  }
  .wrap {
    position: relative;
    z-index: 1;
    max-width: 1220px;
    margin: 0 auto;
    padding: 20px 16px 64px;
  }
  .lock-screen {
    position: fixed;
    inset: 0;
    z-index: 50;
    background: #000;
    min-height: 100vh;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .lock-card input { width: 100%; padding: 12px 14px; margin-bottom: 12px; border-radius: 12px; border: 1px solid var(--line); background: #0b0b0b; color: #fff; font-size: 16px; text-align: center; }
  .lock-card .row { display: block; }
  .lock-card {
    width: 100%;
    max-width: 430px;
    background: var(--card);
    border: 1px solid var(--line);
    border-radius: 24px;
    padding: 28px 22px;
    text-align: center;
    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.65), 0 0 35px rgba(168, 228, 255, 0.12);
    backdrop-filter: blur(14px);
  }
  .title-badge {
    display: inline-block;
    padding: 6px 14px;
    border-radius: 999px;
    border: 1px solid var(--line);
    color: var(--accent);
    font-size: 12px;
    letter-spacing: 1px;
    margin-bottom: 10px;
  }
  h1 { margin: 6px 0 8px; font-size: 26px; color: var(--text); }
  .sub { color: var(--muted); font-size: 13px; margin-bottom: 18px; }
  input, textarea {
    width: 100%;
    background: rgba(5, 9, 18, 0.85);
    border: 1px solid var(--line);
    border-radius: 14px;
    color: var(--text);
    padding: 10px 13px;
    font-size: 13px;
    outline: none;
    transition: border-color 0.2s, box-shadow 0.2s;
  }
  input:focus, textarea:focus {
    border-color: var(--accent);
    box-shadow: 0 0 0 3px rgba(168, 228, 255, 0.15);
  }
  textarea { min-height: 105px; resize: vertical; font-family: ui-monospace, monospace; font-size: 12px; }

  .wing-btn {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    border: 1px solid rgba(196, 238, 255, 0.45);
    background: linear-gradient(135deg, rgba(168, 228, 255, 0.22), rgba(20, 35, 62, 0.92));
    color: var(--text);
    font-weight: 700;
    font-size: 13px;
    padding: 10px 18px;
    border-radius: 4px 22px 4px 22px;
    cursor: pointer;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45), inset 0 0 14px rgba(168, 228, 255, 0.16);
    transition: transform 0.18s ease, box-shadow 0.2s ease, border-color 0.2s ease;
  }
  .wing-btn:hover {
    transform: translateY(-2px) scale(1.02);
    border-color: var(--gold);
    box-shadow: 0 12px 30px rgba(168, 228, 255, 0.25), inset 0 0 18px rgba(255, 230, 163, 0.22);
  }
  .wing-btn:active { transform: translateY(0px) scale(0.99); }
  .wing-btn.sm { padding: 7px 13px; font-size: 12px; border-radius: 3px 16px 3px 16px; }
  .wing-btn.danger {
    border-color: rgba(255, 107, 139, 0.55);
    background: linear-gradient(135deg, rgba(255, 107, 139, 0.22), rgba(42, 12, 24, 0.92));
  }
  .wing-btn.power-on {
    border-color: rgba(94, 242, 182, 0.65);
    background: linear-gradient(135deg, rgba(94, 242, 182, 0.25), rgba(10, 40, 34, 0.92));
    color: var(--ok);
  }
  .wing-btn.power-off {
    border-color: rgba(255, 107, 139, 0.65);
    background: linear-gradient(135deg, rgba(255, 107, 139, 0.24), rgba(45, 12, 22, 0.92));
    color: var(--bad);
  }

  .topbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    background: var(--card);
    border: 1px solid var(--line);
    border-radius: 22px;
    padding: 16px 20px;
    margin-bottom: 18px;
    backdrop-filter: blur(14px);
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(340px, 1fr));
    gap: 16px;
    margin-bottom: 18px;
  }
  .card {
    background: var(--card);
    border: 1px solid var(--line);
    border-radius: 22px;
    padding: 18px;
    backdrop-filter: blur(14px);
  }
  .card h2 {
    margin: 0 0 12px;
    font-size: 17px;
    color: var(--accent);
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .slots-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
    gap: 12px;
  }
  .slot-box {
    background: rgba(6, 11, 22, 0.78);
    border: 1px solid rgba(145, 214, 255, 0.16);
    border-radius: 16px;
    padding: 12px;
    transition: border-color 0.2s, box-shadow 0.2s;
  }
  .slot-box.enabled-slot {
    border-color: rgba(94, 242, 182, 0.55);
    box-shadow: 0 0 20px rgba(94, 242, 182, 0.1);
  }
  .slot-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 8px;
    font-size: 13px;
    font-weight: 700;
  }
  .row { display: flex; gap: 8px; margin-bottom: 8px; align-items: center; }
  .uid-list { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
  .uid-chip {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 6px 12px;
    border-radius: 999px;
    background: rgba(168, 228, 255, 0.12);
    border: 1px solid var(--line);
    font-size: 12px;
  }
  .uid-chip button {
    background: none;
    border: none;
    color: var(--bad);
    cursor: pointer;
    font-weight: 700;
    padding: 0 2px;
  }
  .toast {
    position: fixed;
    bottom: 18px;
    left: 18px;
    z-index: 99;
    background: rgba(10, 20, 38, 0.95);
    border: 1px solid var(--accent);
    color: var(--text);
    padding: 12px 18px;
    border-radius: 16px;
    font-size: 13px;
    display: none;
    box-shadow: 0 12px 30px rgba(0, 0, 0, 0.6);
  }
  .hidden { display: none !important; }

/* ===== ZICO THE ANGEL LOGIN DESIGN ===== */
body:has(#lockScreen:not(.hidden)) {
  background: #000 !important;
  color: #fff;
}

body:has(#lockScreen:not(.hidden)) .wings-bg {
  display: none !important;
}

body:has(#lockScreen:not(.hidden)) .wrap {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

body:has(#lockScreen:not(.hidden)) .lock-screen {
  width: 100%;
  min-height: 90vh;
  align-items: center;
  justify-content: center;
}

body:has(#lockScreen:not(.hidden)) .lock-card {
  width: 100%;
  max-width: 390px;
  padding: 36px 25px;
  background: #101010;
  border: 1px solid #333;
  border-radius: 18px;
  box-shadow: 0 15px 55px rgba(0,0,0,.8);
  backdrop-filter: none;
}

body:has(#lockScreen:not(.hidden)) .title-badge {
  color: #ddd;
  border-color: #444;
}

body:has(#lockScreen:not(.hidden)) .lock-card h1 {
  color: #fff;
  font-size: 27px;
  letter-spacing: 1px;
}

body:has(#lockScreen:not(.hidden)) .lock-card .sub {
  color: #aaa;
}

body:has(#lockScreen:not(.hidden)) #passInput {
  width: 100%;
  min-height: 49px;
  background: #050505;
  color: #fff;
  border: 1px solid #444;
  border-radius: 10px;
  padding: 13px;
  text-align: center;
  outline: none;
}

body:has(#lockScreen:not(.hidden)) #passInput:focus {
  border-color: #aaa;
}

body:has(#lockScreen:not(.hidden)) #unlockBtn {
  width: 100%;
  min-height: 48px;
  margin-top: 15px;
  background: #fff;
  color: #000;
  border: none;
  border-radius: 10px;
  font-size: 16px;
  font-weight: 800;
  cursor: pointer;
}

body:has(#lockScreen:not(.hidden)) #unlockBtn:hover {
  background: #ddd;
}

</style>
</head>
<body>
  <div class="wings-bg" aria-hidden="true">
    <svg class="wings-svg" viewBox="0 0 1000 420" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M485 210 C350 95, 165 65, 35 125 C120 140, 175 165, 220 190 C125 185, 65 205, 20 245 C115 245, 180 255, 240 275 C155 285, 105 310, 75 345 C185 320, 315 285, 485 225 Z" fill="url(#wGrad)" />
      <path d="M515 210 C650 95, 835 65, 965 125 C880 140, 825 165, 780 190 C875 185, 935 205, 980 245 C885 245, 820 255, 760 275 C845 285, 895 310, 925 345 C815 320, 685 285, 515 225 Z" fill="url(#wGrad)" />
      <defs>
        <linearGradient id="wGrad" x1="0" y1="0" x2="1000" y2="420" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.9"/>
          <stop offset="55%" stop-color="#a8e4ff" stop-opacity="0.55"/>
          <stop offset="100%" stop-color="#ffe6a3" stop-opacity="0.25"/>
        </linearGradient>
      </defs>
    </svg>
  </div>

  <div class="wrap">
    <div id="lockScreen" class="lock-screen">
      <div class="lock-card">
        <div class="title-badge">✦ HOLY ANGEL ✦</div>
        <h1>ZICO THE ANGEL</h1>
        <p class="sub">أدخل كلمة السر للدخول إلى لوحة التحكم</p>
        <div class="row">
          <input id="passInput" type="password" placeholder="أدخل كلمة السر" autocomplete="current-password" />
        </div>
        <button id="unlockBtn" class="wing-btn" style="width:100%;">دخول</button>
        <div id="lockErr" style="color:var(--bad); font-size:13px; margin-top:10px;"></div>
      </div>
    </div>

    <div id="panelApp" class="hidden">
      <div class="topbar">
        <div>
          <div class="title-badge" style="margin-bottom:4px;">✦ ANGELA MULTI-WING SANCTUARY ✦</div>
          <div style="font-size:20px; font-weight:800;">𓆩 ANGELA • HOLY WINGS 𓆪</div>
        </div>
        <div style="display:flex; flex-wrap:wrap; gap:10px; align-items:center;">
          <span id="activeCountBadge" class="title-badge" style="margin:0;">الحسابات المفعلة: 0 / 10</span>
          <button id="powerBtn" class="wing-btn power-on">⚡ تشغيل البوت: مفعل</button>
          <button id="saveAllBtn" class="wing-btn">🪽 حفظ الكل وتشغيل المفعّل</button>
          <button id="logoutBtn" class="wing-btn danger">🔒 قفل</button>
        </div>
      </div>

      <div class="grid">
        <div class="card">
          <h2>👑 المطورون (Developers)</h2>
          <div class="row">
            <input id="devUidInput" type="text" placeholder="أدخل معرف المطور (UID)..." />
            <button id="addDevBtn" class="wing-btn">➕ إضافة</button>
          </div>
          <div id="devList" class="uid-list"></div>
        </div>

        <div class="card">
          <h2>🛡️ الأدمن (Admins)</h2>
          <div class="row">
            <input id="adminUidInput" type="text" placeholder="أدخل معرف الأدمن (UID)..." />
            <button id="addAdminBtn" class="wing-btn">➕ إضافة</button>
          </div>
          <div id="adminList" class="uid-list"></div>
        </div>
      </div>

      <div class="card" style="margin-bottom:18px;">
        <h2>
          <span>🪽 كوكيز 10 حسابات — زر تفعيل مستقل لكل حساب (تشغيل متعدد في وقت واحد)</span>
        </h2>
        <div id="slotsGrid" class="slots-grid"></div>
      </div>
    </div>
  </div>

  <div id="toast" class="toast"></div>

<script>
(function() {
  let state = null;
  const $ = (id) => document.getElementById(id);

  function showToast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.style.display = "block";
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => { el.style.display = "none"; }, 2800);
  }

  async function api(url, method = "GET", body = null) {
    const opts = { method, headers: { "Content-Type": "application/json" } };
    if (body !== null) opts.body = JSON.stringify(body);
    const res = await fetch(url, opts);
    if (res.status === 401) {
      $("panelApp").classList.add("hidden");
      $("lockScreen").classList.remove("hidden");
      throw new Error("unauthorized");
    }
    return res.json();
  }

  function updateActiveCountBadge() {
    const count = (state.accounts || []).filter((a) => Boolean(a.enabled)).length;
    $("activeCountBadge").textContent = \`الحسابات المفعلة: \${count} / 10\`;
  }

  function renderChips(containerId, arr, kind) {
    const box = $(containerId);
    box.innerHTML = "";
    (arr || []).forEach((uid) => {
      const chip = document.createElement("span");
      chip.className = "uid-chip";
      chip.innerHTML = \`<span>\${uid}</span><button title="حذف">✕</button>\`;
      chip.querySelector("button").onclick = () => {
        state[kind] = state[kind].filter((x) => x !== uid);
        renderChips(containerId, state[kind], kind);
      };
      box.appendChild(chip);
    });
  }

  function renderSlots() {
    const grid = $("slotsGrid");
    grid.innerHTML = "";
    state.accounts.forEach((acc, idx) => {
      const isEnabled = Boolean(acc.enabled);
      const box = document.createElement("div");
      box.className = "slot-box" + (isEnabled ? " enabled-slot" : "");
      box.innerHTML = \`
        <div class="slot-head">
          <span>🕊️ حساب #\${acc.slot}</span>
          <button type="button" class="wing-btn sm \${isEnabled ? "power-on" : "power-off"}" data-toggle-slot="\${idx}">
            \${isEnabled ? "✓ مفعل (إيقاف)" : "○ غير مفعل (تفعيل)"}
          </button>
        </div>
        <div class="row">
          <input type="text" placeholder="اسم الحساب..." value="\${acc.label || ""}" data-f="label" />
          <input type="text" placeholder="علامة الحساب الخاصة..." value="\${acc.tag || ""}" data-f="tag" />
        </div>
        <textarea placeholder='الصق كوكيز هذا الحساب بصيغة JSON هنا...' data-f="cookiesJson">\${acc.cookiesJson || ""}</textarea>
      \`;

      box.querySelector("[data-toggle-slot]").onclick = async () => {
        state.accounts[idx].enabled = !state.accounts[idx].enabled;
        renderSlots();
        updateActiveCountBadge();
        const res = await api("/api/save", "POST", { state });
        if (res.ok) {
          state = res.state;
          renderSlots();
          updateActiveCountBadge();
          showToast(
            state.accounts[idx].enabled
              ? \`🪽 تم تفعيل حساب #\${acc.slot} وتشغيله\`
              : \`🌑 تم إيقاف حساب #\${acc.slot}\`
          );
        }
      };

      box.querySelectorAll("[data-f]").forEach((inp) => {
        inp.addEventListener("input", () => {
          state.accounts[idx][inp.dataset.f] = inp.value;
        });
      });

      grid.appendChild(box);
    });
    updateActiveCountBadge();
  }

  function renderPowerBtn() {
    const btn = $("powerBtn");
    if (state.botRunning) {
      btn.className = "wing-btn power-on";
      btn.textContent = "⚡ حالة البوت: قيد التشغيل";
    } else {
      btn.className = "wing-btn power-off";
      btn.textContent = "🌑 حالة البوت: متوقف";
    }
  }

  function renderApp() {
    $("lockScreen").classList.add("hidden");
    $("panelApp").classList.remove("hidden");
    renderPowerBtn();
    renderChips("devList", state.developers, "developers");
    renderChips("adminList", state.admins, "admins");
    renderSlots();
  }

  async function initCheck() {
    try {
      const data = await api("/api/state");
      if (data && data.ok) {
        state = data.state;
        renderApp();
      }
    } catch (_) {}
  }

  $("unlockBtn").onclick = async () => {
    const password = $("passInput").value;
    let data;
    try {
      data = await api("/api/login", "POST", { password });
    } catch (_) {
      data = { ok: false, message: "كلمة السر غير صحيحة" };
    }
    if (data && data.ok) {
      state = data.state;
      $("lockErr").textContent = "";
      renderApp();
      showToast("✦ مرحباً بك في أجنحة ANGELA ✦");
    } else {
      $("lockErr").textContent = data.message || "كلمة السر غير صحيحة";
    }
  };

  $("passInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") $("unlockBtn").click();
  });

  $("powerBtn").onclick = async () => {
    state.botRunning = !state.botRunning;
    renderPowerBtn();
    const res = await api("/api/toggle", "POST", { botRunning: state.botRunning });
    if (res.ok) {
      state = res.state;
      renderPowerBtn();
      showToast(state.botRunning ? "⚡ تم تشغيل البوت" : "🌑 تم إيقاف البوت");
    }
  };

  $("addDevBtn").onclick = () => {
    const v = $("devUidInput").value.trim();
    if (!v) return;
    if (!state.developers.includes(v)) state.developers.push(v);
    $("devUidInput").value = "";
    renderChips("devList", state.developers, "developers");
  };

  $("addAdminBtn").onclick = () => {
    const v = $("adminUidInput").value.trim();
    if (!v) return;
    if (!state.admins.includes(v)) state.admins.push(v);
    $("adminUidInput").value = "";
    renderChips("adminList", state.admins, "admins");
  };

  $("saveAllBtn").onclick = async () => {
    const res = await api("/api/save", "POST", { state });
    if (res.ok) {
      state = res.state;
      renderSlots();
      showToast("🪽 تم حفظ الكوكيز والمطورين والأدمن وتحديث الحسابات المفعلة");
    } else {
      showToast("⚠️ " + (res.message || "تعذر الحفظ"));
    }
  };

  $("logoutBtn").onclick = async () => {
    await api("/api/logout", "POST", {});
    $("panelApp").classList.add("hidden");
    $("lockScreen").classList.remove("hidden");
    $("passInput").value = "";
  };

  initCheck();
})();
</script>
</body>
</html>`;
}

function startWebPanel(runtime) {
  let state = loadPanelState();
  syncConfigAndCookies(state, runtime);

  const server = http.createServer(async (req, res) => {
    const urlPath = (req.url || "/").split("?")[0];

    if (req.method === "GET" && urlPath === "/") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(renderHtmlPage());
      return;
    }

    if (req.method === "POST" && urlPath === "/api/login") {
      try {
        const body = JSON.parse((await readBody(req)) || "{}");
        if (!PANEL_PASSWORD || String(body.password || "") !== PANEL_PASSWORD) {
          return sendJson(res, 401, { ok: false, message: "كلمة السر غير صحيحة." });
        }
        const token = crypto.randomBytes(24).toString("hex");
        sessions.set(token, Date.now() + 24 * 60 * 60 * 1000);
        state = loadPanelState();
        return sendJson(res, 200, { ok: true, state }, {
          "Set-Cookie": `angela_session=${token}; HttpOnly; Path=/; Max-Age=86400; SameSite=Lax`
        });
      } catch (_) {
        return sendJson(res, 400, { ok: false, message: "طلب غير صالح." });
      }
    }

    if (!isAuthenticated(req)) {
      return sendJson(res, 401, { ok: false, message: "يرجى إدخال كلمة السر أولاً." });
    }

    if (req.method === "GET" && urlPath === "/api/state") {
      state = loadPanelState();
      return sendJson(res, 200, { ok: true, state });
    }

    if (req.method === "POST" && urlPath === "/api/logout") {
      const cookies = parseCookies(req);
      if (cookies.angela_session) sessions.delete(cookies.angela_session);
      return sendJson(res, 200, { ok: true }, {
        "Set-Cookie": "angela_session=; HttpOnly; Path=/; Max-Age=0"
      });
    }

    if (req.method === "POST" && urlPath === "/api/toggle") {
      try {
        const body = JSON.parse((await readBody(req)) || "{}");
        state.botRunning = Boolean(body.botRunning);
        writeJsonAtomic(PANEL_STATE_PATH, state);
        syncConfigAndCookies(state, runtime);
        return sendJson(res, 200, { ok: true, state });
      } catch (_) {
        return sendJson(res, 400, { ok: false, message: "تعذر تبديل حالة البوت." });
      }
    }

    if (req.method === "POST" && urlPath === "/api/save") {
      try {
        const body = JSON.parse((await readBody(req)) || "{}");
        if (body.state && typeof body.state === "object") {
          state = Object.assign({}, state, body.state);
        }
        writeJsonAtomic(PANEL_STATE_PATH, state);
        syncConfigAndCookies(state, runtime);
        return sendJson(res, 200, { ok: true, state });
      } catch (err) {
        return sendJson(res, 400, { ok: false, message: err.message || "خطأ في الحفظ." });
      }
    }

    return sendJson(res, 404, { ok: false, message: "غير موجود." });
  });

  server.listen(PANEL_PORT, "0.0.0.0", () => {
    console.log(`[WEB PANEL] لوحة ANGELA تعمل على http://127.0.0.1:${PANEL_PORT}`);
  });

  return server;
}

module.exports = { startWebPanel, loadPanelState, getEnabledAccounts, PANEL_PASSWORD, PANEL_PORT };
