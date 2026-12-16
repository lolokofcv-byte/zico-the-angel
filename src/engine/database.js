"use strict";

const fs = require("fs");
const path = require("path");

const DATA_DIR = path.join(__dirname, "../../data");
const DB_FILE = path.join(DATA_DIR, "database.json");

function ensureDatabase() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  if (!fs.existsSync(DB_FILE)) {
    saveDatabase({ threads: {} });
  }
}

function loadDatabase() {
  ensureDatabase();

  try {
    const data = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));

    if (!data.threads || typeof data.threads !== "object") {
      data.threads = {};
    }

    return data;
  } catch (error) {
    throw new Error("قاعدة البيانات تالفة: " + error.message);
  }
}

function saveDatabase(db) {
  fs.mkdirSync(DATA_DIR, { recursive: true });

  const tempFile = DB_FILE + ".tmp";
  fs.writeFileSync(tempFile, JSON.stringify(db, null, 2));
  fs.renameSync(tempFile, DB_FILE);
}

function getThread(db, threadID) {
  const id = String(threadID);

  if (!db.threads[id]) {
    db.threads[id] = {
      id,
      angelaMode: false,
      angel: {
        enabled: false,
        message: ""
      },
      nameGuard: {
        enabled: false,
        protectedName: null
      }
    };
  }

  return db.threads[id];
}

module.exports = {
  loadDatabase,
  saveDatabase,
  getThread
};
