import { getSupabase, supabaseConfigured } from "./supabase";

/**
 * The phone code lock. A 6-digit code from a free phone app (Google
 * Authenticator, Authy, Microsoft Authenticator) is asked after the password.
 * A stolen password alone is then not enough. The sign-in service keeps the
 * secret; this app never stores it.
 */

/** The two plain lines for a code that does not match. */
export const CODE_WRONG_SET_UP = "That code is not right. Try again.";
export const CODE_WRONG_SIGN_IN = "That code is not right.";

export const CODE_FAILED_LINE =
  "The sign-in service could not be reached. Try again.";

/** What "Set up code" shows: the QR picture, the secret, and the factor id. */
export type PhoneCodeSetUp = {
  factorId: string;
  /** An SVG picture of the QR code. */
  qrCode: string;
  /** The same secret as text, for a phone that cannot scan. */
  secret: string;
};

export type CodeResult = "ok" | "wrong" | "failed";

/** Keep only digits, so a pasted space or dash does no harm. */
export function cleanCode(input: string): string {
  return input.replace(/\D/g, "").slice(0, 6);
}

/** True when the field holds all six digits. */
export function codeReady(code: string): boolean {
  return cleanCode(code).length === 6;
}

type FactorRow = {
  id: string;
  factor_type?: string;
  status?: string;
};

async function factors(): Promise<FactorRow[]> {
  const { data, error } = await getSupabase().auth.mfa.listFactors();
  if (error) throw new Error(error.message);
  const all = (data?.all ?? []) as FactorRow[];
  return all.filter((row) => row.factor_type === "totp");
}

function isVerified(row: FactorRow): boolean {
  return row.status === "verified";
}

/** True when the signed-in person has a code set up. */
export async function hasPhoneCode(): Promise<boolean> {
  if (!supabaseConfigured) return false;
  return (await factors()).some(isVerified);
}

/**
 * True after a password sign-in when the person still has to type a code.
 * The sign-in service says so itself: the session is at "aal1" (password only)
 * and the account needs "aal2" (password and code).
 */
export async function needsPhoneCode(): Promise<boolean> {
  if (!supabaseConfigured) return false;
  const { data, error } =
    await getSupabase().auth.mfa.getAuthenticatorAssuranceLevel();
  if (error) throw new Error(error.message);
  return data?.nextLevel === "aal2" && data?.currentLevel !== "aal2";
}

/**
 * Begin the set-up: the sign-in service makes a new secret and returns it as a
 * QR picture and as plain text. The code is not on yet until a code is typed.
 */
export async function startPhoneCode(): Promise<PhoneCodeSetUp> {
  const auth = getSupabase().auth;

  // A half-finished set-up has no code on it; clear it so the new one is clean.
  for (const row of await factors()) {
    if (!isVerified(row)) {
      await auth.mfa.unenroll({ factorId: row.id });
    }
  }

  const { data, error } = await auth.mfa.enroll({
    factorType: "totp",
    friendlyName: "Phone code lock",
  });
  if (error || !data) throw new Error(error?.message ?? "No set-up came back.");
  if (!data.totp) throw new Error("No set-up came back.");

  return {
    factorId: data.id,
    qrCode: data.totp.qr_code,
    secret: data.totp.secret,
  };
}

/** Turn the code on: the typed code must match the secret. */
export async function finishPhoneCode(
  factorId: string,
  typed: string,
): Promise<CodeResult> {
  const auth = getSupabase().auth;
  const code = cleanCode(typed);
  if (!codeReady(code)) return "wrong";

  const { data: challenge, error: challengeError } = await auth.mfa.challenge({
    factorId,
  });
  if (challengeError || !challenge) return "failed";

  const { error } = await auth.mfa.verify({
    factorId,
    challengeId: challenge.id,
    code,
  });
  if (!error) return "ok";
  return looksWrong(error.message) ? "wrong" : "failed";
}

/** Remove the code. The next sign-in asks only for the password. */
export async function removePhoneCode(): Promise<void> {
  const auth = getSupabase().auth;
  for (const row of await factors()) {
    if (isVerified(row)) {
      const { error } = await auth.mfa.unenroll({ factorId: row.id });
      if (error) throw new Error(error.message);
    }
  }
}

/** Check the code typed on the sign-in screen. */
export async function checkSignInCode(typed: string): Promise<CodeResult> {
  const code = cleanCode(typed);
  if (!codeReady(code)) return "wrong";

  const row = (await factors()).find(isVerified);
  if (!row) return "failed";

  const auth = getSupabase().auth;
  const { data: challenge, error: challengeError } = await auth.mfa.challenge({
    factorId: row.id,
  });
  if (challengeError || !challenge) return "failed";

  const { error } = await auth.mfa.verify({
    factorId: row.id,
    challengeId: challenge.id,
    code,
  });
  if (!error) return "ok";
  return looksWrong(error.message) ? "wrong" : "failed";
}

/** The service's word for a code that does not match. */
function looksWrong(message: string): boolean {
  const text = message.toLowerCase();
  return (
    text.includes("invalid") ||
    text.includes("totp") ||
    text.includes("code") ||
    text.includes("verification")
  );
}
