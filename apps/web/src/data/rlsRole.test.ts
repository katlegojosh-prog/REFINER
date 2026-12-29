import { randomUUID } from "node:crypto";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.RLS_SUPABASE_URL ?? "";
const key = process.env.RLS_SUPABASE_KEY ?? "";

type RoleName = "owner" | "manager" | "staff";

const accounts: Record<RoleName, { email: string; password: string; role: string }> = {
  owner: {
    email: process.env.RLS_OWNER_EMAIL ?? "",
    password: process.env.RLS_OWNER_PASSWORD ?? "",
    role: "Owner",
  },
  manager: {
    email: process.env.RLS_MANAGER_EMAIL ?? "",
    password: process.env.RLS_MANAGER_PASSWORD ?? "",
    role: "Manager",
  },
  staff: {
    email: process.env.RLS_STAFF_EMAIL ?? "",
    password: process.env.RLS_STAFF_PASSWORD ?? "",
    role: "Staff",
  },
};

const configured = Boolean(
  url &&
    key &&
    (Object.keys(accounts) as RoleName[]).every(
      (role) => accounts[role].email && accounts[role].password,
    ),
);

const clients: Partial<Record<RoleName, SupabaseClient>> = {};
const createdInviteEmails: string[] = [];
let storeId = "";
let ownerUid = "";
let staffUid = "";

(configured ? describe : describe.skip)("RLS role checks (live Supabase)", () => {
  beforeAll(async () => {
    for (const role of Object.keys(accounts) as RoleName[]) {
      const client = createClient(url, key, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          storageKey: `rls-test-${role}-${randomUUID()}`,
        },
      });
      const { data, error } = await client.auth.signInWithPassword({
        email: accounts[role].email,
        password: accounts[role].password,
      });
      if (error || !data.user) {
        throw new Error(`Could not sign in ${role}: ${error?.message ?? "no user"}`);
      }
      clients[role] = client;
      const profile = await client
        .from("profiles")
        .select("role, store_id")
        .eq("id", data.user.id)
        .single();
      expect(profile.error).toBeNull();
      expect(profile.data?.role).toBe(accounts[role].role);
      if (role === "owner") {
        storeId = (profile.data?.store_id as string | null) ?? "";
        ownerUid = data.user.id;
      }
      if (role === "staff") staffUid = data.user.id;
    }
    expect(storeId).not.toBe("");
  });

  afterAll(async () => {
    const owner = clients.owner;
    if (owner && createdInviteEmails.length > 0) {
      await owner.from("team_invites").delete().in("email", createdInviteEmails);
    }
  });

  it("signed-out baseline cannot read shop data or write a member", async () => {
    const anon = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const session = await anon.auth.getSession();
    expect(session.data.session).toBeNull();

    for (const table of ["products", "team_invites", "store_members", "planogram"]) {
      const result = await anon.from(table).select("*").limit(1);
      expect(result.error, `${table} select for anon`).toBeNull();
      expect(result.data ?? [], `${table} rows for anon`).toEqual([]);
    }

    const write = await anon.from("store_members").insert({
      store_id: storeId,
      user_id: staffUid,
      role: "staff",
    });
    expect(write.error).not.toBeNull();
  });

  it.each<RoleName>(["owner", "manager", "staff"])(
    "%s reads shop tables without a 403",
    async (role) => {
      const client = clients[role];
      if (!client) throw new Error(`No ${role} client.`);

      const products = await client.from("products").select("id").limit(5);
      expect(products.error).toBeNull();
      expect((products.data ?? []).length).toBeGreaterThan(0);

      const invites = await client.from("team_invites").select("id").limit(5);
      expect(invites.error).toBeNull();
      expect(Array.isArray(invites.data)).toBe(true);

      const plan = await client
        .from("planogram")
        .select("store_id")
        .eq("store_id", storeId);
      expect(plan.error).toBeNull();

      const members = await client
        .from("store_members")
        .select("user_id")
        .eq("store_id", storeId);
      expect(members.error).toBeNull();

      const events = await client.from("product_events").select("id").limit(1);
      expect(events.error).toBeNull();
    },
  );

  it("owner can create, list and delete a pending invite", async () => {
    const owner = clients.owner;
    if (!owner) throw new Error("No owner client.");
    const email = `rls-owner-${randomUUID()}@example.com`;
    createdInviteEmails.push(email);

    const created = await owner
      .from("team_invites")
      .insert({
        store_id: storeId,
        email,
        role: "staff",
        invited_by: ownerUid,
      })
      .select("id")
      .single();
    expect(created.error).toBeNull();
    const id = created.data?.id as string;

    const listed = await owner
      .from("team_invites")
      .select("id")
      .eq("store_id", storeId)
      .is("accepted_at", null);
    expect(listed.error).toBeNull();
    expect((listed.data ?? []).some((row) => row.id === id)).toBe(true);

    const removed = await owner.from("team_invites").delete().eq("id", id);
    expect(removed.error).toBeNull();
  });

  it("manager can invite staff, but not another manager", async () => {
    const manager = clients.manager;
    if (!manager) throw new Error("No manager client.");
    const email = `rls-manager-${randomUUID()}@example.com`;
    createdInviteEmails.push(email);

    const allowed = await manager
      .from("team_invites")
      .insert({
        store_id: storeId,
        email,
        role: "staff",
        invited_by: (await manager.auth.getUser()).data.user?.id,
      })
      .select("id")
      .single();
    expect(allowed.error).toBeNull();
    if (allowed.data?.id) {
      await manager.from("team_invites").delete().eq("id", allowed.data.id);
    }

    const denied = await manager
      .from("team_invites")
      .insert({
        store_id: storeId,
        email: `rls-manager-denied-${randomUUID()}@example.com`,
        role: "manager",
        invited_by: (await manager.auth.getUser()).data.user?.id,
      })
      .select("id");
    expect(denied.error?.code).toBe("42501");
  });

  it("staff cannot write tables reserved for owner and manager", async () => {
    const staff = clients.staff;
    if (!staff) throw new Error("No staff client.");

    const invite = await staff.from("team_invites").insert({
      store_id: storeId,
      email: `rls-staff-${randomUUID()}@example.com`,
      role: "staff",
      invited_by: staffUid,
    });
    expect(invite.error?.code).toBe("42501");

    const plan = await staff.from("planogram").insert({
      store_id: storeId,
      plan_json: {},
      updated_at: new Date().toISOString(),
    });
    expect(plan.error?.code).toBe("42501");

    const member = await staff.from("store_members").insert({
      store_id: storeId,
      user_id: staffUid,
      role: "staff",
    });
    expect(member.error?.code).toBe("42501");

    const profile = await staff
      .from("profiles")
      .update({ role: "Manager" })
      .eq("id", staffUid)
      .select("id");
    expect(profile.error?.code).toBe("42501");
  });
});
