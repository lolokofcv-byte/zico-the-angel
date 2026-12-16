"use strict";

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const CARD_PATH = path.join(__dirname, "..", "..", "assets", "angela_card.jpg");
const OUT_DIR = path.join(__dirname, "..", "..", "assets", "tmp");

function formatUptime(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  const parts = [];
  if (days > 0) parts.push(`${days}d`);
  parts.push(`${hours}h`);
  parts.push(`${minutes}m`);
  parts.push(`${seconds}s`);
  return parts.join(" ");
}

function buildStatsData(commands, db) {
  const stats = global.__ANGELA_STATS__ || {};
  const startedAt = stats.startedAt || (Date.now() - process.uptime() * 1000);
  const uptimeText = formatUptime(Date.now() - startedAt);

  const messagesCount = Number(stats.messagesCount ?? 0);
  const commandsCount = Number(
    stats.commandsExecutedCount ?? (commands && typeof commands.size === "number" ? commands.size : 0)
  );
  const activeUsersCount = stats.activeUsers instanceof Set
    ? stats.activeUsers.size
    : Number(stats.activeUsersCount ?? (db && db.users ? Object.keys(db.users).length : 0));
  const activeGroupsCount = stats.activeGroups instanceof Set
    ? stats.activeGroups.size
    : Number(stats.activeGroupsCount ?? (db && db.groups ? Object.keys(db.groups).length : 0));
  const errorsCount = Number(stats.errorsCount ?? 0);
  const memoryMb = `${(process.memoryUsage().rss / (1024 * 1024)).toFixed(1)} MB`;

  return {
    status: "ONLINE",
    uptime: uptimeText,
    messages: String(messagesCount),
    commands: String(commandsCount),
    activeUsers: String(activeUsersCount),
    activeGroups: String(activeGroupsCount),
    errors: String(errorsCount),
    memoryMb
  };
}

function renderCardWithPython(data, outPath) {
  const pyScript = `
import json, sys, os
from PIL import Image, ImageDraw, ImageFont

src_path, out_path, payload_json = sys.argv[1], sys.argv[2], sys.argv[3]
d = json.loads(payload_json)

im = Image.open(src_path).convert("RGBA")
w, h = im.size
overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
draw = ImageDraw.Draw(overlay)

font_candidates = [
    "/system/fonts/Roboto-Bold.ttf",
    "/system/fonts/DroidSans-Bold.ttf",
    "/system/fonts/Roboto-Regular.ttf",
    "/data/data/com.termux/files/usr/share/fonts/TTF/DejaVuSans-Bold.ttf",
]
font_path = next((p for p in font_candidates if os.path.exists(p)), None)

def load_font(rel_h):
    px = max(16, int(h * rel_h))
    if font_path:
        return ImageFont.truetype(font_path, px)
    return ImageFont.load_default()

f_uptime = load_font(0.042)
f_val = load_font(0.044)
f_footer = load_font(0.024)

draw.text((int(w * 0.56), int(h * 0.375)), d["uptime"], font=f_uptime, fill=(235, 252, 255, 255))

draw.text((int(w * 0.145), int(h * 0.535)), d["messages"], font=f_val, fill=(235, 252, 255, 255))
draw.text((int(w * 0.475), int(h * 0.535)), d["commands"], font=f_val, fill=(235, 252, 255, 255))
draw.text((int(w * 0.805), int(h * 0.535)), d["activeUsers"], font=f_val, fill=(235, 252, 255, 255))

draw.text((int(w * 0.145), int(h * 0.725)), d["activeGroups"], font=f_val, fill=(235, 252, 255, 255))
draw.text((int(w * 0.475), int(h * 0.725)), d["errors"], font=f_val, fill=(235, 252, 255, 255))
draw.text((int(w * 0.785), int(h * 0.725)), d["memoryMb"], font=f_val, fill=(235, 252, 255, 255))

draw.text((int(w * 0.12), int(h * 0.915)), f"STATUS: {d['status']}", font=f_footer, fill=(180, 235, 255, 255))
draw.text((int(w * 0.74), int(h * 0.915)), f"UP: {d['uptime']}", font=f_footer, fill=(180, 235, 255, 255))

combined = Image.alpha_composite(im, overlay).convert("RGB")
combined.save(out_path, "JPEG", quality=92)
`;

  execFileSync("python3", ["-c", pyScript, CARD_PATH, outPath, JSON.stringify(data)], {
    stdio: "pipe",
    timeout: 15000
  });
}

function sendAttachmentSafe(api, payload, threadID) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const done = (err, info) => {
      if (settled) return;
      settled = true;
      if (err) return reject(err);
      return resolve(info);
    };

    try {
      const ret = api.sendMessage(payload, String(threadID), (err, info) => {
        done(err, info);
      });
      if (ret && typeof ret.then === "function") {
        ret.then((info) => done(null, info)).catch((err) => done(err));
      }
    } catch (err) {
      done(err);
    }
  });
}

module.exports = {
  name: "uptime",
  aliases: ["مدة", "المدة", "تشغيل", "حالة", "status", "up"],
  description: "عرض مدة تشغيل البوت وإحصائيات الجلسة داخل لوحة Angela",

  async execute({ api, event, message, commands, db }) {
    const data = buildStatsData(commands, db);
    const textFallback = [
      "✦ ANGELA — Messenger Control ✦",
      `• BOT STATUS: ${data.status}`,
      `• SESSION UPTIME: ${data.uptime}`,
      `• MESSAGES: ${data.messages}`,
      `• COMMANDS: ${data.commands}`,
      `• ACTIVE USERS: ${data.activeUsers}`,
      `• ACTIVE GROUPS: ${data.activeGroups}`,
      `• ERRORS: ${data.errors}`,
      `• MEMORY MB: ${data.memoryMb}`
    ].join("\n");

    if (!fs.existsSync(CARD_PATH) || !api || typeof api.sendMessage !== "function" || !event || !event.threadID) {
      await message.reply(textFallback).catch(() => {});
      return;
    }

    fs.mkdirSync(OUT_DIR, { recursive: true });
    const outPath = path.join(OUT_DIR, `uptime_${Date.now()}.jpg`);

    try {
      renderCardWithPython(data, outPath);

      const payload = {
        body: `⏱️ SESSION UPTIME: ${data.uptime} | 💾 ${data.memoryMb}`,
        attachment: fs.createReadStream(outPath)
      };

      await sendAttachmentSafe(api, payload, event.threadID);
    } catch (err) {
      console.error("[UPTIME IMAGE SEND FAILED]:", err && (err.error || err.message || err));
      await message.reply(textFallback).catch(() => {});
    } finally {
      try {
        if (fs.existsSync(outPath)) fs.unlinkSync(outPath);
      } catch (_) {}
    }
  }
};
