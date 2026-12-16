"use strict";

module.exports = {
  name: "pin",
  aliases: ["pinterest", "بنترست"],
  description: "البحث عن الصور في Pinterest عبر رابط مباشر.",

  async execute({ args, message }) {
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

    return message.reply(
      "🔎 نتائج بحث Pinterest:\n\n" +
      query +
      "\n\n" +
      url
    );
  }
};
