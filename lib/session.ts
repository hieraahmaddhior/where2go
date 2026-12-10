import { getCloudflareContext } from "@opennextjs/cloudflare";
import { cookies } from "next/headers";
import { getCafeByCode, normalizeCode, type MerchantCafe } from "./cafes.ts";

export const SESSION_COOKIE = "where2go_cafe";

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 12,
};

export async function sessionCode(): Promise<string> {
  return normalizeCode((await cookies()).get(SESSION_COOKIE)?.value);
}

export async function sessionCafe(): Promise<MerchantCafe | null> {
  return getCafeByCode(await sessionCode());
}

// Workers rate-limit binding (wrangler.jsonc LOGIN_LIMIT), shared by every instance.
export async function tooManyAttempts(key: string): Promise<boolean> {
  const { success } = await getCloudflareContext().env.LOGIN_LIMIT.limit({ key });
  return !success;
}
