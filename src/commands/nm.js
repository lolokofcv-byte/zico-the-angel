"use strict";

const { saveDatabase } = require("../engine/database");

function runSetGroupName(api, title, threadID) {
  return new Promise((resolve) => {
    const nameStr = String(title);
    const tidStr = String(threadID);
    const done = (err) => resolve(!err);

    try {
      if (api && typeof api.gcname === "function") {
        const ret = api.gcname(nameStr, tidStr, done);
        if (ret && typeof ret.then === "function") {
          ret.then(() => resolve(true)).catch(() => resolve(false));
        }
        return;
      }
      if (api && typeof api.setTitle === "function") {
        const ret = api.setTitle(nameStr, tidStr, done);
        if (ret && typeof ret.then === "function") {
          ret.then(() => resolve(true)).catch(() => resolve(false));
        }
        return;
      }
      resolve(false);
    } catch (_) {
      resolve(false);
    }
  });
}

function ensureGroupContainers(db, threadId) {
  db.threads = db.threads && typeof db.threads === "object" ? db.threads : {};
  db.groups = db.groups && typeof db.groups === "object" ? db.groups : {};

  if (!db.threads[threadId] || typeof db.threads[threadId] !== "object") {
    db.threads[threadId] = { id: threadId };
  }
  if (!db.groups[threadId] || typeof db.groups[threadId] !== "object") {
    db.groups[threadId] = { id: threadId };
  }
}

function setProtectionState(db, threadId, state) {
  ensureGroupContainers(db, threadId);

  for (const bucket of [db.threads[threadId], db.groups[threadId]]) {
    bucket.nameLockEnabled = state.enabled;
    bucket.protectedName = state.protectedName;
    if (typeof state.revertDelaySec === "number") {
      bucket.revertDelaySec = state.revertDelaySec;
    }
    bucket.nameGuard = {
      enabled: state.enabled,
      protectedName: state.protectedName
    };
  }
}

function isProtectionActive(db, threadId) {
  const t = db && db.threads && db.threads[threadId];
  const g = db && db.groups && db.groups[threadId];
  const cfg = t || g;
  if (!cfg) return { active: false, protectedName: null, delaySec: 3 };

  const active =
    cfg.nameLockEnabled === true ||
    (cfg.nameGuard && cfg.nameGuard.enabled === true);

  const protectedName =
    cfg.protectedName ||
    (cfg.nameGuard && cfg.nameGuard.protectedName) ||
    null;

  const delaySec = Number.isFinite(Number(cfg.revertDelaySec))
    ? Math.max(0, Math.min(3600, Number(cfg.revertDelaySec)))
    : 3;

  return {
    active: Boolean(active && protectedName),
    protectedName: protectedName ? String(protectedName) : null,
    delaySec
  };
}

module.exports = {
  name: "nm",
  aliases: ["اسم", "حماية_الاسم", "name"],
  description: "حفظ اسم محمي للمجموعة وتفعيله وحمايته تلقائياً",

  async execute({ api, event, args, message, db }) {
    if (!event || !event.threadID || event.isGroup === false) {
      return message.reply("هذا الأمر مخصص للمجموعات.");
    }

    const threadId = String(event.threadID);
    const subCmd = String(args[0] || "").trim().toLowerCase();

    if (!args.length) {
      const info = isProtectionActive(db, threadId);
      if (!info.active || !info.protectedName) {
        return message.reply("اكتب الاسم المراد حفظه وحمايته، مثال:\n/nm الحواا");
      }
      return message.reply(
        `𓆩 ANGELA 𓆪\n✅ الاسم المحمي الحالي: 🛡️ ${info.protectedName}\n⏱️ مدة الإرجاع: ${info.delaySec} ثانية\n⚡ لتغيير ثواني الارجاع استعمل: /s ثواني`
      );
    }

    if (["off", "ايقاف", "إيقاف", "الغاء", "إلغاء", "stop"].includes(subCmd)) {
      setProtectionState(db, threadId, {
        enabled: false,
        protectedName: null
      });
      saveDatabase(db);
      return message.reply("𓆩 ANGELA 𓆪\n🌑 تم إيقاف حماية اسم المجموعة.");
    }

    const protectedName = args.join(" ").trim();
    if (protectedName.length > 100) {
      return message.reply("الاسم طويل جداً. الحد الأقصى 100 حرف.");
    }

    const currentInfo = isProtectionActive(db, threadId);
    setProtectionState(db, threadId, {
      enabled: true,
      protectedName,
      revertDelaySec: currentInfo.delaySec
    });
    saveDatabase(db);

    await runSetGroupName(api, protectedName, threadId);

    const confirmation = [
      "𓆩 ANGELA 𓆪",
      `✅ تم حفظ الاسم المحمي: 🛡️ ${protectedName}`,
      "🔄 سيتم استعادة الاسم تلقائياً 🔁",
      "",
      "⚡ لتغيير ثواني الارجاع استعمل: /s ثواني"
    ].join("\n");

    return message.reply(confirmation);
  }
};
