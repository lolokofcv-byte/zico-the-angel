"use strict";

const { getThread, saveDatabase } = require("../engine/database");

module.exports = {
  name: "angel",
  aliases: ["انجل"],
  description: "حفظ رسالة ANGEL أو إيقافها وعرض حالتها.",

  async execute({ event, args, db, message }) {
    const thread = getThread(db, event.threadID);

    if (!thread.angel) {
      thread.angel = {
        enabled: false,
        message: ""
      };
    }

    const action = String(args[0] || "").toLowerCase();

    if (action === "status" || action === "حالة") {
      return message.reply(
        `حالة ANGEL: ${thread.angel.enabled ? "مفعّل" : "متوقف"}\n` +
        `الرسالة: ${thread.angel.message || "لا توجد رسالة محفوظة"}`
      );
    }

    if (["off", "ايقاف", "إيقاف"].includes(action)) {
      thread.angel.enabled = false;
      saveDatabase(db);
      return message.reply("تم إيقاف إعداد ANGEL.");
    }

    const content = args.join(" ").trim();

    if (!content) {
      return message.reply(
        "الاستخدام:\n" +
        "/angel نص الرسالة\n" +
        "/angel status\n" +
        "/angel off"
      );
    }

    if (content.length > 500) {
      return message.reply("الرسالة طويلة جداً. الحد الأقصى 500 حرف.");
    }

    thread.angel.message = content;
    thread.angel.enabled = true;

    saveDatabase(db);

    return message.reply(
      `تم حفظ رسالة ANGEL وتفعيل إعدادها.\n\n${content}\n\n` +
      "ملاحظة: هذا يحفظ الإعداد محلياً ولا يرسل ردوداً تلقائية."
    );
  }
};
