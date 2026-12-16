"use strict";

function runRemoveMember(api, userID, threadID) {
  return new Promise((resolve) => {
    const uid = String(userID).trim();
    const tid = String(threadID).trim();

    const handleResult = (err, data) => {
      if (err) {
        return resolve({ ok: false, error: err });
      }
      if (data && typeof data === "object" && data.type === "error_gc") {
        return resolve({ ok: false, error: new Error(data.error || "فشلت عملية الطرد من المجموعة.") });
      }
      return resolve({ ok: true, data });
    };

    try {
      if (api && typeof api.gcmember === "function") {
        const ret = api.gcmember("remove", uid, tid, handleResult);
        if (ret && typeof ret.then === "function") {
          ret.then((d) => handleResult(null, d)).catch((e) => handleResult(e));
        }
        return;
      }

      if (api && typeof api.removeUserFromGroup === "function") {
        const ret = api.removeUserFromGroup(uid, tid, handleResult);
        if (ret && typeof ret.then === "function") {
          ret.then((d) => handleResult(null, d)).catch((e) => handleResult(e));
        }
        return;
      }

      return resolve({
        ok: false,
        error: new Error("دالة gcmember غير متوفرة في كائن api الحالي.")
      });
    } catch (err) {
      return resolve({ ok: false, error: err });
    }
  });
}

function resolveMemberName(api, userID, event, args) {
  return new Promise((resolve) => {
    const uid = String(userID);

    if (event && event.mentions && typeof event.mentions === "object") {
      const mentionEntry = Object.entries(event.mentions).find(([id]) => String(id) === uid);
      if (mentionEntry && mentionEntry[1]) {
        const cleanName = String(mentionEntry[1]).replace(/^@+/, "").trim();
        if (cleanName) return resolve(cleanName);
      }
    }

    if (event && event.messageReply && String(event.messageReply.senderID || "") === uid) {
      const replyName =
        (event.messageReply.senderName && String(event.messageReply.senderName).trim()) ||
        (event.messageReply.name && String(event.messageReply.name).trim());
      if (replyName) return resolve(replyName);
    }

    if (api && typeof api.getUserInfo === "function") {
      try {
        const done = (err, info) => {
          if (!err && info && info[uid] && info[uid].name) {
            return resolve(String(info[uid].name).trim());
          }
          const argName = args.filter((a) => !/^\d+$/.test(a) && !a.startsWith("@")).join(" ").trim();
          resolve(argName || uid);
        };
        const ret = api.getUserInfo(uid, done);
        if (ret && typeof ret.then === "function") {
          ret.then((info) => done(null, info)).catch(() => done(new Error("getUserInfo failed")));
        }
        return;
      } catch (_) {}
    }

    const argName = args.filter((a) => !/^\d+$/.test(a) && !a.startsWith("@")).join(" ").trim();
    resolve(argName || uid);
  });
}

module.exports = {
  name: "طرد",
  aliases: ["kick", "ركل", "طرد_عضو"],
  description: "طرد عضو من المجموعة عبر الإشارة أو الرد أو المعرّف",

  async execute({ api, event, args, message }) {
    if (!event || !event.threadID || event.isGroup === false) {
      return message.reply("هذا الأمر مخصص للمجموعات.");
    }

    let targetUserId = null;

    if (event.mentions && typeof event.mentions === "object") {
      const mentionIds = Object.keys(event.mentions).filter(Boolean);
      if (mentionIds.length > 0) {
        targetUserId = String(mentionIds[0]).trim();
      }
    }

    if (!targetUserId && event.messageReply && event.messageReply.senderID) {
      targetUserId = String(event.messageReply.senderID).trim();
    }

    if (!targetUserId && Array.isArray(args) && args.length > 0) {
      const numericArg = args.find((a) => /^\d{5,}$/.test(String(a).trim()));
      if (numericArg) targetUserId = String(numericArg).trim();
    }

    if (!targetUserId) {
      return message.reply("الاستخدام:\n/طرد @العضو\nأو بالرد على رسالة العضو بـ /طرد");
    }

    const botID = api && typeof api.getCurrentUserID === "function" ? String(api.getCurrentUserID()) : "";
    if (botID && targetUserId === botID) {
      return message.reply("ما أقدر أطرد نفسي 😅");
    }

    const memberName = await resolveMemberName(api, targetUserId, event, args || []);
    const result = await runRemoveMember(api, targetUserId, event.threadID);

    if (!result.ok) {
      const reason =
        (result.error && (result.error.errorDescription || result.error.message)) ||
        "تعذر إزالة العضو.";
      return message.reply(`⚠️ فشل طرد [${memberName}]:\n${reason}`);
    }

    const kickMsg = [
      "𓆩 ANGELA 𓆪  ",
      `➤➤➤ [${memberName}] تم طرده 🚷  `,
      "تم الركل خارج القروب 👢  ",
      "🤣 سير تقود علينه"
    ].join("\n");

    return message.reply(kickMsg);
  }
};
