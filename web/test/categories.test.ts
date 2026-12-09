import { describe, expect, it } from "vitest";
import {
  CATEGORY_COLORS, CATEGORY_ICONS, CATEGORY_NAMES_EN, DEFAULT_CATEGORIES, LEGACY_CATEGORY_KEYS, RETIRED_CATEGORY_KEYS, categoryDeletion, categoryIconName, categoryLabel,
  categoryUsage, categoryWrites, replacementCategories, rootCategories, rootEdit, subCategories, usedCategoryIds,
} from "../src/app/categories";
import { editTransfer, type Budget, type Category, type Recurring, type Tx } from "../src/app/model";

const cat = (over: Partial<Category> & { id: string }): Category =>
  ({ key: null, name: over.id, kind: "expense", color: "#000000", hidden: false, position: 0, updatedAt: 0, deletedAt: null, parentId: null, ...over });

describe("default category tree (mirror of the phone's defaultCategories)", () => {
  it("has 13 expense, 9 income and 8 transfer roots; keys are unique; each sub points at a root of the same kind and colour", () => {
    const roots = DEFAULT_CATEGORIES.filter((d) => d.parent === null);
    expect((["expense", "income", "transfer"] as const).map((k) => roots.filter((r) => r.kind === k).length)).toEqual([13, 9, 8]);
    const keys = DEFAULT_CATEGORIES.map((d) => d.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const sub of DEFAULT_CATEGORIES.filter((d) => d.parent !== null)) {
      const parent = DEFAULT_CATEGORIES.find((d) => d.key === sub.parent);
      expect(parent, sub.key).toBeDefined();
      expect(parent!.parent).toBeNull();
      expect(sub.kind).toBe(parent!.kind);
      expect(sub.color).toBe(parent!.color);
      expect(sub.icon).toBeNull();
      expect(sub.key.startsWith(`${parent!.key}/`)).toBe(true);
    }
    for (const r of roots) expect(CATEGORY_ICONS).toContain(r.icon);
  });

  it("uses the phone's key format and parent links", () => {
    const byKey = new Map(DEFAULT_CATEGORIES.map((d) => [d.key, d]));
    expect(byKey.get("exp:makanan-minuman/kafe")?.parent).toBe("exp:makanan-minuman");
    expect(byKey.get("inc:gaji/thr")?.parent).toBe("inc:gaji");
    expect(byKey.get("inc:usaha-freelance/jasa-proyek")?.name).toBe("Jasa/Proyek");
    expect(byKey.get("trf:top-up/e-wallet")?.parent).toBe("trf:top-up");
    expect(byKey.get("exp:tagihan/listrik")?.name).toBe("Listrik");
    expect(byKey.get("trf:tabungan")?.parent).toBeNull();
  });

  it("has the value adjustment defaults of sub-wallets in the phone's order and colours", () => {
    const keys = DEFAULT_CATEGORIES.map((d) => d.key);
    const byKey = new Map(DEFAULT_CATEGORIES.map((d) => [d.key, d]));
    // Expense "Investasi" sits right before "Lainnya", with "Penurunan Nilai" as its only sub; its colour is pinned.
    expect(keys.indexOf("exp:investasi")).toBe(keys.indexOf("exp:transportasi/transportasi-publik") + 1);
    expect(keys.indexOf("exp:investasi/penurunan-nilai")).toBe(keys.indexOf("exp:investasi") + 1);
    expect(keys.indexOf("exp:lainnya")).toBe(keys.indexOf("exp:investasi/penurunan-nilai") + 1);
    expect(byKey.get("exp:investasi")).toMatchObject({ name: "Investasi", icon: "trending", color: "#00696E", parent: null });
    expect(byKey.get("exp:investasi/penurunan-nilai")).toMatchObject({ name: "Penurunan Nilai", parent: "exp:investasi" });
    // Income "Investasi" gets "Kenaikan Nilai" as its last sub.
    const incSubs = DEFAULT_CATEGORIES.filter((d) => d.parent === "inc:investasi").map((d) => d.key);
    expect(incSubs.at(-1)).toBe("inc:investasi/kenaikan-nilai");
    expect(byKey.get("inc:investasi/kenaikan-nilai")?.name).toBe("Kenaikan Nilai");
    // Pinning a colour does not shift the others: Lainnya keeps the 12th colour of the cycle, the first income root the 13th.
    expect(byKey.get("exp:lainnya")?.color).toBe(CATEGORY_COLORS[11 % CATEGORY_COLORS.length]);
    expect(byKey.get("inc:gaji")?.color).toBe(CATEGORY_COLORS[12 % CATEGORY_COLORS.length]);
    expect(CATEGORY_NAMES_EN["exp:investasi/penurunan-nilai"]).toBe("Value decrease");
    expect(CATEGORY_NAMES_EN["inc:investasi/kenaikan-nilai"]).toBe("Value increase");
  });

  it("adds the new defaults to an older vault", () => {
    const old = categoryWrites([], new Set(), 1).filter((c) => !["exp:investasi", "exp:investasi/penurunan-nilai", "inc:investasi/kenaikan-nilai"].includes(c.key!));
    const added = categoryWrites(old, new Set(), 2).filter((c) => c.deletedAt === null && !old.some((o) => o.id === c.id)).map((c) => c.key).sort();
    expect(added).toEqual(["exp:investasi", "exp:investasi/penurunan-nilai", "inc:investasi/kenaikan-nilai"]);
  });

  it("never lists a retired key as a default", () => {
    expect(DEFAULT_CATEGORIES.some((d) => RETIRED_CATEGORY_KEYS.has(d.key))).toBe(false);
    for (const k of LEGACY_CATEGORY_KEYS) expect(RETIRED_CATEGORY_KEYS.has(k)).toBe(true);
  });
});

describe("categoryWrites (ensure defaults, same as the phone's defaultCategoryWrites)", () => {
  it("adds every default to an empty vault, with cat_ ids, parentId links and the default icon", () => {
    const writes = categoryWrites([], new Set(), 1);
    expect(writes).toHaveLength(DEFAULT_CATEGORIES.length);
    const kafe = writes.find((c) => c.key === "exp:makanan-minuman/kafe")!;
    expect(kafe.id).toBe("cat_exp:makanan-minuman/kafe");
    expect(kafe.parentId).toBe("cat_exp:makanan-minuman");
    expect(writes.find((c) => c.key === "inc:gaji")!.icon).toBe("work");
    expect(writes.find((c) => c.key === "exp:makanan-minuman")!.parentId).toBeNull();
    expect(categoryWrites(writes, new Set(), 2)).toEqual([]);
  });

  it("does not seed a default the user deleted", () => {
    const writes = categoryWrites([], new Set(), 1).map((c) => (c.key === "exp:hiburan" ? { ...c, deletedAt: 5 } : c));
    expect(categoryWrites(writes, new Set(), 2).some((c) => c.key === "exp:hiburan")).toBe(false);
  });

  it("deletes unused retired defaults, keeps used ones visible, and unhides everything else", () => {
    const seeded = categoryWrites([], new Set(), 1);
    const old = [
      cat({ id: "cat_inc:tabungan", key: "inc:tabungan", kind: "income", position: 16 }),
      cat({ id: "cat_inc:tabungan/investasi", key: "inc:tabungan/investasi", kind: "income", parentId: "cat_inc:tabungan", position: 17 }),
      cat({ id: "cat_inc:tagihan", key: "inc:tagihan", kind: "income", position: 18 }),
      cat({ id: "cat_food", key: "food", hidden: true }),
      cat({ id: "mine", hidden: true, position: 200 }),
    ];
    const writes = new Map(categoryWrites([...seeded, ...old], new Set(["cat_inc:tabungan/investasi"]), 99).map((c) => [c.id, c]));
    // The used sub keeps its retired root, so it is never orphaned.
    expect(writes.get("cat_inc:tabungan")?.deletedAt ?? null).toBeNull();
    expect(writes.get("cat_inc:tabungan/investasi")?.deletedAt ?? null).toBeNull();
    expect(writes.get("cat_inc:tagihan")?.deletedAt).toBe(99);
    expect(writes.get("cat_food")?.deletedAt).toBe(99);
    expect(writes.get("mine")).toMatchObject({ hidden: false, position: 200 });
  });

  it("puts defaults back in list order", () => {
    const seeded = categoryWrites([], new Set(), 1).map((c) => (c.key === "trf:tabungan" ? { ...c, position: 500 } : c));
    const fix = categoryWrites(seeded, new Set(), 2);
    expect(fix).toHaveLength(1);
    expect(fix[0]!.position).toBe(DEFAULT_CATEGORIES.findIndex((d) => d.key === "trf:tabungan"));
  });

  it("collects used ids from live transactions, recurring entries and budgets", () => {
    const tx = (id: string, categoryId: string | null, subCategoryId: string | null = null, deletedAt: number | null = null) =>
      ({ id, walletId: "w", toWalletId: null, categoryId, subCategoryId, kind: "expense", amountMinor: 1, toAmountMinor: null, rate: null, note: "", occurredAt: 0, recurringId: null, updatedAt: 0, deletedAt } as Tx);
    const used = usedCategoryIds([tx("a", "r1", "s1"), tx("b", "gone", null, 5)], [{ id: "rec", name: "", walletId: "w", categoryId: "r2", kind: "expense", amountMinor: 1, frequency: "monthly", updatedAt: 0, deletedAt: null } as Recurring],
      [{ id: "b1", categoryId: "r3", monthlyMinor: 1, updatedAt: 0, deletedAt: null }]);
    expect([...used].sort()).toEqual(["r1", "r2", "r3", "s1"]);
  });
});

describe("chooser lists", () => {
  const cats = [
    cat({ id: "r1", key: "exp:makanan-minuman", name: "Makanan & Minuman", position: 2 }),
    cat({ id: "r0", name: "Kopi", position: 1 }),
    cat({ id: "s1", name: "Kafe", parentId: "r1" }),
    cat({ id: "s2", name: "Lama", parentId: "r1", hidden: true }),
    cat({ id: "r2", name: "Hobi", kind: "income" }),
    cat({ id: "r3", name: "Gone", deletedAt: 1 }),
  ];

  it("offers every live root of one kind, in order (old hidden flags no longer hide anything)", () => {
    expect(rootCategories(cats, "expense").map((c) => c.id)).toEqual(["r0", "r1"]);
    expect(rootCategories(cats, "income").map((c) => c.id)).toEqual(["r2"]);
  });

  it("offers every live sub of a root", () => {
    expect(subCategories(cats, "r1").map((c) => c.id)).toEqual(["s1", "s2"]);
  });
});

describe("deleting a category", () => {
  const tx = (id: string, categoryId: string | null, subCategoryId: string | null = null) =>
    ({ id, walletId: "w", toWalletId: null, categoryId, subCategoryId, kind: "expense", amountMinor: 1, toAmountMinor: null, rate: null, note: "", occurredAt: 0, recurringId: null, updatedAt: 0, deletedAt: null } as Tx);
  const cats = [cat({ id: "a" }), cat({ id: "a1", parentId: "a" }), cat({ id: "b" }), cat({ id: "c", kind: "income" })];
  const txs = [tx("t1", "a", "a1"), tx("t2", "a"), tx("t3", "b")];
  const rec = [{ id: "r", name: "Sewa", walletId: "w", categoryId: "a", kind: "expense", amountMinor: 1, frequency: "monthly", updatedAt: 0, deletedAt: null } as Recurring];
  const budgets: Budget[] = [{ id: "ba", categoryId: "a", monthlyMinor: 10, updatedAt: 0, deletedAt: null }, { id: "bb", categoryId: "b", monthlyMinor: 20, updatedAt: 0, deletedAt: null }];

  it("moves transactions, recurring entries and the budget of a used root to the replacement", () => {
    expect(categoryUsage("a", cats, txs, rec, budgets)).toEqual({ txs: 2, recurring: 1, budgets: 1, total: 4 });
    expect(() => categoryDeletion("a", null, cats, txs, rec, budgets, 9)).toThrow();
    const d = categoryDeletion("a", "b", cats, txs, rec, budgets, 9);
    expect(d.categories.map((c) => c.id).sort()).toEqual(["a", "a1"]);
    expect(d.categories.every((c) => c.deletedAt === 9)).toBe(true);
    expect(d.txs.map((t) => [t.id, t.categoryId, t.subCategoryId])).toEqual([["t1", "b", null], ["t2", "b", null]]);
    expect(d.recurring[0]!.categoryId).toBe("b");
    // "b" already has a budget, so the deleted root's budget is dropped.
    expect(d.budgets[0]!.deletedAt).toBe(9);
    expect(replacementCategories("a", "expense", cats).map((c) => c.id)).toEqual(["b"]);
  });

  it("moves the budget when the replacement has none", () => {
    const d = categoryDeletion("a", "b", [cat({ id: "a" }), cat({ id: "b" })], [], [], [budgets[0]!], 9);
    expect(d.budgets[0]).toMatchObject({ categoryId: "b", deletedAt: null });
  });

  it("keeps a deleted sub-category's transactions in the root", () => {
    const d = categoryDeletion("a1", null, cats, txs, rec, budgets, 9);
    expect(d.categories.map((c) => c.id)).toEqual(["a1"]);
    expect(d.txs.map((t) => [t.id, t.categoryId, t.subCategoryId])).toEqual([["t1", "a", null]]);
  });
});

describe("English labels", () => {
  it("has a label for every default and retired key, and no stray keys", () => {
    const keys = [...DEFAULT_CATEGORIES.map((d) => d.key), ...RETIRED_CATEGORY_KEYS];
    for (const key of keys) expect(CATEGORY_NAMES_EN[key], key).toBeTruthy();
    expect(Object.keys(CATEGORY_NAMES_EN).sort()).toEqual([...new Set(keys)].sort());
  });

  it("shows English for untouched defaults only when asked, and the user's name otherwise", () => {
    const root = cat({ id: "cat_exp:makanan-minuman", key: "exp:makanan-minuman", name: "Makanan & Minuman" });
    expect(categoryLabel(root, true)).toBe("Food & drink");
    expect(categoryLabel(root, false)).toBe("Makanan & Minuman");
    expect(categoryLabel({ ...root, name: "Jajan" }, true)).toBe("Jajan");
    expect(categoryLabel(cat({ id: "u1", name: "Kursus Piano" }), true)).toBe("Kursus Piano");
  });
});

describe("category icons", () => {
  it("uses the stored icon, else the default's, like the phone's categoryIconKey", () => {
    expect(categoryIconName({ key: "exp:tagihan", icon: "gift" })).toBe("gift");
    expect(categoryIconName({ key: "exp:makanan-minuman" })).toBe("food");
    expect(categoryIconName({ key: "exp:makanan-minuman/kafe" })).toBe("food");
    expect(categoryIconName({ key: "exp:hiburan" })).toBe("entertainment");
    expect(categoryIconName({ key: "trf:tabungan" })).toBe("savings");
    expect(categoryIconName({ key: "trf:tagihan" })).toBe("transfer");
    expect(categoryIconName({ key: "food" })).toBe("food");
    expect(categoryIconName({ key: "salary" })).toBe("work");
    expect(categoryIconName({ key: null })).toBe("cash");
    expect(categoryIconName({ key: null, icon: "nope" })).toBe("cash");
    for (const d of DEFAULT_CATEGORIES) expect(CATEGORY_ICONS).toContain(categoryIconName({ key: d.key }));
  });

  it("uses only palette colours for the defaults", () => {
    for (const d of DEFAULT_CATEGORIES) expect(CATEGORY_COLORS).toContain(d.color);
  });
});

describe("root edit", () => {
  const root = cat({ id: "r1", key: "exp:makanan-minuman", name: "Makanan & Minuman", color: "#1B6D35", icon: null });
  const kafe = cat({ id: "s1", name: "Kafe", color: "#1B6D35", parentId: "r1" });
  const restoran = cat({ id: "s2", name: "Restoran", color: "#1B6D35", parentId: "r1", deletedAt: 3 });
  const other = cat({ id: "r2", name: "Hobi", color: "#6750A4", kind: "income" });

  it("saves the root and recolours its live subs", () => {
    const out = rootEdit({ ...root, color: "#B3261E", icon: "food" }, [root, kafe, restoran, other], 50);
    expect(out.map((c) => c.id)).toEqual(["r1", "s1"]);
    expect(out[0]).toMatchObject({ id: "r1", color: "#B3261E", icon: "food", updatedAt: 50 });
    expect(out[1]).toMatchObject({ id: "s1", color: "#B3261E", updatedAt: 50 });
  });

  it("writes nothing extra when the colour is already the same on the subs", () => {
    const out = rootEdit({ ...root, color: "#B3261E" }, [root, { ...kafe, color: "#B3261E" }], 50);
    expect(out.map((c) => c.id)).toEqual(["r1"]);
  });
});

describe("editing a transfer", () => {
  const tx: Tx = {
    id: "tr1", walletId: "bca", toWalletId: "ovo", categoryId: "cat_trf:tabungan", subCategoryId: "sub-dana", kind: "transfer",
    amountMinor: 500_000_0000, toAmountMinor: 480_000_0000, rate: "1", note: "to ovo", occurredAt: Date.UTC(2026, 10, 1), recurringId: null,
    feeMinor: 20_000_0000, updatedAt: 1, deletedAt: null,
  };

  it("keeps the category and sub-category, and leaves wallets, amounts, rate and fee alone", () => {
    const out = editTransfer(tx, { categoryId: "cat_trf:tabungan", subCategoryId: "sub-dana", note: "tabungan darurat", occurredAt: Date.UTC(2026, 10, 2) });
    expect(out).toMatchObject({ kind: "transfer", categoryId: "cat_trf:tabungan", subCategoryId: "sub-dana", note: "tabungan darurat" });
    expect(out).toMatchObject({ walletId: "bca", toWalletId: "ovo", amountMinor: tx.amountMinor, toAmountMinor: tx.toAmountMinor, rate: "1", feeMinor: tx.feeMinor });
  });

  it("can change the category or clear the sub-category", () => {
    const out = editTransfer(tx, { categoryId: "cat_trf:lainnya", subCategoryId: null, note: "", occurredAt: tx.occurredAt });
    expect(out.categoryId).toBe("cat_trf:lainnya");
    expect(out.subCategoryId).toBeNull();
  });
});
