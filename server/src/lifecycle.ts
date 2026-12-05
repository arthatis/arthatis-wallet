import { accessOf, DAY } from "./access.ts";
import type { AppDeps } from "./context.ts";
import { deletionWarningMail, expiryReminderMail } from "./email.ts";
import { deleteVault } from "./purge.ts";

type Row = { id: string; email: string | null; is_admin: number; active_until: number };

/**
 * Hosted servers, run hourly: emails before the paid-until date (7 days and 1 day before), emails before a lapsed
 * vault is deleted (30 and 7 days before), and deletes vaults whose retention ran out. Only vaults with a verified
 * recovery email get mail; deletion happens either way. Returns what it did, for logs and tests.
 */
export async function runLifecycle(deps: AppDeps): Promise<{ mailed: number; deleted: number }> {
  const { db, policy } = deps;
  if (!policy.requireActivation) return { mailed: 0, deleted: 0 };
  const now = deps.now();
  const rows = db
    .prepare("SELECT id, email, is_admin, active_until FROM vaults WHERE is_admin = 0 AND active_until IS NOT NULL AND suspended_at IS NULL")
    .all() as Row[];
  const sent = db.prepare("SELECT 1 FROM vault_notices WHERE vault_id = ? AND kind = ? AND for_until = ?");
  const mark = db.prepare("INSERT OR IGNORE INTO vault_notices (vault_id, kind, for_until, sent_at) VALUES (?, ?, ?, ?)");
  const payLink = (id: string) => (policy.payUrl ? `${policy.payUrl}${policy.payUrl.includes("?") ? "&" : "?"}v=${encodeURIComponent(id)}` : null);
  let mailed = 0;
  let deleted = 0;

  for (const v of rows) {
    const access = accessOf(policy, v, now);
    if (access.deleteAt !== null && access.deleteAt <= now) {
      deleteVault(db, v.id);
      deleted++;
      continue;
    }
    if (!v.email || !deps.mailer) continue;
    // The most urgent notice that is due; the earlier ones it overtakes are marked too, so a vault never gets two at once.
    const steps =
      access.deleteAt !== null
        ? [{ kind: "delete-7", at: access.deleteAt - 7 * DAY }, { kind: "delete-30", at: access.deleteAt - 30 * DAY }]
        : [{ kind: "expire-1", at: v.active_until - DAY }, { kind: "expire-7", at: v.active_until - 7 * DAY }];
    const due = steps.findIndex((s) => s.at <= now);
    if (due < 0 || (access.deleteAt === null && v.active_until <= now)) continue;
    const step = steps[due]!;
    if (sent.get(v.id, step.kind, v.active_until)) continue;
    const mail = access.deleteAt !== null
      ? deletionWarningMail(access.deleteAt, payLink(v.id))
      : expiryReminderMail(v.active_until, policy.graceDays, payLink(v.id), now);
    try {
      await deps.mailer({ to: v.email, ...mail });
    } catch (e) {
      console.error(`reminder to vault ${v.id} failed: ${e}`);
      continue;
    }
    for (const s of steps.slice(due)) mark.run(v.id, s.kind, v.active_until, now);
    mailed++;
  }
  return { mailed, deleted };
}
