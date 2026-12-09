import { describe, expect, it } from "vitest";
import { DEMO_GROUPS, demoLedger, groupCollectedRp } from "../src/app/demo-data";
import { Rates, balance, flow, monthRange, subWallets, topWallets, totalBalance, walletTotal, type Ledger } from "../src/app/model";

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
      // Salary + cashback + the monthly value adjustment of the Saham sub-wallet.
      expect(flow(l, "IDR", new Rates(), a, b).income).toBe(8_629_500 * 10_000);
      expect(balance(l.wallets.find((w) => w.kind === "kartu")!, l.txs)).toBe(-1_250_000 * 10_000);
      // Reksa Dana: Rp7.500.000 in total, Rp700.000 of it not allocated; its subs are in order.
      const reksa = l.wallets.find((w) => w.id === "demo-reksa")!;
      expect(walletTotal(reksa, l.wallets, l.txs)).toBe(7_500_000 * 10_000);
      expect(balance(reksa, l.txs)).toBe(700_000 * 10_000);
      expect(subWallets(reksa, l.wallets).map((w) => w.name)).toEqual(["Saham", "Obligasi", "Pasar Uang"]);
      expect(topWallets(l.wallets).map((w) => w.position)).toEqual([0, 1, 2, 3, 4]);
    });
  }
  it("groups match the design", () => {
    expect(DEMO_GROUPS.map(groupCollectedRp)).toEqual([8_500_000, 10_250_000, 3_750_000]);
  });
});
