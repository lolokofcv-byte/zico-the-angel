"use strict";

const { saveDatabase } = require("../engine/database");

module.exports = {
  name: "s",
  aliases: ["ثواني", "ارجاع", "إرجاع", "delay"],
  description: "تحديد عدد ثواني إرجاع الاسم المحمي للمجموعة",

  async execute({ event, args, message, db }) {
    if (!event || !event.threadID) {
      return message.reply("هذا الأمر مخصص للمجموعات.");
    }

    const threadId = String(event.threadID);
    const rawSec = Number(args[0]);

    if (!args.length || !Number.isFinite(rawSec) || rawSec < 0 || rawSec > 3600) {
      return message.reply("اكتب عدد الثواني بشكل صحيح (من 0 إلى 3600)، مثال:\n/s 5");
    }

    const seconds = Math.round(rawSec);
    db.groups = db.groups && typeof db.groups === "object" ? db.groups : {};
    db.groups[threadId] = db.groups[threadId] && typeof db.groups[threadId] === "object"
      ? db.groups[threadId]
      : {};

    db.groups[threadId].revertDelaySec = seconds;
    if (db.groups[threadId].protectedName) {
      db.groups[threadId].nameLockEnabled = true;
    }
    saveDatabase(db);

    return message.reply(`𓆩 ANGELA 𓆪\n⚡ تم تحديث ثواني الإرجاع إلى: ${seconds} ثانية.`);
  }
};
