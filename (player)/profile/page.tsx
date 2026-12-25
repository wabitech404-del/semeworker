"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  UserRound,
  Wallet,
  CreditCard,
  Trophy,
  Ticket,
  Settings,
  BookOpen,
  ShieldCheck,
  Headset,
  ChevronRight,
  ChevronDown,
  ChevronsUpDown,
  Landmark,
  Copy,
  Save,
  LoaderCircle,
  Languages,
  Bell,
  CircleHelp,
  Gift,
  Users,
  Share2,
  X,
} from "lucide-react";

import { usePlayerLanguage } from "../../../hooks/use-player-language";
import { PlayerLanguageSwitcher } from "../../../components/player/player-language-switcher";
import {
  getPlayerProfileCache,
  setPlayerProfileCache,
  clearPlayerProfileCache,
} from "../../../lib/player-profile-cache";

type WalletInfo = {
  type: "PLAY" | "MAIN";
  currency: string;
  balance: string;
  reservedAmount: string;
  status: string;
};

type Profile = {
  id: string;
  telegramUserId: string;
  telegramUsername: string | null;
  firstName: string | null;
  lastName: string | null;
  phoneNumber: string | null;
  preferredLanguage: string;
  theme: string;
  status: string;
  createdAt: string;
  wallets: WalletInfo[];
};

type Statistics = {
  cardsPurchased: number;
  winningCards: number;
  totalPrizesWon: string;
};

type PaymentAccount = {
  method: "TELEBIRR" | "CBE";
  accountName: string;
  accountNumber: string;
  instructions: string | null;
  verificationMode: string;
  updatedAt: string;
};

type GrowthData = {
  referral: {
    code: string | null;
    totalInvited: number;
    pending: number;
    qualified: number;
    rewarded: number;
    totalRewardsEarned: string;
    referrals: { name: string; status: string }[];
  };
  promoRedemptions: {
    code: string;
    status: string;
    redeemedAt: string;
    rewardAmount: string | null;
    walletType: string | null;
    rewardBasis: string;
    qualifyingOperationId: string | null;
  }[];
  promoStats: {
    totalRedemptions: number;
    rewarded: number;
    pending: number;
  };
};

type CacheShape = {
  profile: Profile;
  statistics: Statistics | null;
  accounts: PaymentAccount[];
  growth: GrowthData | null;
};

// ─────────────────────────────────────────────────────────────
// Popup topics & content (unchanged)
// ─────────────────────────────────────────────────────────────
type HelpTopicKey = "howToPlay" | "howToWin" | "rules" | "faq" | "payments";
type PrefsTopicKey = "notifications" | "accountSettings" | "contactSupport";

type HelpTopic = {
  title: string;
  intro?: string;
  bullets?: string[];
  faqs?: { q: string; a: string }[];
};

const helpContent: Record<"en" | "am", Record<HelpTopicKey, HelpTopic>> = {
  en: {
    howToPlay: {
      title: "How to Play",
      intro:
        "TENKIR BINGO is a fast-paced online bingo game. Here is how a round works:",
      bullets: [
        "Open the Game Room and buy one or more bingo cards using your Play Wallet balance.",
        "Each round draws numbers automatically — you do not need to call them yourself.",
        "Mark the numbers on your card as they are called. Correct marks are highlighted.",
        "Complete the required pattern — a line, four corners, or a full house — before the other players.",
        "The first card to complete the pattern wins the round prize. If multiple players finish on the same call, the prize is split.",
      ],
    },
    howToWin: {
      title: "How to Win",
      intro:
        "Winning depends on the pattern required for the round. Common patterns include:",
      bullets: [
        "One Line: Complete any straight line of five numbers — horizontally, vertically, or diagonally.",
        "Four Corners: Mark the four corner numbers of your card.",
        "Full House: Mark every number on your card.",
        "The pattern for each round is shown before the round starts.",
        "The first player to complete the pattern wins. If two or more players finish on the same call, the prize is split equally.",
        "Prizes are credited to your Play Wallet automatically at the end of the round.",
      ],
    },
    rules: {
      title: "Game Rules & Fair Play",
      intro:
        "TENKIR BINGO is committed to fair and responsible play for every player.",
      bullets: [
        "One account per player. Multiple accounts are not allowed and may be suspended.",
        "All numbers are generated using a certified random number generator.",
        "Bots, scripts, and automated play are strictly prohibited.",
        "Players must be at least 18 years old to participate.",
        "Abusive language, cheating, or attempts to exploit the game will result in account suspension.",
        "Deposits and withdrawals are subject to our payment policy and verification checks.",
        "If a technical issue affects a round, the round may be voided and entry fees refunded.",
        "Play responsibly. Set limits and never wager more than you can afford to lose.",
      ],
    },
    faq: {
      title: "Frequently Asked Questions",
      faqs: [
        {
          q: "How do I deposit money?",
          a: "Go to the Wallet page and choose Telebirr or CBE Mobile Banking. Transfer to the official account shown and submit the transaction details for verification.",
        },
        {
          q: "How long does a deposit take?",
          a: "Deposits are usually verified within a few minutes. If it takes longer, contact support with your transaction reference.",
        },
        {
          q: "What is the difference between Main Wallet and Play Wallet?",
          a: "Main Wallet holds real money from deposits. Play Wallet holds promotional credits used for games. You can transfer between them where allowed.",
        },
        {
          q: "How do I withdraw my winnings?",
          a: "Open the Wallet page, choose Withdraw, and enter the amount. Withdrawals are processed to your verified Telebirr or CBE account.",
        },
        {
          q: "What happens if I lose connection during a round?",
          a: "Your cards stay in play. Numbers are drawn automatically, so you can rejoin and see the result. Your card is not lost.",
        },
        {
          q: "Can I cancel a card purchase?",
          a: "Card purchases are final once the round starts. Before the round begins, contact support immediately.",
        },
        {
          q: "How are winners determined if the connection drops?",
          a: "The game server records every draw and mark. Results are based on the server, not your device, so winners are always accurate.",
        },
        {
          q: "How do I contact support?",
          a: "Use the Contact Support option in the Preferences section, or message us through our official Telegram bot.",
        },
      ],
    },
    payments: {
      title: "Payments & Wallet Help",
      intro:
        "A quick guide to deposits, withdrawals, and how wallets work.",
      bullets: [
        "Main Wallet: Holds real money you deposit. Used for withdrawals and transfers to Play Wallet.",
        "Play Wallet: Holds credits used to buy game cards. Winnings are credited here first.",
        "Deposits: Send money to the official Telebirr or CBE account shown on your Profile page. Always verify the account details before sending.",
        "Withdrawals: Request a withdrawal from the Wallet page. The amount is sent to your verified payment account.",
        "Reserved amount: Money held for active or pending transactions is shown separately and becomes available again once the transaction is complete.",
        "Processing times: Deposits usually verify within minutes. Withdrawals may take up to 24 hours on business days.",
        "Never send money to accounts not listed on the official Profile page. If in doubt, contact support first.",
      ],
    },
  },
  am: {
    howToPlay: {
      title: "እንዴት እንደሚጫወቱ",
      intro:
        "TENKIR BINGO ፈጣን የመስመር ላይ የቢንጎ ጨዋታ ነው። አንድ ዙር እንዴት እንደሚሰራ እነሆ፦",
      bullets: [
        "የጨዋታ ክፍሉን ይክፈቱ እና ከጨዋታ ቦርሳዎ ቀሪ ሂሳብ በመጠቀም አንድ ወይም ከዚያ በላይ የቢንጎ ካርዶችን ይግዙ።",
        "ዙሩ እስኪጀመር ይጠብቁ — ቁጥሮች በራስሰር ይወጣሉ።",
        "ቁጥሮች ሲጠሩ በካርድዎ ላይ ምልክት ያድርጉ። ትክክለኛ ምልክቶች ይደለላሉ።",
        "ከሌሎች ተጫዋቾች በፊት የሚፈለገውን ቅርጽ — መስመር፣ አራት ማዕዘን ወይም ሙሉ ቤት — ያጠናቅቁ።",
        "ቅርጹን በመጀመሪያ ያጠናቀቀው ካርድ የዙሩን ሽልማት ያሸንፋል። ብዙ አሸናፊዎች ካሉ ሽልማቱ ይከፋፈላል።",
      ],
    },
    howToWin: {
      title: "እንዴት እንደሚያሸንፉ",
      intro:
        "ማሸነፍ በዙሩ በሚፈለገው ቅርጽ ላይ የተመሠረተ ነው። የተለመዱ ቅርጾች የሚከተሉትን ያካትታሉ፦",
      bullets: [
        "አንድ መስመር፦ አምስት ቁጥሮች ያሉት ማንኛውንም ቀጥተኛ መስመር — አግድም፣ ቁመት ወይም ሰያፍ — ያጠናቅቁ።",
        "አራት ማዕዘን፦ በካርድዎ ላይ ያሉትን አራት የማዕዘን ቁጥሮች ምልክት ያድርጉ።",
        "ሙሉ ቤት፦ በካርድዎ ላይ ያሉትን ሁሉንም ቁጥሮች ምልክት ያድርጉ።",
        "የእያንዳንዱ ዙር ቅርጽ ዙሩ ከመጀመሩ በፊት ይታያል።",
        "ቅርጹን በመጀመሪያ ያጠናቀቀው ተጫዋች ያሸንፋል። ሁለት ወይም ከዚያ በላይ ተጫዋቾች በአንድ ጥሪ ላይ ካጠናቀቁ ሽልማቱ በእኩል ይከፋፈላል።",
        "ሽልማቶች በዙሩ መጨረሻ ላይ በራስሰር ወደ ጨዋታ ቦርሳዎ ይገባሉ።",
      ],
    },
    rules: {
      title: "የጨዋታ ደንቦች እና ፍትሃዊ ጨዋታ",
      intro:
        "TENKIR BINGO ለእያንዳንዱ ተጫዋች ፍትሃዊ እና ኃላፊነት የሚሰማው ጨዋታ ለማረጋገጥ ቁርጠኛ ነው።",
      bullets: [
        "ለአንድ ተጫዋች አንድ አካውንት። ብዙ አካውንቶች አይፈቀዱም እና ሊታገዱ ይችላሉ።",
        "ሁሉም ቁጥሮች በተረጋገጠ የዘፈቀደ ቁጥር ማመንጫ ይፈጠራሉ።",
        "ቦቶች፣ ስክሪፕቶች እና ራስሰር ጨዋታ በጥብቅ የተከለከሉ ናቸው።",
        "ተጫዋቾች ቢያንስ 18 ዓመት መሆን አለባቸው።",
        "ስድብ፣ ማጭበርበር ወይም ጨዋታውን ለመበዝበዝ መሞከር የአካውንት መታገድን ያስከትላል።",
        "ተቀማጮች እና ማውጣቶች በክፍያ ፖሊሲያችን እና በማረጋገጫ ምርመራዎች ተገዢ ናቸው።",
        "የቴክኒክ ችግር ዙርን ከነካ ዙሩ ሊሰረዝ እና የመግቢያ ክፍያዎች ሊመለሱ ይችላሉ።",
        "በኃላፊነት ይጫወቱ። ገደቦችን ያዘጋጁ እና ማጣት የሚችሉትን ብቻ ያስወስኑ።",
      ],
    },
    faq: {
      title: "በተደጋጋሚ የሚነሱ ጥያቄዎች",
      faqs: [
        {
          q: "እንዴት ገንዘብ ማስገባት እችላለሁ?",
          a: "ወደ ቦርሳ ገጽ ይሂዱ እና ቴሌብር ወይም የኢትዮጵያ ንግድ ባንክ ሞባይል ባንኪንግ ይምረጡ። በሚታየው ኦፊሴላዊ አካውንት ላይ ያስተላልፉ እና የግብይት ዝርዝሮቹን ለማረጋገጫ ያስገቡ።",
        },
        {
          q: "ተቀማጭ ምን ያህል ጊዜ ይወስዳል?",
          a: "ተቀማጮች አብዛኛውን ጊዜ በጥቂት ደቂቃዎች ውስጥ ይረጋገጣሉ። ከዚያ በላይ ከፈጀ ከግብይት ማጣቀሻዎ ጋር ድጋፍን ያግኙ።",
        },
        {
          q: "በዋና ቦርሳ እና በጨዋታ ቦርሳ መካከል ያለው ልዩነት ምንድነው?",
          a: "ዋና ቦርሳ ከተቀማጮች የመጣ እውነተኛ ገንዘብ ይይዛል። ጨዋታ ቦርሳ ለጨዋታዎች የሚያገለግል የማስተዋወቂያ ክሬዲት ይይዛል። በተፈቀደበት ቦታ በመካከላቸው ማስተላለፍ ይችላሉ።",
        },
        {
          q: "የተሸለሙትን ገንዘብ እንዴት ማውጣት እችላለሁ?",
          a: "የቦርሳ ገጹን ይክፈቱ፣ ማውጣት ይምረጡ እና መጠኑን ያስገቡ። ማውጣቶች ወደተረጋገጠው የቴሌብር ወይም የኢትዮጵያ ንግድ ባንክ አካውንትዎ ይላካሉ።",
        },
        {
          q: "በዙር ወቅት ግንኙነቴ ከተቋረጠ ምን ይሆናል?",
          a: "ካርዶችዎ በጨዋታ ላይ ይቆያሉ። ቁጥሮች በራስሰር ይወጣሉ፣ ስለዚህ ተመልሰው በመግባት ውጤቱን ማየት ይችላሉ። ካርድዎ አይጠፋም።",
        },
        {
          q: "የካርድ ግዢን መሰረዝ እችላለሁ?",
          a: "ዙሩ ከጀመረ በኋላ የካርድ ግዢዎች የመጨረሻ ናቸው። ዙሩ ከመጀመሩ በፊት ወዲያውኑ ድጋፍን ያግኙ።",
        },
        {
          q: "ግንኙነት ሲቋረጥ አሸናፊዎች እንዴት ይወሰናሉ?",
          a: "የጨዋታ አገልጋዩ እያንዳንዱን እድል እና ምልክት ይመዘግባል። ውጤቶች በመሣሪያዎ ሳይሆን በአገልጋዩ ላይ የተመሠረቱ ናቸው፣ ስለዚህ አሸናፊዎች ሁልጊዜ ትክክል ናቸው።",
        },
        {
          q: "ድጋፍን እንዴት ማግኘት እችላለሁ?",
          a: "በምርጫዎች ክፍል ውስጥ ያለውን 'ድጋፍን ያግኙ' የሚለውን ይጠቀሙ፣ ወይም በኦፊሴላዊ የቴሌግራም ቦታችን በኩል ያግኙን።",
        },
      ],
    },
    payments: {
      title: "የክፍያ እና ቦርሳ እርዳታ",
      intro:
        "ተቀማጮች፣ ማውጣቶች እና ቦርሳዎች እንዴት እንደሚሰሩ አጭር መመሪያ እነሆ፦",
      bullets: [
        "ዋና ቦርሳ፦ የሚያስገቡትን እውነተኛ ገንዘብ ይይዛል። ለማውጣት እና ወደ ጨዋታ ቦርሳ ለማስተላለፍ ያገለግላል።",
        "ጨዋታ ቦርሳ፦ የጨዋታ ካርዶችን ለመግዛት የሚያገለግል ክሬዲት ይይዛል። ሽልማቶች በመጀመሪያ እዚህ ይገባሉ።",
        "ተቀማጮች፦ በመገለጫ ገጽዎ ላይ ወደሚታየው ኦፊሴላዊ የቴሌብር ወይም የኢትዮጵያ ንግድ ባንክ አካውንት ገንዘብ ይላኩ። ከመላክዎ በፊት ሁልጊዜ የአካውንት ዝርዝሮቹን ያረጋግጡ።",
        "ማውጣቶች፦ ከቦርሳ ገጽ ላይ ማውጣት ይጠይቁ። መጠኑ ወደተረጋገጠው የክፍያ አካውንትዎ ይላካል።",
        "የተያዘ መጠን፦ ለንቁ ወይም ለሚጠበቁ ግብይቶች የሚያዝ ገንዘብ ለየብቻ ይታያል እና ግብይቱ ሲጠናቀቅ እንደገና ይገኛል።",
        "የማቀነባበሪያ ጊዜዎች፦ ተቀማጮች አብዛኛውን ጊዜ በደቂቃዎች ውስጥ ይረጋገጣሉ። ማውጣቶች በስራ ቀናት እስከ 24 ሰዓት ሊወስዱ ይችላሉ።",
        "በኦፊሴላዊው የመገለጫ ገጽ ላይ ካልተዘረዘሩ አካውንቶች ጋር በፍጹም ገንዘብ አይላኩ። ጥርጣሬ ካለዎት መጀመሪያ ድጋፍን ያግኙ።",
      ],
    },
  },
};

const prefsContent: Record<"en" | "am", Record<PrefsTopicKey, HelpTopic>> = {
  en: {
    notifications: {
      title: "Notifications",
      intro:
        "Control what TENKIR BINGO sends you and how often. In-app controls are coming soon — here is what you will be able to manage:",
      bullets: [
        "Game reminders: alerts before rounds you have joined or are waiting for.",
        "Deposit and withdrawal updates: confirmation when a payment is received or a payout is processed.",
        "Referral and promo rewards: notifications when a friend joins, qualifies, or when a promo code is redeemed.",
        "Result alerts: a summary of rounds you played and prizes you won.",
        "Security alerts: sign-ins from new devices and account changes.",
        "You can always update your language and general preferences from this page.",
      ],
    },
    accountSettings: {
      title: "Account Settings",
      intro:
        "Manage your personal information and keep your account secure.",
      bullets: [
        "Edit your name and phone number from the profile header using the Edit button.",
        "Your Telegram username and Telegram ID are linked to your account and cannot be changed.",
        "Keep your phone number up to date — it is used for payment verification and support.",
        "Only use your own account. Sharing or transferring accounts is not allowed.",
        "If you believe your account is compromised, change your Telegram password and contact support immediately.",
      ],
    },
    contactSupport: {
      title: "Contact Support",
      intro:
        "We are here to help. The fastest way to reach us is through Telegram.",
      bullets: [
        "Telegram bot: message our official TENKIR BINGO bot for the fastest reply.",
        "When reporting a payment issue, include your transaction reference number and a screenshot if possible.",
        "For account or game-related issues, describe what happened and, if relevant, the round and time.",
        "Response time: usually within a few hours during business days.",
        "Never share your password or verification codes with anyone, including people claiming to be support.",
      ],
    },
  },
  am: {
    notifications: {
      title: "ማሳወቂያዎች",
      intro:
        "TENKIR BINGO ምን እንደሚልክልዎ እና ምን ያህል ጊዜ እንደሚልክ ይቆጣጠሩ። በመተግበሪያው ውስጥ ያሉ መቆጣጠሪያዎች በቅርቡ ይመጣሉ — ማስተዳደር የሚችሏቸው እነሆ፦",
      bullets: [
        "የጨዋታ አስታዋሾች፦ ከተቀላቀሉበት ወይም እየጠበቁት ካለው ዙር በፊት ማሳወቂያ።",
        "የተቀማጭ እና ማውጣት ዝመናዎች፦ ክፍያ ሲደርስ ወይም ክፍያ ሲፈጸም ማረጋገጫ።",
        "የግብዣ እና የማስተዋወቂያ ሽልማቶች፦ ጓደኛ ሲቀላቀል፣ ብቁ ሲሆን ወይም የማስተዋወቂያ ኮድ ሲጠቀሙ ማሳወቂያ።",
        "የውጤት ማሳወቂያዎች፦ የተጫወቷቸው ዙሮች እና ያሸነፏቸው ሽልማቶች ማጠቃለያ።",
        "የደህንነት ማሳወቂያዎች፦ ከአዲስ መሣሪያ የመግቢያ እና የአካውንት ለውጦች።",
        "ቋንቋዎን እና አጠቃላይ ምርጫዎችዎን ሁልጊዜ ከዚህ ገጽ ማዘመን ይችላሉ።",
      ],
    },
    accountSettings: {
      title: "የአካውንት ቅንብሮች",
      intro:
        "የግል መረጃዎን ያስተዳድሩ እና አካውንትዎን ደህንነቱ የተጠበቀ ያድርጉ።",
      bullets: [
        "በመገለጫ ራስጌ ላይ ያለውን 'አርትዕ' ቁልፍ በመጠቀም ስምዎን እና ስልክ ቁጥርዎን ያርትዑ።",
        "የቴሌግራም ተጠቃሚ ስምዎ እና የቴሌግራም መለያዎ ከአካውንትዎ ጋር የተገናኙ ናቸው እና ሊቀየሩ አይችሉም።",
        "ስልክ ቁጥርዎን ወቅታዊ ያድርጉ — ለክፍያ ማረጋገጫ እና ለድጋፍ ያገለግላል።",
        "የራስዎን አካውንት ብቻ ይጠቀሙ። አካውንቶችን ማጋራት ወይም ማስተላለፍ አይፈቀድም።",
        "አካውንትዎ ተጠቃ ብለው ካመኑ የቴሌግራም የይለፍ ቃልዎን ይቀይሩ እና ወዲያውኑ ድጋፍን ያግኙ።",
      ],
    },
    contactSupport: {
      title: "ድጋፍን ያግኙ",
      intro:
        "እኛ እርዳታ ለመስጠት እዚህ ነን። በፍጥነት ለማግኘት በቴሌግራም ያግኙን።",
      bullets: [
        "የቴሌግራም ቦት፦ ለፈጣን ምላሽ ኦፊሴላዊውን የTENKIR BINGO ቦት ያግኙ።",
        "የክፍያ ችግር ሲያሳውቁ የግብይት ማጣቀሻ ቁጥርዎን እና ከተቻለ ስክሪንሾት ያካትቱ።",
        "ለአካውንት ወይም ለጨዋታ ችግሮች ምን እንደተከሰተ እና አስፈላጊ ከሆነ ዙሩን እና ሰዓቱን ይግለጹ።",
        "የምላሽ ጊዜ፦ አብዛኛውን ጊዜ በስራ ቀናት በጥቂት ሰዓታት ውስጥ።",
        "የይለፍ ቃልዎን ወይም የማረጋገጫ ኮዶችዎን ለማንም አያጋሩ — ራሳቸውን የድጋፍ ሰራተኛ ብለው ለሚጠሩ ሰዎችም ጭምር።",
      ],
    },
  },
};

// ─────────────────────────────────────────────────────────────
// Translations (unchanged)
// ─────────────────────────────────────────────────────────────
const translations = {
  en: {
    title: "My Profile",
    subtitle: "Manage your TENKIR BINGO account.",
    edit: "Edit",
    cancel: "Cancel",
    save: "Save changes",
    saving: "Saving...",
    tryAgain: "Try again",
    closeModal: "Close",
    firstName: "First name",
    lastName: "Last name",
    phoneNumber: "Phone number",
    expandAll: "Expand all",
    collapseAll: "Collapse all",
    expandSection: "Expand section",
    collapseSection: "Collapse section",
    myWallets: "My Wallets",
    mainWallet: "Main Wallet",
    playWallet: "Play Wallet",
    realMoney: "Real-money balance",
    promoCredits: "Promotional credits",
    manageDeposits: "Manage deposits and withdrawals",
    gameStats: "My Game Statistics",
    cardsBought: "Cards bought",
    winningCards: "Winning cards",
    prizesWon: "Prizes won",
    officialAccounts: "Official Deposit Accounts",
    officialAccountsDesc:
      "These are the enabled payment accounts published by TENKIR BINGO. Always verify the account details before sending money.",
    noAccounts: "No payment accounts are currently available.",
    noAccountsHint: "Please check again later.",
    telebirr: "Telebirr",
    cbeMobile: "CBE Mobile Banking",
    available: "Available",
    accountName: "Account name",
    accountNumber: "Account number",
    copyAccountNumber: "Copy account number",
    goToWallet: "Go to Wallet to deposit",
    accountInfo: "Account Information",
    telegramId: "Telegram ID",
    phone: "Phone",
    language: "Language",
    memberSince: "Member since",
    notProvided: "Not provided",
    amharic: "Amharic",
    english: "English",
    telegramPlayer: "Telegram player",
    tenkirPlayer: "TENKIR Player",
    helpInfo: "Help & Information",
    howToPlay: "How to Play",
    howToPlayDesc: "Learn the basic TENKIR BINGO rules.",
    howToWin: "How to Win",
    howToWinDesc: "Understand winning patterns and prizes.",
    gameRules: "Game Rules & Fair Play",
    gameRulesDesc: "Read the rules and game policies.",
    faq: "Frequently Asked Questions",
    faqDesc: "Answers to common player questions.",
    paymentsHelp: "Payments & Wallet Help",
    paymentsHelpDesc: "Deposits, withdrawals, and transactions.",
    prefsSupport: "Preferences & Support",
    languageSettings: "Language Settings",
    languageSettingsDesc: "Manage your English or Amharic preference.",
    notifications: "Notifications",
    notificationsDesc: "View and manage the alerts you receive.",
    accountSettings: "Account Settings",
    accountSettingsDesc: "Manage your personal account information.",
    contactSupport: "Contact Support",
    contactSupportDesc: "Get help with your account.",
    version: "TENKIR BINGO · Version 1.0",
    playResponsibly: "Play responsibly. Follow the official game rules.",
    profileUpdated: "Your profile has been updated.",
    accountCopied: "Account number copied.",
    unableToLoad: "Unable to load your profile.",
    unableToSave: "Unable to save your profile.",
    copyFailed: "Unable to copy the account number.",
    referralsSection: "Referrals",
    referralsDesc: "Invite friends and earn rewards when they play.",
    yourReferralCode: "Your referral code",
    copyReferralCode: "Copy referral code",
    copyReferralLink: "Copy invitation link",
    shareReferralLink: "Share invitation link",
    referralLinkCopied: "Telegram invitation link copied.",
    referralShareFailed: "Unable to share the invitation link.",
    referralCodeUnavailable: "Your referral code is not available.",
    totalInvited: "Friends invited",
    pendingReferrals: "Pending",
    qualifiedReferrals: "Qualified",
    rewardedReferrals: "Rewarded",
    referralRewardsEarned: "Referral rewards earned",
    rewardsSection: "Promo Rewards",
    rewardsDesc: "Redeem promo codes to earn credits and rewards.",
    promoCode: "Promo code",
    enterPromoCode: "Enter your promo code",
    redeemPromo: "Redeem code",
    redeeming: "Redeeming...",
    promoHistory: "Promo redemption history",
    noPromoHistory: "You have not redeemed any promo codes yet.",
    promoPending: "Pending",
    promoRewarded: "Rewarded",
    promoRejected: "Rejected",
    promoAccepted:
      "Promo code accepted. Complete its qualifying action to receive your reward.",
    promoCopied: "Referral code copied.",
    promoCopyFailed: "Unable to copy the referral code.",
    promoInvalid: "Please enter a promo code.",
  },
  am: {
    title: "የእኔ መገለጫ",
    subtitle: "የTENKIR BINGO አካውንትዎን ያስተዳድሩ።",
    edit: "አርትዕ",
    cancel: "ሰርዝ",
    save: "ለውጦችን አስቀምጥ",
    saving: "በማስቀመጥ ላይ...",
    tryAgain: "እንደገና ይሞክሩ",
    closeModal: "ዝጋ",
    firstName: "የመጀመሪያ ስም",
    lastName: "የአባት ስም",
    phoneNumber: "ስልክ ቁጥር",
    expandAll: "ሁሉንም ክፈት",
    collapseAll: "ሁሉንም ዝጋ",
    expandSection: "ክፍሉን ክፈት",
    collapseSection: "ክፍሉን ዝጋ",
    myWallets: "የእኔ ቦርሳዎች",
    mainWallet: "ዋና ቦርሳ",
    playWallet: "የጨዋታ ቦርሳ",
    realMoney: "የእውነተኛ ገንዘብ ቀሪ ሂሳብ",
    promoCredits: "የማስተዋወቂያ ክሬዲቶች",
    manageDeposits: "ተቀማጭ እና ማውጣትን ያስተዳድሩ",
    gameStats: "የጨዋታ ስታቲስቲክስዬ",
    cardsBought: "የተገዙ ካርዶች",
    winningCards: "አሸናፊ ካርዶች",
    prizesWon: "የተሸለሙ ሽልማቶች",
    officialAccounts: "ኦፊሴላዊ የተቀማጭ አካውንቶች",
    officialAccountsDesc:
      "እነዚህ TENKIR BINGO ያወጣቸው የነቁ የክፍያ አካውንቶች ናቸው። ገንዘብ ከመላክዎ በፊት ሁልጊዜ የአካውንት ዝርዝሮቹን ያረጋግጡ።",
    noAccounts: "በአሁኑ ጊዜ ምንም የክፍያ አካውንቶች አይገኙም።",
    noAccountsHint: "እባክዎ በኋላ እንደገና ይመልከቱ።",
    telebirr: "ቴሌብር",
    cbeMobile: "የኢትዮጵያ ንግድ ባንክ ሞባይል ባንኪንግ",
    available: "ይገኛል",
    accountName: "የአካውንት ስም",
    accountNumber: "የአካውንት ቁጥር",
    copyAccountNumber: "የአካውንት ቁጥር ቅዳ",
    goToWallet: "ለማስገባት ወደ ቦርሳ ይሂዱ",
    accountInfo: "የአካውንት መረጃ",
    telegramId: "የቴሌግራም መለያ",
    phone: "ስልክ",
    language: "ቋንቋ",
    memberSince: "አባል ከሆነበት",
    notProvided: "አልቀረበም",
    amharic: "አማርኛ",
    english: "እንግሊዝኛ",
    telegramPlayer: "የቴሌግራም ተጫዋች",
    tenkirPlayer: "የTENKIR ተጫዋች",
    helpInfo: "እርዳታ እና መረጃ",
    howToPlay: "እንዴት እንደሚጫወቱ",
    howToPlayDesc: "መሠረታዊ የTENKIR BINGO ደንቦችን ይማሩ።",
    howToWin: "እንዴት እንደሚያሸንፉ",
    howToWinDesc: "የማሸነፊያ ቅርጾችን እና ሽልማቶችን ይረዱ።",
    gameRules: "የጨዋታ ደንቦች እና ፍትሃዊ ጨዋታ",
    gameRulesDesc: "ደንቦቹን እና የጨዋታ ፖሊሲዎችን ያንብቡ።",
    faq: "በተደጋጋሚ የሚነሱ ጥያቄዎች",
    faqDesc: "ለተለመዱ የተጫዋች ጥያቄዎች መልሶች።",
    paymentsHelp: "የክፍያ እና ቦርሳ እርዳታ",
    paymentsHelpDesc: "ተቀቀማጮች፣ ማውጣቶች እና ግብይቶች።",
    prefsSupport: "ምርጫዎች እና ድጋፍ",
    languageSettings: "የቋንቋ ቅንብሮች",
    languageSettingsDesc: "የእንግሊዝኛ ወይም የአማርኛ ምርጫዎን ያስተዳድሩ።",
    notifications: "ማሳወቂያዎች",
    notificationsDesc: "የሚቀበሉትን ማሳወቂያዎች ይመልከቱ እና ያስተዳድሩ።",
    accountSettings: "የአካውንት ቅንብሮች",
    accountSettingsDesc: "የግል የአካውንት መረጃዎን ያስተዳድሩ።",
    contactSupport: "ድጋፍን ያግኙ",
    contactSupportDesc: "በአካውንትዎ ላይ እርዳታ ያግኙ።",
    version: "TENKIR BINGO · ስሪት 1.0",
    playResponsibly: "በኃላፊነት ይጫወቱ። ኦፊሴላዊ የጨዋታ ደንቦችን ይከተሉ።",
    profileUpdated: "መገለጫዎ ተሻሽሏል።",
    accountCopied: "የአካውንት ቁጥር ተቀድቷል።",
    unableToLoad: "መገለጫዎን መጫን አልተቻለም።",
    unableToSave: "መገለጫዎን ማስቀመጥ አልተቻለም።",
    copyFailed: "የአካውንት ቁጥሩን መቅዳት አልተቻለም።",
    referralsSection: "ግብዣዎች",
    referralsDesc: "ጓደኞችዎን ይጋብዙ እና ሲጫወቱ ሽልማት ያግኙ።",
    yourReferralCode: "የእርስዎ የግብዣ ኮድ",
    copyReferralCode: "የግብዣ ኮድ ቅዳ",
    copyReferralLink: "የግብዣ ሊንኩን ቅዳ",
    shareReferralLink: "የግብዣ ሊንኩን አጋራ",
    referralLinkCopied: "የቴሌግራም ግብዣ ሊንክ ተቀድቷል።",
    referralShareFailed: "የግብዣ ሊንኩን ማጋራት አልተቻለም።",
    referralCodeUnavailable: "የግብዣ ኮድዎ አልተገኘም።",
    totalInvited: "የተጋበዙ ጓደኞች",
    pendingReferrals: "በመጠባበቅ ላይ",
    qualifiedReferrals: "ብቁ የሆኑ",
    rewardedReferrals: "ሽልማት የተከፈላቸው",
    referralRewardsEarned: "የተገኙ የግብዣ ሽልማቶች",
    rewardsSection: "የማስተዋወቂያ ሽልማቶች",
    rewardsDesc: "ክሬዲቶችን እና ሽልማቶችን ለማግኘት የማስተዋወቂያ ኮዶችን ይጠቀሙ።",
    promoCode: "የማስተዋወቂያ ኮድ",
    enterPromoCode: "የማስተዋወቂያ ኮድዎን ያስገቡ",
    redeemPromo: "ኮዱን ይጠቀሙ",
    redeeming: "በመጠቀም ላይ...",
    promoHistory: "የማስተዋወቂያ ኮድ ታሪክ",
    noPromoHistory: "እስካሁን ምንም የማስተዋወቂያ ኮድ አልተጠቀሙም።",
    promoPending: "በመጠባበቅ ላይ",
    promoRewarded: "ሽልማት ተከፍሏል",
    promoRejected: "ውድቅ ተደርጓል",
    promoAccepted:
      "የማስተዋወቂያ ኮዱ ተቀባይነት አግኝቷል። ሽልማቱን ለማግኘት ብቁ የሚያደርገውን ተግባር ያጠናቅቁ።",
    promoCopied: "የግብዣ ኮዱ ተቀድቷል።",
    promoCopyFailed: "የግብዣ ኮዱን መቅዳት አልተቻለም።",
    promoInvalid: "እባክዎ የማስተዋወቂያ ኮድ ያስገቡ።",
  },
} as const;

// ─────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────
function formatMoney(value: string | number) {
  return `${Number(value).toLocaleString("en-ET", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ETB`;
}

function formatDate(value: string, language: "en" | "am") {
  return new Date(value).toLocaleDateString(
    language === "am" ? "am-ET" : "en-ET",
    { dateStyle: "medium" },
  );
}

function CollapsibleSection({
  title,
  icon: Icon,
  badge,
  open,
  onToggle,
  expandLabel,
  collapseLabel,
  children,
}: {
  title: string;
  icon: React.ElementType;
  badge?: string | number | null;
  open: boolean;
  onToggle: () => void;
  expandLabel: string;
  collapseLabel: string;
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-white/10 bg-slate-900/70">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-label={open ? collapseLabel : expandLabel}
        className="flex w-full items-center gap-3 p-3 text-left transition hover:bg-white/5"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-400">
          <Icon size={18} />
        </span>

        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-white">
            {title}
          </span>
        </span>

        {badge !== undefined && badge !== null && badge !== "" && (
          <span className="shrink-0 rounded-full bg-white/5 px-2.5 py-0.5 text-[10px] font-medium text-slate-300">
            {badge}
          </span>
        )}

        <ChevronDown
          size={18}
          className={`shrink-0 text-slate-400 transition-transform duration-200 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && <div className="border-t border-white/10 p-3">{children}</div>}
    </section>
  );
}

function MenuLink({
  href,
  icon: Icon,
  title,
  description,
}: {
  href: string;
  icon: React.ElementType;
  title: string;
  description: string;
}) {
  return (
    <Link
      href={href}
      className="flex items-center gap-3 rounded-xl p-2.5 transition hover:bg-white/5"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-400">
        <Icon size={18} />
      </span>

      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-white">{title}</span>
        <span className="block text-xs text-slate-400">{description}</span>
      </span>

      <ChevronRight size={18} className="text-slate-500" />
    </Link>
  );
}

function PopupButton({
  icon: Icon,
  title,
  description,
  onClick,
}: {
  icon: React.ElementType;
  title: string;
  description: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition hover:bg-white/5"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-400">
        <Icon size={18} />
      </span>

      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-white">{title}</span>
        <span className="block text-xs text-slate-400">{description}</span>
      </span>

      <ChevronRight size={18} className="text-slate-500" />
    </button>
  );
}

// ─────────────────────────────────────────────────────────────
// Section keys
// ─────────────────────────────────────────────────────────────
const SECTION_KEYS = [
  "wallets",
  "referrals",
  "rewards",
  "stats",
  "accounts",
  "accountInfo",
  "help",
  "prefs",
] as const;

type SectionKey = (typeof SECTION_KEYS)[number];

export default function ProfilePage() {
  const router = useRouter();

  const { language } = usePlayerLanguage();
  const t = translations[language];
  const help = helpContent[language];
  const prefs = prefsContent[language];

  const [profile, setProfile] = useState<Profile | null>(null);
  const [statistics, setStatistics] = useState<Statistics | null>(null);
  const [accounts, setAccounts] = useState<PaymentAccount[]>([]);
  const [growth, setGrowth] = useState<GrowthData | null>(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [editing, setEditing] = useState(false);

  const [promoInput, setPromoInput] = useState("");
  const [redeemingPromo, setRedeemingPromo] = useState(false);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");

  const [helpTopic, setHelpTopic] = useState<HelpTopicKey | null>(null);
  const [prefsTopic, setPrefsTopic] = useState<PrefsTopicKey | null>(null);

  const closeModal = useCallback(() => {
    setHelpTopic(null);
    setPrefsTopic(null);
  }, []);

  const activeModal = helpTopic
    ? help[helpTopic]
    : prefsTopic
      ? prefs[prefsTopic]
      : null;

  const [openSections, setOpenSections] = useState<Record<SectionKey, boolean>>(
    {
      wallets: true,
      referrals: false,
      rewards: false,
      stats: false,
      accounts: false,
      accountInfo: false,
      help: false,
      prefs: false,
    },
  );

  const toggleSection = useCallback((key: SectionKey) => {
    setOpenSections((current) => ({ ...current, [key]: !current[key] }));
  }, []);

  const allOpen = useMemo(
    () => SECTION_KEYS.every((key) => openSections[key]),
    [openSections],
  );

  const toggleAllSections = useCallback(() => {
    const target = !allOpen;
    setOpenSections(() => {
      const next = {} as Record<SectionKey, boolean>;
      for (const key of SECTION_KEYS) next[key] = target;
      return next;
    });
  }, [allOpen]);

  useEffect(() => {
    if (!helpTopic && !prefsTopic) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeModal();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [helpTopic, prefsTopic, closeModal]);

  useEffect(() => {
    if (!helpTopic && !prefsTopic) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [helpTopic, prefsTopic]);

  const applyCache = useCallback((cached: CacheShape) => {
    setProfile(cached.profile);
    setStatistics(cached.statistics);
    setAccounts(cached.accounts);
    setGrowth(cached.growth);
    setFirstName(cached.profile.firstName ?? "");
    setLastName(cached.profile.lastName ?? "");
    setPhoneNumber(cached.profile.phoneNumber ?? "");
  }, []);

  const loadProfile = useCallback(
    async (silent = false) => {
      if (!silent) setError("");

      try {
        const [profileResponse, accountResponse, growthResponse] =
          await Promise.all([
            fetch("/api/player/profile", {
              cache: "no-store",
              credentials: "include",
              headers: { Accept: "application/json" },
            }),
            fetch("/api/player/payment-accounts", {
              cache: "no-store",
              credentials: "include",
              headers: { Accept: "application/json" },
            }),
            fetch("/api/player/growth", {
              cache: "no-store",
              credentials: "include",
              headers: { Accept: "application/json" },
            }),
          ]);

        if (profileResponse.status === 401) {
          clearPlayerProfileCache();
          router.push("/wallet");
          return;
        }

        if (!profileResponse.ok) {
          throw new Error("Unable to load your profile.");
        }

        const profileData = await profileResponse.json();
        const accountData = accountResponse.ok
          ? await accountResponse.json()
          : { accounts: [] };
        const growthData = growthResponse.ok
          ? await growthResponse.json()
          : null;

        const next: CacheShape = {
          profile: profileData.profile as Profile,
          statistics: profileData.statistics as Statistics | null,
          accounts: accountData.accounts ?? [],
          growth: growthData as GrowthData | null,
        };

        setProfile(next.profile);
        setStatistics(next.statistics);
        setAccounts(next.accounts);
        setGrowth(next.growth);
        setFirstName(next.profile.firstName ?? "");
        setLastName(next.profile.lastName ?? "");
        setPhoneNumber(next.profile.phoneNumber ?? "");

        setPlayerProfileCache(next);
      } catch (err) {
        if (!silent) {
          setError(err instanceof Error ? err.message : "Something went wrong.");
        }
      }
    },
    [router],
  );

  useEffect(() => {
    const cached = getPlayerProfileCache<CacheShape>();

    if (cached) {
      applyCache(cached);
      void loadProfile(true);
      return;
    }

    void loadProfile();
  }, [applyCache, loadProfile]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/player/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ firstName, lastName, phoneNumber }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error ?? t.unableToSave);
      }

      setProfile((current) => {
        if (!current) return current;
        const updated = {
          ...current,
          firstName: data.profile.firstName,
          lastName: data.profile.lastName,
          phoneNumber: data.profile.phoneNumber,
        };
        const cached = getPlayerProfileCache<CacheShape>();
        if (cached) setPlayerProfileCache({ ...cached, profile: updated });
        return updated;
      });

      setEditing(false);
      setSuccess(t.profileUpdated);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.unableToSave);
    } finally {
      setSaving(false);
    }
  }

  async function copyAccount(number: string) {
    try {
      await navigator.clipboard.writeText(number);
      setSuccess(t.accountCopied);
    } catch {
      setError(t.copyFailed);
    }
  }

  async function copyReferralLink() {
    const code = growth?.referral.code;

    if (!code) {
      setError(t.referralCodeUnavailable);
      return;
    }

    const referralLink = `https://t.me/tenkir_bingo_bot?startapp=ref_${code}`;

    try {
      await navigator.clipboard.writeText(referralLink);
      setSuccess(t.referralLinkCopied);
      setError("");
    } catch {
      setError(t.promoCopyFailed);
    }
  }

  async function shareReferralLink() {
    const code = growth?.referral.code;

    if (!code) {
      setError(t.referralCodeUnavailable);
      return;
    }

    const referralLink = `https://t.me/tenkir_bingo_bot?startapp=ref_${code}`;

    try {
      if (navigator.share) {
        await navigator.share({
          title: "TENKIR BINGO",
          text: "Join me on TENKIR BINGO! Use my referral link to get started.",
          url: referralLink,
        });
      } else {
        await navigator.clipboard.writeText(referralLink);
        setSuccess(t.referralLinkCopied);
      }

      setError("");
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return;
      }

      setError(t.referralShareFailed);
    }
  }

  async function redeemPromo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const code = promoInput.trim();

    if (!code) {
      setError(t.promoInvalid);
      return;
    }

    setRedeemingPromo(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/player/promotions/redeem", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error ?? t.unableToSave);
      }

      setPromoInput("");
      setSuccess(data.message ?? t.promoAccepted);

      const growthResponse = await fetch("/api/player/growth", {
        cache: "no-store",
      });

      if (growthResponse.ok) {
        const growthData = await growthResponse.json();
        setGrowth(growthData as GrowthData);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t.unableToSave);
    } finally {
      setRedeemingPromo(false);
    }
  }

  const displayName = useMemo(
    () =>
      [profile?.firstName, profile?.lastName].filter(Boolean).join(" ") ||
      profile?.telegramUsername ||
      t.tenkirPlayer,
    [profile?.firstName, profile?.lastName, profile?.telegramUsername, t.tenkirPlayer],
  );

  const mainWallet = useMemo(
    () => profile?.wallets.find((wallet) => wallet.type === "MAIN"),
    [profile?.wallets],
  );

  const playWallet = useMemo(
    () => profile?.wallets.find((wallet) => wallet.type === "PLAY"),
    [profile?.wallets],
  );

  // Only block the UI when there is no cached/loaded profile AND an error.
  

  return (
    <main className="mx-auto w-full max-w-2xl space-y-3 pb-6">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">{t.title}</h1>
          <p className="mt-0.5 text-xs text-slate-400">{t.subtitle}</p>
        </div>

        <PlayerLanguageSwitcher />
      </header>

      {error && (
        <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-2.5 text-xs text-red-300">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-2.5 text-xs text-emerald-300">
          {success}
        </div>
      )}

      {/* Player identity */}
      {profile ? (
        <section className="rounded-2xl border border-white/10 bg-gradient-to-br from-indigo-950 to-slate-900 p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-indigo-400/30 bg-indigo-500/20 text-indigo-300">
              <UserRound size={26} />
            </div>

            <div className="min-w-0 flex-1">
              <h2 className="truncate text-base font-bold text-white">
                {displayName}
              </h2>
              <p className="truncate text-xs text-slate-400">
                {profile.telegramUsername
                  ? `@${profile.telegramUsername}`
                  : t.telegramPlayer}
              </p>
              <span className="mt-1.5 inline-flex rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[10px] text-emerald-400">
                {profile.status}
              </span>
            </div>

            <button
              onClick={() => {
                setEditing((value) => !value);
                setError("");
                setSuccess("");
              }}
              className="rounded-xl border border-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/5"
            >
              {editing ? t.cancel : t.edit}
            </button>
          </div>

          {editing && (
            <form
              onSubmit={saveProfile}
              className="mt-4 space-y-2.5 border-t border-white/10 pt-4"
            >
              <label className="block text-xs text-slate-400">
                {t.firstName}
                <input
                  value={firstName}
                  onChange={(event) => setFirstName(event.target.value)}
                  maxLength={100}
                  className="mt-1 w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                />
              </label>

              <label className="block text-xs text-slate-400">
                {t.lastName}
                <input
                  value={lastName}
                  onChange={(event) => setLastName(event.target.value)}
                  maxLength={100}
                  className="mt-1 w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                />
              </label>

              <label className="block text-xs text-slate-400">
                {t.phoneNumber}
                <input
                  type="tel"
                  value={phoneNumber}
                  onChange={(event) => setPhoneNumber(event.target.value)}
                  maxLength={30}
                  placeholder="+251..."
                  className="mt-1 w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                />
              </label>

              <button
                type="submit"
                disabled={saving}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              >
                {saving ? (
                  <LoaderCircle size={16} className="animate-spin" />
                ) : (
                  <Save size={16} />
                )}
                {saving ? t.saving : t.save}
              </button>
            </form>
          )}
        </section>
      ) : (
        <section className="h-24 animate-pulse rounded-2xl border border-white/10 bg-slate-900/70" />
      )}

      {/* Expand / collapse all */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={toggleAllSections}
          className="flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-1 text-xs font-medium text-slate-300 transition hover:bg-white/5"
        >
          <ChevronsUpDown size={14} />
          {allOpen ? t.collapseAll : t.expandAll}
        </button>
      </div>

      {/* Wallet balances */}
      <CollapsibleSection
        title={t.myWallets}
        icon={Wallet}
        badge={formatMoney(mainWallet?.balance ?? "0")}
        open={openSections.wallets}
        onToggle={() => toggleSection("wallets")}
        expandLabel={t.expandSection}
        collapseLabel={t.collapseSection}
      >
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3">
            <p className="text-xs text-slate-400">{t.mainWallet}</p>
            <p className="mt-1.5 text-lg font-bold text-white">
              {formatMoney(mainWallet?.balance ?? "0")}
            </p>
            <p className="mt-0.5 text-[11px] text-emerald-400">{t.realMoney}</p>
          </div>

          <div className="rounded-xl border border-indigo-500/20 bg-indigo-500/5 p-3">
            <p className="text-xs text-slate-400">{t.playWallet}</p>
            <p className="mt-1.5 text-lg font-bold text-white">
              {formatMoney(playWallet?.balance ?? "0")}
            </p>
            <p className="mt-0.5 text-[11px] text-indigo-400">
              {t.promoCredits}
            </p>
          </div>
        </div>

        <Link
          href="/wallet"
          className="mt-2.5 flex items-center justify-between rounded-xl bg-white/5 p-2.5 text-sm text-white hover:bg-white/10"
        >
          {t.manageDeposits}
          <ChevronRight size={18} />
        </Link>
      </CollapsibleSection>

      {/* Referrals */}
      <CollapsibleSection
        title={t.referralsSection}
        icon={Users}
        badge={growth?.referral.code ?? null}
        open={openSections.referrals}
        onToggle={() => toggleSection("referrals")}
        expandLabel={t.expandSection}
        collapseLabel={t.collapseSection}
      >
        <div className="space-y-3">
          <div className="flex items-start gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-400">
              <Users size={18} />
            </span>

            <div>
              <p className="text-sm font-medium text-white">
                {t.referralsSection}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                {t.referralsDesc}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-indigo-500/20 bg-indigo-500/5 p-3">
            <p className="text-xs text-slate-400">{t.yourReferralCode}</p>

            <div className="mt-1.5 flex items-center gap-2">
              <p className="min-w-0 flex-1 break-all font-mono text-base font-bold tracking-wider text-white">
                {growth?.referral.code ?? "—"}
              </p>
            </div>

            <div className="mt-2.5 rounded-lg border border-white/10 bg-slate-950/70 p-2.5">
              <p className="text-[11px] text-slate-400">
                {t.copyReferralLink}
              </p>

              <p className="mt-1.5 break-all text-[11px] leading-relaxed text-indigo-300">
                {growth?.referral.code
                  ? `https://t.me/tenkir_bingo_bot?startapp=ref_${growth.referral.code}`
                  : "—"}
              </p>
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void copyReferralLink()}
                disabled={!growth?.referral.code}
                className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Copy size={15} />
                {t.copyReferralLink}
              </button>

              <button
                type="button"
                onClick={() => void shareReferralLink()}
                disabled={!growth?.referral.code}
                className="flex items-center justify-center gap-2 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3 py-2.5 text-xs font-semibold text-indigo-300 transition hover:bg-indigo-500/20 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Share2 size={15} />
                {t.shareReferralLink}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-xl bg-white/5 p-2.5 text-center">
              <Users className="mx-auto text-indigo-400" size={18} />
              <p className="mt-1.5 text-base font-bold text-white">
                {growth?.referral.totalInvited ?? 0}
              </p>
              <p className="text-[10px] text-slate-400">{t.totalInvited}</p>
            </div>

            <div className="rounded-xl bg-white/5 p-2.5 text-center">
              <LoaderCircle className="mx-auto text-amber-400" size={18} />
              <p className="mt-1.5 text-base font-bold text-white">
                {growth?.referral.pending ?? 0}
              </p>
              <p className="text-[10px] text-slate-400">
                {t.pendingReferrals}
              </p>
            </div>

            <div className="rounded-xl bg-white/5 p-2.5 text-center">
              <ShieldCheck className="mx-auto text-sky-400" size={18} />
              <p className="mt-1.5 text-base font-bold text-white">
                {growth?.referral.qualified ?? 0}
              </p>
              <p className="text-[10px] text-slate-400">
                {t.qualifiedReferrals}
              </p>
            </div>

            <div className="rounded-xl bg-white/5 p-2.5 text-center">
              <Trophy className="mx-auto text-emerald-400" size={18} />
              <p className="mt-1.5 text-base font-bold text-white">
                {growth?.referral.rewarded ?? 0}
              </p>
              <p className="text-[10px] text-slate-400">
                {t.rewardedReferrals}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-2.5">
            <div className="flex items-center gap-2">
              <Gift size={18} className="text-emerald-400" />
              <p className="text-xs text-slate-300">
                {t.referralRewardsEarned}
              </p>
            </div>

            <p className="text-sm font-bold text-emerald-300">
              {formatMoney(growth?.referral.totalRewardsEarned ?? "0")}
            </p>
          </div>
        </div>
      </CollapsibleSection>

      {/* Promo Rewards */}
      <CollapsibleSection
        title={t.rewardsSection}
        icon={Gift}
        badge={growth?.promoStats.totalRedemptions ?? 0}
        open={openSections.rewards}
        onToggle={() => toggleSection("rewards")}
        expandLabel={t.expandSection}
        collapseLabel={t.collapseSection}
      >
        <div className="space-y-3">
          <div className="flex items-start gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-400">
              <Gift size={18} />
            </span>

            <div>
              <p className="text-sm font-medium text-white">
                {t.rewardsSection}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                {t.rewardsDesc}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-indigo-500/20 bg-indigo-500/5 p-3">
            <h3 className="text-sm font-semibold text-white">
              {t.promoCode}
            </h3>

            <form onSubmit={redeemPromo} className="mt-2.5 space-y-2">
              <input
                value={promoInput}
                onChange={(event) => setPromoInput(event.target.value)}
                maxLength={40}
                autoCapitalize="characters"
                autoComplete="off"
                placeholder={t.enterPromoCode}
                disabled={redeemingPromo}
                className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2.5 text-sm uppercase text-white outline-none placeholder:normal-case placeholder:text-slate-500 focus:border-indigo-500 disabled:opacity-50"
              />

              <button
                type="submit"
                disabled={redeemingPromo || !promoInput.trim()}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {redeemingPromo && (
                  <LoaderCircle size={16} className="animate-spin" />
                )}
                {redeemingPromo ? t.redeeming : t.redeemPromo}
              </button>
            </form>
          </div>

          <div className="border-t border-white/10 pt-3">
            <h3 className="mb-2.5 text-sm font-semibold text-white">
              {t.promoHistory}
            </h3>

            {!growth?.promoRedemptions.length ? (
              <p className="rounded-xl bg-white/5 p-3 text-center text-xs text-slate-400">
                {t.noPromoHistory}
              </p>
            ) : (
              <div className="space-y-2">
                {growth.promoRedemptions.map((redemption, index) => {
                  const statusLabel =
                    redemption.status === "REWARDED"
                      ? t.promoRewarded
                      : redemption.status === "REJECTED"
                        ? t.promoRejected
                        : t.promoPending;

                  const statusClass =
                    redemption.status === "REWARDED"
                      ? "bg-emerald-500/10 text-emerald-400"
                      : redemption.status === "REJECTED"
                        ? "bg-red-500/10 text-red-400"
                        : "bg-amber-500/10 text-amber-400";

                  return (
                    <div
                      key={`${redemption.code}-${redemption.redeemedAt}-${index}`}
                      className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.03] p-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">
                          {redemption.code}
                        </p>

                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {formatDate(redemption.redeemedAt, language)}
                        </p>

                        {redemption.rewardAmount && (
                          <p className="mt-0.5 text-xs text-slate-300">
                            {formatMoney(redemption.rewardAmount)}
                            {redemption.walletType
                              ? ` · ${redemption.walletType}`
                              : ""}
                          </p>
                        )}
                      </div>

                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-medium ${statusClass}`}
                      >
                        {statusLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </CollapsibleSection>

      {/* Statistics */}
      <CollapsibleSection
        title={t.gameStats}
        icon={Ticket}
        badge={statistics?.cardsPurchased ?? 0}
        open={openSections.stats}
        onToggle={() => toggleSection("stats")}
        expandLabel={t.expandSection}
        collapseLabel={t.collapseSection}
      >
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-white/5 p-2.5 text-center">
            <Ticket className="mx-auto text-indigo-400" size={18} />
            <p className="mt-1.5 text-base font-bold text-white">
              {statistics?.cardsPurchased ?? 0}
            </p>
            <p className="text-[10px] text-slate-400">{t.cardsBought}</p>
          </div>

          <div className="rounded-xl bg-white/5 p-2.5 text-center">
            <Trophy className="mx-auto text-amber-400" size={18} />
            <p className="mt-1.5 text-base font-bold text-white">
              {statistics?.winningCards ?? 0}
            </p>
            <p className="text-[10px] text-slate-400">{t.winningCards}</p>
          </div>

          <div className="rounded-xl bg-white/5 p-2.5 text-center">
            <Wallet className="mx-auto text-emerald-400" size={18} />
            <p className="mt-1.5 text-sm font-bold text-white">
              {formatMoney(statistics?.totalPrizesWon ?? "0")}
            </p>
            <p className="text-[10px] text-slate-400">{t.prizesWon}</p>
          </div>
        </div>
      </CollapsibleSection>

      {/* Official payment accounts */}
      <CollapsibleSection
        title={t.officialAccounts}
        icon={Landmark}
        badge={accounts.length > 0 ? accounts.length : null}
        open={openSections.accounts}
        onToggle={() => toggleSection("accounts")}
        expandLabel={t.expandSection}
        collapseLabel={t.collapseSection}
      >
        <p className="mb-2.5 text-xs leading-relaxed text-slate-400">
          {t.officialAccountsDesc}
        </p>

        {accounts.length === 0 ? (
          <div className="rounded-xl bg-white/5 p-3 text-center">
            <Landmark className="mx-auto text-slate-500" size={22} />
            <p className="mt-1.5 text-sm text-slate-300">{t.noAccounts}</p>
            <p className="mt-0.5 text-xs text-slate-500">{t.noAccountsHint}</p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {accounts.map((account) => (
              <div
                key={account.method}
                className="rounded-xl border border-white/10 bg-white/[0.03] p-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">
                    {account.method === "TELEBIRR" ? t.telebirr : t.cbeMobile}
                  </span>
                  <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-400">
                    {t.available}
                  </span>
                </div>

                <p className="mt-2.5 text-xs text-slate-400">{t.accountName}</p>
                <p className="text-sm font-medium text-white">
                  {account.accountName}
                </p>

                <p className="mt-2.5 text-xs text-slate-400">
                  {t.accountNumber}
                </p>
                <div className="flex items-center justify-between gap-2">
                  <p className="break-all text-sm font-semibold text-white">
                    {account.accountNumber}
                  </p>
                  <button
                    type="button"
                    onClick={() => void copyAccount(account.accountNumber)}
                    className="shrink-0 rounded-lg bg-white/10 p-2 text-slate-300 hover:bg-white/20"
                    aria-label={t.copyAccountNumber}
                  >
                    <Copy size={15} />
                  </button>
                </div>

                {account.instructions && (
                  <p className="mt-2.5 whitespace-pre-wrap text-xs leading-relaxed text-slate-400">
                    {account.instructions}
                  </p>
                )}

                <Link
                  href="/wallet"
                  className="mt-2.5 flex items-center justify-center rounded-lg bg-indigo-600/20 py-2 text-xs font-semibold text-indigo-300 hover:bg-indigo-600/30"
                >
                  {t.goToWallet}
                </Link>
              </div>
            ))}
          </div>
        )}
      </CollapsibleSection>

      {/* Account information */}
      <CollapsibleSection
        title={t.accountInfo}
        icon={UserRound}
        open={openSections.accountInfo}
        onToggle={() => toggleSection("accountInfo")}
        expandLabel={t.expandSection}
        collapseLabel={t.collapseSection}
      >
        {profile ? (
          <div className="space-y-2.5 text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-slate-400">{t.telegramId}</span>
              <span className="break-all text-right text-slate-200">
                {profile.telegramUserId}
              </span>
            </div>

            <div className="flex justify-between gap-3">
              <span className="text-slate-400">{t.phone}</span>
              <span className="text-right text-slate-200">
                {profile.phoneNumber || t.notProvided}
              </span>
            </div>

            <div className="flex justify-between gap-3">
              <span className="text-slate-400">{t.language}</span>
              <span className="text-slate-200">
                {language === "am" ? t.amharic : t.english}
              </span>
            </div>

            <div className="flex justify-between gap-3">
              <span className="text-slate-400">{t.memberSince}</span>
              <span className="text-right text-slate-200">
                {formatDate(profile.createdAt, language)}
              </span>
            </div>
          </div>
        ) : (
          <div className="h-20 animate-pulse rounded-xl bg-white/5" />
        )}
      </CollapsibleSection>

      {/* Help center */}
      <CollapsibleSection
        title={t.helpInfo}
        icon={CircleHelp}
        open={openSections.help}
        onToggle={() => toggleSection("help")}
        expandLabel={t.expandSection}
        collapseLabel={t.collapseSection}
      >
        <div className="divide-y divide-white/5">
          <PopupButton
            icon={BookOpen}
            title={t.howToPlay}
            description={t.howToPlayDesc}
            onClick={() => setHelpTopic("howToPlay")}
          />
          <PopupButton
            icon={Trophy}
            title={t.howToWin}
            description={t.howToWinDesc}
            onClick={() => setHelpTopic("howToWin")}
          />
          <PopupButton
            icon={ShieldCheck}
            title={t.gameRules}
            description={t.gameRulesDesc}
            onClick={() => setHelpTopic("rules")}
          />
          <PopupButton
            icon={CircleHelp}
            title={t.faq}
            description={t.faqDesc}
            onClick={() => setHelpTopic("faq")}
          />
          <PopupButton
            icon={CreditCard}
            title={t.paymentsHelp}
            description={t.paymentsHelpDesc}
            onClick={() => setHelpTopic("payments")}
          />
        </div>
      </CollapsibleSection>

      {/* Preferences */}
      <CollapsibleSection
        title={t.prefsSupport}
        icon={Settings}
        open={openSections.prefs}
        onToggle={() => toggleSection("prefs")}
        expandLabel={t.expandSection}
        collapseLabel={t.collapseSection}
      >
        <div className="divide-y divide-white/5">
          <div className="flex items-center gap-3 rounded-xl p-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-400">
              <Languages size={18} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-white">
                {t.languageSettings}
              </p>
              <p className="text-xs text-slate-400">
                {t.languageSettingsDesc}
              </p>
            </div>
            <PlayerLanguageSwitcher />
          </div>

          <PopupButton
            icon={Bell}
            title={t.notifications}
            description={t.notificationsDesc}
            onClick={() => setPrefsTopic("notifications")}
          />
          <PopupButton
            icon={Settings}
            title={t.accountSettings}
            description={t.accountSettingsDesc}
            onClick={() => setPrefsTopic("accountSettings")}
          />
          <PopupButton
            icon={Headset}
            title={t.contactSupport}
            description={t.contactSupportDesc}
            onClick={() => setPrefsTopic("contactSupport")}
          />
        </div>
      </CollapsibleSection>

      <div className="rounded-xl border border-white/10 bg-slate-900/50 p-3 text-center">
        <p className="text-xs text-slate-500">{t.version}</p>
        <p className="mt-0.5 text-[11px] text-slate-600">{t.playResponsibly}</p>
      </div>

      {/* Shared popup / modal */}
      {activeModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="popup-modal-title"
          onClick={closeModal}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-900 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/10 p-3">
              <h2
                id="popup-modal-title"
                className="min-w-0 truncate text-base font-bold text-white"
              >
                {activeModal.title}
              </h2>

              <button
                type="button"
                onClick={closeModal}
                aria-label={t.closeModal}
                className="shrink-0 rounded-lg bg-white/5 p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              {helpTopic === "howToWin" && (
                <div className="mb-3 overflow-hidden rounded-xl border border-amber-400/20 bg-slate-950">
                  <img
                    src="/images/how-to-win-bingo.png"
                    alt="Bingo card with a completed winning line and a trophy"
                    className="block h-auto w-full object-cover"
                    loading="lazy"
                  />
                  <p className="px-3 py-1.5 text-center text-xs text-amber-200">
                    Complete the pattern shown for the round to win.
                  </p>
                </div>
              )}
              {activeModal.intro && (
                <p className="mb-2.5 text-sm leading-relaxed text-slate-300">
                  {activeModal.intro}
                </p>
              )}

              {activeModal.bullets && activeModal.bullets.length > 0 && (
                <ul className="space-y-1.5">
                  {activeModal.bullets.map((item, index) => (
                    <li
                      key={index}
                      className="flex gap-2 text-sm leading-relaxed text-slate-300"
                    >
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              )}

              {activeModal.faqs && activeModal.faqs.length > 0 && (
                <div className="space-y-2.5">
                  {activeModal.faqs.map((item, index) => (
                    <div
                      key={index}
                      className="rounded-xl border border-white/5 bg-white/[0.03] p-3"
                    >
                      <p className="text-sm font-semibold text-white">
                        {item.q}
                      </p>
                      <p className="mt-0.5 text-sm leading-relaxed text-slate-300">
                        {item.a}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="border-t border-white/10 p-3">
              <button
                type="button"
                onClick={closeModal}
                className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500"
              >
                {t.closeModal}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}