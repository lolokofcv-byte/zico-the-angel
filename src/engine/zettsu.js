"use strict";

const fs = require("fs");
const path = require("path");

const DATA_DIR = path.join(__dirname, "..", "..", "data");
const CONFIG_PATH = path.join(DATA_DIR, "zettsu_config.json");

const groupCache = new Map();
const contactCache = new Map();
const activeLoops = new Map();

function loadConfig() {
  try {
    const data = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
    return {
      text: String(data.text || "tyu 👑"),
      intervalMs: Number(data.intervalMs) > 0 ? Number(data.intervalMs) : 1500
    };
  } catch (_) {
    return { text: "tyu 👑", intervalMs: 1500 };
  }
}

function saveConfig(cfg) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2), "utf8");
}

function stopLoop(key) {
  const timer = activeLoops.get(key);
  if (timer) {
    clearInterval(timer);
    activeLoops.delete(key);
    return true;
  }
  return false;
}

function stopAllLoopsForThread(threadId) {
  let stopped = 0;
  for (const [key, timer] of activeLoops.entries()) {
    if (key.startsWith(`${threadId}:`)) {
      clearInterval(timer);
      activeLoops.delete(key);
      stopped += 1;
    }
  }
  return stopped;
}

function startLoop(key, intervalMs, fn) {
  stopLoop(key);
  fn();
  const timer = setInterval(async () => {
    try {
      await fn();
    } catch (_) {
      stopLoop(key);
    }
  }, Math.max(500, Number(intervalMs) || 1500));
  activeLoops.set(key, timer);
}

async function getThreads(api) {
  if (!api || typeof api.getThreadList !== "function") return [];

  const all = [];
  const seen = new Set();

  for (const tag of [["INBOX"], ["OTHER"], ["PENDING"]]) {
    try {
      const result = await api.getThreadList(100, null, tag);
      if (!Array.isArray(result)) continue;

      for (const item of result) {
        if (!item || !item.threadID) continue;
        const id = String(item.threadID);
        if (seen.has(id)) continue;
        seen.add(id);
        all.push(item);
      }
    } catch (_) {}
  }

  return all;
}

async function sendText(api, text, threadID) {
  if (!api || typeof api.sendMessage !== "function") {
    throw new Error("واجهة الإرسال غير متاحة.");
  }

  const message = String(text || "").trim();
  if (!message) throw new Error("النص فارغ.");
  if (message.length > 2000) throw new Error("النص طويل جداً.");

  return api.sendMessage(message, String(threadID));
}

async function handle({ api, event }) {
  if (!event || !event.threadID || typeof event.body !== "string") return false;

  const text = event.body.trim();
  const lower = text.toLowerCase();
  const currentThread = String(event.threadID);
  const cfg = loadConfig();

  if (lower === "v" || lower === "زيتسو") {
    await sendText(api,
      "𝐙𝐄𝐓𝐓𝐒𝐔 — دليل الأوامر\n\n" +
      "• محراك — عرض الغروبات\n" +
      "• tyu النص — إرسال متكرر في المحادثة الحالية\n" +
      "• tyu تجديد النص — حفظ النص الافتراضي\n" +
      "• tyu كشف — عرض النص المحفوظ\n" +
      "• tyu رقم النص — إرسال متكرر للغروب من القائمة\n" +
      "• نوف — عرض المحادثات الخاصة\n" +
      "• نوف رقم النص — إرسال متكرر للشخص المختار\n" +
      "• جحيم 1/2/3 النص — إرسال متكرر في المحادثة الحالية\n" +
      "• end — إيقاف الإرسال المتكرر",
      currentThread
    );
    return true;
  }

  if (lower === "محراك") {
    const threads = await getThreads(api);
    const groups = threads.filter(t =>
      t && t.threadID &&
      (t.isGroup === true ||
       (t.isGroup !== false &&
        Array.isArray(t.participantIDs) &&
        t.participantIDs.length > 2))
    );

    groupCache.set(currentThread, groups);

    if (!groups.length) {
      await sendText(api, "لا توجد غروبات متاحة في القائمة.", currentThread);
      return true;
    }

    const lines = groups.slice(0, 50).map((g, i) =>
      `${i + 1} — ${String(g.name || g.threadName || "غروب بدون اسم")}`
    );

    await sendText(api,
      "📋 قائمة الغروبات:\n\n" + lines.join("\n") +
      "\n\nللإرسال:\ntyu رقم النص",
      currentThread
    );
    return true;
  }

  if (lower === "نوف") {
    const threads = await getThreads(api);
    const botID = typeof api.getCurrentUserID === "function"
      ? String(api.getCurrentUserID() || "")
      : "";

    const contacts = threads.filter(t => {
      if (!t || !t.threadID) return false;
      if (String(t.threadID) === botID) return false;
      if (t.isGroup === true) return false;
      return t.isGroup === false ||
        !Array.isArray(t.participantIDs) ||
        t.participantIDs.length <= 2;
    });

    contactCache.set(currentThread, contacts);

    if (!contacts.length) {
      await sendText(api, "لا توجد محادثات خاصة في القائمة حالياً.", currentThread);
      return true;
    }

    const lines = contacts.slice(0, 50).map((c, i) =>
      `${i + 1} — ${String(c.name || c.threadName || "محادثة خاصة")}`
    );

    await sendText(api,
      "📩 قائمة المحادثات الخاصة:\n\n" + lines.join("\n") +
      "\n\nللإرسال:\nنوف رقم النص",
      currentThread
    );
    return true;
  }

  if (lower === "tyu" || lower === "tyu كشف") {
    await sendText(api, `إعدادات زيتسو\n\nالنص المحفوظ:\n${cfg.text}\n\nالفاصل الزمني: ${cfg.intervalMs}ms`, currentThread);
    return true;
  }

  const update = text.match(/^tyu\s+تجديد\s+([\s\S]+)$/i);
  if (update) {
    cfg.text = update[1].trim();
    if (!cfg.text) {
      await sendText(api, "اكتب النص بعد tyu تجديد.", currentThread);
      return true;
    }
    saveConfig(cfg);
    await sendText(api, "تم حفظ النص الافتراضي الجديد.", currentThread);
    return true;
  }

  const groupSend = text.match(/^tyu\s+(\d+)\s+([\s\S]+)$/i);
  if (groupSend) {
    const groups = groupCache.get(currentThread) || [];
    const index = Number(groupSend[1]) - 1;
    const target = groups[index];

    if (!target) {
      await sendText(api, "رقم الغروب غير موجود. اكتب محراك لعرض القائمة أولاً.", currentThread);
      return true;
    }

    const targetThread = String(target.threadID);
    startLoop(`${currentThread}:group:${targetThread}`, cfg.intervalMs, async () => {
      await sendText(api, groupSend[2], targetThread);
    });
    await sendText(api, "تم بدء الإرسال المتكرر للغروب المحدد. أرسل end للإيقاف.", currentThread);
    return true;
  }

  const privateSend = text.match(/^نوف\s+(\d+)\s+([\s\S]+)$/i);
  if (privateSend) {
    const contacts = contactCache.get(currentThread) || [];
    const target = contacts[Number(privateSend[1]) - 1];

    if (!target) {
      await sendText(api, "رقم الشخص غير موجود. اكتب نوف لعرض القائمة أولاً.", currentThread);
      return true;
    }

    const targetThread = String(target.threadID);
    startLoop(`${currentThread}:private:${targetThread}`, cfg.intervalMs, async () => {
      await sendText(api, privateSend[2], targetThread);
    });
    await sendText(api, "تم بدء الإرسال المتكرر للمحادثة المحددة. أرسل end للإيقاف.", currentThread);
    return true;
  }

  const jaheem = text.match(/^جحيم\s+([123])\s+([\s\S]+)$/i);
  if (jaheem) {
    const level = Number(jaheem[1]);
    const interval = level === 1 ? 1500 : level === 2 ? 900 : 500;
    startLoop(`${currentThread}:jaheem`, interval, async () => {
      await sendText(api, jaheem[2], currentThread);
    });
    return true;
  }

  if (lower === "جحيم" || lower === "جحيم إيقاف" || lower === "end" || lower === "tyu نهايا") {
    const count = stopAllLoopsForThread(currentThread);
    await sendText(api, count > 0 ? `تم إيقاف ${count} عملية إرسال متكرر.` : "لا توجد عمليات إرسال نشطة حالياً.", currentThread);
    return true;
  }

  const direct = text.match(/^tyu\s+([\s\S]+)$/i);
  if (direct) {
    startLoop(`${currentThread}:direct`, cfg.intervalMs, async () => {
      await sendText(api, direct[1], currentThread);
    });
    return true;
  }

  return false;
}

module.exports = { handle };
