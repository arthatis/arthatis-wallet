import { describe, expect, it } from "vitest";
import { Rates, buildTransfer, formatMinor, type Ledger, type Wallet } from "../src/app/model";
import { txRow } from "../src/app/pages";

const w = (id: string, currency: string): Wallet => ({ id, name: id, kind: "biasa", currency, openingMinor: 0, position: 0, updatedAt: 0, deletedAt: null });

// A transfer IDR → USD saved "by amount received" also shows the USD the destination got.
describe("cross-currency transfer row", () => {
  // txRow reads the language from localStorage and <html lang>, which Node lacks.
  const g = globalThis as { localStorage?: unknown; document?: unknown };
  g.localStorage ??= { getItem: () => null, setItem: () => {} };
  g.document ??= { documentElement: { lang: "id" } };
  it("shows the amount received in the destination currency", () => {
    const idr = w("BCA", "IDR"), usd = w("Wise", "USD");
    const tx = buildTransfer(idr, usd, 1_600_000_0000, new Rates({}, {}), null, 0, { receivedMinor: 100_0000, feeMinor: 1_0000 })!;
    expect(tx.toAmountMinor).toBe(99_0000);
    const l = { wallets: [idr, usd], categories: [], txs: [tx], recurring: [], budgets: [] } as unknown as Ledger;
    const html = txRow(tx, l, false);
    expect(html).toContain(formatMinor(99_0000, "USD"));
    expect(html).toContain(formatMinor(1_600_000_0000, "IDR"));
  });
});
