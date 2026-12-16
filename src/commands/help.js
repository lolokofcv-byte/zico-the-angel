"use strict";

module.exports = {
  name: "help",
  aliases: ["مساعدة", "الاوامر", "الأوامر", "قائمة"],
  description: "عرض قائمة أوامر ANGELA واختصاراتها.",

  async execute({ commands, config, message }) {
    if (!commands || typeof commands.values !== "function") {
      return message.reply("تعذر تحميل قائمة الأوامر.");
    }

    const unique = new Map();

    for (const command of commands.values()) {
      if (command && command.name) {
        unique.set(command.name, command);
      }
    }

    const lines = [...unique.values()].map(command => {
      const aliases = Array.isArray(command.aliases) && command.aliases.length
        ? ` | الاختصارات: ${command.aliases.join(", ")}`
        : "";

      return `${config.prefix}${command.name}${aliases}\n${command.description || "بدون وصف"}`;
    });

    return message.reply(
      `${config.botName || "ANGELA"}\n\n${lines.join("\n\n")}`
    );
  }
};
