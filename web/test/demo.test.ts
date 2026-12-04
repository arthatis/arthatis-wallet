import { describe, expect, it } from "vitest";
import { DEMO_GROUPS, demoLedger, groupCollectedRp } from "../src/app/demo-data";
import { Rates, balance, flow, monthRange, totalBalance, type Ledger } from "../src/app/model";

const ledger = (now: number): Ledger => { const d = demoLedger(now); return { ...d, overrides: [] }; };

describe("demo data", () => {
  for (const day of ["2026-12-01T09:00:00Z", "2026-12-04T09:00:00Z", "2027-02-28T20:00:00Z", "2027-07-31T23:00:00Z"]) {
    it(`is consistent on ${day}`, () => {
      const now = Date.parse(day); const l = ledger(now);
      expect(totalBalance(l, "IDR", new Rates())).toBe(14_125_000 * 10_000);
      for (const w of l.wallets) if (w.kind !== "kartu") expect(w.openingMinor, w.name).toBeGreaterThanOrEqual(0);
      expect(l.txs.every((x) => x.occurredAt <= now)).toBe(true);
      const ids = new Set(l.categories.map((c) => c.id));
      expect(l.txs.every((x) => ids.has(x.categoryId!) && (!x.subCategoryId || ids.has(x.subCategoryId)))).toBe(true);
      const d = new Date(now); const [a, b] = monthRange(d.getUTCFullYear(), d.getUTCMonth());
      expect(flow(l, "IDR", new Rates(), a, b).income).toBe(8_579_500 * 10_000);
      expect(balance(l.wallets.find((w) => w.kind === "kartu")!, l.txs)).toBe(-1_250_000 * 10_000);
    });
  }
  it("groups match the design", () => {
    expect(DEMO_GROUPS.map(groupCollectedRp)).toEqual([8_500_000, 10_250_000, 3_750_000]);
  });
});
