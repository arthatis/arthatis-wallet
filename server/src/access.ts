import type { Policy } from "./context.ts";

export const DAY = 86_400_000;

/**
 * Hosted access of one vault at `now`. `activeUntil` is the paid-until date set by the billing service. After it, the
 * vault keeps syncing for `graceDays` (so a late payment loses nothing), then gets 402. Data of a vault that once paid
 * is deleted `retentionDays` after `activeUntil`; vaults that never paid follow `pendingPurgeDays` instead.
 */
export type Access = {
  required: boolean;
  /** Syncing is allowed (paid, or within the grace period). */
  active: boolean;
  /** Past the paid-until date but still within the grace period. */
  inGrace: boolean;
  activeUntil: number | null;
  /** Last moment syncing works; null when not applicable. */
  graceUntil: number | null;
  /** When the server deletes this vault's data if it isn't renewed; only once access has stopped. */
  deleteAt: number | null;
};

export function accessOf(policy: Policy, vault: { is_admin: number; active_until: number | null }, now: number): Access {
  const until = vault.active_until;
  if (!policy.requireActivation || vault.is_admin === 1) {
    return { required: false, active: true, inGrace: false, activeUntil: until, graceUntil: null, deleteAt: null };
  }
  const graceUntil = until === null ? null : until + policy.graceDays * DAY;
  const active = graceUntil !== null && graceUntil > now;
  return {
    required: true,
    active,
    inGrace: active && until !== null && until <= now,
    activeUntil: until,
    graceUntil,
    deleteAt: !active && until !== null ? until + policy.retentionDays * DAY : null,
  };
}
