"use strict";

const fs = require("fs");
const path = require("path");
const { login } = require("ws3-fca");

global.__ANGELA_STATS__ = global.__ANGELA_STATS__ || {
  startedAt: Date.now(),
  messagesCount: 0,
  commandsExecutedCount: 0,
  errorsCount: 0,
  activeUsers: new Set(),
  activeGroups: new Set()
};

const CONFIG_PATH = path.join(__dirname, "config.json");
const CONFIG_EXAMPLE_PATH = path.join(__dirname, "config.example.json");
const config = require(fs.existsSync(CONFIG_PATH) ? CONFIG_PATH : CONFIG_EXAMPLE_PATH);
const { loadDatabase } = require("./src/engine/database");
const { loadCommands } = require("./src/engine/loader");
const { handleEvent } = require("./src/engine/handlerEvents");
const { startWebPanel, loadPanelState, getEnabledAccounts } = require("./web_panel");

const COOKIES_PATH = path.join(__dirname, "cookies.json");
const pendingNameReverts = new Map();
const activeClients = new Map();

function setGroupTitleSafe(api, title, threadID) {
  return new Promise((resolve) => {
    if (!api || (typeof api.gcname !== "function" && typeof api.setTitle !== "function")) {
      return resolve(false);
    }
    try {
      const fn = typeof api.gcname === "function" ? api.gcname.bind(api) : api.setTitle.bind(api);
      const ret = fn(String(title), String(threadID), (err) => {
        resolve(!err);
      });
      if (ret && typeof ret.then === "function") {
        ret.then(() => resolve(true)).catch(() => resolve(false));
      }
    } catch (_) {
      resolve(false);
    }
  });
}

function readActiveNameGuard(db, threadId) {
  const t = db && db.threads && db.threads[threadId];
  const g = db && db.groups && db.groups[threadId];

  if (t && t.nameLockEnabled === false) return null;
  if (g && g.nameLockEnabled === false) return null;
  if (t && t.nameGuard && t.nameGuard.enabled === false) return null;
  if (g && g.nameGuard && g.nameGuard.enabled === false) return null;

  const cfg = t || g;
  if (!cfg) return null;

  const enabled =
    cfg.nameLockEnabled === true ||
    (cfg.nameGuard && cfg.nameGuard.enabled === true);

  const protectedName = String(
    cfg.protectedName ||
    (cfg.nameGuard && cfg.nameGuard.protectedName) ||
    ""
  ).trim();

  if (!enabled || !protectedName) return null;

  const delaySec = Number.isFinite(Number(cfg.revertDelaySec))
    ? Math.max(0, Math.min(3600, Number(cfg.revertDelaySec)))
    : 3;

  return { protectedName, delaySec };
}

function handleThreadNameEvent(api, event) {
  if (!event || !event.threadID) return;

  const logType = String(event.logMessageType || event.type || "").toLowerCase();
  const hasThreadNameField =
    Boolean(event.threadName) ||
    Boolean(event.logMessageData && (event.logMessageData.name || event.logMessageData.thread_name));

  const isNameChange =
    logType.includes("thread-name") ||
    logType.includes("thread_name") ||
    (event.type === "event" && hasThreadNameField);

  if (!isNameChange) return;

  const threadId = String(event.threadID);
  const db = loadDatabase();
  const guard = readActiveNameGuard(db, threadId);

  if (!guard) {
    if (pendingNameReverts.has(threadId)) {
      clearTimeout(pendingNameReverts.get(threadId));
      pendingNameReverts.delete(threadId);
    }
    return;
  }

  const newName = String(
    (event.logMessageData && (event.logMessageData.name || event.logMessageData.thread_name)) ||
    event.threadName ||
    ""
  ).trim();

  if (newName && newName === guard.protectedName) return;

  if (pendingNameReverts.has(threadId)) {
    clearTimeout(pendingNameReverts.get(threadId));
  }

  const timer = setTimeout(async () => {
    pendingNameReverts.delete(threadId);
    const freshDb = loadDatabase();
    const freshGuard = readActiveNameGuard(freshDb, threadId);
    if (!freshGuard) return;
    await setGroupTitleSafe(api, freshGuard.protectedName, threadId);
  }, guard.delaySec * 1000);

  pendingNameReverts.set(threadId, timer);
}

function wrapApiWithTag(api, tag) {
  if (!api || !tag || typeof api.sendMessage !== "function") return api;
  const origSend = api.sendMessage.bind(api);
  api.sendMessage = function(msg, threadID, cb, replyTo) {
    let tagged = msg;
    if (typeof msg === "string") {
      tagged = msg.includes(tag) ? msg : `${msg}\n${tag}`;
    } else if (msg && typeof msg === "object" && typeof msg.body === "string") {
      tagged = Object.assign({}, msg, {
        body: msg.body.includes(tag) ? msg.body : `${msg.body}\n${tag}`
      });
    }
    return origSend(tagged, threadID, cb, replyTo);
  };
  return api;
}

function startAccountClient(acc, commands) {
  const slotKey = String(acc.slot);
  if (activeClients.has(slotKey)) return;

  activeClients.set(slotKey, { starting: true, api: null, stopListeners: false });
  console.log(`[WING #${acc.slot}] تسجيل الدخول للحساب: ${acc.label} ...`);

  login({ appState: acc.appState }, (err, rawApi) => {
    const entry = activeClients.get(slotKey);
    if (!entry) return;
    entry.starting = false;

    if (err || !rawApi) {
      console.error(`[WING #${acc.slot} LOGIN ERROR]`, err && err.message ? err.message : err);
      activeClients.delete(slotKey);
      return;
    }

    const api = wrapApiWithTag(rawApi, acc.tag);
    entry.api = api;

    const botID = typeof api.getCurrentUserID === "function" ? api.getCurrentUserID() : "غير معروف";
    console.log(`[WING #${acc.slot} CONNECTED] ${acc.label} | ID: ${botID}${acc.tag ? ` | العلامة: ${acc.tag}` : ""}`);

    try {
      api.setOptions({
        listenEvents: true,
        selfListen: Boolean(config.selfListen),
        updatePresence: false,
        forceLogin: true
      });
    } catch (_) {}

    try {
      if (typeof api.getAppState === "function" && acc.slot === 1) {
        fs.writeFileSync(COOKIES_PATH, JSON.stringify(api.getAppState(), null, 2), "utf8");
      }
    } catch (_) {}

    api.listenMqtt(async (listenErr, event) => {
      if (entry.stopListeners) return;
      if (config && config.botEnabled === false) return;

      if (listenErr) {
        console.error(`[WING #${acc.slot} MQTT ERROR]`, listenErr);
        if (global.__ANGELA_STATS__) global.__ANGELA_STATS__.errorsCount += 1;
        return;
      }
      if (!event) return;

      handleThreadNameEvent(api, event);

      if (event.type === "message" || event.type === "message_reply") {
        await handleEvent({ api, event, commands, config });
      }
    });
  });
}

function stopAccountClient(slot) {
  const slotKey = String(slot);
  const entry = activeClients.get(slotKey);
  if (!entry) return;
  entry.stopListeners = true;
  try {
    if (entry.api && typeof entry.api.logout === "function") {
      entry.api.logout(() => {});
    }
  } catch (_) {}
  activeClients.delete(slotKey);
  console.log(`[WING #${slot}] تم إيقاف الحساب.`);
}

function syncEnabledAccounts(enabledAccounts, commands) {
  const desiredSlots = new Set(enabledAccounts.map((a) => String(a.slot)));

  for (const existingSlot of Array.from(activeClients.keys())) {
    if (!desiredSlots.has(existingSlot)) {
      stopAccountClient(existingSlot);
    }
  }

  for (const acc of enabledAccounts) {
    if (!activeClients.has(String(acc.slot))) {
      startAccountClient(acc, commands);
    }
  }
}

console.log("================================");
console.log(` ${config.botName || "ANGELA-BOT"} - MULTI-WING STARTING`);
console.log("================================");

const commands = loadCommands(path.join(__dirname, "src", "commands"));
console.log("--------------------------------");
console.log(`عدد الأوامر والاختصارات المحمّلة: ${commands.size}`);
console.log("--------------------------------");

const initialState = loadPanelState();
startWebPanel({
  config,
  onAccountsSync: (enabledAccounts) => {
    syncEnabledAccounts(enabledAccounts, commands);
  }
});

syncEnabledAccounts(getEnabledAccounts(initialState), commands);
