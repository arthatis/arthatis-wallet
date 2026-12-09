import { describe, expect, it } from "vitest";
import { facts, matchWallet } from "../src/app/ai";
import {
  Rates, REVALUATION_CATEGORIES, REVALUATION_NOTE, balance, buildTransfer, canHaveSubs, csvToArchive, homeWallets, investmentTotal, nextSubPosition,
  revaluation, subWalletDeletion, subWallets, toCsv, topWallets, totalBalance, validSubWallet, walletPath, walletTotal, emptyLedger,
  type Ledger, type Recurring, type Tx, type Wallet,
} from "../src/app/model";

// Mirror of mobile/core/src/test/.../SubWalletTest.kt.
const w = (id: string, over: Partial<Wallet> = {}): Wallet =>
  ({ id, name: id, kind: "investasi", currency: "USD", openingMinor: 0, position: 0, updatedAt: 0, deletedAt: null, ...over });
const tx = (id: string, walletId: string, kind: Tx["kind"], amountMinor: number, over: Partial<Tx> = {}): Tx =>
  ({ id, walletId, toWalletId: null, categoryId: "c", kind, amountMinor, toAmountMinor: null, rate: null, note: "", occurredAt: 0, recurringId: null, updatedAt: 0, deletedAt: null, ...over });

const binance = w("binance", { name: "Binance", openingMinor: 100 });
const btc = w("btc", { name: "BTC", parentId: "binance", openingMinor: 500, position: 1 });
const eth = w("eth", { name: "ETH", parentId: "binance", openingMinor: 300, position: 0 });
const gone = w("xrp", { name: "XRP", parentId: "binance", openingMinor: 999, deletedAt: 5 });
const bca = w("bca", { name: "BCA", kind: "biasa", currency: "IDR", position: 1 });
const wallets = [binance, btc, eth, gone, bca];
const txs = [tx("t1", "btc", "income", 50), tx("t2", "binance", "expense", 20), tx("t3", "eth", "expense", 10)];
const ledger: Ledger = { ...emptyLedger(), wallets, txs };

describe("sub-wallets", () => {
  it("lists live subs in their order and only investment wallets without a parent can have them", () => {
    expect(subWallets(binance, wallets).map((x) => x.id)).toEqual(["eth", "btc"]);
    expect(canHaveSubs(binance)).toBe(true);
    expect(canHaveSubs(btc)).toBe(false);
    expect(canHaveSubs(bca)).toBe(false);
    expect(nextSubPosition(binance, wallets)).toBe(2);
    expect(nextSubPosition(bca, wallets)).toBe(0);
  });

  it("walletTotal = the wallet's own balance + its subs'", () => {
    expect(balance(binance, txs)).toBe(80);
    expect(walletTotal(binance, wallets, txs)).toBe(80 + 550 + 290);
    expect(walletTotal(btc, wallets, txs)).toBe(550);
  });

  it("totalBalance counts each record once", () => {
    expect(totalBalance(ledger, "USD", new Rates({ USD: 1 }))).toBe(80 + 550 + 290);
    expect(investmentTotal(ledger, "USD", new Rates())).toBe(walletTotal(binance, wallets, txs));
  });

  it("leaves subs out of the wallet list and the dashboard", () => {
    expect(topWallets(wallets).map((x) => x.id)).toEqual(["binance", "bca"]);
    expect(homeWallets(wallets, 3).map((x) => x.id)).toEqual(["binance", "bca"]);
  });

  it("a transfer between subs (or from the parent) does not change the parent's total", () => {
    const before = walletTotal(binance, wallets, txs);
    const a = buildTransfer(binance, btc, 40, new Rates(), null, 1, { categoryId: "trf" })!;
    const b = buildTransfer(btc, eth, 100, new Rates(), null, 2, { categoryId: "trf" })!;
    expect(a.toAmountMinor).toBe(40);
    const after = [...txs, a, b];
    expect(walletTotal(binance, wallets, after)).toBe(before);
    expect(balance(binance, after)).toBe(40);
    expect(balance(eth, after)).toBe(390);
  });

  it("revaluation records a gain as income and a loss as expense, nothing when the value is unchanged", () => {
    const gain = revaluation(btc, txs, 700, 9)!;
    expect(gain).toMatchObject({ walletId: "btc", kind: "income", amountMinor: 150, note: REVALUATION_NOTE, occurredAt: 9, toWalletId: null, ...REVALUATION_CATEGORIES.gain });
    expect(balance(btc, [...txs, gain])).toBe(700);
    const loss = revaluation(btc, txs, 400, 9)!;
    expect(loss).toMatchObject({ kind: "expense", amountMinor: 150, ...REVALUATION_CATEGORIES.loss });
    expect(balance(btc, [...txs, loss])).toBe(400);
    expect(revaluation(btc, txs, 550, 9)).toBeNull();
    // The parent's own balance ("not allocated") can be updated too; a chosen category replaces the default.
    const own = revaluation(binance, txs, 0, 9, { categoryId: "mine", subCategoryId: null })!;
    expect(own).toMatchObject({ walletId: "binance", kind: "expense", amountMinor: 80, categoryId: "mine", subCategoryId: null });
    expect(REVALUATION_CATEGORIES).toEqual({
      gain: { categoryId: "cat_inc:investasi", subCategoryId: "cat_inc:investasi/kenaikan-nilai" },
      loss: { categoryId: "cat_exp:investasi", subCategoryId: "cat_exp:investasi/penurunan-nilai" },
    });
  });

  it("deleting a sub moves its transactions, recurring entries and opening balance to the parent; the total stays", () => {
    const move = buildTransfer(btc, eth, 100, new Rates(), null, 2, { categoryId: "trf" })!;
    const fromParent = buildTransfer(binance, btc, 30, new Rates(), null, 3, { categoryId: "trf" })!;
    const all = [...txs, move, fromParent];
    const rec: Recurring[] = [{ id: "r", name: "DCA", walletId: "btc", categoryId: "c", kind: "expense", amountMinor: 5, frequency: "monthly", dayOfMonth: 1, weekday: null, month: null, reminder: false, paused: false, lastRunDay: null, updatedAt: 0, deletedAt: null }];
    const before = walletTotal(binance, wallets, all);
    const d = subWalletDeletion(btc, wallets, all, rec, 77);
    expect(d.wallets[0]).toMatchObject({ id: "btc", deletedAt: 77 });
    expect(d.wallets[1]).toMatchObject({ id: "binance", openingMinor: 600 });
    expect(d.txs.map((t) => [t.id, t.walletId, t.toWalletId])).toEqual([["t1", "binance", null], [move.id, "binance", "eth"], [fromParent.id, "binance", "binance"]]);
    expect(d.txs.find((t) => t.id === fromParent.id)?.deletedAt).toBe(77); // parent-sub transfer without a fee is dropped, like the phone
    expect(d.recurring.map((r) => r.walletId)).toEqual(["binance"]);
    const ws = wallets.map((x) => d.wallets.find((y) => y.id === x.id) ?? x);
    const ts = all.map((x) => d.txs.find((y) => y.id === x.id) ?? x);
    expect(walletTotal(ws.find((x) => x.id === "binance")!, ws, ts)).toBe(before);
    expect(() => subWalletDeletion(binance, wallets, all, rec, 77)).toThrow();
  });

  it("a sub must be an investment wallet in the parent's currency, one level only", () => {
    expect(validSubWallet({ id: "n", kind: "investasi", currency: "USD" }, binance)).toBe(true);
    expect(validSubWallet({ id: "n", kind: "biasa", currency: "USD" }, binance)).toBe(false);
    expect(validSubWallet({ id: "n", kind: "investasi", currency: "IDR" }, binance)).toBe(false);
    expect(validSubWallet({ id: "n", kind: "investasi", currency: "USD" }, btc)).toBe(false);
    expect(validSubWallet({ id: "binance", kind: "investasi", currency: "USD" }, binance)).toBe(false);
    expect(validSubWallet({ id: "n", kind: "biasa", currency: "IDR" }, bca)).toBe(false);
  });
});

describe("sub-wallets in CSV", () => {
  it("writes a sub as `Parent / Sub` and maps it back to the same sub", () => {
    expect(walletPath(btc, wallets)).toBe("Binance / BTC");
    expect(walletPath(binance, wallets)).toBe("Binance");
    const t = buildTransfer(binance, btc, 40, new Rates(), null, Date.UTC(2026, 11, 1), { categoryId: "c" })!;
    const csv = toCsv({ ...ledger, txs: [t], categories: [{ id: "c", key: null, name: "Pindah", kind: "transfer", color: "#000000", hidden: false, position: 0, updatedAt: 0, deletedAt: null }] });
    expect(csv.split("\n")[1]).toContain('"Binance",transfer');
    expect(csv.split("\n")[1]).toContain('"Binance / BTC"');
    const back = csvToArchive(csv, ledger)!;
    expect(back.wallets).toEqual([]);
    expect(back.transactions[0]).toMatchObject({ walletId: "binance", toWalletId: "btc" });
  });

  it("creates a missing sub under the investment wallet of that name, and the parent too when it is missing", () => {
    const csv = "date,wallet,kind,category,amount,currency,to_wallet,to_amount,note\n2026-12-01,\"Binance / SOL\",income,\"Gaji\",5,USD,,,\"\"\n2026-12-02,\"Bybit / BTC\",income,\"Gaji\",2,USD,,,\"\"\n2026-12-03,\"Bybit\",income,\"Gaji\",1,USD,,,\"\"\n";
    const out = csvToArchive(csv, ledger)!;
    const sol = out.wallets.find((x) => x.name === "SOL")!;
    expect(sol).toMatchObject({ parentId: "binance", kind: "investasi", currency: "USD" });
    const bybit = out.wallets.find((x) => x.name === "Bybit")!;
    expect(bybit.kind).toBe("investasi"); expect(bybit.parentId ?? null).toBeNull();
    expect(out.wallets.find((x) => x.name === "BTC")).toMatchObject({ parentId: bybit.id });
    expect(out.transactions.map((x) => x.walletId)).toEqual([sol.id, out.wallets.find((x) => x.name === "BTC")!.id, bybit.id]);
    // A name with " / " whose first part is not an investment wallet stays one plain wallet.
    const plain = csvToArchive("date,wallet,kind,category,amount,currency,to_wallet,to_amount,note\n2026-12-01,\"BCA / Tabungan\",income,\"Gaji\",5,IDR,,,\"\"\n", ledger)!;
    expect(plain.wallets.map((x) => [x.name, x.parentId ?? null])).toEqual([["BCA / Tabungan", null]]);
  });
});

describe("sub-wallets in chat", () => {
  it("recognises a sub-wallet by name and lists subs under their parent in the AI facts", () => {
    expect(matchWallet("beli btc 50", ledger)?.id).toBe("btc");
    const f = facts(ledger, new Rates({ USD: 16_000 }), "USD");
    expect(f).toContain("Binance (investasi) $0.092 [ETH $0.029, BTC $0.055, not allocated $0.008]");
    expect(f).not.toContain("BTC (investasi)");
  });
});
