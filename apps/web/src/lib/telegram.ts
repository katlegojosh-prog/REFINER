import { getSupabase, supabaseConfigured } from "./supabase";

/**
 * Make a one-time Telegram link code for the signed-in staff member's shop.
 * The function checks the role on the server and returns 8 characters from
 * A-Z and 2-9. The code works for 10 minutes.
 */
export async function createTelegramLinkCode(storeId: string): Promise<string> {
  if (!supabaseConfigured) {
    throw new Error("Telegram linking is not set up in this build.");
  }
  const { data, error } = await getSupabase().rpc("create_telegram_link_code", {
    p_store_id: storeId,
  });
  if (error) throw new Error(error.message);
  if (typeof data !== "string" || data.trim() === "") {
    throw new Error("No code came back.");
  }
  return data.trim().toUpperCase();
}

/** Turn a failed code request into one short line a person can act on. */
export function telegramLinkMessage(raw: string): string {
  const text = raw.toLowerCase();
  if (
    text.includes("not allowed") ||
    text.includes("42501") ||
    text.includes("permission") ||
    text.includes("row-level")
  ) {
    return "Only staff of this shop can connect Telegram. Ask your manager.";
  }
  if (text.includes("not set up")) {
    return "Telegram linking is not set up in this build.";
  }
  if (text.includes("fetch") || text.includes("network")) {
    return "No connection to the server. Check the connection and try again.";
  }
  return "Could not make a code. Try again in a minute.";
}
