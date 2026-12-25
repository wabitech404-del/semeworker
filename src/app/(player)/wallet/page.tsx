
"use client";

import {
 useCallback,
 useEffect,
 useRef,
 useState,
} from "react";
import {
 ArrowDownLeft,
 ArrowUpRight,
 Wallet,
 RefreshCw,
 Clock,
 CheckCircle2,
 AlertCircle,
 Copy,
 CreditCard,
 History,
 Loader2,
 ChevronRight,
 X,
} from "lucide-react";

// relative import (up 3 from src/app/(player)/wallet)
import { usePlayerLanguage } from "../../../hooks/use-player-language";
import {
 getPlayerWalletCache,
 setPlayerWalletCache,
} from "@/lib/player-wallet-cache";

type PaymentMethod = "TELEBIRR" | "CBE";

type WalletData = {
 id: string;
 type: "PLAY" | "MAIN";
 currency: string;
 balance: string;
 reservedAmount: string;
 availableBalance: string;
 status: string;
 updatedAt: string;
};

type PaymentAccount = {
 method: PaymentMethod;
 accountName: string;
 accountNumber: string;
 instructions: string;
 verificationMode: string;
};

type Transaction = {
 id: string;
 type: string;
 amount: string;
 balanceBefore: string;
 balanceAfter: string;
 description: string | null;
 reference: string | null;
 createdAt: string;
 wallet: {
 type: "PLAY" | "MAIN";
 };
};

type Deposit = {
 id: string;
 method: PaymentMethod;
 amount: string;
 transactionRef: string;
 status: string;
 rejectionReason: string | null;
 submittedAt: string;
 reviewedAt: string | null;
};

type Withdrawal = {
 id: string;
 method: PaymentMethod;
 amount: string;
 destination: string;
 status: string;
 rejectionReason: string | null;
 requestedAt: string;
 completedAt: string | null;
};

type WalletResponse = {
 wallets: {
 play: WalletData;
 main: WalletData;
 };
 totals: {
 combinedBalance: string;
 combinedAvailable: string;
 };
 transactions: Transaction[];
 deposits: Deposit[];
 withdrawals: Withdrawal[];
 paymentAccounts: PaymentAccount[];
 serverTime: string;
};

type Tab =
 | "overview"
 | "deposit"
 | "withdraw"
 | "history";

// ─────────────────────────────────────────────────────────────
// Translations
// ─────────────────────────────────────────────────────────────

const translations = {
 en: {
 manageMoney: "Manage your money",
 title: "My Wallet",
 refreshWallet: "Refresh wallet",

 combinedBalance: "Combined wallet balance",
 etb: "ETB",
 available: "Available:",
 reserved: "Reserved:",

 deposit: "Deposit",
 withdraw: "Withdraw",

 playWallet: "Play Wallet",
 mainWallet: "Main Wallet",

 tabOverview: "Overview",
 tabDeposit: "Deposit",
 tabWithdraw: "Withdraw",
 tabHistory: "History",

 statusApproved: "Approved",
 statusPaid: "Paid",
 statusCompleted: "Completed",
 statusRejected: "Rejected",
 statusFailed: "Failed",
 statusPending: "Pending",
 statusProcessing: "Processing",

 copied: "Copied to clipboard.",
 copyFailed:
 "Unable to copy. Please copy it manually.",
 walletUnavailable: "Wallet unavailable",
 tryAgain: "Try again",
 unableToLoad: "Unable to load wallet.",

 recentTransactions: "Recent transactions",
 viewAll: "View all",
 noTransactions: "No transactions yet",
 noTransactionsDesc:
 "Your wallet activity will appear here.",
 walletInfo: "Wallet information",
 playStatus: "Play Wallet status",
 mainStatus: "Main Wallet status",
 currency: "Currency",

 depositTitle: "Deposit funds",
 depositDesc:
 "Submit your payment details for Finance Admin verification.",
 depositsUnavailableTitle:
 "Deposits are not available yet",
 depositsUnavailableDesc:
 "No payment accounts are currently enabled. Please try again later or contact support.",
 paymentMethod: "Payment method",
 telebirr: "Telebirr",
 cbe: "CBE",
 paymentInstructions: "Payment instructions",
 accountName: "Account name",
 accountNumber: "Account number",
 copyAccount: "Copy account number",
 depositAmount: "Deposit amount (ETB)",
 enterAmount: "Enter amount",
 smsMessage: "Payment confirmation SMS",
 smsPlaceholder:
 "Paste the complete Telebirr or CBE payment confirmation SMS",
 smsHelp:
 "Paste the full confirmation message you received after paying. Do not enter a transaction ID separately.",
 verificationApproved:
 "Payment verified. The deposit has been credited to your Play Wallet.",
 verificationPending:
 "Your deposit request was received and is waiting for verification.",
 verificationManual:
 "Your payment needs manual review. It will not be credited until it is verified.",
 verificationWaiting:
 "Your request was received. We are waiting for the trusted SMS bridge to confirm the payment.",
 submitDeposit: "Verify and submit deposit",

 withdrawTitle: "Withdraw funds",
 withdrawDesc:
 "Withdrawals are made from your Main Wallet only.",
 availableMain: "Available Main Wallet",
 withdrawalMethod: "Withdrawal method",
 withdrawalAmount: "Withdrawal amount (ETB)",
 receivingAccount:
 "Receiving account or phone number",
 receivingAccountPlaceholder:
 "Enter your account or phone number",
 withdrawNote:
 "Your requested amount will be reserved immediately. Finance Admin will process or reject your request.",
 submitWithdraw: "Submit withdrawal request",

 historyTitle: "Transaction history",
 historyDesc:
 "Review your wallet activity and payment requests.",
 walletTransactions: "Wallet transactions",
 noWalletTx: "No wallet transactions found.",
 depositRequests: "Deposit requests",
 noDepositRequests:
 "No deposit requests found.",
 withdrawalRequests: "Withdrawal requests",
 noWithdrawalRequests:
 "No withdrawal requests found.",
 ref: "Ref:",
 reason: "Reason:",

 footerNote:
 "Deposits and withdrawals are subject to administrative verification. Your wallet balance changes only after the relevant financial operation is successfully processed.",

 methodUnavailable:
 "This payment method is currently unavailable.",
 invalidDepositAmount:
 "Enter a valid deposit amount.",
 missingSms:
 "Paste the complete payment confirmation SMS.",
 depositSubmitted:
 "Deposit request submitted successfully.",
 depositFailed:
 "Deposit request failed.",
 invalidWithdrawAmount:
 "Enter a valid withdrawal amount.",
 missingDestination:
 "Enter your receiving account or phone number.",
 insufficientMain:
 "Your available Main Wallet balance is insufficient.",
 withdrawSubmitted:
 "Your withdrawal request was sent successfully.",
 withdrawFailed:
 "Withdrawal request failed.",
 },

 am: {
 manageMoney: "ገንዘብዎን ያስተዳድሩ",
 title: "የእኔ ቦርሳ",
 refreshWallet: "ቦርሳ አድስ",

 combinedBalance: "የተዋሃደ የቦርሳ ቀሪ ሂሳብ",
 etb: "ብር",
 available: "ይገኛል:",
 reserved: "የተያዘ:",

 deposit: "ገንዘብ ማስገባት",
 withdraw: "ገንዘብ ማውጣት",

 playWallet: "የጨዋታ ቦርሳ",
 mainWallet: "ዋና ቦርሳ",

 tabOverview: "አጠቃላይ እይታ",
 tabDeposit: "ማስገባት",
 tabWithdraw: "ማውጣት",
 tabHistory: "ታሪክ",

 statusApproved: "ጸድቋል",
 statusPaid: "ተከፍሏል",
 statusCompleted: "ተጠናቅቋል",
 statusRejected: "ተቀባይነት አላገኘም",
 statusFailed: "አልተሳካም",
 statusPending: "በመጠባበቅ ላይ",
 statusProcessing: "በሂደት ላይ",

 copied: "ወደ ቅንጥብ ሰሌዳ ተቀድቷል።",
 copyFailed:
 "መቅዳት አልተቻለም። እባክዎ በእጅዎ ይቅዱ።",
 walletUnavailable: "ቦርሳው አይገኝም",
 tryAgain: "እንደገና ይሞክሩ",
 unableToLoad:
 "ቦርሳውን መጫን አልተቻለም።",

 recentTransactions: "የቅርብ ጊዜ ግብይቶች",
 viewAll: "ሁሉንም ይመልከቱ",
 noTransactions: "እስካሁን ግብይት የለም",
 noTransactionsDesc:
 "የቦርሳዎ እንቅስቃሴ እዚህ ይታያል።",
 walletInfo: "የቦርሳ መረጃ",
 playStatus: "የጨዋታ ቦርሳ ሁኔታ",
 mainStatus: "የዋና ቦርሳ ሁኔታ",
 currency: "ገንዘብ ዓይነት",

 depositTitle: "ገንዘብ ያስገቡ",
 depositDesc:
 "የክፍያ ዝርዝሮችዎን ለፋይናንስ አስተዳዳሪ ማረጋገጫ ያስገቡ።",
 depositsUnavailableTitle:
 "ተቀማጭ ገንዘብ አሁን አይገኝም",
 depositsUnavailableDesc:
 "በአሁኑ ጊዜ ምንም የክፍያ አካውንት አልነቃም። እባክዎ በኋላ ይሞክሩ ወይም ድጋፍን ያግኙ።",
 paymentMethod: "የክፍያ ዘዴ",
 telebirr: "ቴሌብር",
 cbe: "ኢትዮጵያ ንግድ ባንክ",
 paymentInstructions: "የክፍያ መመሪያዎች",
 accountName: "የአካውንት ስም",
 accountNumber: "የአካውንት ቁጥር",
 copyAccount: "የአካውንት ቁጥር ቅዳ",
 depositAmount: "የተቀማጭ መጠን (ብር)",
 enterAmount: "መጠን ያስገቡ",
 smsMessage: "የክፍያ ማረጋገጫ SMS",
 smsPlaceholder:
 "ሙሉውን የቴሌብር ወይም CBE የክፍያ ማረጋገጫ SMS ይለጥፉ",
 smsHelp:
 "ክፍያ ከፈጸሙ በኋላ የደረሰዎትን ሙሉ የማረጋገጫ መልዕክት ይለጥፉ። የግብይት መለያን ብቻውን አያስገቡ።",
 verificationApproved:
 "ክፍያው ተረጋግጧል። ገንዘቡ ወደ የጨዋታ ቦርሳዎ ገብቷል።",
 verificationPending:
 "የተቀማጭ ጥያቄዎ ደርሷል፤ ማረጋገጫ እየተጠባበቀ ነው።",
 verificationManual:
 "ክፍያዎ በእጅ መገምገም ያስፈልገዋል። እስኪረጋገጥ ድረስ ገንዘቡ አይገባም።",
 verificationWaiting:
 "ጥያቄዎ ደርሷል። ከታመነው SMS ድልድይ የክፍያ ማረጋገጫ እየተጠበቀ ነው።",
 submitDeposit:
 "አረጋግጥና የተቀማጭ ጥያቄ አስገባ",

 withdrawTitle: "ገንዘብ ያውጡ",
 withdrawDesc:
 "ገንዘብ ማውጣት የሚቻለው ከዋና ቦርሳዎ ብቻ ነው።",
 availableMain:
 "በዋና ቦርሳ ውስጥ ያለ ገንዘብ",
 withdrawalMethod: "የማውጣት ዘዴ",
 withdrawalAmount: "የማውጣት መጠን (ብር)",
 receivingAccount:
 "የሚቀበል አካውንት ወይም ስልክ ቁጥር",
 receivingAccountPlaceholder:
 "የአካውንትዎን ወይም ስልክ ቁጥርዎን ያስገቡ",
 withdrawNote:
 "የጠየቁት መጠን ወዲያውኑ ይያዛል። የፋይናንስ አስተዳዳሪ ጥያቄዎን ያስተናግዳል ወይም ይቀበላል።",
 submitWithdraw:
 "የማውጣት ጥያቄ አስገባ",

 historyTitle: "የግብይት ታሪክ",
 historyDesc:
 "የቦርሳዎን እንቅስቃሴ እና የክፍያ ጥያቄዎችን ይገምግሙ።",
 walletTransactions: "የቦርሳ ግብይቶች",
 noWalletTx:
 "ምንም የቦርሳ ግብይቶች አልተገኙም።",
 depositRequests: "የተቀማጭ ጥያቄዎች",
 noDepositRequests:
 "ምንም የተቀማጭ ጥያቄዎች አልተገኙም።",
 withdrawalRequests: "የማውጣት ጥያቄዎች",
 noWithdrawalRequests:
 "ምንም የማውጣት ጥያቄዎች አልተገኙም።",
 ref: "ማጣቀሻ:",
 reason: "ምክንያት:",

 footerNote:
 "ተቀማጭ እና ማውጣት ለአስተዳደራዊ ማረጋገጫ ተገዢ ናቸው። የቦርሳዎ ቀሪ ሂሳብ የሚቀየረው ተዛማጁ የፋይናንስ ሥራ በተሳካ ሁኔታ ሲከናወን ብቻ ነው።",

 methodUnavailable:
 "ይህ የክፍያ ዘዴ በአሁኑ ጊዜ አይገኝም።",
 invalidDepositAmount:
 "ትክክለኛ የተቀማጭ መጠን ያስገቡ።",
 missingSms:
 "ሙሉውን የክፍያ ማረጋገጫ SMS ይለጥፉ።",
 depositSubmitted:
 "የተቀማጭ ጥያቄ በተሳካ ሁኔታ ገብቷል።",
 depositFailed:
 "የተቀማጭ ጥያቄ አልተሳካም።",
 invalidWithdrawAmount:
 "ትክክለኛ የማውጣት መጠን ያስገቡ።",
 missingDestination:
 "የሚቀበል አካውንት ወይም ስልክ ቁጥር ያስገቡ።",
 insufficientMain:
 "በዋና ቦርሳዎ ውስጥ በቂ ገንዘብ የለም።",
 withdrawSubmitted:
 "የማውጣት ጥያቄ በተሳካ ሁኔታ ተልኳል።",
 withdrawFailed:
 "የማውጣት ጥያቄ አልተሳካም።",
 },
} as const;

type WalletText =
 (typeof translations)[keyof typeof translations];

// ─────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────

const formatMoney = (value: string | number) =>
 Number(value).toLocaleString("en-ET", {
 minimumFractionDigits: 2,
 maximumFractionDigits: 2,
 });

function formatDate(
 value: string,
 language: "en" | "am",
) {
 return new Date(value).toLocaleString(
 language === "am" ? "am-ET" : "en-ET",
 {
 dateStyle: "medium",
 timeStyle: "short",
 },
 );
}

function statusLabel(
 status: string,
 t: WalletText,
) {
 const normalized = status.toUpperCase();

 const map: Record<string, string> = {
 APPROVED: t.statusApproved,
 PAID: t.statusPaid,
 COMPLETED: t.statusCompleted,
 REJECTED: t.statusRejected,
 FAILED: t.statusFailed,
 PENDING: t.statusPending,
 PROCESSING: t.statusProcessing,
 };

 return (
 map[normalized] ??
 normalized.replaceAll("_", " ")
 );
}

function StatusBadge({
 status,
 t,
}: {
 status: string;
 t: WalletText;
}) {
 const normalized = status.toUpperCase();

 const styles: Record<string, string> = {
 APPROVED:
 "bg-emerald-500/10 text-emerald-400",
 PAID:
 "bg-emerald-500/10 text-emerald-400",
 COMPLETED:
 "bg-emerald-500/10 text-emerald-400",
 REJECTED:
 "bg-red-500/10 text-red-400",
 FAILED:
 "bg-red-500/10 text-red-400",
 PENDING:
 "bg-amber-500/10 text-amber-400",
 PROCESSING:
 "bg-blue-500/10 text-blue-400",
 };

 return (
 <span
 className={`rounded-full px-3 py-1 text-xs font-semibold ${
 styles[normalized] ??
 "bg-white/10 text-gray-300"
 }`}
 >
 {statusLabel(status, t)}
 </span>
 );
}

// ─────────────────────────────────────────────────────────────
// Page
// ─────────────────────────────────────────────────────────────

export default function WalletPage() {
 const { language } = usePlayerLanguage();
 const t = translations[language];

 const [activeTab, setActiveTab] =
 useState<Tab>("overview");

 const [data, setData] =
 useState<WalletResponse | null>(null);

 // Start without a blocking loader; cached data is checked before fetching.
 const [loading, setLoading] = useState(false);

 const [refreshing, setRefreshing] =
 useState(false);

 const [error, setError] =
 useState("");

 // Deposit
 const [depositMethod, setDepositMethod] =
 useState<PaymentMethod>("TELEBIRR");

 const [depositAmount, setDepositAmount] =
 useState("");

 const [smsMessage, setSmsMessage] =
 useState("");

 const [verificationStatus, setVerificationStatus] =
 useState<
 | "APPROVED"
 | "PENDING"
 | "MANUAL_REVIEW"
 | "WAITING_FOR_SMS_BRIDGE"
 | null
 >(null);

 // Withdrawal
 const [withdrawMethod, setWithdrawMethod] =
 useState<PaymentMethod>("TELEBIRR");

 const [withdrawAmount, setWithdrawAmount] =
 useState("");

 const [withdrawDestination, setWithdrawDestination] =
 useState("");

 // Submission
 const [submitting, setSubmitting] =
 useState(false);

 // Toast
 const [message, setMessage] =
 useState("");

 const [messageError, setMessageError] =
 useState(false);

 // Refs
 const depositSectionRef =
 useRef<HTMLDivElement | null>(null);

 const withdrawSectionRef =
 useRef<HTMLDivElement | null>(null);

 const messageTimerRef =
 useRef<ReturnType<typeof setTimeout> | null>(
 null,
 );

 const walletRequestInFlightRef = useRef(false);

 // ─────────────────────────────────────────────────────────
 // Load wallet
 // ─────────────────────────────────────────────────────────

 const loadWallet = useCallback(
 async (showLoader = false) => {
 // Ignore duplicate requests while one is already running.
 if (walletRequestInFlightRef.current) return;

 walletRequestInFlightRef.current = true;

 if (showLoader) {
 setRefreshing(true);
 }

 try {
 const response = await fetch("/api/player/wallet", {
 method: "GET",
 credentials: "include",
 cache: "no-store",
 headers: {
 Accept: "application/json",
 },
 });

 const result = await response.json();

 if (!response.ok) {
 throw new Error(result.error || t.unableToLoad);
 }

 setData(result as WalletResponse);
 setPlayerWalletCache<WalletResponse>(result);
 setError("");
 } catch (err) {
 setError(
 err instanceof Error ? err.message : t.unableToLoad,
 );
 } finally {
 walletRequestInFlightRef.current = false;
 setLoading(false);
 setRefreshing(false);
 }
 },
 [t.unableToLoad],
 );

 // Use a recent in-memory wallet response on route revisit.
 useEffect(() => {
 const cachedWallet = getPlayerWalletCache<WalletResponse>();

 if (cachedWallet) {
 setData(cachedWallet);
 setLoading(false);
 setError("");
 return;
 }

 setLoading(true);
 void loadWallet();
 }, [loadWallet]);

 // Cleanup toast timer
 useEffect(() => {
 return () => {
 if (messageTimerRef.current) {
 clearTimeout(
 messageTimerRef.current,
 );
 }
 };
 }, []);

 // ─────────────────────────────────────────────────────────
 // Selected payment account
 // ─────────────────────────────────────────────────────────

 const selectedDepositAccount =
 data?.paymentAccounts.find(
 (account) =>
 account.method === depositMethod,
 );

 // ─────────────────────────────────────────────────────────
 // Toast
 // ─────────────────────────────────────────────────────────

 const showMessage = useCallback(
 (
 text: string,
 isError = false,
 duration = 4500,
 ) => {
 if (messageTimerRef.current) {
 clearTimeout(
 messageTimerRef.current,
 );
 }

 setMessage(text);
 setMessageError(isError);

 messageTimerRef.current =
 setTimeout(() => {
 setMessage("");
 setMessageError(false);
 messageTimerRef.current = null;
 }, duration);
 },
 [],
 );

 const closeMessage = useCallback(() => {
 if (messageTimerRef.current) {
 clearTimeout(
 messageTimerRef.current,
 );
 messageTimerRef.current = null;
 }

 setMessage("");
 setMessageError(false);
 }, []);

 // ─────────────────────────────────────────────────────────
 // Fast tab navigation
 // ─────────────────────────────────────────────────────────

 const openDeposit = useCallback(() => {
 closeMessage();
 setVerificationStatus(null);

 // Change the tab immediately.
 setActiveTab("deposit");

 // Scroll after React has rendered the deposit section.
 window.requestAnimationFrame(() => {
 window.requestAnimationFrame(() => {
 depositSectionRef.current?.scrollIntoView(
 {
 behavior: "smooth",
 block: "start",
 },
 );
 });
 });
 }, [closeMessage]);

 const openWithdraw = useCallback(() => {
 closeMessage();

 setActiveTab("withdraw");

 window.requestAnimationFrame(() => {
 window.requestAnimationFrame(() => {
 withdrawSectionRef.current?.scrollIntoView(
 {
 behavior: "smooth",
 block: "start",
 },
 );
 });
 });
 }, [closeMessage]);

 const changeTab = useCallback(
 (tab: Tab) => {
 closeMessage();

 if (tab === "deposit") {
 openDeposit();
 return;
 }

 if (tab === "withdraw") {
 openWithdraw();
 return;
 }

 setActiveTab(tab);
 },
 [
 closeMessage,
 openDeposit,
 openWithdraw,
 ],
 );

 // ─────────────────────────────────────────────────────────
 // Deposit
 // ─────────────────────────────────────────────────────────

 const submitDeposit = async (
 event: React.FormEvent<HTMLFormElement>,
 ) => {
 event.preventDefault();

 closeMessage();
 setVerificationStatus(null);

 if (
 !data?.paymentAccounts.some(
 (account) =>
 account.method === depositMethod,
 )
 ) {
 showMessage(
 t.methodUnavailable,
 true,
 );
 return;
 }

 const amount =
 Number(depositAmount);

 if (
 !Number.isFinite(amount) ||
 amount <= 0
 ) {
 showMessage(
 t.invalidDepositAmount,
 true,
 );
 return;
 }

 if (!smsMessage.trim()) {
 showMessage(
 t.missingSms,
 true,
 );
 return;
 }

 setSubmitting(true);

 try {
 const response = await fetch(
 "/api/player/deposits",
 {
 method: "POST",
 headers: {
 "Content-Type":
 "application/json",
 },
 body: JSON.stringify({
 method: depositMethod,
 amount: depositAmount,
 smsMessage:
 smsMessage.trim(),
 }),
 },
 );

 const result =
 await response.json();

 if (!response.ok) {
 throw new Error(
 result.error ||
 t.depositFailed,
 );
 }

 const status =
 result.verification?.status as
 | "APPROVED"
 | "PENDING"
 | "MANUAL_REVIEW"
 | "WAITING_FOR_SMS_BRIDGE"
 | undefined;

 setVerificationStatus(
 status ?? "PENDING",
 );

 switch (status) {
 case "APPROVED":
 showMessage(
 t.verificationApproved,
 false,
 6000,
 );
 break;

 case "MANUAL_REVIEW":
 showMessage(
 t.verificationManual,
 false,
 6000,
 );
 break;

 case "WAITING_FOR_SMS_BRIDGE":
 showMessage(
 t.verificationWaiting,
 false,
 6000,
 );
 break;

 case "PENDING":
 default:
 showMessage(
 t.verificationPending,
 false,
 6000,
 );
 break;
 }

 // Clear form immediately.
 setDepositAmount("");
 setSmsMessage("");

 /*
 * IMPORTANT:
 * Do NOT wait for wallet reload.
 *
 * The user sees the result immediately.
 * Wallet data refreshes in the background.
 */
 void loadWallet(false);
 } catch (err) {
 showMessage(
 err instanceof Error
 ? err.message
 : t.depositFailed,
 true,
 5500,
 );
 } finally {
 setSubmitting(false);
 }
 };

 // ─────────────────────────────────────────────────────────
 // Withdrawal
 // ─────────────────────────────────────────────────────────

 const submitWithdrawal = async (
 event: React.FormEvent<HTMLFormElement>,
 ) => {
 event.preventDefault();

 closeMessage();

 const amount =
 Number(withdrawAmount);

 if (
 !Number.isFinite(amount) ||
 amount <= 0
 ) {
 showMessage(
 t.invalidWithdrawAmount,
 true,
 );
 return;
 }

 if (!withdrawDestination.trim()) {
 showMessage(
 t.missingDestination,
 true,
 );
 return;
 }

 if (
 amount >
 Number(
 data?.wallets.main
 .availableBalance ?? 0,
 )
 ) {
 showMessage(
 t.insufficientMain,
 true,
 );
 return;
 }

 setSubmitting(true);

 try {
 const response = await fetch(
 "/api/player/withdrawals",
 {
 method: "POST",
 headers: {
 "Content-Type":
 "application/json",
 },
 body: JSON.stringify({
 amount: withdrawAmount,
 method: withdrawMethod,
 destination:
 withdrawDestination.trim(),
 }),
 },
 );

 const result =
 await response.json();

 if (!response.ok) {
 throw new Error(
 result.error ||
 t.withdrawFailed,
 );
 }

 /*
 * Show success BEFORE doing anything
 * that could make the UI wait.
 */
 showMessage(
 t.withdrawSubmitted,
 false,
 5500,
 );

 // Clear form immediately.
 setWithdrawAmount("");
 setWithdrawDestination("");

 /*
 * Move to history immediately.
 * User does not wait for wallet GET.
 */
 setActiveTab("history");

 /*
 * Refresh wallet in the background.
 */
 void loadWallet(false);
 } catch (err) {
 showMessage(
 err instanceof Error
 ? err.message
 : t.withdrawFailed,
 true,
 5500,
 );
 } finally {
 setSubmitting(false);
 }
 };

 // ─────────────────────────────────────────────────────────
 // Copy
 // ─────────────────────────────────────────────────────────

 const copyText = async (
 value: string,
 ) => {
 try {
 await navigator.clipboard.writeText(
 value,
 );

 showMessage(
 t.copied,
 false,
 2500,
 );
 } catch {
 showMessage(
 t.copyFailed,
 true,
 4500,
 );
 }
 };

 // ─────────────────────────────────────────────────────────
 // Loading
 // ─────────────────────────────────────────────────────────

 if (loading) {
 return (
 <div className="flex min-h-[60vh] items-center justify-center">
 <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
 </div>
 );
 }

 // ─────────────────────────────────────────────────────────
 // Error
 // ─────────────────────────────────────────────────────────

 if (error && !data) {
 return (
 <section className="mx-auto max-w-3xl px-4 py-12 text-center">
 <AlertCircle className="mx-auto mb-4 h-10 w-10 text-red-400" />

 <h1 className="text-xl font-bold text-white">
 {t.walletUnavailable}
 </h1>

 <p className="mt-2 text-sm text-gray-400">
 {error}
 </p>

 <button
 onClick={() =>
 void loadWallet(true)
 }
 className="mt-5 rounded-xl bg-emerald-500 px-5 py-3 font-semibold text-black"
 >
 {t.tryAgain}
 </button>
 </section>
 );
 }

 if (!data) {
 return null;
 }

 const tabs: {
 id: Tab;
 label: string;
 icon: typeof Wallet;
 }[] = [
 {
 id: "overview",
 label: t.tabOverview,
 icon: Wallet,
 },
 {
 id: "deposit",
 label: t.tabDeposit,
 icon: ArrowDownLeft,
 },
 {
 id: "withdraw",
 label: t.tabWithdraw,
 icon: ArrowUpRight,
 },
 {
 id: "history",
 label: t.tabHistory,
 icon: History,
 },
 ];

 return (
 <section className="w-full space-y-4 pb-4">
 {/* ─────────────────────────────────────────────── */}
 {/* Header */}
 {/* ─────────────────────────────────────────────── */}

 <div className="flex items-center justify-between gap-3">
 <div>
 <p className="text-sm text-gray-400">
 {t.manageMoney}
 </p>

 <h1 className="text-2xl font-bold text-white">
 {t.title}
 </h1>
 </div>

 <button
 onClick={() =>
 void loadWallet(true)
 }
 disabled={refreshing}
 aria-label={t.refreshWallet}
 className="rounded-xl bg-white/5 p-3 text-gray-300 transition hover:bg-white/10 disabled:opacity-50"
 >
 <RefreshCw
 className={`h-5 w-5 ${
 refreshing
 ? "animate-spin"
 : ""
 }`}
 />
 </button>
 </div>

 {/* ─────────────────────────────────────────────── */}
 {/* Total balance */}
 {/* ─────────────────────────────────────────────── */}

 <div className="rounded-3xl bg-gradient-to-br from-emerald-500/20 via-emerald-950/40 to-gray-950 p-4">
 <div className="flex items-center gap-2 text-sm text-emerald-200">
 <Wallet className="h-4 w-4" />
 {t.combinedBalance}
 </div>

 <div className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">
 {formatMoney(
 data.totals.combinedBalance,
 )}{" "}
 <span className="text-lg text-emerald-200">
 {t.etb}
 </span>
 </div>

 <p className="mt-2 text-sm text-gray-300">
 {t.available}{" "}
 {formatMoney(
 data.totals.combinedAvailable,
 )}{" "}
 {t.etb}
 </p>

 <div className="mt-6 flex flex-wrap gap-3">
 {/* Deposit */}
 <button
 onClick={openDeposit}
 className="flex items-center gap-2 rounded-xl bg-emerald-400 px-4 py-3 text-sm font-bold text-gray-950 transition hover:bg-emerald-300 active:scale-[0.98]"
 >
 <ArrowDownLeft className="h-4 w-4" />
 {t.deposit}
 </button>

 {/* Withdraw */}
 <button
 onClick={openWithdraw}
 className="flex items-center gap-2 rounded-xl bg-white/10 px-4 py-3 text-sm font-semibold text-white transition hover:bg-white/15 active:scale-[0.98]"
 >
 <ArrowUpRight className="h-4 w-4" />
 {t.withdraw}
 </button>
 </div>
 </div>

 {/* ─────────────────────────────────────────────── */}
 {/* Wallet cards */}
 {/* ─────────────────────────────────────────────── */}

 <div className="grid gap-3 sm:grid-cols-2">
 {/* Play wallet */}
 <div className="rounded-2xl bg-blue-500/10 p-4">
 <div className="flex items-center justify-between">
 <span className="text-sm font-medium text-blue-200">
 {t.playWallet}
 </span>

 <div className="rounded-xl bg-blue-400/10 p-2 text-blue-300">
 <CreditCard className="h-5 w-5" />
 </div>
 </div>

 <p className="mt-4 text-2xl font-bold text-white">
 {formatMoney(
 data.wallets.play.balance,
 )}{" "}
 {t.etb}
 </p>

 <p className="mt-2 text-xs text-gray-400">
 {t.available}{" "}
 {formatMoney(
 data.wallets.play
 .availableBalance,
 )}{" "}
 {t.etb}
 </p>

 <p className="mt-1 text-xs text-gray-500">
 {t.reserved}{" "}
 {formatMoney(
 data.wallets.play
 .reservedAmount,
 )}{" "}
 {t.etb}
 </p>
 </div>

 {/* Main wallet */}
 <div className="rounded-2xl bg-emerald-500/10 p-4">
 <div className="flex items-center justify-between">
 <span className="text-sm font-medium text-emerald-200">
 {t.mainWallet}
 </span>

 <div className="rounded-xl bg-emerald-400/10 p-2 text-emerald-300">
 <Wallet className="h-5 w-5" />
 </div>
 </div>

 <p className="mt-4 text-2xl font-bold text-white">
 {formatMoney(
 data.wallets.main.balance,
 )}{" "}
 {t.etb}
 </p>

 <p className="mt-2 text-xs text-gray-400">
 {t.available}{" "}
 {formatMoney(
 data.wallets.main
 .availableBalance,
 )}{" "}
 {t.etb}
 </p>

 <p className="mt-1 text-xs text-gray-500">
 {t.reserved}{" "}
 {formatMoney(
 data.wallets.main
 .reservedAmount,
 )}{" "}
 {t.etb}
 </p>
 </div>
 </div>

 {/* ─────────────────────────────────────────────── */}
 {/* Tabs */}
 {/* ─────────────────────────────────────────────── */}

 <div className="grid grid-cols-4 gap-1 rounded-2xl bg-gray-900 p-1">
 {tabs.map((tab) => {
 const Icon = tab.icon;

 return (
 <button
 key={tab.id}
 onClick={() =>
 changeTab(tab.id)
 }
 className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-2 py-3 text-xs font-semibold transition active:scale-[0.98] sm:flex-row sm:text-sm ${
 activeTab === tab.id
 ? "bg-emerald-400 text-gray-950"
 : "text-gray-400 hover:bg-white/5 hover:text-white"
 }`}
 >
 <Icon className="h-4 w-4" />
 {tab.label}
 </button>
 );
 })}
 </div>

 {/* ─────────────────────────────────────────────── */}
 {/* Fast top toast */}
 {/* ─────────────────────────────────────────────── */}

 {message && (
 <div className="pointer-events-none fixed inset-x-4 top-4 z-[100] flex justify-center sm:inset-x-auto sm:right-5 sm:w-[min(420px,calc(100vw-2rem))]">
 <div
 className={`pointer-events-auto flex w-full items-start gap-3 rounded-2xl p-4 shadow-2xl backdrop-blur-xl ${
 messageError
 ? " bg-red-950/95 text-red-200"
 : verificationStatus ===
 "MANUAL_REVIEW" ||
 verificationStatus ===
 "WAITING_FOR_SMS_BRIDGE" ||
 verificationStatus ===
 "PENDING"
 ? " bg-amber-950/95 text-amber-200"
 : " bg-emerald-950/95 text-emerald-200"
 }`}
 >
 <div className="shrink-0 pt-0.5">
 {messageError ? (
 <AlertCircle className="h-5 w-5" />
 ) : verificationStatus ===
 "MANUAL_REVIEW" ||
 verificationStatus ===
 "WAITING_FOR_SMS_BRIDGE" ||
 verificationStatus ===
 "PENDING" ? (
 <Clock className="h-5 w-5" />
 ) : (
 <CheckCircle2 className="h-5 w-5" />
 )}
 </div>

 <div className="min-w-0 flex-1">
 <p className="text-sm font-semibold leading-5">
 {message}
 </p>

 {verificationStatus && (
 <p className="mt-1 text-[10px] font-bold uppercase tracking-wider opacity-70">
 {verificationStatus.replaceAll(
 "_",
 " ",
 )}
 </p>
 )}
 </div>

 <button
 type="button"
 onClick={closeMessage}
 aria-label="Close"
 className="shrink-0 rounded-lg p-1 opacity-70 transition hover:bg-white/10 hover:opacity-100"
 >
 <X className="h-4 w-4" />
 </button>
 </div>
 </div>
 )}

 {/* ─────────────────────────────────────────────── */}
 {/* Overview */}
 {/* ─────────────────────────────────────────────── */}

 {activeTab === "overview" && (
 <div className="space-y-3">
 <div className="rounded-2xl bg-gray-900 p-4">
 <div className="mb-4 flex items-center justify-between">
 <h2 className="font-bold text-white">
 {t.recentTransactions}
 </h2>

 <button
 onClick={() =>
 setActiveTab("history")
 }
 className="flex items-center gap-1 text-sm text-emerald-400"
 >
 {t.viewAll}
 <ChevronRight className="h-4 w-4" />
 </button>
 </div>

 {data.transactions.length ===
 0 ? (
 <div className="py-8 text-center">
 <History className="mx-auto mb-3 h-8 w-8 text-gray-600" />

 <p className="text-sm font-medium text-gray-300">
 {t.noTransactions}
 </p>

 <p className="mt-1 text-xs text-gray-500">
 {t.noTransactionsDesc}
 </p>
 </div>
 ) : (
 <div className="divide-y divide-white/5">
 {data.transactions
 .slice(0, 5)
 .map(
 (transaction) => (
 <div
 key={
 transaction.id
 }
 className="flex items-center justify-between gap-3 py-4"
 >
 <div className="flex min-w-0 items-center gap-3">
 <div className="rounded-xl bg-white/5 p-2 text-emerald-400">
 <Wallet className="h-5 w-5" />
 </div>

 <div className="min-w-0">
 <p className="truncate text-sm font-semibold text-white">
 {transaction.description ||
 transaction.type}
 </p>

 <p className="mt-1 text-xs text-gray-500">
 {
 transaction
 .wallet
 .type
 }{" "}
 ·{" "}
 {formatDate(
 transaction.createdAt,
 language,
 )}
 </p>
 </div>
 </div>

 <span className="shrink-0 text-sm font-bold text-white">
 {formatMoney(
 transaction.amount,
 )}{" "}
 {t.etb}
 </span>
 </div>
 ),
 )}
 </div>
 )}
 </div>

 <div className="rounded-2xl bg-gray-900 p-4">
 <h2 className="font-bold text-white">
 {t.walletInfo}
 </h2>

 <div className="mt-4 space-y-3 text-sm">
 <div className="flex justify-between gap-3">
 <span className="text-gray-400">
 {t.playStatus}
 </span>

 <StatusBadge
 status={
 data.wallets.play.status
 }
 t={t}
 />
 </div>

 <div className="flex justify-between gap-3">
 <span className="text-gray-400">
 {t.mainStatus}
 </span>

 <StatusBadge
 status={
 data.wallets.main.status
 }
 t={t}
 />
 </div>

 <div className="flex justify-between gap-3">
 <span className="text-gray-400">
 {t.currency}
 </span>

 <span className="font-medium text-white">
 {t.etb}
 </span>
 </div>
 </div>
 </div>
 </div>
 )}

 {/* ─────────────────────────────────────────────── */}
 {/* Deposit */}
 {/* ─────────────────────────────────────────────── */}

 {activeTab === "deposit" && (
 <div
 ref={depositSectionRef}
 className="scroll-mt-6 space-y-3"
 >
 <div>
 <h2 className="text-xl font-bold text-white">
 {t.depositTitle}
 </h2>

 <p className="mt-1 text-sm text-gray-400">
 {t.depositDesc}
 </p>
 </div>

 {data.paymentAccounts.length ===
 0 ? (
 <div className="rounded-2xl bg-amber-500/10 p-4">
 <AlertCircle className="mb-3 h-6 w-6 text-amber-400" />

 <h3 className="font-semibold text-amber-200">
 {
 t.depositsUnavailableTitle
 }
 </h3>

 <p className="mt-2 text-sm text-gray-300">
 {
 t.depositsUnavailableDesc
 }
 </p>
 </div>
 ) : (
 <form
 onSubmit={submitDeposit}
 className="space-y-3 rounded-2xl bg-gray-900 p-4"
 >
 {/* Payment method */}
 <div>
 <label className="mb-2 block text-sm font-medium text-gray-300">
 {t.paymentMethod}
 </label>

 <div className="grid grid-cols-2 gap-3">
 {data.paymentAccounts.map(
 (account) => (
 <button
 key={
 account.method
 }
 type="button"
 onClick={() =>
 setDepositMethod(
 account.method,
 )
 }
 className={`rounded-xl p-4 text-left text-sm font-semibold transition active:scale-[0.98] ${
 depositMethod ===
 account.method
 ? " bg-emerald-500/10 text-emerald-300"
 : " bg-white/5 text-gray-300"
 }`}
 >
 {account.method ===
 "TELEBIRR"
 ? t.telebirr
 : t.cbe}
 </button>
 ),
 )}
 </div>
 </div>

 {/* Payment instructions */}
 {selectedDepositAccount && (
 <div className="rounded-xl bg-black/20 p-4">
 <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
 {
 t.paymentInstructions
 }
 </p>

 <p className="mt-3 text-sm text-gray-400">
 {t.accountName}
 </p>

 <p className="font-semibold text-white">
 {
 selectedDepositAccount.accountName
 }
 </p>

 <p className="mt-3 text-sm text-gray-400">
 {t.accountNumber}
 </p>

 <div className="flex items-center justify-between gap-2">
 <p className="break-all font-semibold text-white">
 {
 selectedDepositAccount.accountNumber
 }
 </p>

 <button
 type="button"
 onClick={() =>
 void copyText(
 selectedDepositAccount.accountNumber,
 )
 }
 className="rounded-lg bg-white/5 p-2 text-gray-300 transition hover:bg-white/10"
 aria-label={
 t.copyAccount
 }
 >
 <Copy className="h-4 w-4" />
 </button>
 </div>

 <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-gray-400">
 {
 selectedDepositAccount.instructions
 }
 </p>
 </div>
 )}

 {/* Amount */}
 <div>
 <label className="mb-2 block text-sm font-medium text-gray-300">
 {t.depositAmount}
 </label>

 <input
 type="number"
 min="0.01"
 step="0.01"
 required
 value={depositAmount}
 onChange={(event) =>
 setDepositAmount(
 event.target.value,
 )
 }
 placeholder={
 t.enterAmount
 }
 className="w-full rounded-xl bg-black/20 px-4 py-3 text-white outline-none"
 />
 </div>

 {/* SMS */}
 <div>
 <label className="mb-2 block text-sm font-medium text-gray-300">
 {t.smsMessage}
 </label>

 <textarea
 required
 rows={5}
 maxLength={8000}
 value={smsMessage}
 onChange={(event) =>
 setSmsMessage(
 event.target.value,
 )
 }
 placeholder={
 t.smsPlaceholder
 }
 className="w-full resize-y rounded-xl bg-black/20 px-4 py-3 text-sm leading-6 text-white outline-none"
 />

 <p className="mt-2 text-xs leading-5 text-gray-500">
 {t.smsHelp}
 </p>
 </div>

 {/* Submit */}
 <button
 type="submit"
 disabled={submitting}
 className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 px-5 py-3 font-bold text-gray-950 transition hover:bg-emerald-300 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
 >
 {submitting && (
 <Loader2 className="h-4 w-4 animate-spin" />
 )}

 {submitting
 ? t.submitDeposit
 : t.submitDeposit}
 </button>
 </form>
 )}
 </div>
 )}

 {/* ─────────────────────────────────────────────── */}
 {/* Withdraw */}
 {/* ─────────────────────────────────────────────── */}

 {activeTab === "withdraw" && (
 <div
 ref={withdrawSectionRef}
 className="scroll-mt-6 space-y-3"
 >
 <div>
 <h2 className="text-xl font-bold text-white">
 {t.withdrawTitle}
 </h2>

 <p className="mt-1 text-sm text-gray-400">
 {t.withdrawDesc}
 </p>
 </div>

 {/* Available main balance */}
 <div className="rounded-2xl bg-emerald-500/10 p-4">
 <p className="text-sm text-emerald-200">
 {t.availableMain}
 </p>

 <p className="mt-1 text-2xl font-bold text-white">
 {formatMoney(
 data.wallets.main
 .availableBalance,
 )}{" "}
 {t.etb}
 </p>
 </div>

 <form
 onSubmit={submitWithdrawal}
 className="space-y-3 rounded-2xl bg-gray-900 p-4"
 >
 {/* Method */}
 <div>
 <label className="mb-2 block text-sm font-medium text-gray-300">
 {t.withdrawalMethod}
 </label>

 <div className="grid grid-cols-2 gap-3">
 {(
 [
 "TELEBIRR",
 "CBE",
 ] as PaymentMethod[]
 ).map((method) => (
 <button
 key={method}
 type="button"
 onClick={() =>
 setWithdrawMethod(
 method,
 )
 }
 className={`rounded-xl p-4 text-sm font-semibold transition active:scale-[0.98] ${
 withdrawMethod ===
 method
 ? " bg-emerald-500/10 text-emerald-300"
 : " bg-white/5 text-gray-300"
 }`}
 >
 {method ===
 "TELEBIRR"
 ? t.telebirr
 : t.cbe}
 </button>
 ))}
 </div>
 </div>

 {/* Amount */}
 <div>
 <label className="mb-2 block text-sm font-medium text-gray-300">
 {t.withdrawalAmount}
 </label>

 <input
 type="number"
 min="0.01"
 step="0.01"
 required
 value={withdrawAmount}
 onChange={(event) =>
 setWithdrawAmount(
 event.target.value,
 )
 }
 placeholder={
 t.enterAmount
 }
 className="w-full rounded-xl bg-black/20 px-4 py-3 text-white outline-none"
 />
 </div>

 {/* Destination */}
 <div>
 <label className="mb-2 block text-sm font-medium text-gray-300">
 {t.receivingAccount}
 </label>

 <input
 required
 value={
 withdrawDestination
 }
 onChange={(event) =>
 setWithdrawDestination(
 event.target.value,
 )
 }
 placeholder={
 t.receivingAccountPlaceholder
 }
 className="w-full rounded-xl bg-black/20 px-4 py-3 text-white outline-none"
 />
 </div>

 {/* Note */}
 <div className="rounded-xl bg-amber-500/10 p-4 text-sm text-amber-200">
 {t.withdrawNote}
 </div>

 {/* Submit */}
 <button
 type="submit"
 disabled={submitting}
 className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 px-5 py-3 font-bold text-gray-950 transition hover:bg-emerald-300 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
 >
 {submitting && (
 <Loader2 className="h-4 w-4 animate-spin" />
 )}

 {t.submitWithdraw}
 </button>
 </form>
 </div>
 )}

 {/* ─────────────────────────────────────────────── */}
 {/* History */}
 {/* ─────────────────────────────────────────────── */}

 {activeTab === "history" && (
 <div className="space-y-3">
 <div>
 <h2 className="text-xl font-bold text-white">
 {t.historyTitle}
 </h2>

 <p className="mt-1 text-sm text-gray-400">
 {t.historyDesc}
 </p>
 </div>

 {/* Transactions */}
 <div className="rounded-2xl bg-gray-900 p-4">
 <h3 className="mb-4 font-bold text-white">
 {t.walletTransactions}
 </h3>

 {data.transactions.length ===
 0 ? (
 <p className="py-6 text-center text-sm text-gray-500">
 {t.noWalletTx}
 </p>
 ) : (
 <div className="divide-y divide-white/5">
 {data.transactions.map(
 (transaction) => (
 <div
 key={
 transaction.id
 }
 className="flex items-center justify-between gap-3 py-4"
 >
 <div className="min-w-0">
 <p className="truncate text-sm font-semibold text-white">
 {transaction.description ||
 transaction.type}
 </p>

 <p className="mt-1 text-xs text-gray-500">
 {
 transaction
 .wallet
 .type
 }{" "}
 ·{" "}
 {formatDate(
 transaction.createdAt,
 language,
 )}
 </p>

 {transaction.reference && (
 <p className="mt-1 break-all text-xs text-gray-600">
 {t.ref}{" "}
 {
 transaction.reference
 }
 </p>
 )}
 </div>

 <p className="shrink-0 text-sm font-bold text-white">
 {formatMoney(
 transaction.amount,
 )}{" "}
 {t.etb}
 </p>
 </div>
 ),
 )}
 </div>
 )}
 </div>

 {/* Deposits */}
 <div className="rounded-2xl bg-gray-900 p-4">
 <h3 className="mb-4 font-bold text-white">
 {t.depositRequests}
 </h3>

 {data.deposits.length ===
 0 ? (
 <p className="py-6 text-center text-sm text-gray-500">
 {t.noDepositRequests}
 </p>
 ) : (
 <div className="space-y-3">
 {data.deposits.map(
 (deposit) => (
 <div
 key={deposit.id}
 className="rounded-xl bg-white/[0.03] p-4"
 >
 <div className="flex items-center justify-between gap-3">
 <div>
 <p className="font-semibold text-white">
 {deposit.method ===
 "TELEBIRR"
 ? t.telebirr
 : t.cbe}{" "}
 {t.deposit}
 </p>

 <p className="mt-1 text-xs text-gray-500">
 {formatDate(
 deposit.submittedAt,
 language,
 )}
 </p>
 </div>

 <p className="font-bold text-white">
 {formatMoney(
 deposit.amount,
 )}{" "}
 {t.etb}
 </p>
 </div>

 <div className="mt-3 flex items-center justify-between gap-2">
 <span className="text-xs text-gray-400">
 {
 deposit.transactionRef
 }
 </span>

 <StatusBadge
 status={
 deposit.status
 }
 t={t}
 />
 </div>

 {deposit.rejectionReason && (
 <p className="mt-3 text-xs text-red-300">
 {t.reason}{" "}
 {
 deposit.rejectionReason
 }
 </p>
 )}
 </div>
 ),
 )}
 </div>
 )}
 </div>

 {/* Withdrawals */}
 <div className="rounded-2xl bg-gray-900 p-4">
 <h3 className="mb-4 font-bold text-white">
 {t.withdrawalRequests}
 </h3>

 {data.withdrawals.length ===
 0 ? (
 <p className="py-6 text-center text-sm text-gray-500">
 {
 t.noWithdrawalRequests
 }
 </p>
 ) : (
 <div className="space-y-3">
 {data.withdrawals.map(
 (withdrawal) => (
 <div
 key={
 withdrawal.id
 }
 className="rounded-xl bg-white/[0.03] p-4"
 >
 <div className="flex items-center justify-between gap-3">
 <div>
 <p className="font-semibold text-white">
 {withdrawal.method ===
 "TELEBIRR"
 ? t.telebirr
 : t.cbe}{" "}
 {t.withdraw}
 </p>

 <p className="mt-1 text-xs text-gray-500">
 {formatDate(
 withdrawal.requestedAt,
 language,
 )}
 </p>
 </div>

 <p className="font-bold text-white">
 {formatMoney(
 withdrawal.amount,
 )}{" "}
 {t.etb}
 </p>
 </div>

 <div className="mt-3 flex items-center justify-between gap-2">
 <span className="text-xs text-gray-400">
 {
 withdrawal.destination
 }
 </span>

 <StatusBadge
 status={
 withdrawal.status
 }
 t={t}
 />
 </div>

 {withdrawal.rejectionReason && (
 <p className="mt-3 text-xs text-red-300">
 {t.reason}{" "}
 {
 withdrawal.rejectionReason
 }
 </p>
 )}
 </div>
 ),
 )}
 </div>
 )}
 </div>
 </div>
 )}

 {/* ─────────────────────────────────────────────── */}
 {/* Footer */}
 {/* ─────────────────────────────────────────────── */}

 <div className="flex items-start gap-2 rounded-xl bg-white/[0.02] p-4 text-xs leading-5 text-gray-500">
 <Clock className="mt-0.5 h-4 w-4 shrink-0" />
 {t.footerNote}
 </div>
 </section>
 );
}
