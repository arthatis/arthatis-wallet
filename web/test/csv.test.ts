import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { csvToArchive, emptyLedger, reconcileCsv, stableId, toCsv, toMinor, type Category, type Ledger, type Tx, type Wallet } from "../src/app/model";

const wallet: Wallet = { id: "w1", name: "BCA", kind: "biasa", currency: "IDR", openingMinor: 0, position: 0, updatedAt: 0, deletedAt: null };
const root: Category = { id: "cat_exp:makanan-minuman", key: "exp:makanan-minuman", name: "Makanan & Minuman", kind: "expense", color: "#1B6D35", hidden: false, position: 6, updatedAt: 0, deletedAt: null, parentId: null };
const kafe: Category = { id: "sub-kafe", key: null, name: "Kafe", kind: "expense", color: "#1B6D35", hidden: false, position: 100, updatedAt: 0, deletedAt: null, parentId: root.id };
const tx = (over: Partial<Tx> = {}): Tx => ({
  id: "t1", walletId: wallet.id, toWalletId: null, categoryId: root.id, subCategoryId: kafe.id, kind: "expense", amountMinor: toMinor(25_000, "IDR"),
  toAmountMinor: null, rate: null, note: 'bakso, "enak"', occurredAt: Date.UTC(2026, 10, 30), recurringId: null, updatedAt: 0, deletedAt: null, ...over,
});
const ledger = (over: Partial<Ledger> = {}): Ledger => ({ ...emptyLedger(), wallets: [wallet], categories: [root, kafe], txs: [tx()], ...over });

describe("CSV with sub-categories", () => {
  it("writes the 10-column header and the sub-category name as the last column", () => {
    const [header, row] = toCsv(ledger()).trim().split("\n");
    expect(header).toBe("date,wallet,kind,category,amount,currency,to_wallet,to_amount,note,subcategory");
    expect(row).toBe('2026-11-30,"BCA",expense,"Makanan & Minuman",25000,IDR,"",,"bakso, ""enak""","Kafe"');
  });

  it("round-trips a sub-category into the existing category rows", () => {
    const out = csvToArchive(toCsv(ledger()), ledger())!;
    expect(out.categories).toEqual([]);
    expect(out.transactions[0]!.categoryId).toBe(root.id);
    expect(out.transactions[0]!.subCategoryId).toBe(kafe.id);
    expect(out.transactions[0]!.note).toBe('bakso, "enak"');
  });

  it("creates a missing sub under its root when importing into an empty ledger", () => {
    const out = csvToArchive(toCsv(ledger()), emptyLedger())!;
    const sub = out.categories.find((c) => c.name === "Kafe")!;
    const parent = out.categories.find((c) => c.name === "Makanan & Minuman")!;
    expect(parent.id).toBe("cat_exp:makanan-minuman");
    expect(sub.parentId).toBe(parent.id);
    expect(sub.color).toBe(parent.color);
    expect(out.transactions[0]!.subCategoryId).toBe(sub.id);
    expect(out.transactions[0]!.categoryId).toBe(parent.id);
  });

  it("still reads the old 9-column file and leaves the sub-category empty", () => {
    const old = [
      "date,wallet,kind,category,amount,currency,to_wallet,to_amount,note",
      '2026-11-30,"BCA",expense,"Makanan & Minuman",25000,IDR,"","","lunch"',
    ].join("\n");
    const out = csvToArchive(old, emptyLedger())!;
    expect(out.transactions).toHaveLength(1);
    expect(out.transactions[0]!.subCategoryId).toBeNull();
    expect(out.transactions[0]!.categoryId).toBe(root.id);
  });

  it("rejects a file with another header", () => {
    expect(csvToArchive("amount,note\n1,2", emptyLedger())).toBeNull();
  });
});

/** Independent SHA-256 (node:crypto), so the ids are checked against the phone's rule, not against our own code. */
const sha = (...parts: string[]) => createHash("sha256").update(parts.join("\u0000")).digest("hex").slice(0, 20);

describe("ids match the phone's stableId", () => {
  it("is prefix + first 10 bytes of SHA-256 of the NUL-joined parts", () => {
    expect(stableId("c", "cat_exp:makanan-minuman", "Kafe")).toBe("c" + sha("cat_exp:makanan-minuman", "Kafe"));
    expect(stableId("w", "BCA", "IDR")).toBe("w" + sha("BCA", "IDR"));
  });

  it("gives a CSV the same wallet, category and transaction ids the phone would", () => {
    const csv = toCsv(ledger());
    const line = csv.trim().split("\n")[1]!;
    const out = csvToArchive(csv, emptyLedger())!;
    expect(out.wallets[0]!.id).toBe("w" + sha("BCA", "IDR"));
    expect(out.categories.find((c) => c.name === "Makanan & Minuman")!.id).toBe("cat_exp:makanan-minuman");
    expect(out.categories.find((c) => c.name === "Kafe")!.id).toBe("c" + sha("cat_exp:makanan-minuman", "Kafe"));
    expect(out.transactions[0]!.id).toBe("t" + sha(line, "0"));
    // Same file, same ids on a second import.
    expect(csvToArchive(csv, emptyLedger())!.transactions[0]!.id).toBe(out.transactions[0]!.id);
  });
});

describe("matching categories on import", () => {
  const expenseTagihan: Category = { id: "cat_exp:tagihan", key: "exp:tagihan", name: "Tagihan", kind: "expense", color: "#3A646F", hidden: false, position: 9, updatedAt: 0, deletedAt: null, parentId: null };
  const csvWith = (row: string) => ["date,wallet,kind,category,amount,currency,to_wallet,to_amount,note,subcategory", row].join("\n");

  it("matches a root by kind and name, so an income Pendidikan never lands on the expense root", () => {
    const expensePendidikan: Category = { ...expenseTagihan, id: "cat_exp:pendidikan", key: "exp:pendidikan", name: "Pendidikan" };
    const local: Ledger = { ...emptyLedger(), wallets: [wallet], categories: [expensePendidikan] };
    const out = csvToArchive(csvWith('2026-11-30,"BCA",income,"Pendidikan",100,IDR,"","","beasiswa",""'), local)!;
    expect(out.transactions[0]!.categoryId).toBe("cat_inc:pendidikan");
    expect(out.categories.find((c) => c.id === "cat_inc:pendidikan")!.kind).toBe("income");
    expect(out.categories.some((c) => c.id === expensePendidikan.id)).toBe(false);
  });

  it("matches a sub-category by parent and name, so a Kafe under another root is a new sub", () => {
    const local: Ledger = { ...ledger(), categories: [root, kafe] };
    const out = csvToArchive(csvWith('2026-11-30,"BCA",expense,"Tagihan",100,IDR,"","","x","Kafe"'), local)!;
    const sub = out.categories.find((c) => c.name === "Kafe")!;
    expect(sub.parentId).toBe(expenseTagihan.id);
    expect(sub.id).not.toBe(kafe.id);
    expect(out.transactions[0]!.categoryId).toBe(expenseTagihan.id);
  });
});

describe("re-importing a CSV", () => {
  const csv = toCsv(ledger());
  const rowLine = csv.trim().split("\n")[1]!;

  it("adds nothing when the rows already exist locally (importing your own export changes nothing)", () => {
    const out = reconcileCsv(csvToArchive(csv, ledger())!, ledger());
    expect(out.transactions).toEqual([]);
    expect(out.wallets).toEqual([]);
    expect(out.categories).toEqual([]);
  });

  it("drops rows one-to-one: one local twin covers one incoming row only", () => {
    const twice = [csv.trim(), rowLine].join("\n");
    const out = reconcileCsv(csvToArchive(twice, ledger())!, ledger());
    expect(out.transactions).toHaveLength(1);
  });

  it("keeps a row whose sub-category differs from the local twin", () => {
    const noSub = rowLine.replace(/,"Kafe"$/, ',""');
    const out = reconcileCsv(csvToArchive([csv.split("\n")[0], noSub].join("\n"), ledger())!, ledger());
    expect(out.transactions).toHaveLength(1);
    expect(out.transactions[0]!.subCategoryId).toBeNull();
  });

  it("imports a row the phone does not have yet", () => {
    const fresh = csvToArchive(csv, emptyLedger())!;
    const out = reconcileCsv(fresh, emptyLedger());
    expect(out.transactions).toHaveLength(1);
    expect(out.wallets).toHaveLength(1);
  });
});
