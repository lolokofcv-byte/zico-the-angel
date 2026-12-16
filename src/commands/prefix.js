"use strict";

const fs = require("fs");
const path = require("path");

module.exports = {
  name: "prefix",
  aliases: ["بادئة", "البادئة"],
  description: "تغيير بادئة أوامر البوت",

  async execute({ args, config, message }) {
    const nextPrefix = String(args[0] || "").trim();

    if (!nextPrefix) {
      return message.reply(
        `🔧 البادئة الحالية: ${config.prefix || "/"}\n` +
        `الاستخدام: ${config.prefix || "/"}prefix !`
      );
    }

    if (nextPrefix.length > 5 || /\s/.test(nextPrefix)) {
      return message.reply("❌ البادئة يجب أن تكون من 1 إلى 5 رموز دون مسافات.");
    }

    const configPath = path.resolve(__dirname, "../../config.json");
    const tempPath = configPath + ".tmp";

    try {
      const savedConfig = JSON.parse(fs.readFileSync(configPath, "utf8"));
      savedConfig.prefix = nextPrefix;

      fs.writeFileSync(tempPath, JSON.stringify(savedConfig, null, 2));
      fs.renameSync(tempPath, configPath);

      config.prefix = nextPrefix;

      return message.reply(
        `✅ تم تغيير بادئة البوت بنجاح.\n` +
        `البادئة الجديدة: ${nextPrefix}\n` +
        `مثال: ${nextPrefix}help`
      );
    } catch (error) {
      try {
        if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
      } catch (_) {}

      console.error("[PREFIX ERROR]", error);
      return message.reply("❌ تعذر حفظ البادئة في ملف الإعدادات.");
    }
  }
};
