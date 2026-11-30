import { describe, expect, it } from "vitest";
import { parseDraft } from "../src/app/ai";
import { emptyLedger, toMinor, type Category, type Ledger, type Wallet } from "../src/app/model";

const wallet: Wallet = { id: "w1", name: "BCA", kind: "biasa", currency: "IDR", openingMinor: 0, position: 0, updatedAt: 0, deletedAt: null };
const cat = (over: Partial<Category> & { id: string }): Category =>
  ({ key: null, name: over.id, kind: "expense", color: "#000000", hidden: false, position: 0, updatedAt: 0, deletedAt: null, parentId: null, ...over });
const ledger = (categories: Category[]): Ledger => ({ ...emptyLedger(), wallets: [wallet], categories });

describe("chat fallback picks a category like the phone's parseChat", () => {
  it("uses a default keyword first", () => {
    const l = ledger([cat({ id: "cat_exp:makanan-minuman", key: "exp:makanan-minuman", name: "Makanan & Minuman" })]);
    const d = parseDraft("bakso 25k", l, "IDR");
    expect(d).toMatchObject({ kind: "expense", categoryId: "cat_exp:makanan-minuman", walletId: "w1", amountMinor: toMinor(25_000, "IDR") });
  });

  it("falls back to a visible root whose name appears in the sentence", () => {
    const l = ledger([cat({ id: "u-piano", name: "Kursus Piano" })]);
    const d = parseDraft("kursus piano 300rb", l, "IDR");
    expect(d).toMatchObject({ kind: "expense", categoryId: "u-piano", amountMinor: toMinor(300_000, "IDR") });
  });

  it("uses an income root by its name", () => {
    const l = ledger([cat({ id: "cat_inc:hiburan", key: "inc:hiburan", name: "Hiburan", kind: "income" })]);
    expect(parseDraft("hiburan 50k", l, "IDR")).toMatchObject({ kind: "income", categoryId: "cat_inc:hiburan" });
  });

  it("ignores hidden roots, sub-categories and transfer roots", () => {
    const hidden = ledger([cat({ id: "u1", name: "Kursus Piano", hidden: true })]);
    expect(parseDraft("kursus piano 300rb", hidden, "IDR")).toBeNull();
    const sub = ledger([cat({ id: "root", name: "Makanan & Minuman" }), cat({ id: "kafe", name: "Kafe", parentId: "root" })]);
    expect(parseDraft("kafe 20k", sub, "IDR")).toBeNull();
    const transfer = ledger([cat({ id: "t1", key: "trf:tabungan", name: "Tabungan", kind: "transfer" })]);
    expect(parseDraft("tabungan 100k", transfer, "IDR")).toBeNull();
  });
});
