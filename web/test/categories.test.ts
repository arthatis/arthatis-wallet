import { describe, expect, it } from "vitest";
import { CATEGORY_COLORS, CATEGORY_ICONS, CATEGORY_NAMES_EN, DEFAULT_CATEGORIES, LEGACY_CATEGORY_KEYS, categoryIconName, categoryLabel, categoryWrites, rootCategories, rootEdit, subCategories } from "../src/app/categories";
import { editTransfer, type Category, type Tx } from "../src/app/model";

const cat = (over: Partial<Category> & { id: string }): Category =>
  ({ key: null, name: over.id, kind: "expense", color: "#000000", hidden: false, position: 0, updatedAt: 0, deletedAt: null, parentId: null, ...over });

describe("default category tree (mirror of the phone's defaultCategories)", () => {
  it("has 26 roots, keys are unique, and each sub points at a root of the same kind and colour", () => {
    const roots = DEFAULT_CATEGORIES.filter((d) => d.parent === null);
    expect(roots).toHaveLength(26);
    const keys = DEFAULT_CATEGORIES.map((d) => d.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const sub of DEFAULT_CATEGORIES.filter((d) => d.parent !== null)) {
      const parent = DEFAULT_CATEGORIES.find((d) => d.key === sub.parent);
      expect(parent, sub.key).toBeDefined();
      expect(parent!.parent).toBeNull();
      expect(sub.kind).toBe(parent!.kind);
      expect(sub.color).toBe(parent!.color);
      expect(sub.key.startsWith(`${parent!.key}/`)).toBe(true);
    }
  });

  it("uses the phone's key format and parent links", () => {
    const byKey = new Map(DEFAULT_CATEGORIES.map((d) => [d.key, d]));
    expect(byKey.get("exp:makanan-minuman/kafe")?.parent).toBe("exp:makanan-minuman");
    expect(byKey.get("trf:tabungan/investasi")?.parent).toBe("trf:tabungan");
    expect(byKey.get("inc:tabungan/investasi")?.parent).toBe("inc:tabungan");
    expect(byKey.get("exp:tagihan/listrik")?.name).toBe("Listrik");
    expect(byKey.get("trf:tabungan")?.parent).toBeNull();
  });
});

describe("categoryWrites (ensure defaults)", () => {
  it("adds every default to an empty vault, with cat_ ids and parentId links", () => {
    const writes = categoryWrites([], 1);
    expect(writes).toHaveLength(DEFAULT_CATEGORIES.length);
    const kafe = writes.find((c) => c.key === "exp:makanan-minuman/kafe")!;
    expect(kafe.id).toBe("cat_exp:makanan-minuman/kafe");
    expect(kafe.parentId).toBe("cat_exp:makanan-minuman");
    expect(writes.find((c) => c.key === "exp:makanan-minuman")!.parentId).toBeNull();
    expect(categoryWrites(writes, 2)).toEqual([]);
  });

  it("hides legacy 0.0.5 defaults instead of deleting them, and leaves deleted or hidden ones alone", () => {
    const legacy = cat({ id: "cat_food", key: "food", name: "Food" });
    const hiddenAlready = cat({ id: "cat_fuel", key: "fuel", name: "Fuel", hidden: true });
    const deleted = cat({ id: "cat_home", key: "home", name: "Home", deletedAt: 5 });
    const writes = categoryWrites([legacy, hiddenAlready, deleted], 99);
    const hidden = writes.filter((c) => c.hidden);
    expect(hidden.map((c) => c.id)).toEqual(["cat_food"]);
    expect(hidden[0]!.updatedAt).toBe(99);
    expect(writes.some((c) => c.id === "cat_fuel" || c.id === "cat_home")).toBe(false);
    // Every legacy key is known, so none is silently treated as a current default.
    expect(LEGACY_CATEGORY_KEYS.has("salary")).toBe(true);
    expect(DEFAULT_CATEGORIES.some((d) => LEGACY_CATEGORY_KEYS.has(d.key))).toBe(false);
  });
});

describe("chooser lists", () => {
  const cats = [
    cat({ id: "r1", key: "exp:makanan-minuman", name: "Makanan & Minuman" }),
    cat({ id: "s1", name: "Kafe", parentId: "r1" }),
    cat({ id: "s2", name: "Lama", parentId: "r1", hidden: true }),
    cat({ id: "r2", name: "Hobi", kind: "income" }),
    cat({ id: "r3", name: "Gone", deletedAt: 1 }),
  ];

  it("offers visible roots of one kind only", () => {
    expect(rootCategories(cats, "expense").map((c) => c.id)).toEqual(["r1"]);
    expect(rootCategories(cats, "income").map((c) => c.id)).toEqual(["r2"]);
  });

  it("offers visible subs of a root", () => {
    expect(subCategories(cats, "r1").map((c) => c.id)).toEqual(["s1"]);
  });
});

describe("English labels", () => {
  it("has a label for every default and legacy key, and no stray keys", () => {
    const keys = [...DEFAULT_CATEGORIES.map((d) => d.key), ...LEGACY_CATEGORY_KEYS];
    for (const key of keys) expect(CATEGORY_NAMES_EN[key], key).toBeTruthy();
    expect(Object.keys(CATEGORY_NAMES_EN).sort()).toEqual([...new Set(keys)].sort());
  });

  it("shows English for defaults only when asked, and keeps the stored name otherwise", () => {
    const root = cat({ id: "cat_exp:makanan-minuman", key: "exp:makanan-minuman", name: "Makanan & Minuman" });
    expect(categoryLabel(root, true)).toBe("Food & drink");
    expect(categoryLabel(root, false)).toBe("Makanan & Minuman");
    expect(categoryLabel(cat({ id: "u1", name: "Kursus Piano" }), true)).toBe("Kursus Piano");
  });
});

describe("category icons", () => {
  it("uses the stored icon, else derives it from the key like the phone's categoryIcon", () => {
    expect(categoryIconName({ key: "exp:tagihan", icon: "gift" })).toBe("gift");
    expect(categoryIconName({ key: "exp:makanan-minuman" })).toBe("food");
    expect(categoryIconName({ key: "exp:hiburan" })).toBe("entertainment");
    expect(categoryIconName({ key: "trf:tabungan" })).toBe("transfer");
    expect(categoryIconName({ key: "food" })).toBe("food");
    expect(categoryIconName({ key: "salary" })).toBe("cash");
    expect(categoryIconName({ key: null })).toBe("cash");
    for (const d of DEFAULT_CATEGORIES) expect(CATEGORY_ICONS).toContain(categoryIconName({ key: d.key }));
  });

  it("uses only palette colours for the defaults", () => {
    for (const d of DEFAULT_CATEGORIES) expect(CATEGORY_COLORS).toContain(d.color);
  });
});

describe("root colour and icon edit", () => {
  const root = cat({ id: "r1", key: "exp:makanan-minuman", name: "Makanan & Minuman", color: "#1B6D35", icon: null });
  const kafe = cat({ id: "s1", name: "Kafe", color: "#1B6D35", parentId: "r1" });
  const restoran = cat({ id: "s2", name: "Restoran", color: "#1B6D35", parentId: "r1", deletedAt: 3 });
  const other = cat({ id: "r2", name: "Hobi", color: "#6750A4", kind: "income" });

  it("changes the root's colour and icon and recolours its live subs", () => {
    const out = rootEdit(root, [root, kafe, restoran, other], "#B3261E", "food", 50);
    expect(out.map((c) => c.id)).toEqual(["r1", "s1"]);
    expect(out[0]).toMatchObject({ id: "r1", color: "#B3261E", icon: "food", updatedAt: 50 });
    expect(out[1]).toMatchObject({ id: "s1", color: "#B3261E", updatedAt: 50 });
    expect(out[1]!.icon).toBeUndefined();
  });

  it("writes nothing extra when the colour is already the same on the subs", () => {
    const out = rootEdit(root, [root, { ...kafe, color: "#B3261E" }], "#B3261E", null, 50);
    expect(out.map((c) => c.id)).toEqual(["r1"]);
    expect(out[0]!.icon).toBeNull();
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
