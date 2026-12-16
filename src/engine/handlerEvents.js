"use strict";

const { loadDatabase } = require("./database");
const games = require("./games");
const zettsu = require("./zettsu");

function getPrivilegedIds(config) {
  const ids = new Set();
  if (!config || typeof config !== "object") return ids;

  const listKeys = ["developers", "admins", "adminBot", "owners"];
  for (const key of listKeys) {
    if (Array.isArray(config[key])) {
      for (const id of config[key]) {
        const clean = String(id || "").trim();
        if (clean) ids.add(clean);
      }
    }
  }

  const singleKeys = ["owner", "ownerId", "developer", "developerId"];
  for (const key of singleKeys) {
    const clean = String(config[key] || "").trim();
    if (clean) ids.add(clean);
  }

  return ids;
}

function buildCommandsListText(commands, config) {
  const prefix = config.prefix || "/";
  const seen = new Set();
  const lines = [];

  for (const [, cmd] of commands.entries()) {
    if (!cmd || !cmd.name || seen.has(cmd.name)) continue;
    seen.add(cmd.name);

    const aliases = Array.isArray(cmd.aliases) && cmd.aliases.length
      ? ` (${cmd.aliases.join(", ")})`
      : "";
    const desc = cmd.description || cmd.desc || "بدون وصف";
    lines.push(`• ${prefix}${cmd.name}${aliases} — ${desc}`);
  }

  if (lines.length === 0) {
    return "لا توجد أوامر محمّلة حالياً.";
  }

  return `📜 قائمة أوامر ${config.botName || "ANGELA"} (للمطور والأدمن فقط):\n\n${lines.join("\n")}`;
}

async function handleEvent({ api, event, commands, config }) {
  if (!event || typeof event.body !== "string") return;
  if (!event.threadID) return;
  if (global.__ANGELA_STATS__) {
    global.__ANGELA_STATS__.messagesCount += 1;
    if (event.senderID) global.__ANGELA_STATS__.activeUsers.add(String(event.senderID));
    if (event.isGroup || String(event.threadID).length >= 15) {
      global.__ANGELA_STATS__.activeGroups.add(String(event.threadID));
    }
  }

  const prefix = config.prefix || "/";
  const rawBody = event.body.trim();
  if (!rawBody) return;

  const senderId = String(event.senderID || event.author || "").trim();
  const privilegedIds = getPrivilegedIds(config);

  // الألعاب محصورة بالمطورين والأدمن، ولا نرد على بقية الأعضاء.
  if (!senderId || !privilegedIds.has(senderId)) return;

  // أوامر زيتسو للمطورين والأدمن فقط، بإرسال لمرة واحدة.
  try {
    if (await zettsu.handle({ api, event })) return;
  } catch (error) {
    console.error("[ZETTSU ERROR]", error.message);
    return;
  }


  try {
    if (games.handleMessage({ event, api, senderId })) return;
  } catch (gameError) {
    console.error("[GAMES ERROR]", gameError.message);
  }

  const normalizedPlain = rawBody.toLowerCase();
  const isPlainMenuWord = ["أوامر", "اوامر", "الأوامر", "الاوامر", "help", "commands"].includes(normalizedPlain);

  let commandName = "";
  let args = [];

  if (rawBody.startsWith(prefix)) {
    const input = rawBody.slice(prefix.length).trim();
    if (!input) return;
    const parts = input.split(/\s+/);
    commandName = String(parts.shift()).toLowerCase();
    args = parts;
  } else if (isPlainMenuWord) {
    commandName = "help";
    args = [];
  } else {
    return;
  }

  const messageHelper = {
    reply(text) {
      const output = String(text);
      if (!api || typeof api.sendMessage !== "function") {
        console.log("[LOCAL REPLY]", output);
        return Promise.resolve();
      }
      return api.sendMessage(output, event.threadID, event.messageID);
    }
  };

  if (!senderId || !privilegedIds.has(senderId)) {
    return;
  }

  const db = loadDatabase();

  if (commandName === "help" || ["أوامر", "اوامر", "الأوامر", "الاوامر", "commands"].includes(commandName)) {
    const customHelp = commands.get("help");
    if (customHelp) {
      const context = { api, event, args, config, commands, db, prefix, message: messageHelper };
      try {
        if (typeof customHelp.execute === "function") {
          await customHelp.execute(context);
          return;
        }
        if (typeof customHelp.onStart === "function") {
          await customHelp.onStart(context);
          return;
        }
      } catch (error) {
        console.error("[HELP ERROR]", error.message);
      }
    }
    await messageHelper.reply(buildCommandsListText(commands, config));
    return;
  }

  const command = commands.get(commandName);
  if (!command) return;

  const context = {
    api,
    event,
    args,
    config,
    commands,
    db,
    prefix,
    message: messageHelper
  };

  try {
    if (global.__ANGELA_STATS__) global.__ANGELA_STATS__.commandsExecutedCount += 1;
    if (typeof command.execute === "function") {
      await command.execute(context);
    } else if (typeof command.onStart === "function") {
      await command.onStart(context);
    }
  } catch (error) {
    console.error(`[COMMAND ERROR] ${commandName}:`, error.message);
    await messageHelper.reply("حدث خطأ أثناء تنفيذ الأمر. راجع سجل ANGELA.").catch(() => {});
  }
}

module.exports = { handleEvent };
