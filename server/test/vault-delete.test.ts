import { describe, expect, it } from "vitest";
import { makeApp, rec } from "./helpers.ts";

type Ctx = ReturnType<typeof makeApp>;

async function linkWeb(ctx: Ctx, phoneToken: string) {
  const link = (await ctx.call("POST", "/v1/link/sessions", { body: { webPub: "web-pub-key", label: "Chrome" } })).json;
  await ctx.call("POST", "/v1/link/scan", { token: phoneToken, body: { id: link.id, nonce: link.nonce } });
  await ctx.call("POST", "/v1/link/approve", { token: phoneToken, body: { id: link.id, nonce: link.nonce, envelope: "eA==" } });
  return (await ctx.call("GET", `/v1/link/sessions/${link.id}`, { headers: { "x-link-secret": link.secret } })).json.token as string;
}

async function group(ctx: Ctx, ownerToken: string) {
  const id = (await ctx.call("POST", "/v1/groups", {
    token: ownerToken,
    body: { meta: "bWV0YQ==", envelope: "ZW52", profile: "cHJvZg==" },
  })).json.id as string;
  const join = async (role: "admin" | "member" | "viewer", approve = true) => {
    const u = await ctx.register();
    const invite = await ctx.call("POST", `/v1/groups/${id}/invites`, { token: ownerToken, body: { role } });
    await ctx.call("POST", "/v1/invites/join", { token: u.token, body: { token: invite.json.token, profile: "cA==" } });
    if (approve) await ctx.call("POST", `/v1/groups/${id}/members/${u.vaultId}/approve`, { token: ownerToken, body: { envelope: "ZQ==" } });
    ctx.clock.t += 1000;
    return u;
  };
  return { id, join };
}

const row = (ctx: Ctx, sql: string, ...args: (string | number)[]) => ctx.deps.db.prepare(sql).get(...args) as any;
const count = (ctx: Ctx, table: string, vaultId: string) =>
  row(ctx, `SELECT COUNT(*) AS n FROM ${table} WHERE vault_id = ?`, vaultId).n as number;

describe("self-service vault deletion", () => {
  it("removes the vault, its records, devices, email and recovery blob", async () => {
    const ctx = makeApp();
    await ctx.register("admin");
    const me = await ctx.register();
    const web = await linkWeb(ctx, me.token);
    await ctx.call("POST", "/v1/sync", { token: me.token, body: { records: [rec("t1", 1)] } });
    await ctx.call("PUT", "/v1/vault/recovery-blob", { token: me.token, body: { blob: "YmxvYg==" } });
    ctx.deps.db.prepare("UPDATE vaults SET email = 'me@example.com' WHERE id = ?").run(me.vaultId);

    expect((await ctx.call("DELETE", "/v1/vault", { token: me.token })).json).toEqual({ ok: true });
    expect(row(ctx, "SELECT id FROM vaults WHERE id = ?", me.vaultId)).toBeUndefined();
    expect(row(ctx, "SELECT id FROM vaults WHERE email = 'me@example.com'")).toBeUndefined();
    for (const table of ["records", "devices", "link_sessions"]) expect(count(ctx, table, me.vaultId)).toBe(0);
    expect((await ctx.call("GET", "/v1/vault", { token: me.token })).status).toBe(401);
    expect((await ctx.call("GET", "/v1/vault", { token: web })).status).toBe(401);
  });

  it("works from a linked browser too", async () => {
    const ctx = makeApp();
    await ctx.register("admin");
    const me = await ctx.register();
    const web = await linkWeb(ctx, me.token);
    expect((await ctx.call("DELETE", "/v1/vault", { token: web })).status).toBe(200);
    expect((await ctx.call("GET", "/v1/vault", { token: me.token })).status).toBe(401);
  });

  it("refuses the server admin vault", async () => {
    const ctx = makeApp();
    const admin = await ctx.register("admin");
    expect((await ctx.call("DELETE", "/v1/vault", { token: admin.token })).json).toEqual({ error: "admin_cannot_delete" });
    expect(row(ctx, "SELECT id FROM vaults WHERE id = ?", admin.vaultId)).toBeDefined();
  });

  it("is allowed on a hosted server before the vault is paid", async () => {
    const ctx = makeApp({ policy: { requireActivation: true } });
    await ctx.register("admin");
    const me = await ctx.register();
    expect((await ctx.call("POST", "/v1/sync", { token: me.token, body: {} })).status).toBe(402);
    expect((await ctx.call("DELETE", "/v1/vault", { token: me.token })).status).toBe(200);
    expect(row(ctx, "SELECT id FROM vaults WHERE id = ?", me.vaultId)).toBeUndefined();
  });

  it("hands an owned shared wallet to the longest-standing admin and forces a key rotation", async () => {
    const ctx = makeApp();
    await ctx.register("admin");
    const owner = await ctx.register();
    const g = await group(ctx, owner.token);
    const member = await g.join("member");
    const admin1 = await g.join("admin");
    await g.join("admin");
    await ctx.call("POST", `/v1/groups/${g.id}/sync`, { token: owner.token, body: { epoch: 1, records: [rec("s1", 1)] } });

    await ctx.call("DELETE", "/v1/vault", { token: owner.token });
    expect(row(ctx, "SELECT owner_vault, rotate_required FROM groups WHERE id = ?", g.id)).toEqual({
      owner_vault: admin1.vaultId,
      rotate_required: 1,
    });
    expect(row(ctx, "SELECT role FROM group_members WHERE group_id = ? AND vault_id = ?", g.id, admin1.vaultId).role).toBe("owner");
    expect(count(ctx, "group_members", owner.vaultId)).toBe(0);
    expect(row(ctx, "SELECT COUNT(*) AS n FROM group_records WHERE group_id = ?", g.id).n).toBe(1);
    // the new owner can manage the group
    const removed = await ctx.call("DELETE", `/v1/groups/${g.id}/members/${member.vaultId}`, { token: admin1.token });
    expect(removed.status).toBe(200);
  });

  it("falls back to a member, then a viewer, skipping pending joiners", async () => {
    const ctx = makeApp();
    await ctx.register("admin");
    const owner = await ctx.register();
    const g = await group(ctx, owner.token);
    await g.join("member", false);
    const viewer = await g.join("viewer");
    const member = await g.join("member");
    await ctx.call("DELETE", "/v1/vault", { token: owner.token });
    expect(row(ctx, "SELECT owner_vault FROM groups WHERE id = ?", g.id).owner_vault).toBe(member.vaultId);

    const solo = await ctx.register();
    const g2 = await group(ctx, solo.token);
    const onlyViewer = await g2.join("viewer");
    await ctx.call("DELETE", "/v1/vault", { token: solo.token });
    expect(row(ctx, "SELECT owner_vault FROM groups WHERE id = ?", g2.id).owner_vault).toBe(onlyViewer.vaultId);
    expect(viewer.vaultId).toBeDefined();
  });

  it("deletes an owned shared wallet nobody else is active in", async () => {
    const ctx = makeApp();
    await ctx.register("admin");
    const owner = await ctx.register();
    const g = await group(ctx, owner.token);
    const pending = await g.join("member", false);
    await ctx.call("DELETE", "/v1/vault", { token: owner.token });
    expect(row(ctx, "SELECT id FROM groups WHERE id = ?", g.id)).toBeUndefined();
    expect(count(ctx, "group_members", pending.vaultId)).toBe(0);
  });

  it("leaves other shared wallets and requires a key rotation there", async () => {
    const ctx = makeApp();
    await ctx.register("admin");
    const owner = await ctx.register();
    const g = await group(ctx, owner.token);
    const me = await g.join("member");
    await ctx.call("DELETE", "/v1/vault", { token: me.token });
    expect(row(ctx, "SELECT owner_vault, rotate_required FROM groups WHERE id = ?", g.id)).toEqual({
      owner_vault: owner.vaultId,
      rotate_required: 1,
    });
    expect(count(ctx, "group_members", me.vaultId)).toBe(0);
  });

  it("the server admin still deletes owned shared wallets", async () => {
    const ctx = makeApp();
    const admin = await ctx.register("admin");
    const owner = await ctx.register();
    const g = await group(ctx, owner.token);
    await g.join("admin");
    await ctx.call("DELETE", `/v1/admin/vaults/${owner.vaultId}`, { token: admin.token });
    expect(row(ctx, "SELECT id FROM groups WHERE id = ?", g.id)).toBeUndefined();
  });
});
