"use strict";

const fs = require("fs");
const path = require("path");

function loadCommands(directory) {
  const commands = new Map();
  const files = fs.readdirSync(directory)
    .filter(file => file.endsWith(".js"))
    .sort();

  for (const file of files) {
    const fullPath = path.join(directory, file);

    try {
      delete require.cache[require.resolve(fullPath)];
      const command = require(path.resolve(fullPath));

      if (!command || typeof command !== "object") {
        console.warn(`[SKIP] ${file}: صيغة غير صحيحة`);
        continue;
      }

      const name = command.name;
      const runnable =
        typeof command.execute === "function" ||
        typeof command.onStart === "function";

      if (!name || !runnable) {
        console.warn(`[SKIP] ${file}: ينقص الاسم أو دالة التنفيذ`);
        continue;
      }

      const names = [name, ...(command.aliases || [])];

      for (const alias of names) {
        const key = String(alias).trim().toLowerCase();

        if (!key) continue;

        if (commands.has(key)) {
          console.warn(`[DUPLICATE] ${key}: ${file}`);
          continue;
        }

        commands.set(key, command);
      }

      console.log(`[LOADED] ${name}`);
    } catch (error) {
      console.error(`[ERROR] ${file}:`, error.message);
    }
  }

  return commands;
}

module.exports = { loadCommands };
