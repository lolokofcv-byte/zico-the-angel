"use strict";

const fs = require("fs");
const path = require("path");

const FILE = path.join(__dirname, "../../data/games.json");

const GAME_NAMES = {
  "تفكيك": "تفكيك الكلمات",
  "تفكيك الكلمات": "تفكيك الكلمات",
  "تركيب": "تركيب الحروف",
  "تركيب الحروف": "تركيب الحروف",
  "خمن": "خمن الكلمة",
  "خمن الكلمة": "خمن الكلمة",
  "من انا": "من أنا؟",
  "من أنا": "من أنا؟",
  "صح وخطا": "صح أو خطأ",
  "صح او خطا": "صح أو خطأ",
  "صح أو خطأ": "صح أو خطأ",
  "اسرع اجابة": "أسرع إجابة",
  "أسرع إجابة": "أسرع إجابة",
  "اكمل المثل": "أكمل المثل",
  "أكمل المثل": "أكمل المثل",
  "عكس الكلمة": "عكس الكلمة",
  "مرادف": "مرادف",
  "سلسلة": "سلسلة الكلمات",
  "سلسلة الكلمات": "سلسلة الكلمات",
  "الذاكرة": "الذاكرة",
  "ترتيب الارقام": "ترتيب الأرقام",
  "ترتيب الأرقام": "ترتيب الأرقام",
  "الغاز": "الألغاز",
  "ألغاز": "الألغاز",
  "اسم حيوان": "اسم حيوان",
  "خمن الرقم": "خمن الرقم",
  "معلومات": "معلومات عامة",
  "معلومات عامة": "معلومات عامة",
  "ايموجي": "تحدي الإيموجي",
  "تحدي الإيموجي": "تحدي الإيموجي",
  "اكسو": "اكسو"
};

const QUESTIONS = {
  "خمن الكلمة": [
    ["شيء نستخدمه لمعرفة الوقت", "ساعة"],
    ["حيوان يلقب بملك الغابة", "أسد"],
    ["شيء نقرأ فيه الأخبار والقصص", "كتاب"],
    ["فاكهة صفراء يحبها القرد", "موز"],
    ["مكان نتعلم فيه", "مدرسة"]
  ],
  "من أنا؟": [
    ["أنا كوكب نعيش عليه", "الأرض"],
    ["أنا حيوان أعيش في الماء وأتنفس بالخياشيم", "سمكة"],
    ["أنا نجم يضيء النهار", "الشمس"],
    ["أنا فصل تتساقط فيه أوراق الأشجار", "الخريف"]
  ],
  "صح أو خطأ": [
    ["الشمس نجم.", "صح"],
    ["الأسبوع فيه عشرة أيام.", "خطأ"],
    ["الماء يتجمد عند البرودة الشديدة.", "صح"],
    ["القمر يصدر ضوءه بنفسه.", "خطأ"]
  ],
  "أسرع إجابة": [
    ["كم عدد أيام الأسبوع؟", "7"],
    ["ما عاصمة ليبيا؟", "طرابلس"],
    ["كم ضلعًا للمثلث؟", "3"],
    ["ما لون الموز الناضج غالبًا؟", "أصفر"]
  ],
  "أكمل المثل": [
    ["الصديق وقت ...", "الضيق"],
    ["من جد وجد ومن زرع ...", "حصد"],
    ["الوقت كالسيف إن لم تقطعه ...", "قطعك"]
  ],
  "مرادف": [
    ["ما مرادف كلمة سعيد؟", "فرحان"],
    ["ما مرادف كلمة سريع؟", "عاجل"],
    ["ما مرادف كلمة جميل؟", "حسن"]
  ],
  "الألغاز": [
    ["له أسنان ولا يعض، ما هو؟", "المشط"],
    ["كلما أخذت منه كبر، ما هو؟", "الحفرة"],
    ["يكتب ولا يقرأ، ما هو؟", "القلم"]
  ],
  "معلومات عامة": [
    ["ما أكبر كوكب في المجموعة الشمسية؟", "المشتري"],
    ["ما عاصمة اليابان؟", "طوكيو"],
    ["كم عدد قارات العالم؟", "7"],
    ["ما الغاز الذي يحتاجه الإنسان للتنفس؟", "الأكسجين"]
  ],
  "اسم حيوان": [
    ["اذكر حيوانًا يبدأ بحرف (ف)", "فيل"],
    ["اذكر حيوانًا يبدأ بحرف (ق)", "قطة"],
    ["اذكر حيوانًا يبدأ بحرف (أ)", "أسد"]
  ],
  "تحدي الإيموجي": [
    ["🐟", "سمكة"],
    ["🌞", "شمس"],
    ["🍎", "تفاحة"],
    ["🚗", "سيارة"],
    ["🐘", "فيل"]
  ]
};

const OPPOSITES = [
  ["ليل", "نهار"], ["كبير", "صغير"], ["طويل", "قصير"],
  ["سريع", "بطيء"], ["قوي", "ضعيف"], ["قريب", "بعيد"]
];

const WORDS = [
  ["مدرسة", "م د ر س ة"], ["سيارة", "س ي ا ر ة"],
  ["تفاحة", "ت ف ا ح ة"], ["حاسوب", "ح ا س و ب"]
];

const MEMORY = ["قمر", "كتاب", "بحر", "شجرة", "باب"];

function load() {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  if (!fs.existsSync(FILE)) save({ sessions: {} });

  try {
    const data = JSON.parse(fs.readFileSync(FILE, "utf8"));
    if (!data.sessions || typeof data.sessions !== "object") data.sessions = {};
    return data;
  } catch (_) {
    return { sessions: {} };
  }
}

function save(data) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  const temp = FILE + ".tmp";
  fs.writeFileSync(temp, JSON.stringify(data, null, 2));
  fs.renameSync(temp, FILE);
}

function normalize(value) {
  return String(value || "").trim().toLowerCase()
    .replace(/[ًٌٍَُِّْـ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/[؟?]/g, "");
}

function random(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function menu() {
  return [
    "╭━━━━━━━━━━━━━━━━━━╮",
    "🪽 『 ANGELA GAME CENTER 』",
    "",
    "اكتب اسم اللعبة لفتح التسجيل:",
    "",
    "¶ لعبة تفكيك — تفكيك الكلمات",
    "¶ لعبة تركيب — تركيب الحروف",
    "¶ لعبة خمن الكلمة",
    "¶ لعبة من انا",
    "¶ لعبة صح وخطا",
    "¶ لعبة اسرع اجابة",
    "¶ لعبة اكمل المثل",
    "¶ لعبة عكس الكلمة",
    "¶ لعبة مرادف",
    "¶ لعبة سلسلة",
    "¶ لعبة الذاكرة",
    "¶ لعبة ترتيب الارقام",
    "¶ لعبة الغاز",
    "¶ لعبة اسم حيوان",
    "¶ لعبة خمن الرقم",
    "¶ لعبة معلومات",
    "¶ لعبة ايموجي",
    "¶ اكسو",
    "",
    "━━━━━━━━━━━━━━━━━━",
    "¶ بعد فتح اللعبة: مشاركة",
    "¶ لبدء اللعب: ابدأ",
    "¶ للإيقاف: إيقاف اللعبة",
    "╰━━━━━━━━━━━━━━━━━━"
  ].join("\n");
}

function startQuestion(session) {
  const name = session.name;
  let question;
  let answer;

  if (QUESTIONS[name]) {
    [question, answer] = random(QUESTIONS[name]);
  } else if (name === "تفكيك الكلمات") {
    [answer] = random(WORDS);
    question = "فكك الكلمة إلى حروف منفصلة:\n" + answer.split("").join(" - ");
  } else if (name === "تركيب الحروف") {
    [answer] = random(WORDS);
    question = "ركّب الحروف لتكوين كلمة:\n" +
      answer.split("").sort(() => Math.random() - 0.5).join(" - ");
  } else if (name === "عكس الكلمة") {
    [question, answer] = random(OPPOSITES);
    question = "ما عكس كلمة: " + question + "؟";
  } else if (name === "سلسلة الكلمات") {
    question = "اكتب كلمة تبدأ بآخر حرف من كلمة (كتاب).";
    answer = "ب";
    session.special = "last-letter";
  } else if (name === "الذاكرة") {
    const word = random(MEMORY);
    session.memoryAnswer = word;
    question = "احفظ هذه الكلمة، ستختفي في السؤال التالي:\n" + word;
    answer = word;
  } else if (name === "ترتيب الأرقام") {
    const nums = Array.from({ length: 5 }, () => Math.floor(Math.random() * 90) + 10);
    session.numberAnswer = [...nums].sort((a, b) => a - b).join(" ");
    question = "رتب الأرقام من الأصغر إلى الأكبر:\n" + nums.join(" - ");
    answer = session.numberAnswer;
  } else if (name === "خمن الرقم") {
    answer = String(Math.floor(Math.random() * 10) + 1);
    question = "خمن رقمًا من 1 إلى 10.";
  } else {
    question = "اكتب أي إجابة مناسبة لبدء التحدي.";
    answer = "";
  }

  session.answer = answer;
  session.question = question;
  session.special = session.special || "";
  session.round = (session.round || 0) + 1;
}

function begin(session) {
  session.status = "playing";
  session.round = 0;
  session.scores = {};
  startQuestion(session);
}

function processAnswer(session, sender, body) {
  if (!session.players.includes(sender)) return null;

  const answer = normalize(body);
  const expected = normalize(session.answer);

  if (session.name === "خمن الرقم" && answer !== expected) {
    return "❌ حاول مرة أخرى.";
  }

  if (session.name === "سلسلة الكلمات") {
    if (answer && answer.startsWith("ب")) {
      session.scores[sender] = (session.scores[sender] || 0) + 1;
      startQuestion(session);
      return "✅ إجابة مقبولة!\n" + session.question;
    }
    return "ابدأ كلمتك بحرف الباء.";
  }

  if (expected && answer !== expected) {
    return "❌ إجابة غير صحيحة، حاول مرة أخرى.";
  }

  session.scores[sender] = (session.scores[sender] || 0) + 1;

  const score = session.scores[sender];
  startQuestion(session);

  return "✅ إجابة صحيحة!\n⭐ نقاطك: " + score +
    "\n\n" + session.question;
}


const XO_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6]
];

function xoBoard(session) {
  const b = session.xoBoard;
  return [
    "╭───┬───┬───╮",
    "│ " + (b[0] || "1") + " │ " + (b[1] || "2") + " │ " + (b[2] || "3") + " │",
    "├───┼───┼───┤",
    "│ " + (b[3] || "4") + " │ " + (b[4] || "5") + " │ " + (b[5] || "6") + " │",
    "├───┼───┼───┤",
    "│ " + (b[6] || "7") + " │ " + (b[7] || "8") + " │ " + (b[8] || "9") + " │",
    "╰───┴───┴───╯"
  ].join("\n");
}

function xoWinner(board, symbol) {
  return XO_LINES.some(line => line.every(i => board[i] === symbol));
}

function xoBotChoice(board) {
  function findMove(symbol) {
    for (let i = 0; i < 9; i++) {
      if (board[i]) continue;
      const copy = board.slice();
      copy[i] = symbol;
      if (xoWinner(copy, symbol)) return i;
    }
    return -1;
  }

  let move = findMove("O");
  if (move < 0) move = findMove("X");
  if (move < 0 && !board[4]) move = 4;

  if (move < 0) {
    const choices = [0, 2, 6, 8].filter(i => !board[i]);
    if (choices.length) move = choices[Math.floor(Math.random() * choices.length)];
  }

  if (move < 0) {
    const choices = [1, 3, 5, 7].filter(i => !board[i]);
    if (choices.length) move = choices[Math.floor(Math.random() * choices.length)];
  }

  return move;
}

function xoEnd(session, symbol) {
  session.status = "ended";
  if (symbol === "X") return "🏆 فاز اللاعب الأول (X)!";
  if (symbol === "O" && session.xoMode === "bot") return "🤖 فاز البوت (O)!";
  return "🏆 فاز اللاعب الثاني (O)!";
}

function handleXO(session, sender, body) {
  if (!session.players.includes(sender)) return "أنت لست مشاركًا في هذه المباراة.";
  if (sender !== session.xoTurn) return "⏳ ليس دورك الآن.";

  const value = normalize(body);
  if (!/^[1-9]$/.test(value)) {
    return "اختر رقم خانة من 1 إلى 9.\n\n" + xoBoard(session);
  }

  const index = Number(value) - 1;
  if (session.xoBoard[index]) return "❌ هذه الخانة محجوزة، اختر خانة أخرى.";

  const symbol = sender === session.xoXPlayer ? "X" : "O";
  session.xoBoard[index] = symbol;

  if (xoWinner(session.xoBoard, symbol)) {
    return "🎮 انتهت المباراة!\n" + xoBoard(session) + "\n\n" + xoEnd(session, symbol);
  }

  if (session.xoBoard.every(Boolean)) {
    session.status = "ended";
    return "🤝 تعادل!\n" + xoBoard(session);
  }

  if (session.xoMode === "bot") {
    const botMove = xoBotChoice(session.xoBoard);
    if (botMove >= 0) session.xoBoard[botMove] = "O";

    if (xoWinner(session.xoBoard, "O")) {
      return "🤖 لعب البوت في الخانة " + (botMove + 1) +
        "\n" + xoBoard(session) + "\n\n" + xoEnd(session, "O");
    }

    if (session.xoBoard.every(Boolean)) {
      session.status = "ended";
      return "🤝 تعادل!\n" + xoBoard(session);
    }

    return "🤖 لعب البوت في الخانة " + (botMove + 1) +
      "\n" + xoBoard(session) + "\n\nدورك الآن (X)، اختر رقمًا من 1 إلى 9.";
  }

  session.xoTurn = session.players.find(id => id !== sender);
  return "✅ تم تسجيل حركتك (" + symbol + ").\n" +
    xoBoard(session) + "\n\nدور اللاعب " +
    (session.xoTurn === session.xoXPlayer ? "الأول (X)" : "الثاني (O)") + ".";
}

function openGame(thread, name, sender) {
  const data = load();
  if (data.sessions[thread] && data.sessions[thread].status !== "ended") {
    return "هناك لعبة مفتوحة بالفعل في هذه المجموعة. أوقفها أولًا.";
  }

  data.sessions[thread] = {
    name,
    owner: sender,
    status: "registration",
    players: [sender],
    scores: {},
    round: 0,
    createdAt: Date.now()
  };
  save(data);

  return "🎮 تم فتح التسجيل في لعبة: " + name +
    "\n\nاكتب (مشاركة) للانضمام.\nوعندما تجهزون اكتب (ابدأ).";
}

function handleMessage({ event, api, senderId }) {
  const body = String(event.body || "").trim();
  const thread = String(event.threadID);
  const key = normalize(body);
  const data = load();
  const session = data.sessions[thread];

  if (["العاب", "ألعاب", "مركز الألعاب", "game center"].includes(key)) {
    api.sendMessage(menu(), thread);
    return true;
  }

  const selected = GAME_NAMES[key.replace(/^لعبة\s*/, "")];
  if (selected) {
    api.sendMessage(openGame(thread, selected, senderId), thread);
    return true;
  }

  if (!session || session.status === "ended") return false;

  if (session.name === "اكسو" && session.status === "registration" &&
      (key === "اكسو بوت" || key === "اكسو لاعب")) {
    session.xoMode = key === "اكسو بوت" ? "bot" : "player";
    save(data);
    api.sendMessage(
      session.xoMode === "bot"
        ? "🤖 تم اختيار اللعب ضد البوت.\nاكتب (ابدأ) لبدء المباراة."
        : "👥 تم اختيار اللعب ضد لاعب.\nاطلب من اللاعب الثاني كتابة (مشاركة)، ثم اكتب (ابدأ).",
      thread
    );
    return true;
  }

  if (key === "مشاركة") {
    if (session.status !== "registration") {
      api.sendMessage("التسجيل مغلق، اللعبة بدأت بالفعل.", thread);
      return true;
    }
    if (session.name === "اكسو") {
      if (session.xoMode !== "player") {
        api.sendMessage("اختر أولًا وضع اللعب بكتابة: اكسو لاعب أو اكسو بوت.", thread);
        return true;
      }
      if (session.players.length >= 2 && !session.players.includes(senderId)) {
        api.sendMessage("❌ اكتمل عدد لاعبي اكسو.", thread);
        return true;
      }
    }
    if (!session.players.includes(senderId)) session.players.push(senderId);
    save(data);
    api.sendMessage("✅ تم تسجيلك. عدد المشاركين: " + session.players.length, thread);
    return true;
  }

  if (key === "ابدا") {
    if (senderId !== session.owner) {
      api.sendMessage("بدء اللعبة متاح لمن فتح التسجيل فقط.", thread);
      return true;
    }
    if (session.players.length < 1) {
      api.sendMessage("لا يوجد مشاركون.", thread);
      return true;
    }
    if (session.name === "اكسو") {
      if (!session.xoMode) {
        api.sendMessage("اختر وضع اللعب أولًا: اكسو بوت أو اكسو لاعب.", thread);
        return true;
      }
      if (session.xoMode === "player" && session.players.length !== 2) {
        api.sendMessage("نحتاج لاعبين اثنين. اكتب اللاعب الثاني (مشاركة).", thread);
        return true;
      }

      session.status = "playing";
      session.xoBoard = Array(9).fill("");
      session.xoXPlayer = session.owner;
      session.xoTurn = session.owner;
      save(data);

      api.sendMessage(
        "🎮 بدأت مباراة اكسو!\n" +
        (session.xoMode === "bot"
          ? "أنت (X) والبوت (O)."
          : "اللاعب الأول (X) والثاني (O).") +
        "\n\n" + xoBoard(session) +
        "\n\nدور اللاعب الأول (X). اختر رقمًا من 1 إلى 9.",
        thread
      );
      return true;
    }

    begin(session);
    save(data);
    api.sendMessage("🎮 بدأت لعبة " + session.name +
      "\nالجولة: " + session.round + "\n\n" + session.question, thread);
    return true;
  }

  if (key === "إيقاف اللعبة" || key === "ايقاف اللعبة") {
    if (senderId !== session.owner) {
      api.sendMessage("إيقاف اللعبة متاح لمن فتحها فقط.", thread);
      return true;
    }
    session.status = "ended";
    save(data);
    api.sendMessage("🛑 تم إيقاف اللعبة: " + session.name, thread);
    return true;
  }

  if (key === "اكسو" && session.status === "registration") {
    api.sendMessage("اختر وضع اكسو بكتابة: اكسو بوت", thread);
    return true;
  }

  if (session.status === "playing" && session.name === "اكسو") {
    const result = handleXO(session, senderId, body);
    if (result) {
      save(data);
      api.sendMessage(result, thread);
      return true;
    }
  }

  if (session.status === "playing") {
    const result = processAnswer(session, senderId, body);
    if (result) {
      save(data);
      api.sendMessage(result, thread);
      return true;
    }
  }

  return false;
}

module.exports = { handleMessage, menu };
