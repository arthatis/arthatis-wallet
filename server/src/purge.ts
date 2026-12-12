import type { Db } from "./db.ts";
import { tx } from "./db.ts";

/** Removes a shared wallet and everything stored for it. */
export function deleteGroupData(db: Db, groupId: string) {
  db.prepare("DELETE FROM group_votes WHERE approval_id IN (SELECT id FROM group_approvals WHERE group_id = ?)").run(groupId);
  for (const table of ["group_approvals", "group_activity", "group_records", "group_invites", "group_members"]) {
    db.prepare(`DELETE FROM ${table} WHERE group_id = ?`).run(groupId);
  }
  db.prepare("DELETE FROM groups WHERE id = ?").run(groupId);
}

const HANDOVER_ORDER = "CASE role WHEN 'admin' THEN 0 WHEN 'member' THEN 1 WHEN 'viewer' THEN 2 ELSE 3 END";

/**
 * Gives a shared wallet to the longest-standing active admin (else member, else viewer) and forces a key rotation,
 * because the leaving vault still holds the current key. Returns false when nobody else is active.
 */
function handOverGroup(db: Db, groupId: string, leavingVault: string): boolean {
  const next = db
    .prepare(
      `SELECT vault_id AS vaultId FROM group_members
       WHERE group_id = ? AND vault_id != ? AND status = 'active'
       ORDER BY ${HANDOVER_ORDER}, joined_at, vault_id LIMIT 1`,
    )
    .get(groupId, leavingVault) as { vaultId: string } | undefined;
  if (!next) return false;
  db.prepare("UPDATE group_members SET role = 'owner' WHERE group_id = ? AND vault_id = ?").run(groupId, next.vaultId);
  db.prepare("UPDATE groups SET owner_vault = ?, rotate_required = 1 WHERE id = ?").run(next.vaultId, groupId);
  return true;
}

/**
 * Deletes a vault and all its data; memberships in other shared wallets are removed.
 * Shared wallets it owns are deleted, or with `handOverGroups` (a vault deleting itself) given to another active
 * member and deleted only when nobody else is left.
 */
export function deleteVault(db: Db, vaultId: string, opts: { handOverGroups?: boolean } = {}) {
  tx(db, () => deleteVaultRows(db, vaultId, opts));
}

/** [deleteVault] without its own transaction, for callers already inside one. */
export function deleteVaultRows(db: Db, vaultId: string, opts: { handOverGroups?: boolean } = {}) {
  const owned = db.prepare("SELECT id FROM groups WHERE owner_vault = ?").all(vaultId) as { id: string }[];
  for (const g of owned) {
    if (!opts.handOverGroups || !handOverGroup(db, g.id, vaultId)) deleteGroupData(db, g.id);
  }
  // Leaving an active membership in someone else's wallet forces a key rotation, as when a member leaves.
  db.prepare(
    "UPDATE groups SET rotate_required = 1 WHERE id IN (SELECT group_id FROM group_members WHERE vault_id = ? AND status = 'active')",
  ).run(vaultId);
  db.prepare("DELETE FROM group_votes WHERE vault_id = ?").run(vaultId);
  db.prepare("DELETE FROM group_members WHERE vault_id = ?").run(vaultId);
  db.prepare("DELETE FROM records WHERE vault_id = ?").run(vaultId);
  db.prepare("DELETE FROM magic_links WHERE vault_id = ?").run(vaultId);
  db.prepare("DELETE FROM vault_notices WHERE vault_id = ?").run(vaultId);
  db.prepare("DELETE FROM link_sessions WHERE vault_id = ?").run(vaultId);
  db.prepare("DELETE FROM devices WHERE vault_id = ?").run(vaultId);
  db.prepare("DELETE FROM vaults WHERE id = ?").run(vaultId);
}

/** Hosted servers: vaults that were never activated within [days] are removed. Returns how many. */
export function purgeUnactivated(db: Db, now: number, days: number): number {
  const cutoff = now - days * 86_400_000;
  const rows = db
    .prepare("SELECT id FROM vaults WHERE is_admin = 0 AND active_until IS NULL AND ref IS NULL AND created_at < ?")
    .all(cutoff) as { id: string }[];
  for (const r of rows) deleteVault(db, r.id);
  return rows.length;
}
