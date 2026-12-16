"use strict";

function extractReplyMessageId(event) {
  if (!event || typeof event !== "object") return null;

  const candidates = [
    event.messageReply && event.messageReply.messageID,
    event.messageReply && event.messageReply.messageId,
    event.messageReply && event.messageReply.id,
    event.replyTo && event.replyTo.messageID,
    event.replyToMessage && event.replyToMessage.messageID
  ];

  for (const val of candidates) {
    if (typeof val === "string" && val.trim()) return val.trim();
    if (typeof val === "number" && Number.isFinite(val)) return String(val);
  }

  return null;
}

module.exports = {
  name: "حذف",
  aliases: ["حدف", "unsend", "del", "delete"],
  description: "حذف رسالة البوت عند الرد عليها بصمت",

  async execute({ api, event }) {
    const targetMsgId = extractReplyMessageId(event);
    if (!targetMsgId || !api || typeof api.unsendMessage !== "function") return;

    try {
      await api.unsendMessage(String(targetMsgId));
    } catch (_) {
      // حذف صامت بدون إرسال أي رسالة تأكيد أو خطأ في المحادثة
    }
  }
};
