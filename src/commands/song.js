"use strict";

module.exports = {
  name: "song",
  aliases: ["اغنية", "أغنية", "اغنيه"],
  description: "البحث عن الأغاني في المصادر الموسيقية الرسمية.",

  async execute({ args, message }) {
    const query = args.join(" ").trim();

    if (!query) {
      return message.reply(
        "🎵 طريقة الاستخدام:\n" +
        "/song اسم الأغنية\n\n" +
        "مثال:\n" +
        "/song Cheb Khaled Aicha"
      );
    }

    const encoded = encodeURIComponent(query);

    const links = [
      "Spotify: https://open.spotify.com/search/" + encoded,
      "YouTube Music: https://music.youtube.com/search?q=" + encoded,
      "Apple Music: https://music.apple.com/search?term=" + encoded
    ];

    return message.reply(
      "🎵 البحث عن الأغنية:\n" +
      query +
      "\n\n" +
      links.join("\n\n") +
      "\n\nالمصادر تفتح نتائج البحث الرسمية."
    );
  }
};
