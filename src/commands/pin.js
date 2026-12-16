"use strict";

const { Readable } = require("stream");

const MAX_IMAGES = 3;
const MAX_IMAGE_SIZE = 8 * 1024 * 1024;

function extractImageUrls(html) {
  const normalized = html
    .replace(/\\u002F/gi, "/")
    .replace(/\\\//g, "/")
    .replace(/&amp;/g, "&");

  const matches = normalized.match(
    /https?:\/\/i\.pinimg\.com\/[^"'\\\s<>]+?\.(?:jpg|jpeg|png|webp)/gi
  ) || [];

  return [...new Set(matches)]
    .filter(url => {
      try {
        const parsed = new URL(url);
        return parsed.protocol === "https:" &&
          parsed.hostname === "i.pinimg.com";
      } catch (_) {
        return false;
      }
    })
    .slice(0, MAX_IMAGES);
}

async function sendAttachment(api, payload, threadID) {
  return new Promise((resolve, reject) => {
    let settled = false;

    const done = (err, info) => {
      if (settled) return;
      settled = true;
      if (err) reject(err);
      else resolve(info);
    };

    try {
      const result = api.sendMessage(
        payload,
        String(threadID),
        (err, info) => done(err, info)
      );

      if (result && typeof result.then === "function") {
        result.then(info => done(null, info)).catch(done);
      }
    } catch (error) {
      done(error);
    }
  });
}

async function downloadImage(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(12000),
    headers: {
      "User-Agent": "Mozilla/5.0",
      "Accept": "image/avif,image/webp,image/png,image/jpeg,*/*"
    }
  });

  if (!response.ok) {
    throw new Error("تعذر تحميل الصورة");
  }

  const finalUrl = new URL(response.url);

  if (
    finalUrl.protocol !== "https:" ||
    finalUrl.hostname !== "i.pinimg.com"
  ) {
    throw new Error("مصدر الصورة غير مسموح");
  }

  const contentType = response.headers.get("content-type") || "";

  if (!contentType.startsWith("image/")) {
    throw new Error("الملف المستلم ليس صورة");
  }

  const buffer = Buffer.from(await response.arrayBuffer());

  if (!buffer.length || buffer.length > MAX_IMAGE_SIZE) {
    throw new Error("حجم الصورة غير مناسب");
  }

  return buffer;
}

module.exports = {
  name: "pin",
  aliases: ["pinterest", "بنترست"],
  description: "البحث عن الصور في Pinterest وإرسالها كمرفقات.",

  async execute({ args, api, event, message }) {
    const query = args.join(" ").trim();

    if (!query) {
      return message.reply(
        "طريقة الاستخدام:\n" +
        "/pin اسم الصورة\n\n" +
        "مثال:\n" +
        "/pin anime dark aesthetic"
      );
    }

    const url =
      "https://www.pinterest.com/search/pins/?q=" +
      encodeURIComponent(query);

    if (typeof fetch !== "function") {
      return message.reply(
        "تعذر جلب الصور بهذا الإصدار من Node.js.\n" + url
      );
    }

    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(15000),
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36",
          "Accept": "text/html,application/xhtml+xml"
        }
      });

      if (!response.ok) {
        throw new Error("Pinterest لم يسمح بالوصول إلى نتائج البحث");
      }

      const html = await response.text();
      const imageUrls = extractImageUrls(html);

      if (!imageUrls.length) {
        return message.reply(
          "لم أتمكن من استخراج صور من نتائج Pinterest حاليًا.\n\n" +
          "🔎 رابط البحث:\n" + url
        );
      }

      let sent = 0;

      for (const imageUrl of imageUrls) {
        try {
          const buffer = await downloadImage(imageUrl);

          await sendAttachment(api, {
            body: sent === 0
              ? "🔎 نتائج Pinterest عن: " + query
              : "",
            attachment: Readable.from([buffer])
          }, event.threadID);

          sent++;
        } catch (error) {
          console.error("[PIN IMAGE ERROR]", error.message);
        }
      }

      if (!sent) {
        return message.reply(
          "تعذر إرسال الصور حاليًا.\n\n🔎 رابط البحث:\n" + url
        );
      }

      console.log(`[PIN] Sent ${sent} images for: ${query}`);

    } catch (error) {
      console.error("[PIN SEARCH ERROR]", error.message);

      return message.reply(
        "تعذر جلب الصور من Pinterest حاليًا.\n\n" +
        "🔎 رابط البحث:\n" + url
      );
    }
  }
};
