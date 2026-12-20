import { afterAll, describe, expect, it } from "vitest";
import { admin, anon, cleanup, createUser } from "./helpers";

afterAll(cleanup);

describe("roles", () => {
  it("a normal user cannot grant themselves any role", async () => {
    const u = await createUser();
    const r = await u.client.from("user_roles").insert({ user_id: u.id, role: "super_admin" });
    expect(r.error).not.toBeNull();
    const { data } = await admin.from("user_roles").select("id").eq("user_id", u.id);
    expect(data).toEqual([]);
  });

  it("anon cannot touch roles", async () => {
    const u = await createUser();
    const r = await anon().from("user_roles").insert({ user_id: u.id, role: "super_admin" });
    expect(r.error).not.toBeNull();
  });

  it("even a super_admin cannot grant a role to themselves", async () => {
    const boss = await createUser(["super_admin"]);
    const r = await boss.client.from("user_roles").insert({ user_id: boss.id, role: "finance" });
    expect(r.error).not.toBeNull();
  });

  it("a non-super_admin staff member cannot grant roles to others", async () => {
    const editor = await createUser(["content_admin"]);
    const target = await createUser();
    const r = await editor.client
      .from("user_roles")
      .insert({ user_id: target.id, role: "content_admin" });
    expect(r.error).not.toBeNull();
  });

  it("a super_admin can grant and revoke roles for others, and it is audited", async () => {
    const boss = await createUser(["super_admin"]);
    const target = await createUser();
    const grant = await boss.client
      .from("user_roles")
      .insert({ user_id: target.id, role: "translator" })
      .select("id, granted_by")
      .single();
    expect(grant.error).toBeNull();
    expect(grant.data?.granted_by).toBe(boss.id);

    const revoke = await boss.client
      .from("user_roles")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", grant.data!.id)
      .select("id");
    expect(revoke.data?.length).toBe(1);

    const { data: logs } = await admin
      .from("admin_audit_logs")
      .select("action, actor_id")
      .eq("entity_id", grant.data!.id);
    expect(logs?.map((l) => l.action).sort()).toEqual(["role.grant", "role.update"]);
    expect(logs?.every((l) => l.actor_id === boss.id)).toBe(true);
  });

  it("users only see their own role rows", async () => {
    const a = await createUser(["content_admin"]);
    const b = await createUser(["finance"]);
    const { data } = await b.client.from("user_roles").select("user_id");
    expect(data?.every((r) => r.user_id === b.id)).toBe(true);
    expect(data?.some((r) => r.user_id === a.id)).toBe(false);
  });

  it("users cannot change their own account status (suspension)", async () => {
    const u = await createUser();
    const r = await u.client.from("profiles").update({ status: "suspended" }).eq("id", u.id);
    expect(r.error).not.toBeNull();
  });
});
