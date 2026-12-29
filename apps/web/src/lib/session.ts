/** What the shop's profile says about the person, in the words it uses. */
export type ShopRole = "Owner" | "Manager" | "Staff";

/**
 * Who is using the app. A real account comes from Supabase Auth and its row in
 * public.profiles; the demo session has no account and no role.
 */
export type Session = {
  uid: string;
  /** The email, or "Local demo". */
  label: string;
  /** The full name from public.profiles. "" for the demo. */
  name: string;
  /** The role from public.profiles. Null for the demo. */
  shopRole: ShopRole | null;
  /** Where the shop data is kept. Sign-in does not move it to the cloud yet. */
  mode: "firestore" | "local";
  /** True for a real account; false for the demo that needs no sign-in. */
  signedIn: boolean;
};

/** The demo session: this phone only, no account, no shop role. */
export const DEMO_SESSION: Session = {
  uid: "local_demo",
  label: "Local demo",
  name: "",
  shopRole: null,
  mode: "local",
  signedIn: false,
};
