"use strict";

const { getThread, saveDatabase } = require("../engine/database");

module.exports = {
  name: "وضع",
  aliases: ["mode", "angela-mode"],
  description: "تشغيل أو إيقاف وضع ANGELA داخل المجموعة.",

  async execute({ event, args, db, message }) {
    const thread = getThread(db, event.threadID);
    const text = args.join(" ").trim();

    if (!/^انجلا(?:\s|$)/i.test(text)) {
      return;
    }

    const action = text.replace(/^انجلا\s*/i, "").trim();

    if (/^(ايقاف|إيقاف|off)$/i.test(action)) {
      thread.angelaMode = false;
      saveDatabase(db);
      return message.reply("🌑 تم إيقاف وضع ANGELA.");
    }

    thread.angelaMode = true;
    saveDatabase(db);

    return message.reply("⚜️ تم تفعيل وضع ANGELA وحفظ الإعداد.");
  }
};
