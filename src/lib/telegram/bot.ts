import "server-only";

import { prisma } from "@/lib/prisma";
import { registerOrUpdatePlayer } from "@/lib/player/register-player";


const TELEGRAM_API = "https://api.telegram.org/bot";

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;

const TELEGRAM_MINI_APP_URL =
  process.env.TELEGRAM_MINI_APP_URL ?? "https://semebingo4.vercel.app";

const TELEGRAM_WEBHOOK_SECRET = process.env.TELEGRAM_WEBHOOK_SECRET;

const TELEGRAM_BOT_USERNAME =
  process.env.TELEGRAM_BOT_USERNAME ?? "tenkir_bingo_bot";

if (!BOT_TOKEN) {
  throw new Error("TELEGRAM_BOT_TOKEN is not configured");
}

/* =========================================================
   TYPES
========================================================= */

type Language = "en" | "am";

type TelegramUser = {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
};

type TelegramChat = {
  id: number;
  type?: string;
};

type TelegramContact = {
  phone_number: string;
  user_id?: number;
  first_name?: string;
  last_name?: string;
};

type TelegramMessage = {
  message_id: number;
  chat: TelegramChat;
  from?: TelegramUser;
  text?: string;
  contact?: TelegramContact;
};

type TelegramCallbackQuery = {
  id: string;
  from: TelegramUser;
  message?: TelegramMessage;
  data?: string;
};

export type TelegramUpdate = {
  update_id: number;
  message?: TelegramMessage;
  callback_query?: TelegramCallbackQuery;
};

type ReplyKeyboardMarkup = {
  keyboard: Array<Array<{ text: string; request_contact?: boolean }>>;
  resize_keyboard?: boolean;
  one_time_keyboard?: boolean;
  input_field_placeholder?: string;
};

type InlineKeyboardMarkup = {
  inline_keyboard: Array<
    Array<{
      text: string;
      callback_data?: string;
      web_app?: {
        url: string;
      };
    }>
  >;
};

/* =========================================================
   TELEGRAM API
========================================================= */

async function telegramRequest<T>(
  method: string,
  body: Record<string, unknown>,
): Promise<T> {
  const response = await fetch(
    `${TELEGRAM_API}${BOT_TOKEN}/${method}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      cache: "no-store",
    },
  );

  const data = (await response.json()) as {
    ok: boolean;
    result?: T;
    description?: string;
  };

  if (!data.ok) {
    throw new Error(
      `Telegram API error: ${data.description ?? "Unknown error"}`,
    );
  }

  return data.result as T;
}

/* =========================================================
   HELPERS
========================================================= */

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function normalizeLanguage(language?: string | null): Language {
  return language === "am" ? "am" : "en";
}

function getChatId(message?: TelegramMessage): number | null {
  return message?.chat?.id ?? null;
}

function getTelegramUserId(message?: TelegramMessage): string | null {
  return message?.from?.id ? String(message.from.id) : null;
}

/* =========================================================
   KEYBOARDS
========================================================= */

function mainMenu(language: Language = "en"): ReplyKeyboardMarkup {
  if (language === "am") {
    return {
      keyboard: [
        [{ text: "🎰 ቢንጎ ተጫወት" }],
        [{ text: "👤 መገለጫ" }, { text: "💰 ቀሪ ሂሳብ" }],
        [{ text: "📥 ገንዘብ አስገባ" }, { text: "📤 ገንዘብ አውጣ" }],
        [{ text: "🔗 ጋብዝ እና ያግኙ" }, { text: "📣 አስተዋውቅ" }],
        [{ text: "🎟 ፕሮሞ ኮድ" }, { text: "🌐 ቋንቋ" }],
        [
          { text: "📖 መመሪያ" },
          { text: "🆘 እርዳታ" },
          { text: "📜 ህጎች" },
        ],
      ],
      resize_keyboard: true,
      one_time_keyboard: false,
      input_field_placeholder: "አማራጭ ይምረጡ...",
    };
  }

  return {
    keyboard: [
      [{ text: "🎰 PLAY BINGO" }],
      [{ text: "👤 Profile" }, { text: "💰 Balance" }],
      [{ text: "📥 Deposit" }, { text: "📤 Withdraw" }],
      [{ text: "🔗 Invite & Earn" }, { text: "📣 Promote" }],
      [{ text: "🎟 Promo Code" }, { text: "🌐 Language" }],
      [
        { text: "📖 Guide" },
        { text: "🆘 Help" },
        { text: "📜 Rules" },
      ],
    ],
    resize_keyboard: true,
    one_time_keyboard: false,
    input_field_placeholder: "Choose an option...",
  };
}

function phoneRegistrationMenu(
  language: Language = "en",
): ReplyKeyboardMarkup {
  return {
    keyboard: [
      [
        {
          text:
            language === "am"
              ? "📱 ስልክ ቁጥር ያጋሩ"
              : "📱 Share Phone Number",
          request_contact: true,
        },
      ],
    ],
    resize_keyboard: true,
    one_time_keyboard: true,
    input_field_placeholder:
      language === "am"
        ? "ስልክ ቁጥርዎን ያጋሩ..."
        : "Share your phone number...",
  };
}

function removeKeyboard() {
  return {
    remove_keyboard: true,
  };
}

/* =========================================================
   SEND MESSAGE
========================================================= */

async function sendTelegramMessage(
  chatId: number,
  text: string,
  options?: {
    parseMode?: "HTML" | "Markdown" | "MarkdownV2";
    replyMarkup?: ReplyKeyboardMarkup | InlineKeyboardMarkup | ReturnType<
      typeof removeKeyboard
    >;
  },
) {
  return telegramRequest("sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: options?.parseMode,
    reply_markup: options?.replyMarkup,
    disable_web_page_preview: true,
  });
}

/* =========================================================
   CALLBACK ANSWER
========================================================= */

async function answerCallbackQuery(
  callbackQueryId: string,
  text?: string,
) {
  return telegramRequest("answerCallbackQuery", {
    callback_query_id: callbackQueryId,
    text,
  });
}

/* =========================================================
   DATABASE
========================================================= */

async function getPlayerLanguage(
  telegramUserId: string,
): Promise<Language> {
  const user = await prisma.user.findUnique({
    where: {
      telegramUserId,
    },
    select: {
      preferredLanguage: true,
    },
  });

  return normalizeLanguage(user?.preferredLanguage);
}

async function getPlayerByTelegramId(telegramUserId: string) {
  return prisma.user.findUnique({
    where: {
      telegramUserId,
    },
  });
}

async function hasPhoneNumber(
  telegramUserId: string,
): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: {
      telegramUserId,
    },
    select: {
      phoneNumber: true,
    },
  });

  return Boolean(user?.phoneNumber);
}

async function requirePhone(
  chatId: number,
  telegramUserId: string,
  language: Language,
): Promise<boolean> {
  const verified = await hasPhoneNumber(telegramUserId);

  if (verified) {
    return true;
  }

  await sendTelegramMessage(
    chatId,
    language === "am"
      ? `📱 <b>ስልክ ቁጥርዎን ያረጋግጡ</b>

በመጀመሪያ ምዝገባዎን ለመጨረስ የራስዎን ስልክ ቁጥር ያጋሩ።`
      : `📱 <b>VERIFY YOUR PHONE NUMBER</b>

Please share your own phone number to complete registration before using the bot.`,
    {
      parseMode: "HTML",
      replyMarkup: phoneRegistrationMenu(language),
    },
  );

  return false;
}

/* =========================================================
   REGISTER / UPDATE PLAYER
========================================================= */

async function ensurePlayer(
  telegramUser: TelegramUser,
): Promise<Language> {
  const telegramUserId = String(telegramUser.id);

  const existingUser = await getPlayerByTelegramId(telegramUserId);

  if (!existingUser) {
    await registerOrUpdatePlayer({
      telegramUserId,
      firstName: telegramUser.first_name,
      lastName: telegramUser.last_name ?? null,
      username: telegramUser.username ?? null,
      language: normalizeLanguage(telegramUser.language_code),
    });
  } else {
    await registerOrUpdatePlayer({
      telegramUserId,
      firstName: telegramUser.first_name,
      lastName: telegramUser.last_name ?? null,
      username: telegramUser.username ?? null,
      language: existingUser.preferredLanguage,
    });
  }

  return getPlayerLanguage(telegramUserId);
}

/* =========================================================
   CONTACT / PHONE
========================================================= */

async function handleContact(
  message: TelegramMessage,
) {
  const telegramUser = message.from;
  const contact = message.contact;
  const chatId = getChatId(message);

  if (!telegramUser || !contact || !chatId) {
    return;
  }

  if (
    contact.user_id !== undefined &&
    contact.user_id !== telegramUser.id
  ) {
    await sendTelegramMessage(
      chatId,
      "❌ Please share your own phone number using the button.",
      {
        replyMarkup: phoneRegistrationMenu(
          normalizeLanguage(telegramUser.language_code),
        ),
      },
    );

    return;
  }

  const telegramUserId = String(telegramUser.id);

  const language = await ensurePlayer(telegramUser);

  await prisma.user.update({
    where: {
      telegramUserId,
    },
    data: {
      phoneNumber: contact.phone_number,
    },
  });

  await sendTelegramMessage(
    chatId,
    language === "am"
      ? "✅ ስልክ ቁጥርዎ ተመዝግቧል።"
      : "✅ Your phone number has been saved successfully.",
    {
      replyMarkup: mainMenu(language),
    },
  );
}

/* =========================================================
   START
========================================================= */

async function handleStart(
  message: TelegramMessage,
) {
  const chatId = getChatId(message);
  const telegramUser = message.from;

  if (!chatId || !telegramUser) {
    return;
  }

  const language = await ensurePlayer(telegramUser);
  const telegramUserId = String(telegramUser.id);
  const user = await getPlayerByTelegramId(telegramUserId);

  if (!user?.phoneNumber) {
    const text =
      language === "am"
        ? `🎰 <b>እንኳን ወደ TANKIR BINGO በደህና መጡ!</b>

ምዝገባዎን ለመጨረስ እባክዎ የራስዎን ስልክ ቁጥር ያጋሩ።

ከዚያ በኋላ የTANKIR BINGO ምናሌውን ያገኛሉ።`
        : `🎰 <b>WELCOME TO TANKIR BINGO!</b>

To complete your registration, please share your own phone number.

After that, you will get the full TANKIR BINGO menu.`;

    await sendTelegramMessage(chatId, text, {
      parseMode: "HTML",
      replyMarkup: phoneRegistrationMenu(language),
    });

    return;
  }

  const text =
    language === "am"
      ? `🎰 <b>እንደገና እንኳን ደህና መጡ!</b>

TANKIR BINGO ላይ መጫወት፣ ካርድ መግዛት እና ሽልማት ማግኘት ይችላሉ።

ከታች ካሉት አማራጮች ይምረጡ።`
      : `🎰 <b>WELCOME BACK!</b>

You can now play TANKIR BINGO, buy cards and win prizes.

Choose an option below.`;

  await sendTelegramMessage(chatId, text, {
    parseMode: "HTML",
    replyMarkup: mainMenu(language),
  });
}

/* =========================================================
   PLAY
========================================================= */

async function handlePlay(
  chatId: number,
  language: Language,
) {
  const text =
    language === "am"
      ? `🎰 <b>ቢንጎ ለመጫወት ዝግጁ ነዎት?</b>

የቢንጎ ጨዋታውን ለመክፈት ከታች ያለውን ቁልፍ ይጫኑ።`
      : `🎰 <b>READY TO PLAY BINGO?</b>

Open the Bingo game using the button below.`;

  await sendTelegramMessage(chatId, text, {
    parseMode: "HTML",
    replyMarkup: {
      inline_keyboard: [
        [
          {
            text:
              language === "am"
                ? "🎰 ቢንጎን ክፈት"
                : "🎰 OPEN BINGO GAME",
            web_app: {
              url: TELEGRAM_MINI_APP_URL,
            },
          },
        ],
      ],
    },
  });
}

/* =========================================================
   PROFILE
========================================================= */

async function handleProfile(
  chatId: number,
  telegramUserId: string,
  language: Language,
) {
  const user = await getPlayerByTelegramId(telegramUserId);

  if (!user) {
    await sendTelegramMessage(
      chatId,
      "❌ Account not found. Please use /start first.",
      {
        replyMarkup: mainMenu(language),
      },
    );

    return;
  }

  const fullName = [user.firstName, user.lastName]
    .filter(Boolean)
    .join(" ");

const username = user.telegramUsername
  ? `@${user.telegramUsername}`
  : "Not set";

  const phone = user.phoneNumber ?? "Not set";

  const text =
    language === "am"
      ? `👤 <b>መገለጫ</b>

<b>ስም:</b> ${escapeHtml(fullName)}
<b>Username:</b> ${escapeHtml(username)}
<b>ስልክ:</b> ${escapeHtml(phone)}`
      : `👤 <b>PROFILE</b>

<b>Name:</b> ${escapeHtml(fullName)}
<b>Username:</b> ${escapeHtml(username)}
<b>Phone:</b> ${escapeHtml(phone)}`;

  await sendTelegramMessage(chatId, text, {
    parseMode: "HTML",
    replyMarkup: mainMenu(language),
  });
}

/* =========================================================
   BALANCE
========================================================= */

async function handleBalance(
  chatId: number,
  telegramUserId: string,
  language: Language,
) {
  const user = await getPlayerByTelegramId(telegramUserId);

  if (!user) {
    await sendTelegramMessage(
      chatId,
      "❌ Account not found. Please use /start first.",
      {
        replyMarkup: mainMenu(language),
      },
    );

    return;
  }

  const wallets = await prisma.wallet.findMany({
    where: {
      userId: user.id,
      type: {
        in: ["MAIN", "PLAY"],
      },
    },
    select: {
      type: true,
      balance: true,
    },
  });

  const mainWallet = wallets.find(
    (wallet) => wallet.type === "MAIN",
  );

  const playWallet = wallets.find(
    (wallet) => wallet.type === "PLAY",
  );

  const mainBalance =
    mainWallet?.balance?.toString() ?? "0.00";

  const playBalance =
    playWallet?.balance?.toString() ?? "0.00";

  const text =
    language === "am"
      ? `💰 <b>ቀሪ ሂሳብ</b>

<b>ዋና ሂሳብ:</b> ${escapeHtml(mainBalance)} ETB
<b>የጨዋታ ሂሳብ:</b> ${escapeHtml(playBalance)} ETB`
      : `💰 <b>BALANCE</b>

<b>Main Balance:</b> ${escapeHtml(mainBalance)} ETB
<b>Game Balance:</b> ${escapeHtml(playBalance)} ETB`;

  await sendTelegramMessage(chatId, text, {
    parseMode: "HTML",
    replyMarkup: mainMenu(language),
  });
}

/* =========================================================
   DEPOSIT PAYMENT ACCOUNTS
========================================================= */

async function getDepositPaymentAccounts() {
  return prisma.paymentAccountConfig.findMany({
    where: {
      isEnabled: true,
    },
    orderBy: {
      method: "asc",
    },
  });
}

async function getDepositPaymentAccount(
  method: "TELEBIRR" | "CBE",
) {
  return prisma.paymentAccountConfig.findUnique({
    where: {
      method,
    },
  });
}

/* =========================================================
   DEPOSIT
========================================================= */

async function handleDeposit(
  chatId: number,
  language: Language,
) {
  const accounts = await getDepositPaymentAccounts();

  if (accounts.length === 0) {
    await sendTelegramMessage(
      chatId,
      language === "am"
        ? "❌ በአሁኑ ጊዜ የክፍያ መንገድ የለም። እባክዎ ቆይተው ይሞክሩ።"
        : "❌ No deposit payment methods are currently available. Please try again later.",
      {
        replyMarkup: mainMenu(language),
      },
    );

    return;
  }

  const buttons = accounts.map((account) => [
    {
      text:
        account.method === "TELEBIRR"
          ? "📱 Telebirr"
          : "🏦 CBE",
      callback_data: `deposit:${account.method}`,
    },
  ]);

  await sendTelegramMessage(
    chatId,
    language === "am"
      ? "🏦 <b>የገንዘብ ማስገቢያ መንገድ ይምረጡ</b>"
      : "🏦 <b>Choose a Deposit Payment Method</b>",
    {
      parseMode: "HTML",
      replyMarkup: {
        inline_keyboard: buttons,
      },
    },
  );
}

/* =========================================================
   DEPOSIT PAYMENT DETAILS
========================================================= */

async function handleDepositMethod(
  callbackQuery: TelegramCallbackQuery,
  method: string,
) {
  const chatId = getChatId(callbackQuery.message);

  if (!chatId) {
    return;
  }

  if (method !== "TELEBIRR" && method !== "CBE") {
    await answerCallbackQuery(
      callbackQuery.id,
      "Invalid payment method.",
    );

    return;
  }

  const account = await getDepositPaymentAccount(method);

  if (!account || !account.isEnabled) {
    await answerCallbackQuery(
      callbackQuery.id,
      "Payment method is unavailable.",
    );

    return;
  }

  const language = await getPlayerLanguage(
    String(callbackQuery.from.id),
  );

  const paymentName =
    account.method === "TELEBIRR"
      ? "Telebirr"
      : "CBE";

  const instructions = account.instructions
    ? `\n\n<b>Instructions:</b>\n${escapeHtml(account.instructions)}`
    : "";

  const text =
    language === "am"
      ? `🏦 <b>${paymentName} ገንዘብ ማስገቢያ</b>

<b>የሂሳብ ስም:</b>
${escapeHtml(account.accountName)}

<b>የሂሳብ ቁጥር:</b>
<code>${escapeHtml(account.accountNumber)}</code>${instructions}

ክፍያውን ከፈጸሙ በኋላ የገንዘብ ማስገቢያ ሂደቱን ለመቀጠል ከታች ያለውን ቁልፍ ይጫኑ።`
      : `🏦 <b>${paymentName} Deposit</b>

<b>Account Name:</b>
${escapeHtml(account.accountName)}

<b>Account Number:</b>
<code>${escapeHtml(account.accountNumber)}</code>${instructions}

After making the payment, continue the deposit process using the button below.`;

  await answerCallbackQuery(callbackQuery.id);

  await sendTelegramMessage(chatId, text, {
    parseMode: "HTML",
    replyMarkup: {
      inline_keyboard: [
        [
          {
            text:
              language === "am"
                ? "💵 የተከፈለውን መጠን አስገባ"
                : "💵 ENTER PAID AMOUNT",
            callback_data: `deposit_amount:${account.method}`,
          },
        ],
        [
          {
            text:
              language === "am"
                ? "⬅️ ወደ ዋና ምናሌ"
                : "⬅️ Main Menu",
            callback_data: "main_menu",
          },
        ],
      ],
    },
  });
}

/* =========================================================
   LANGUAGE
========================================================= */

async function handleLanguage(
  chatId: number,
  language: Language,
) {
  await sendTelegramMessage(
    chatId,
    language === "am"
      ? "🌐 <b>ቋንቋ ይምረጡ</b>"
      : "🌐 <b>Choose your language</b>",
    {
      parseMode: "HTML",
      replyMarkup: {
        inline_keyboard: [
          [
            {
              text: "🇬🇧 English",
              callback_data: "lang:en",
            },
            {
              text: "🇪🇹 አማርኛ",
              callback_data: "lang:am",
            },
          ],
        ],
      },
    },
  );
}

async function changeLanguage(
  callbackQuery: TelegramCallbackQuery,
  language: Language,
) {
  const telegramUserId = String(callbackQuery.from.id);
  const chatId = getChatId(callbackQuery.message);

  if (!chatId) {
    return;
  }

  await prisma.user.update({
    where: {
      telegramUserId,
    },
    data: {
      preferredLanguage: language,
    },
  });

  await answerCallbackQuery(
    callbackQuery.id,
    language === "am"
      ? "ቋንቋ ተቀይሯል"
      : "Language changed",
  );

  await sendTelegramMessage(
    chatId,
    language === "am"
      ? "✅ ቋንቋዎ ወደ አማርኛ ተቀይሯል።"
      : "✅ Your language has been changed to English.",
    {
      replyMarkup: mainMenu(language),
    },
  );
}

/* =========================================================
   REFERRAL
========================================================= */

async function handleReferral(
  chatId: number,
  telegramUserId: string,
  language: Language,
) {
  const user = await getPlayerByTelegramId(telegramUserId);

  if (!user) {
    await sendTelegramMessage(
      chatId,
      "❌ Account not found. Please use /start first.",
      {
        replyMarkup: mainMenu(language),
      },
    );

    return;
  }

  const referralCode = user.referralCode;

  if (!referralCode) {
    await sendTelegramMessage(
      chatId,
      language === "am"
        ? "❌ የጋበዥ ኮድዎ አልተገኘም።"
        : "❌ Your referral code is not available yet.",
      {
        replyMarkup: mainMenu(language),
      },
    );

    return;
  }

  const referralLink =
    `https://t.me/${TELEGRAM_BOT_USERNAME}` +
    `?start=${encodeURIComponent(referralCode)}`;

  const text =
    language === "am"
      ? `🔗 <b>ጋብዝ እና ያግኙ</b>

ጓደኞችዎን TANKIR BINGO እንዲቀላቀሉ ይጋብዙ።

<b>የጋበዥ ኮድ:</b>
<code>${escapeHtml(referralCode)}</code>

<b>የጋበዥ ሊንክ:</b>
${escapeHtml(referralLink)}`
      : `🔗 <b>INVITE & EARN</b>

Invite your friends to join TANKIR BINGO.

<b>Referral Code:</b>
<code>${escapeHtml(referralCode)}</code>

<b>Referral Link:</b>
${escapeHtml(referralLink)}`;

  await sendTelegramMessage(chatId, text, {
    parseMode: "HTML",
    replyMarkup: mainMenu(language),
  });
}

/* =========================================================
   GUIDE
========================================================= */

async function handleGuide(
  chatId: number,
  language: Language,
) {
  const text =
    language === "am"
      ? `📖 <b>የቢንጎ መመሪያ</b>

1️⃣ ቢንጎ ይክፈቱ።
2️⃣ የሚፈልጉትን ካርድ ይግዙ።
3️⃣ ጨዋታው ሲጀምር የሚወጡትን ቁጥሮች ይከታተሉ።
4️⃣ የማሸነፊያ ሁኔታውን ካሟሉ ሽልማት ያግኙ።`
      : `📖 <b>BINGO GUIDE</b>

1️⃣ Open the Bingo game.
2️⃣ Buy the card you want.
3️⃣ Watch the numbers as they are drawn.
4️⃣ Complete the winning pattern to win a prize.`;

  await sendTelegramMessage(chatId, text, {
    parseMode: "HTML",
    replyMarkup: mainMenu(language),
  });
}

/* =========================================================
   HELP
========================================================= */

async function handleHelp(
  chatId: number,
  language: Language,
) {
  const text =
    language === "am"
      ? `🆘 <b>እርዳታ</b>

ለእርዳታ ወይም ችግር ሲያጋጥምዎ ከድጋፍ ቡድናችን ጋር ይገናኙ።

🎰 ቢንጎ — ጨዋታ ለመክፈት
💰 ቀሪ ሂሳብ — የሂሳብዎን መጠን ለማየት
📥 ገንዘብ አስገባ — የመጫወቻ ገንዘብ ለማስገባት
📤 ገንዘብ አውጣ — ገንዘብ ለማውጣት`
      : `🆘 <b>HELP</b>

If you need help or have a problem, please contact our support team.

🎰 PLAY BINGO — Open the game
💰 Balance — Check your balance
📥 Deposit — Add money
📤 Withdraw — Request a withdrawal`;

  await sendTelegramMessage(chatId, text, {
    parseMode: "HTML",
    replyMarkup: mainMenu(language),
  });
}

/* =========================================================
   RULES
========================================================= */

async function handleRules(
  chatId: number,
  language: Language,
) {
  const text =
    language === "am"
      ? `📜 <b>የጨዋታ ህጎች</b>

• ካርድ ከመግዛትዎ በፊት በቂ ቀሪ ሂሳብ ይኑርዎት።
• አንድ ጨዋታ ከጀመረ በኋላ ካርድ መግዛት ላይገኝ ይችላል።
• የሚወጡትን ቁጥሮች ይከታተሉ።
• የጨዋታ ውጤት በሲስተሙ መሰረት ይወሰናል።`
      : `📜 <b>GAME RULES</b>

• Make sure you have enough balance before buying cards.
• Card sales may close when a round starts.
• Follow the numbers being drawn.
• Winners are determined according to the configured game rules.`;

  await sendTelegramMessage(chatId, text, {
    parseMode: "HTML",
    replyMarkup: mainMenu(language),
  });
}

/* =========================================================
   PROMOTE
========================================================= */

async function handlePromote(
  chatId: number,
  language: Language,
) {
  const text =
    language === "am"
      ? `📣 <b>አስተዋውቅ</b>

TANKIR BINGOን ለጓደኞችዎ እና ለማህበረሰብዎ ያስተዋውቁ።

የጋበዥ ሊንክዎን በመጠቀም ብዙ ተጫዋቾችን ያስገቡ።`
      : `📣 <b>PROMOTE</b>

Promote TANKIR BINGO to your friends and community.

Use your referral link to invite more players.`;

  await sendTelegramMessage(chatId, text, {
    parseMode: "HTML",
    replyMarkup: mainMenu(language),
  });
}

/* =========================================================
   PROMO CODE
========================================================= */

async function handlePromoCode(
  chatId: number,
  language: Language,
) {
  const text =
    language === "am"
      ? `🎟 <b>ፕሮሞ ኮድ</b>

ፕሮሞ ኮድ ካለዎት እባክዎ ያስገቡ።`
      : `🎟 <b>PROMO CODE</b>

If you have a promo code, please enter it.`;

  await sendTelegramMessage(chatId, text, {
    parseMode: "HTML",
    replyMarkup: mainMenu(language),
  });
}

/* =========================================================
   WITHDRAW
========================================================= */

async function handleWithdraw(
  chatId: number,
  language: Language,
) {
  const text =
    language === "am"
      ? `📤 <b>ገንዘብ ማውጣት</b>

የገንዘብ ማውጣት ሂደቱን በBingo App ውስጥ ይቀጥሉ።

ከታች ያለውን ቁልፍ በመጫን የገንዘብ ማውጫውን ይክፈቱ።`
      : `📤 <b>WITHDRAW</b>

Continue your withdrawal request inside the Bingo App.

Tap the button below to open the withdrawal section.`;

  await sendTelegramMessage(chatId, text, {
    parseMode: "HTML",
    replyMarkup: {
      inline_keyboard: [
        [
          {
            text:
              language === "am"
                ? "📤 ገንዘብ አውጣ"
                : "📤 OPEN WITHDRAWAL",
            web_app: {
              url: TELEGRAM_MINI_APP_URL,
            },
          },
        ],
      ],
    },
  });
}

/* =========================================================
   MAIN MENU ROUTER
========================================================= */

async function handleMenuText(
  message: TelegramMessage,
) {
  const chatId = getChatId(message);
  const telegramUserId = getTelegramUserId(message);

  if (!chatId || !telegramUserId) {
    return;
  }

  const language = await getPlayerLanguage(telegramUserId);

  const text = message.text?.trim();

  if (!text) {
    return;
  }

  if (
    !(await requirePhone(
      chatId,
      telegramUserId,
      language,
    ))
  ) {
    return;
  }

  switch (text) {
    /* ---------------- PLAY ---------------- */

    case "🎰 PLAY BINGO":
    case "🎰 ቢንጎ ተጫወት":
      await handlePlay(chatId, language);
      return;

    /* ---------------- PROFILE ---------------- */

    case "👤 Profile":
    case "👤 መገለጫ":
      await handleProfile(
        chatId,
        telegramUserId,
        language,
      );
      return;

    /* ---------------- BALANCE ---------------- */

    case "💰 Balance":
    case "💰 ቀሪ ሂሳብ":
      await handleBalance(
        chatId,
        telegramUserId,
        language,
      );
      return;

    /* ---------------- DEPOSIT ---------------- */

    case "📥 Deposit":
    case "📥 ገንዘብ አስገባ":
      await handleDeposit(chatId, language);
      return;

    /* ---------------- WITHDRAW ---------------- */

    case "📤 Withdraw":
    case "📤 ገንዘብ አውጣ":
      await handleWithdraw(chatId, language);
      return;

    /* ---------------- REFERRAL ---------------- */

    case "🔗 Invite & Earn":
    case "🔗 ጋብዝ እና ያግኙ":
      await handleReferral(
        chatId,
        telegramUserId,
        language,
      );
      return;

    /* ---------------- PROMOTE ---------------- */

    case "📣 Promote":
    case "📣 አስተዋውቅ":
      await handlePromote(chatId, language);
      return;

    /* ---------------- PROMO ---------------- */

    case "🎟 Promo Code":
    case "🎟 ፕሮሞ ኮድ":
      await handlePromoCode(chatId, language);
      return;

    /* ---------------- LANGUAGE ---------------- */

    case "🌐 Language":
    case "🌐 ቋንቋ":
      await handleLanguage(chatId, language);
      return;

    /* ---------------- GUIDE ---------------- */

    case "📖 Guide":
    case "📖 መመሪያ":
      await handleGuide(chatId, language);
      return;

    /* ---------------- HELP ---------------- */

    case "🆘 Help":
    case "🆘 እርዳታ":
      await handleHelp(chatId, language);
      return;

    /* ---------------- RULES ---------------- */

    case "📜 Rules":
    case "📜 ህጎች":
      await handleRules(chatId, language);
      return;

    default:
      await sendTelegramMessage(
        chatId,
        language === "am"
          ? "እባክዎ ከምናሌው ውስጥ አማራጭ ይምረጡ።"
          : "Please choose an option from the menu.",
        {
          replyMarkup: mainMenu(language),
        },
      );
  }
}

/* =========================================================
   CALLBACK ROUTER
========================================================= */

async function handleCallbackQuery(
  callbackQuery: TelegramCallbackQuery,
) {
  const data = callbackQuery.data;

  if (!data) {
    await answerCallbackQuery(callbackQuery.id);
    return;
  }

  const telegramUserId = String(callbackQuery.from.id);
  const chatId = getChatId(callbackQuery.message);

  if (!chatId) {
    await answerCallbackQuery(callbackQuery.id);
    return;
  }

  /* ---------------- LANGUAGE ---------------- */

  if (data.startsWith("lang:")) {
    const selectedLanguage = data.slice("lang:".length);

    if (
      selectedLanguage !== "en" &&
      selectedLanguage !== "am"
    ) {
      await answerCallbackQuery(
        callbackQuery.id,
        "Invalid language.",
      );

      return;
    }

    await changeLanguage(
      callbackQuery,
      selectedLanguage,
    );

    return;
  }

  if (
    !(await requirePhone(
      chatId,
      telegramUserId,
      await getPlayerLanguage(telegramUserId),
    ))
  ) {
    await answerCallbackQuery(callbackQuery.id);
    return;
  }

  /* ---------------- DEPOSIT METHOD ---------------- */

  if (data.startsWith("deposit:")) {
    const method = data.slice("deposit:".length);

    await handleDepositMethod(
      callbackQuery,
      method,
    );

    return;
  }

  /* ---------------- DEPOSIT AMOUNT ---------------- */

  if (data.startsWith("deposit_amount:")) {
    const method = data.slice(
      "deposit_amount:".length,
    );

    const chatId = getChatId(callbackQuery.message);

    if (!chatId) {
      return;
    }

    if (
      method !== "TELEBIRR" &&
      method !== "CBE"
    ) {
      await answerCallbackQuery(
        callbackQuery.id,
        "Invalid payment method.",
      );

      return;
    }

    const language = await getPlayerLanguage(
      String(callbackQuery.from.id),
    );

    await answerCallbackQuery(callbackQuery.id);

    await sendTelegramMessage(
      chatId,
      language === "am"
        ? `💵 <b>የከፈሉትን መጠን ያስገቡ</b>

ለ${method === "CBE" ? "CBE" : "Telebirr"} የከፈሉትን የETB መጠን ይጻፉ።

ለምሳሌ:
<code>100</code>`
        : `💵 <b>ENTER PAID AMOUNT</b>

Enter the amount you paid in ETB for ${
            method === "CBE"
              ? "CBE"
              : "Telebirr"
          }.

Example:
<code>100</code>`,
      {
        parseMode: "HTML",
        replyMarkup: removeKeyboard(),
      },
    );

    /*
      IMPORTANT:
      The actual amount -> Deposit creation needs a persistent
      Telegram deposit session.

      We do NOT use a module-level Map here because this app
      runs on Vercel/serverless and memory is not reliable.

      Connect this callback to your existing deposit flow/API
      or add a DB-backed Telegram deposit session.
    */

    return;
  }

  /* ---------------- MAIN MENU ---------------- */

  if (data === "main_menu") {
    const chatId = getChatId(callbackQuery.message);

    if (!chatId) {
      return;
    }

    const language = await getPlayerLanguage(
      String(callbackQuery.from.id),
    );

    await answerCallbackQuery(callbackQuery.id);

    await sendTelegramMessage(
      chatId,
      language === "am"
        ? "🏠 ዋና ምናሌ"
        : "🏠 Main Menu",
      {
        replyMarkup: mainMenu(language),
      },
    );

    return;
  }

  await answerCallbackQuery(callbackQuery.id);
}

/* =========================================================
   COMMANDS
========================================================= */

async function handleCommand(
  message: TelegramMessage,
) {
  const chatId = getChatId(message);
  const telegramUser = message.from;
  const telegramUserId = getTelegramUserId(message);

  if (!chatId || !telegramUser || !telegramUserId) {
    return;
  }

  const language = await ensurePlayer(telegramUser);

  const command =
    message.text
      ?.trim()
      .split(/\s+/)[0]
      .toLowerCase();

  if (command === "/start") {
    await handleStart(message);
    return;
  }

  if (
    !(await requirePhone(
      chatId,
      telegramUserId,
      language,
    ))
  ) {
    return;
  }

  switch (command) {
    case "/play":
      await handlePlay(chatId, language);
      return;

    case "/account":
      await handleProfile(
        chatId,
        telegramUserId,
        language,
      );
      return;

    case "/balance":
      await handleBalance(
        chatId,
        telegramUserId,
        language,
      );
      return;

    case "/deposit":
      await handleDeposit(chatId, language);
      return;

    case "/withdraw":
      await handleWithdraw(chatId, language);
      return;

    case "/referral":
      await handleReferral(
        chatId,
        telegramUserId,
        language,
      );
      return;

    case "/help":
      await handleHelp(chatId, language);
      return;

    default:
      await sendTelegramMessage(
        chatId,
        language === "am"
          ? "እባክዎ ከታች ካለው ምናሌ ይምረጡ።"
          : "Please choose an option from the menu below.",
        {
          replyMarkup: mainMenu(language),
        },
      );
  }
}

/* =========================================================
   UPDATE HANDLER
========================================================= */

export async function handleTelegramUpdate(
  update: TelegramUpdate,
) {
  try {
    /* CALLBACK */

    if (update.callback_query) {
      await handleCallbackQuery(
        update.callback_query,
      );

      return;
    }

    /* MESSAGE */

    if (!update.message) {
      return;
    }

    /* CONTACT */

    if (update.message.contact) {
      await handleContact(update.message);

      return;
    }

    /* TEXT */

    if (update.message.text) {
      const text = update.message.text.trim();

      if (text.startsWith("/")) {
        await handleCommand(update.message);
      } else {
        await handleMenuText(update.message);
      }
    }
  } catch (error) {
    console.error(
      "Telegram update error:",
      error,
    );

    const chatId = getChatId(
      update.message ??
        update.callback_query?.message,
    );

    if (chatId) {
      try {
        await sendTelegramMessage(
          chatId,
          "❌ Something went wrong. Please try again.",
        );
      } catch (sendError) {
        console.error(
          "Failed to send Telegram error message:",
          sendError,
        );
      }
    }
  }
}

/* =========================================================
   WEBHOOK
========================================================= */

export async function setTelegramWebhook() {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;

  if (!appUrl) {
    throw new Error(
      "NEXT_PUBLIC_APP_URL is not configured",
    );
  }

  const webhookUrl =
    `${appUrl.replace(/\/$/, "")}` +
    `/api/webhooks/telegram`;

  return telegramRequest("setWebhook", {
    url: webhookUrl,
    secret_token: TELEGRAM_WEBHOOK_SECRET,
    allowed_updates: [
      "message",
      "callback_query",
    ],
    drop_pending_updates: true,
  });
}

/* =========================================================
   BOT COMMANDS
========================================================= */

export async function setTelegramCommands() {
  return telegramRequest("setMyCommands", {
    commands: [
      {
        command: "start",
        description: "Start Tankir Bingo",
      },
      {
        command: "play",
        description: "Play Bingo",
      },
      {
        command: "account",
        description: "My profile",
      },
      {
        command: "balance",
        description: "Check balance",
      },
      {
        command: "deposit",
        description: "Deposit money",
      },
      {
        command: "withdraw",
        description: "Withdraw money",
      },
      {
        command: "referral",
        description: "Invite & earn",
      },
      {
        command: "help",
        description: "Get help",
      },
    ],
  });
}

/* =========================================================
   TELEGRAM WEBHOOK SECRET
========================================================= */

export function getTelegramWebhookSecret() {
  return TELEGRAM_WEBHOOK_SECRET;
}