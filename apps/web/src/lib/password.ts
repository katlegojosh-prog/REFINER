import { getSupabase } from "./supabase";

/**
 * Set a new password on the account that is signed in. The sign-in service
 * checks the length and keeps the password; the app never stores it.
 */
export async function changePassword(newPassword: string): Promise<void> {
  const { error } = await getSupabase().auth.updateUser({
    password: newPassword,
  });
  if (error) throw new Error(error.message);
}
