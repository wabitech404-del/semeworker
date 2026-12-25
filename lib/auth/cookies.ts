import "server-only";
import { cookies } from "next/headers";

export const PLAYER_COOKIE = "tenkir_player_session";
export const ADMIN_COOKIE = "tenkir_admin_session";

const secure = process.env.NODE_ENV === "production";

export async function setAuthCookie(name: string, value: string, maxAge: number) {
  const store = await cookies();
  store.set(name, value, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge,
  });
}

export async function clearAuthCookie(name: string) {
  const store = await cookies();
  store.set(name, "", {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}