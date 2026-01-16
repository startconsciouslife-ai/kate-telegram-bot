const { Telegraf, Markup } = require("telegraf");
const fs = require("fs");
const path = require("path");

// =====================
// CONFIG
// =====================

// 🔒 SET YOUR ADMIN ID HERE
const ADMIN_IDS = [
  8415784049 // <-- replace with your Telegram user id
];

function isAdmin(ctx) {
  return ADMIN_IDS.includes(ctx.from.id);
}

// =====================
// BOT INIT
// =====================
const bot = new Telegraf(process.env.BOT_TOKEN);

// =====================
// PERSISTENT STORAGE
// =====================
// IMPORTANT: point this to a persistent volume path in deployment.
// Example on Railway volume mount: /data/subscribers.json
const DATA_FILE =
  process.env.SUBSCRIBERS_FILE ||
  path.join(__dirname, "subscribers.json");

function ensureFileExists() {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      fs.writeFileSync(DATA_FILE, "[]");
    }
  } catch (e) {
    console.error("Failed to ensure subscribers file:", e);
  }
}

function loadSubscribers() {
  try {
    ensureFileExists();
    return new Set(JSON.parse(fs.readFileSync(DATA_FILE, "utf8")));
  } catch {
    return new Set();
  }
}

const subscribers = loadSubscribers();

function saveSubscribers() {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify([...subscribers], null, 2));
  } catch (e) {
    console.error("Failed to save subscribers:", e);
  }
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
  [Markup.button.callback("VIP 💎", "VIP"), Markup.button.callback("Rules 🖤", "RULES")],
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
// ADMIN: PIN MESSAGE
// =====================
bot.command("pin", async (ctx) => {
  if (!isAdmin(ctx)) return;
  if (ctx.chat.type !== "group" && ctx.chat.type !== "supergroup") return;

  const msg = await ctx.reply(PIN_TEXT);
  await ctx.telegram.pinChatMessage(ctx.chat.id, msg.message_id);
});

// =====================
// ADMIN: BROADCAST WITH BUTTON (PROTECTED)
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
// GROUP: NEW MEMBER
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
  const raw = ctx.message.text || "";
  if (raw.startsWith("/")) return;

  const chatType = ctx.chat.type;
  const text = raw.toLowerCase();

  if (chatType === "private") {
    addSubscriber(ctx);
    return ctx.reply("Tap a button below 👇", DM_MAIN_KB);
  }

  if (
    (chatType === "group" || chatType === "supergroup") &&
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
