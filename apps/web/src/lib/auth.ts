import type { Session, ShopRole } from "./session";
import { getSupabase, supabaseConfigured } from "./supabase";
import { deviceLabel } from "./team";

/** The one plain line for an account that no shop has added yet. */
export const NO_PROFILE_LINE =
  "You are signed in, but no shop has added you yet. Ask your manager to add your email.";

export type StartResult =
  | { kind: "ok"; session: Session }
  | { kind: "no-profile" }
  | { kind: "error"; message: string };

/** "Owner", "owner", " OWNER " all become "Owner". Anything else is null. */
export function shopRoleOf(value: unknown): ShopRole | null {
  const text = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (text === "owner") return "Owner";
  if (text === "manager") return "Manager";
  if (text === "staff") return "Staff";
  return null;
}

/** Plain words for the sign-in failures a person can act on. */
export function signInMessage(raw: string): string {
  const text = raw.toLowerCase();
  if (text.includes("invalid login") || text.includes("invalid_grant")) {
    return "Email or password is not right.";
  }
  if (text.includes("email not confirmed")) {
    return "Open the link we sent to your email, then sign in.";
  }
  if (text.includes("rate limit") || text.includes("too many")) {
    return "Too many tries. Wait a few minutes and try again.";
  }
  if (text.includes("fetch") || text.includes("network")) {
    return "No connection to the sign-in service. Check the connection and try again.";
  }
  return "Sign-in failed. Check the email and password, then try again.";
}

type ProfileRow = { full_name: string | null; role: string | null };

async function readProfile(uid: string): Promise<ProfileRow | null> {
  const { data, error } = await getSupabase()
    .from("profiles")
    .select("full_name, role")
    .eq("id", uid)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as ProfileRow | null) ?? null;
}

/** Sign out of the sign-in service. The UI is already leaving. */
export async function endAuth(): Promise<void> {
  if (!supabaseConfigured) return;
  try {
    await getSupabase().auth.signOut();
  } catch {
    // The session ends on its own; nothing else to do here.
  }
}

async function sessionFor(uid: string, email: string): Promise<StartResult> {
  let row: ProfileRow | null = null;
  try {
    row = await readProfile(uid);
  } catch (caught) {
    console.warn("[refiner]", caught);
    return {
      kind: "error",
      message: "The app could not read your profile. Check the connection and try again.",
    };
  }

  // Accept any pending team invite for this user's email before checking profiles.
  if (supabaseConfigured) {
    try {
      await getSupabase().rpc("accept_team_invite");
    } catch (caught) {
      console.warn("[refiner] invite acceptance failed", caught);
    }
  }

  // Re-read profile after invite acceptance (invite may have created the profile).
  row = null;
  try {
    row = await readProfile(uid);
  } catch (caught) {
    console.warn("[refiner]", caught);
    return {
      kind: "error",
      message: "The app could not read your profile after invite check. Check the connection and try again.",
    };
  }

  // No row means no shop has added this email. The app never makes one.
  if (!row) {
    await endAuth();
    return { kind: "no-profile" };
  }

  return {
    kind: "ok",
    session: {
      uid,
      label: email.trim() || "signed-in user",
      name: (row.full_name ?? "").trim(),
      shopRole: shopRoleOf(row.role),
      mode: "local",
      signedIn: true,
    },
  };
}

export async function signInWithEmail(
  email: string,
  password: string,
): Promise<StartResult> {
  if (!supabaseConfigured) {
    return { kind: "error", message: "Sign-in is not set up in this build." };
  }

  const { data, error } = await getSupabase().auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) return { kind: "error", message: signInMessage(error.message) };
  if (!data.user) {
    return { kind: "error", message: "Sign-in failed. Try again." };
  }
  // Record the real sign-in time. Never let this block sign-in.
  try {
    await getSupabase().rpc("record_login", { p_device: deviceLabel() });
  } catch (caught) {
    console.warn("[refiner] record_login failed", caught);
  }
  return sessionFor(data.user.id, data.user.email ?? email.trim());
}

/** Send the sign-in service's own reset mail. */
export async function sendResetMail(email: string): Promise<void> {
  if (!supabaseConfigured) throw new Error("Sign-in is not set up in this build.");
  const { error } = await getSupabase().auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${window.location.origin}${window.location.pathname}`,
  });
  if (error) throw new Error(error.message);
}

/** The result of asking for the password of the person already signed in. */
export type PasswordCheck = "ok" | "wrong" | "failed";

/** Check a password without changing who is signed in. */
export async function checkPassword(
  email: string,
  password: string,
): Promise<PasswordCheck> {
  if (!supabaseConfigured) return "failed";
  const { error } = await getSupabase().auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (!error) return "ok";
  return /invalid login|invalid_grant/i.test(error.message) ? "wrong" : "failed";
}

/** Pick up the session left on this phone after a reload. */
export async function resumeSession(): Promise<StartResult | null> {
  if (!supabaseConfigured) return null;
  const { data, error } = await getSupabase().auth.getSession();
  if (error || !data.session) return null;
  return sessionFor(data.session.user.id, data.session.user.email ?? "");
}
