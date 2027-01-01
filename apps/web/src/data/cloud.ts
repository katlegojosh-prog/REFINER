import {
  createStoreProduct,
  normaliseProductInput,
  type ProductInput,
} from "@refiner/contract";

import { readWithSession } from "../lib/backgroundRead";
import { getSupabase } from "../lib/supabase";
import { assertMemberEditable, teamMemberName } from "../lib/team";
import {
  CLOUD_STATUS_IN_STOCK,
  CLOUD_STATUS_TRASHED,
  rowFields,
  rowToProduct,
  type ProductRow,
} from "./cloudProducts";
import { createLocalRepository } from "./local";
import { writeEvent, type EventAction } from "./productEvents";
import type { Product, ShopRepository, Member, MemberRole, Store, LoginHistoryEntry } from "./types";

/** The one plain line a failed cloud write shows. */
export const CLOUD_FAIL_LINE =
  "Saved on this phone only. The shop did not get it.";

/** The shop's own words when a Staff member tries to change a price. */
export const PRICE_GUARD_LINE =
  "Only a manager can change a price or a category.";

/** The shop's refusal shows as it is; any other failure gets the plain line. */
function problemLine(caught: unknown): string {
  const raw = caught instanceof Error ? caught.message : "";
  return /only a manager can change a price or a category/i.test(raw)
    ? PRICE_GUARD_LINE
    : CLOUD_FAIL_LINE;
}

/**
 * Ids whose last cloud write failed. The phone copy is the truth for these, so
 * a cloud read must not replace it.
 */
const PENDING_KEY = "merchant.cloud.pending.v1";

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `local_${String(Date.now())}_${Math.random().toString(16).slice(2)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function pendingIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(PENDING_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string") : []);
  } catch {
    return new Set();
  }
}

function savePending(ids: Set<string>): void {
  try {
    window.localStorage.setItem(PENDING_KEY, JSON.stringify([...ids]));
  } catch {
    // A blocked store only costs the note; the line itself is still on the phone.
  }
}

function markPending(id: string): void {
  const ids = pendingIds();
  ids.add(id);
  savePending(ids);
}

function clearPending(id: string): void {
  const ids = pendingIds();
  if (!ids.delete(id)) return;
  savePending(ids);
}

/** The plain input a shelf line carries. */
function inputOf(product: Product): ProductInput {
  return {
    barcode: product.barcode,
    name: product.name,
    size: product.size,
    category: product.category,
    qty: product.qty,
    buy: product.buy,
    sell: product.sell,
    expiry: product.expiry,
    note: product.note,
    ...(((product as Product & { photo?: string }).photo)
      ? { photo: (product as Product & { photo?: string }).photo as string }
      : {}),
  };
}

const ROW_COLUMNS =
  "id, name, barcode, quantity, expiry_date, status, size, price, category, created_by, updated_by";

const PLAN_COLUMNS = "store_id, plan_json, updated_at";

type TeamMemberRow = {
  user_id: string;
  role: string;
  name?: string | null;
  email?: string | null;
  last_seen_at?: string | null;
  last_login_at?: string | null;
};

/**
 * The shop's shelf in `public.products`, with a copy on this phone.
 *
 * A product add or count awaits the cloud first, so a failed write leaves no
 * false row or count. A cloud row is never deleted — a cleared line gets
 * `status = trashed`. The writes also add one row to the shop's log in
 * `product_events`.
 */
export function createCloudRepository(
  uid: string,
  email: string,
  fullName: string,
  onProblem: (line: string) => void,
): ShopRepository {
  const local = createLocalRepository({ seed: false });
  // The profile's full name, else the part before the @ in the email.
  const actorName = fullName.trim() || email.split("@")[0]?.trim() || email;
  // Last store read from the cloud, kept for an offline start.
  let lastCloudStore: Store | null = null;

  /** One row in the shop's log. A failed log row never spoils the shelf write. */
  async function log(
    action: EventAction,
    productId: string,
    productName: string,
    fromStatus: string | null,
    toStatus: string,
    amount: number | null,
  ): Promise<void> {
    try {
      await writeEvent({
        product_id: productId,
        product_name: productName,
        action,
        from_status: fromStatus,
        to_status: toStatus,
        actor_id: uid,
        actor_email: email,
        amount,
        actor_name: actorName,
      });
    } catch (caught) {
      console.warn("[refiner] event write failed", caught);
    }
  }

  /** Read the planogram through the session-gated background read lane. */
  async function fetchPlanogram(storeId: string) {
    return readWithSession<any>("planogram", (supabase) =>
      supabase
        .from("planogram")
        .select(PLAN_COLUMNS)
        .eq("store_id", storeId)
        .maybeSingle(),
    );
  }

  /** Save the planogram to Supabase. */
  async function savePlanogramToSupabase(storeId: string, plan: any): Promise<void> {
    const { error } = await getSupabase()
      .from("planogram")
      .upsert({ store_id: storeId, plan_json: plan, updated_at: new Date().toISOString() });
    if (error) throw error;
  }

  async function fetchRows(): Promise<ProductRow[]> {
    const result = await readWithSession<ProductRow[]>("products", (supabase) =>
      supabase.from("products").select(ROW_COLUMNS),
    );
    if (!result.ok) throw result.failure.error;
    return result.data ?? [];
  }

  async function insertRow(
    id: string,
    input: ProductInput,
    createdBy: string,
  ): Promise<void> {
    const { error } = await getSupabase()
      .from("products")
      .insert({ id, ...rowFields(input), created_by: createdBy || uid });
    if (error) throw new Error(error.message);
  }

  /** Returns false when no row carries that id. */
  async function updateRow(
    id: string,
    input: ProductInput,
    patch: Record<string, unknown> = {},
  ): Promise<boolean> {
    const { data, error } = await getSupabase()
      .from("products")
      .update({ ...rowFields(input), ...patch, updated_by: uid })
      .eq("id", id)
      .select("id");
    if (error) throw new Error(error.message);
    return Array.isArray(data) && data.length > 0;
  }

  async function report(caught: unknown, id: string): Promise<void> {
    console.warn("[refiner] cloud write failed", caught);
    markPending(id);
    onProblem(problemLine(caught));
  }

  /** Bring the cloud shelf onto this phone, without losing phone-only lines. */
  async function syncFromCloud(
    storeId: string,
    current: () => Product[],
    onError?: (error: Error) => void,
  ): Promise<void> {
    let rows: ProductRow[];
    try {
      rows = await fetchRows();
    } catch (caught) {
      console.warn("[refiner] cloud read failed", caught);
      onError?.(caught instanceof Error ? caught : new Error(String(caught)));
      return;
    }

    const pending = pendingIds();
    const onCloud = new Set(rows.map((row) => row.id));

    for (const row of rows) {
      if (pending.has(row.id)) continue;
      let product: Product | null = null;
      try {
        product = rowToProduct(row);
      } catch (caught) {
        // One unreadable row must not hide the rest of the shelf.
        console.warn("[refiner] cloud row skipped", row.id, caught);
        continue;
      }
      if (product) {
        // Same id and same fields: the phone copy is replaced by the shop copy.
        await local.restoreProduct(storeId, product);
        continue;
      }
      // Cleared in the cloud: hide it here too, but never delete a cloud row.
      const copy = current().find((entry) => entry.id === row.id);
      if (copy) await local.removeProduct(storeId, copy);
    }

    // Lines the cloud does not have wait on this phone, so a failed write is
    // never thrown away by the next start.
    for (const product of current()) {
      if (!onCloud.has(product.id)) markPending(product.id);
    }
  }

  return {
    ...local,

    async listStores(signedUid) {
      let profile: { store_id?: unknown; role?: unknown } | null = null;
      try {
        const { data, error } = await getSupabase()
          .from("profiles")
          .select("store_id, role")
          .eq("id", signedUid)
          .maybeSingle();
        if (error) throw new Error((error as { message?: string }).message ?? String(error));
        profile = (data as { store_id?: unknown; role?: unknown } | null) ?? null;
      } catch (caught) {
        console.warn("[refiner] cloud profile read failed", caught);
        return lastCloudStore ? [lastCloudStore] : [];
      }

      const storeId =
        typeof profile?.store_id === "string" ? profile.store_id.trim() : "";
      if (storeId) {
        let name = "Your shop";
        try {
          const { data, error } = await getSupabase()
            .from("stores")
            .select("name")
            .eq("id", storeId)
            .maybeSingle();
          if (error) {
            console.warn("[refiner] cloud store name read failed", error);
          } else if (
            data &&
            typeof (data as { name?: unknown }).name === "string" &&
            (data as { name: string }).name.trim()
          ) {
            name = (data as { name: string }).name.trim();
          }
        } catch (caught) {
          console.warn("[refiner] cloud store name read failed", caught);
        }
        const now = nowIso();
        const store: Store = {
          id: storeId,
          name,
          ownerId:
            lastCloudStore && lastCloudStore.id === storeId
              ? lastCloudStore.ownerId
              : "",
          ownerName:
            lastCloudStore && lastCloudStore.id === storeId
              ? (lastCloudStore.ownerName ?? "")
              : "",
          currency: "ZAR",
          schemaVersion: 4,
          createdAt: now,
          updatedAt: now,
        };
        lastCloudStore = store;
        return [store];
      }

      // No cloud shop on the profile: a new account keeps the phone fallback.
      const stores = await local.listStores(signedUid);
      if (stores.length > 0) return stores;
      return [await local.createStore(signedUid, "My shop")];
    },

    watchStore(storeId, onData, onError) {
      let active = true;
      let lastEmitted: Store | null = null;
      const load = async () => {
        try {
          const supabase = getSupabase();
          let name = "Your shop";
          try {
            const { data, error } = await supabase
              .from("stores")
              .select("name")
              .eq("id", storeId)
              .maybeSingle();
            if (error) {
              console.warn("[refiner] cloud store read failed", error);
            } else if (
              data &&
              typeof (data as { name?: unknown }).name === "string" &&
              (data as { name: string }).name.trim()
            ) {
              name = (data as { name: string }).name.trim();
            }
          } catch (caught) {
            console.warn("[refiner] cloud store read failed", caught);
          }

          let ownerId = "";
          let ownerName = "";
          let ownerLastSeenAt: string | null = null;
          let ownerLastLoginAt: string | null = null;
          try {
            const result = await readWithSession<TeamMemberRow[]>(
              "list_team_members",
              (client) =>
                client.rpc("list_team_members", { p_store_id: storeId }),
            );
            if (!result.ok) {
              console.warn("[refiner] owner lookup failed", result.failure.error);
            } else {
              const rows = Array.isArray(result.data) ? result.data : [];
              const owner = rows.find(
                (row) => String(row.role ?? "").toLowerCase() === "owner",
              );
              if (owner && typeof owner.user_id === "string" && owner.user_id.trim()) {
                ownerId = owner.user_id.trim();
                ownerName = teamMemberName({
                  name: owner.name,
                  email: owner.email,
                  uid: owner.user_id,
                });
                ownerLastSeenAt =
                  typeof owner.last_seen_at === "string" ? owner.last_seen_at : null;
                ownerLastLoginAt =
                  typeof owner.last_login_at === "string" ? owner.last_login_at : null;
              }
            }
          } catch (caught) {
            console.warn("[refiner] owner lookup failed", caught);
          }

          if (!active) return;
          const now = nowIso();
          const store: Store = {
            id: storeId,
            name,
            ownerId,
            ownerName,
            ownerLastSeenAt,
            ownerLastLoginAt,
            currency: "ZAR",
            schemaVersion: 4,
            createdAt: now,
            updatedAt: now,
          };
          lastCloudStore = store;
          lastEmitted = store;
          onData(store);
        } catch (caught) {
          if (!active) return;
          console.warn("[refiner] cloud store read failed", caught);
          if (lastEmitted) {
            onData(lastEmitted);
            return;
          }
          onError(caught instanceof Error ? caught : new Error(String(caught)));
        }
      };
      void load();
      return () => {
        active = false;
      };
    },

    watchProducts(storeId, onData, onError) {
      let latest: Product[] = [];
      const offLocal = local.watchProducts(
        storeId,
        (list) => {
          latest = list;
          onData(list);
        },
        onError,
      );
      void syncFromCloud(storeId, () => latest, onError).catch((caught: unknown) => {
        console.warn("[refiner] cloud sync failed", caught);
      });
      return offLocal;
    },

    async createProduct(storeId, createdBy, input) {
      const clean = normaliseProductInput(input);
      if (!clean.name) throw new Error("Give the product a name.");
      const product: Product = {
        ...createStoreProduct(clean, { createdBy: createdBy || uid, now: nowIso() }),
        id: newId(),
      };
      // Await the cloud write first, so a failure leaves no false row.
      await insertRow(product.id, clean, createdBy);
      await local.restoreProduct(storeId, product);
      clearPending(product.id);
      await log(
        "add",
        product.id,
        clean.name,
        null,
        CLOUD_STATUS_IN_STOCK,
        clean.qty,
      );
    },

    async updateProduct(storeId, product, input) {
      const clean = normaliseProductInput(input);
      if (!clean.name) throw new Error("Give the product a name.");
      // Await the cloud write first, so a failure leaves the old count in place.
      const touched = await updateRow(product.id, clean);
      // A line the cloud never got is inserted now instead of failing again.
      if (!touched) await insertRow(product.id, clean, product.createdBy);
      await local.updateProduct(storeId, product, clean);
      clearPending(product.id);

      // One log row per kind of change, so a count and a new date both show.
      if (clean.qty !== product.qty) {
        await log(
          "count",
          product.id,
          clean.name,
          null,
          CLOUD_STATUS_IN_STOCK,
          clean.qty,
        );
      }
      if (clean.expiry !== product.expiry) {
        await log(
          "date",
          product.id,
          clean.name,
          null,
          CLOUD_STATUS_IN_STOCK,
          clean.qty,
        );
      }
      if (clean.sell !== product.sell) {
        await log(
          "markdown",
          product.id,
          clean.name,
          null,
          CLOUD_STATUS_IN_STOCK,
          clean.qty,
        );
      }
    },

    async removeProduct(storeId, product) {
      await local.removeProduct(storeId, product);
      try {
        const { error } = await getSupabase()
          .from("products")
          .update({ status: CLOUD_STATUS_TRASHED, updated_by: uid })
          .eq("id", product.id);
        if (error) throw new Error(error.message);
        await log(
          "clear",
          product.id,
          product.name,
          CLOUD_STATUS_IN_STOCK,
          CLOUD_STATUS_TRASHED,
          product.qty,
        );
      } catch (caught) {
        console.warn("[refiner] cloud clear failed", caught);
        onProblem(problemLine(caught));
      }
    },

    async restoreProduct(storeId, product) {
      await local.restoreProduct(storeId, product);
      const clean = normaliseProductInput(inputOf(product));
      try {
        const touched = await updateRow(product.id, clean, {
          status: CLOUD_STATUS_IN_STOCK,
        });
        if (!touched) await insertRow(product.id, clean, product.createdBy);
        clearPending(product.id);
        await log(
          "undo",
          product.id,
          clean.name,
          CLOUD_STATUS_TRASHED,
          CLOUD_STATUS_IN_STOCK,
          null,
        );
      } catch (caught) {
        await report(caught, product.id);
      }
    },

    watchPlanogram(storeId: string, onData: (plan: any) => void, onError: (err: Error) => void) {
      let active = true;
      let latestPlan: any = null;
      let retryTimer: number | null = null;
      let attempt = 0;
      let lastEmitted = "";
      const emit = (plan: any) => {
        const key = JSON.stringify(plan);
        if (key === lastEmitted) return;
        lastEmitted = key;
        onData(plan);
      };
      const load = async () => {
        const result = await fetchPlanogram(storeId);
        if (!active) return;
        if (result.ok) {
          attempt = 0;
          latestPlan = result.data ? result.data.plan_json : null;
          emit(latestPlan);
          return;
        }
        if (result.failure.kind !== "session") onError(result.failure.error);
        // A 403 is a permission refusal, not a reason to retry.
        if (result.failure.kind === "forbidden") return;
        const delay = [2000, 4000, 8000][Math.min(attempt, 2)] ?? 8000;
        attempt += 1;
        retryTimer = window.setTimeout(() => void load(), delay);
      };
      void load();
      // Fall back to phone copy if the cloud has no planogram row yet.
      // Local writes from other collections must not look like a recovery.
      const offLocal = local.watchPlanogram(storeId, (list) => {
        emit(latestPlan !== null ? latestPlan : list);
      }, onError);
      // When the cloud read has had time to answer, switch to it.
      const timer = window.setTimeout(() => {
        offLocal();
      }, 5000);
      return () => {
        active = false;
        window.clearTimeout(timer);
        if (retryTimer !== null) window.clearTimeout(retryTimer);
        offLocal();
      };
    },

    async addMember(storeId: string, memberUid: string, role: MemberRole, addedBy: string) {
      await local.addMember(storeId, memberUid, role, addedBy);
      const { error } = await getSupabase()
        .from("store_members")
        .insert({ store_id: storeId, user_id: memberUid, role, created_at: new Date().toISOString() });
      if (error) throw new Error(error.message);
    },

    async setMemberRole(storeId: string, member: Member, role: MemberRole) {
      assertMemberEditable(lastCloudStore?.ownerId ?? "", member);
      await local.setMemberRole(storeId, member, role);
      const { error } = await getSupabase()
        .from("store_members")
        .update({ role }).eq("user_id", member.uid).eq("store_id", storeId);
      if (error) throw new Error(error.message);
    },

    async removeMember(storeId: string, member: Member) {
      assertMemberEditable(lastCloudStore?.ownerId ?? "", member);
      await local.removeMember(storeId, member);
      const { error } = await getSupabase()
        .from("store_members")
        .delete().eq("user_id", member.uid).eq("store_id", storeId);
      if (error) throw new Error(error.message);
    },

    async restoreMember(storeId: string, member: Member) {
      await local.restoreMember(storeId, member);
      const { error } = await getSupabase()
        .from("store_members")
        .upsert({ store_id: storeId, user_id: member.uid, role: member.role, created_at: member.createdAt || new Date().toISOString() }, { onConflict: "store_id,user_id" });
      if (error) throw new Error(error.message);
    },

    /** Accept any pending team invites for the signed-in user's email */
    async acceptPendingInvites(uid: string, email: string): Promise<void> {
      const { data, error } = await getSupabase()
        .from("team_invites")
        .select("*")
        .eq("email", email.toLowerCase().trim())
        .is("accepted_at", null)
        .limit(1);
      if (error) throw error;
      if (!data || data.length === 0) return;

      const invite = data[0];
      // Add the user as a member with the invited role
      await local.addMember(invite.store_id, uid, invite.role, uid);
      // Mark the invite as accepted
      const { error: updateError } = await getSupabase()
        .from("team_invites")
        .update({ accepted_at: new Date().toISOString(), accepted_by: uid })
        .eq("id", invite.id);
      if (updateError) throw updateError;
    },

    /** Create a pending team invite for a new member */
    async createTeamInvite(storeId: string, email: string, role: "manager" | "staff", invitedBy: string): Promise<string> {
      const normalizedEmail = email.toLowerCase().trim();
      const { data, error } = await getSupabase()
        .from("team_invites")
        .insert({ store_id: storeId, email: normalizedEmail, role, invited_by: invitedBy, accepted_at: null, created_at: new Date().toISOString() })
        .select("id")
        .single();
      if (error) throw error;
      return data.id;
    },

    /** List all pending invites for a store */
    async listPendingInvites(storeId: string): Promise<Array<{ id: string; storeId: string; email: string; role: "manager" | "staff"; invitedBy: string; createdAt: string; acceptedAt: string | null; acceptedBy: string | null }>> {
      const result = await readWithSession<
        Array<{
          id: string;
          store_id: string;
          email: string;
          role: "manager" | "staff";
          invited_by: string;
          created_at: string;
          accepted_at: string | null;
          accepted_by: string | null;
        }>
      >("team_invites", (supabase) =>
        supabase
          .from("team_invites")
          .select("id, store_id, email, role, invited_by, created_at, accepted_at, accepted_by")
          .eq("store_id", storeId)
          .is("accepted_at", null),
      );
      if (!result.ok) throw result.failure.error;
      return (result.data ?? []).map((invite) => ({
        id: invite.id,
        storeId: invite.store_id,
        email: invite.email,
        role: invite.role,
        invitedBy: invite.invited_by,
        createdAt: invite.created_at,
        acceptedAt: invite.accepted_at,
        acceptedBy: invite.accepted_by,
      }));
    },

    /** Cancel a pending invite */
    async cancelTeamInvite(storeId: string, inviteId: string): Promise<void> {
      const { error } = await getSupabase()
        .from("team_invites")
        .update({ accepted_at: new Date(0) })
        .eq("id", inviteId);
      if (error) throw error;
    },

    async listLoginHistory(storeId: string, limit?: number): Promise<LoginHistoryEntry[]> {
      const result = await readWithSession<
        Array<{
          name: string;
          role: string;
          signed_in_at: string;
          device: string;
        }>
      >("list_login_history", (supabase) =>
        supabase.rpc("list_login_history", {
          p_store_id: storeId,
          p_limit: limit ?? 20,
        }),
      );
      if (!result.ok) throw result.failure.error;
      return (result.data ?? []).map((row) => ({
        name: typeof row.name === "string" ? row.name : "",
        role: typeof row.role === "string" ? row.role : "",
        signedInAt:
          typeof row.signed_in_at === "string" ? row.signed_in_at : "",
        device: typeof row.device === "string" ? row.device : "",
      }));
    },

    watchMembers(storeId: string, onData: (members: Member[]) => void, onError: (err: Error) => void) {
      let latestMembers: Member[] = [];
      let active = true;
      let retryTimer: number | null = null;
      let attempt = 0;
      const load = async () => {
        const result = await readWithSession<TeamMemberRow[]>(
          "list_team_members",
          (supabase) =>
            supabase.rpc("list_team_members", { p_store_id: storeId }),
        );
        if (!active) return;
        if (!result.ok) {
          if (result.failure.kind !== "session") onError(result.failure.error);
          // A 403 is a permission refusal. Show the quiet strip; do not retry.
          if (result.failure.kind === "forbidden") return;
          const delay = [2000, 4000, 8000][Math.min(attempt, 2)] ?? 8000;
          attempt += 1;
          retryTimer = window.setTimeout(() => void load(), delay);
          return;
        }
        attempt = 0;
        const rows = Array.isArray(result.data) ? result.data : [];
        const members: Member[] = [];
        for (const m of rows) {
          const role = String(m.role ?? "").toLowerCase();
          if (role !== "manager" && role !== "staff") continue;
          const uid = typeof m.user_id === "string" ? m.user_id : "";
          if (!uid) continue;
          members.push({
            id: uid,
            uid,
            role: role as MemberRole,
            name: teamMemberName({ name: m.name, email: m.email, uid }),
            email: typeof m.email === "string" ? m.email : "",
            addedBy: "",
            createdAt: "",
            schemaVersion: 4 as const,
            updatedAt: "",
            lastSeenAt:
              typeof m.last_seen_at === "string" ? m.last_seen_at : null,
            lastLoginAt:
              typeof m.last_login_at === "string" ? m.last_login_at : null,
          });
        }
        latestMembers = members.sort((a, b) => {
          const byRole = a.role.localeCompare(b.role);
          return byRole || (a.name ?? "").localeCompare(b.name ?? "");
        });
        if (active) onData(latestMembers);
      };
      void load();
      const timer = window.setInterval(() => void load(), 30000);
      // Local writes from other collections must not look like a recovery.
      let lastLocal = "";
      const offLocal = local.watchMembers(storeId, (list) => {
        if (latestMembers.length > 0) {
          onData(latestMembers);
          return;
        }
        const key = JSON.stringify(list);
        if (key === lastLocal) return;
        lastLocal = key;
        onData(list);
      }, onError);
      return () => {
        active = false;
        window.clearInterval(timer);
        if (retryTimer !== null) window.clearTimeout(retryTimer);
        offLocal();
      };
    },

    async savePlanogram(storeId: string, plan: any) {
      try {
        await savePlanogramToSupabase(storeId, plan);
      } catch (caught: any) {
        onProblem(problemLine(caught));
      }
    },
  };
}
