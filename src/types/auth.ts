export type PlayerIdentity = {
  id: string;
  telegramUserId: string;
  status: "ACTIVE" | "RESTRICTED" | "SUSPENDED" | "CLOSED";
};

export type AdminIdentity = {
  id: string;
  email: string;
  role: "OWNER" | "FINANCE_ADMIN" | "GAME_MANAGER" | "SUPPORT_AGENT";
  isActive: boolean;
};

export type TelegramWebAppUser = {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
};