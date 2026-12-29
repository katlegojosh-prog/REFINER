import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * The sign-in service. The env holds the URL and the publishable key only: the
 * publishable key is safe in a browser, a secret key never is. With no config
 * the app says so and still offers the offline demo.
 */
const url = import.meta.env.VITE_SUPABASE_URL ?? "";
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "";

export const supabaseConfigured = Boolean(url && key);

let cached: SupabaseClient | null = null;

/** Build the client once. The session is kept on this phone across reloads. */
export function getSupabase(): SupabaseClient {
  if (cached) return cached;
  if (!supabaseConfigured) {
    throw new Error(
      "Sign-in is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in apps/web/.env.local.",
    );
  }

  cached = createClient(url, key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      storageKey: "merchant.auth.v1",
    },
  });
  return cached;
}

export const ACCOUNT_EXISTS_MESSAGE = "That email already has an account. Use Add by email to invite them.";
export const CONFIRM_EMAIL_MESSAGE = "Account made. They must confirm the email before they can sign in.";
export const SHORT_PASSWORD_MESSAGE = "Password must be at least 8 characters.";

export type CreatedAccount = {
  uid: string;
  /** True when the sign-in service made the account but waits for email confirm. */
  needsConfirmation: boolean;
  /** True when the email already belongs to an account. */
  alreadyExists: boolean;
};

/**
 * Make a new account and add it to the shop. The live database blocks public
 * sign-up, so this calls the `manager_create_staff` function with the signed-in
 * owner/manager session. The session stays as it is. The password is used once
 * and never kept, logged or shown.
 */
export async function createAccountForTeam(
  email: string,
  password: string,
  role: "manager" | "staff",
): Promise<CreatedAccount> {
  if (!supabaseConfigured) {
    throw new Error("Sign-in is not set up in this build.");
  }
  const { data, error } = await getSupabase().rpc("manager_create_staff", {
    p_email: email,
    p_password: password,
    p_full_name: "",
    p_role: role === "manager" ? "Manager" : "Staff",
  });
  if (error) {
    const code = (error as { code?: string }).code ?? "";
    const text = error.message ?? "";
    if (
      code === "23505" ||
      code === "user_already_exists" ||
      code === "email_exists" ||
      /email_taken|already\s+(been\s+)?(registered|exists)|email.*already/i.test(text)
    ) {
      return { uid: "", needsConfirmation: false, alreadyExists: true };
    }
    if (code === "weak_password" || /weak_password|password/i.test(text)) {
      throw new Error(SHORT_PASSWORD_MESSAGE);
    }
    if (/not_authorized|insufficient_privilege|permission/i.test(text) || code === "42501") {
      throw new Error("You cannot make this change. Ask the owner to check your role.");
    }
    if (/no_store/i.test(text)) {
      throw new Error("No shop is open. Reload and try again.");
    }
    throw error;
  }
  return {
    uid: typeof data === "string" ? data : "",
    needsConfirmation: false,
    alreadyExists: false,
  };
}
