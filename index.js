const { Telegraf, Markup } = require("telegraf");
const fs = require("fs");
const path = require("path");

// =====================
// HARD FAILS (VERY IMPORTANT FOR RAILWAY)
// =====================
if (!process.env.BOT_TOKEN) {
  throw new Error("BOT_TOKEN is missing. Set it in Railway → Variables.");
}

if (!process.env.SUBSCRIBERS_FILE) {
  throw new Error("SUBSCRIBERS_FILE is missing. Example: /data/subscribers.json");
}

// =====================
// CONFIG
// =====================
const ADMIN_IDS = [
  8415784049 // <-- HIER DEINE TELEGRAM USER ID
];

function isAdmin(ctx) {
  return ADMIN_IDS.includes(ctx.from.id);
}

// =====================
// BOT INIT
// =====================
const bot = new Telegraf(process.env.BOT_TOKEN);

// =====================
// PERSISTENT STORAGE (RAILWAY VOLUME)
// =====================
const DATA_FILE = process.env.SUBSCRIBERS_FILE;

function ensureFileExists() {
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, "[]");
  }
}

function loadSubscribers() {
  ensureFileExists();
  return new Set(JSON.parse(fs.readFileSync(DATA_FILE, "utf8")));
}

const subscribers = loadSubscribers();

function saveSubscribers() {
  fs.writeFileSync(DATA_FILE, JSON.stringify([...subscribers], null, 2));
}

function addSubscriber(ctx) {
  subscribers.add(ctx.from.id);
  saveSubscribers();
}

// =====================
// KEYBOARDS
// =====================
const DM_MAIN_KB = Markup.inlineKeyboard([
  [Markup.button.callback("VIP 💎", "VIP")],
  [Markup.button.callback("Menu 💫", "MENU")],
  [Markup.button.callback("Help 💬", "HELP")]
]);

const DM_MENU_KB = Markup.inlineKeyboard([
  [
    Markup.button.callback("VIP 💎", "VIP"),
    Markup.button.callback("Rules 🖤", "RULES")
  ],
  [Markup.button.callback("Back ⬅️", "BACK")]
]);

const BROADCAST_KB = Markup.inlineKeyboard([
  [Markup.button.callback("Open VIP 💎", "VIP")]
]);

// =====================
// TEXT BLOCKS
// =====================
const GROUP_NUDGE =
  `For privacy reasons 💌\n` +
  `Please DM me and type /start`;

const PIN_TEXT =
  `📌 Welcome to Kate’s VIP Lounge\n\n` +
  `Rules:\n` +
  `• Be respectful\n` +
  `• No spam / no leaks\n` +
  `• Follow admin instructions\n\n` +
  `💌 For private access & updates:\n` +
  `DM me and type /start`;

const MSG_WELCOME =
  `Hey 👋\n\n` +
  `Welcome to my private chat 💕\n\n` +
  `Tap VIP for exclusive updates or open the menu below.`;

const MSG_VIP =
  `🚧 VIP is launching soon.\n\n` +
  `I’ll notify you here as soon as it’s live.\n` +
  `Stay tuned 😘`;

const MSG_MENU =
  `Menu 💫\n\n` +
  `• VIP – launch updates\n` +
  `• Rules – group rules\n` +
  `• Help – support`;

const MSG_RULES =
  `Rules 🖤\n\n` +
  `• Be respectful\n` +
  `• No spam or leaks\n` +
  `• Follow pinned messages`;

const MSG_HELP =
  `Need help? 💬\n\n` +
  `If something doesn’t work, try /start again.\n` +
  `VIP updates will be sent automatically here.`;

// =====================
// /START
// =====================
bot.start(async (ctx) => {
  if (ctx.chat.type === "private") {
    addSubscriber(ctx);
    return ctx.reply(MSG_WELCOME, DM_MAIN_KB);
  }
  return ctx.reply(GROUP_NUDGE);
});

// =====================
// ADMIN: PIN
// =====================
bot.command("pin", async (ctx) => {
  if (!isAdmin(ctx)) return;
  if (!["group", "supergroup"].includes(ctx.chat.type)) return;

  const msg = await ctx.reply(PIN_TEXT);
  await ctx.telegram.pinChatMessage(ctx.chat.id, msg.message_id);
});

// =====================
// ADMIN: BROADCAST (PRIVATE CHAT ONLY)
// =====================
bot.command("broadcast", async (ctx) => {
  if (ctx.chat.type !== "private") return;

  if (!isAdmin(ctx)) {
    return ctx.reply("⛔ You are not authorized to use this command.");
  }

  const message = ctx.message.text.replace("/broadcast", "").trim();
  if (!message) {
    return ctx.reply("Usage:\n/broadcast Your message");
  }

  let sent = 0;

  for (const id of subscribers) {
    try {
      await ctx.telegram.sendMessage(id, message, BROADCAST_KB);
      sent++;
    } catch {}
  }

  return ctx.reply(`✅ Broadcast sent to ${sent} users.`);
});

// =====================
// GROUP: NEW MEMBERS
// =====================
bot.on("new_chat_members", async (ctx) => {
  await ctx.reply(
    `Welcome 👋\n\n` +
    `For private access & updates,\n` +
    `DM me and type /start 💌`
  );
});

// =====================
// BUTTON ACTIONS
// =====================
bot.action("VIP", async (ctx) => {
  await ctx.answerCbQuery();
  addSubscriber(ctx);
  return ctx.reply(MSG_VIP, DM_MENU_KB);
});

bot.action("MENU", async (ctx) => {
  await ctx.answerCbQuery();
  addSubscriber(ctx);
  return ctx.reply(MSG_MENU, DM_MENU_KB);
});

bot.action("RULES", async (ctx) => {
  await ctx.answerCbQuery();
  addSubscriber(ctx);
  return ctx.reply(MSG_RULES, DM_MENU_KB);
});

bot.action("HELP", async (ctx) => {
  await ctx.answerCbQuery();
  addSubscriber(ctx);
  return ctx.reply(MSG_HELP, DM_MENU_KB);
});

bot.action("BACK", async (ctx) => {
  await ctx.answerCbQuery();
  addSubscriber(ctx);
  return ctx.reply(MSG_WELCOME, DM_MAIN_KB);
});

// =====================
// TEXT HANDLER (NO COMMAND EATING)
// =====================
bot.on("text", async (ctx) => {
  const text = (ctx.message.text || "").toLowerCase();
  if (text.startsWith("/")) return;

  if (ctx.chat.type === "private") {
    addSubscriber(ctx);
    return ctx.reply("Tap a button below 👇", DM_MAIN_KB);
  }

  if (
    ["group", "supergroup"].includes(ctx.chat.type) &&
    (text.includes("vip") || text.includes("link") || text.includes("access"))
  ) {
    return ctx.reply(GROUP_NUDGE);
  }
});

// =====================
// LAUNCH
// =====================
bot.launch();
process.once("SIGINT", () => bot.stop("SIGINT"));
process.once("SIGTERM", () => bot.stop("SIGTERM"));
