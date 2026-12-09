// Default categories and sub-categories. Mirror of mobile/core/.../core/Model.kt (`defaultCategories`, `retiredCategoryKeys`)
// and core/Categories.kt (defaultCategoryWrites, categoryDeletion, rootEdit). Keep both in sync: the phone is the source of truth.
import type { Budget, Category, EntryKind, Recurring, Tx } from "./model";

export interface DefaultCategory { key: string; name: string; kind: EntryKind; color: string; parent: string | null; icon: CategoryIcon | null }

/** Keys of the 0.0.5 defaults. Replaced by DEFAULT_CATEGORIES; see RETIRED_CATEGORY_KEYS. */
export const LEGACY_CATEGORY_KEYS = new Set(["food", "shopping", "bills", "transport", "fuel", "fun", "home", "health", "salary", "other_income", "transfer"]);

/**
 * Keys that were defaults once and are not any more (0.0.5 list + income/transfer entries of the 30 Nov 2026 list).
 * They are deleted when nothing uses them; a used one stays as an ordinary category the user can delete.
 */
export const RETIRED_CATEGORY_KEYS = new Set([
  ...LEGACY_CATEGORY_KEYS,
  "inc:hiburan", "inc:hiburan/hobi", "inc:keluarga/kebutuhan-orang-tua", "inc:pendidikan/uang-sekolah-kuliah",
  "inc:tabungan", "inc:tabungan/investasi", "inc:tagihan", "inc:tagihan/asuransi", "inc:titipan-pembayaran-pinjaman", "inc:lainnya/pelunasan",
  "trf:pembayaran-pinjaman", "trf:tabungan/investasi", "trf:tagihan", "trf:tagihan/kartu-kredit", "trf:titipan-pembayaran-pinjaman",
  "trf:lainnya/pelunasan", "trf:lainnya/tarik-tunai", "trf:lainnya/top-up",
]);

/** Colours a root category can take (defaults cycle through them; the settings dialog offers the same list). */
export const CATEGORY_COLORS = ["#1B6D35", "#6750A4", "#8B5000", "#3A646F", "#00696E", "#B3261E", "#506352", "#717970"];
const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const PREFIX: Record<EntryKind, string> = { expense: "exp", income: "inc", transfer: "trf" };

/**
 * Roots (kind, name, icon, sub-category names, pinned colour). Same order as the phone. A pinned colour is kept; the
 * others cycle through CATEGORY_COLORS in list order, skipping pinned roots (so adding a root keeps the others' colours).
 */
const TREE: [EntryKind, string, CategoryIcon, string[], string?][] = [
  ["expense", "Acara Sosial", "gift", ["Amal & Donasi", "Hadiah", "Pemakaman", "Pernikahan"]],
  ["expense", "Belanja", "shopping", ["Belanja Bulanan", "Fashion", "Gadget & Elektronik"]],
  ["expense", "Cicilan", "credit", ["Kendaraan", "Pinjaman", "Rumah"]],
  ["expense", "Hiburan", "entertainment", ["Film/Musik", "Games", "Hobi", "Konser", "Layanan Streaming", "Liburan", "Nongkrong"]],
  ["expense", "Keluarga", "home", ["Asisten Rumah Tangga", "Kebutuhan Anak", "Kebutuhan Orang Tua", "Laundry", "Peliharaan", "Renovasi"]],
  ["expense", "Kesehatan", "health", ["Biaya Dokter", "Gym/Fitness", "Obat", "Olahraga", "Perawatan Diri"]],
  ["expense", "Makanan & Minuman", "food", ["Kafe", "Pesanan Makanan", "Restoran"]],
  ["expense", "Pembayaran Pinjaman", "loan", []],
  ["expense", "Pendidikan", "school", ["Buku", "Uang Sekolah/Kuliah"]],
  ["expense", "Tagihan", "bills", ["Air", "Asuransi", "Biaya Pemeliharaan", "Gas", "Internet", "Kartu Kredit", "Langganan", "Listrik", "Pulsa & Data", "Sewa", "TV Kabel", "Telepon Rumah"]],
  ["expense", "Transportasi", "transport", ["Bensin", "Biaya Parkir", "Servis Kendaraan", "Taksi/Ojol", "Tiket Perjalanan", "Transportasi Publik"]],
  // Added 9 Dec 2026 for sub-wallet revaluation (a value decrease is an expense).
  ["expense", "Investasi", "trending", ["Penurunan Nilai"], "#00696E"],
  ["expense", "Lainnya", "cash", ["Biaya", "Pajak", "Pelunasan", "Uang Keluar"]],
  ["income", "Gaji", "work", ["Gaji Pokok", "Tunjangan", "Lembur", "THR", "Bonus"]],
  ["income", "Usaha & Freelance", "store", ["Penjualan", "Jasa/Proyek", "Komisi", "Hasil Hobi"]],
  ["income", "Investasi", "trending", ["Dividen", "Bunga/Bagi Hasil", "Keuntungan Jual", "Sewa Properti", "Kenaikan Nilai"]],
  ["income", "Acara Sosial", "gift", ["Hadiah", "Angpao", "Pernikahan", "Pemakaman"]],
  ["income", "Keluarga", "home", ["Dari Orang Tua", "Dari Pasangan", "Uang Saku"]],
  ["income", "Pengembalian Dana", "refund", ["Refund", "Cashback", "Reimburse", "Klaim Asuransi"]],
  ["income", "Pendidikan", "school", ["Beasiswa"]],
  ["income", "Pinjaman", "loan", ["Pinjaman Diterima", "Titipan Pembayaran Pinjaman", "Pelunasan Piutang"]],
  ["income", "Lainnya", "cash", ["Penjualan Barang", "Uang Masuk"]],
  ["transfer", "Antar Rekening", "bank", ["Pindah Dana", "Tarik Tunai", "Setor Tunai"]],
  ["transfer", "Top Up", "topup", ["E-Wallet", "Kartu Uang Elektronik", "Saldo Aplikasi"]],
  ["transfer", "Tabungan", "savings", ["Dana Darurat", "Liburan", "Pendidikan", "Pensiun", "Rumah/Apartemen"]],
  ["transfer", "Investasi", "trending", ["Beli Investasi", "Cairkan Investasi"]],
  ["transfer", "Kartu Kredit", "credit", ["Bayar Tagihan Kartu"]],
  ["transfer", "Cicilan", "credit", ["Kendaraan", "Pinjaman", "Rumah"]],
  ["transfer", "Pinjaman", "loan", ["Pembayaran Pinjaman", "Titipan Pembayaran Pinjaman", "Pelunasan"]],
  ["transfer", "Lainnya", "transfer", []],
];

/** Flat list: each root followed by its subs. `key` is stable across installs; a sub's `parent` is its root's key. */
let cycle = 0;
export const DEFAULT_CATEGORIES: DefaultCategory[] = TREE.flatMap(([kind, name, icon, subs, pinned]) => {
  const key = `${PREFIX[kind]}:${slug(name)}`;
  const color = pinned ?? CATEGORY_COLORS[cycle++ % CATEGORY_COLORS.length]!;
  return [
    { key, name, kind, color, parent: null, icon },
    ...subs.map((sub) => ({ key: `${key}/${slug(sub)}`, name: sub, kind, color, parent: key, icon: null })),
  ];
});

/**
 * English labels, keyed by key (defaults and legacy 0.0.5 keys). Used only when the UI is in English; `Category.name`
 * keeps the Indonesian name. User categories keep what the user typed.
 */
export const CATEGORY_NAMES_EN: Record<string, string> = {
  // Legacy 0.0.5 defaults (retired; still shown while a transaction uses them).
  food: "Food", shopping: "Shopping", bills: "Bills", transport: "Transport", fuel: "Fuel", fun: "Entertainment", home: "Home",
  health: "Health", salary: "Salary", other_income: "Income", transfer: "Transfer",
  // Expense roots and sub-categories.
  "exp:acara-sosial": "Social events", "exp:acara-sosial/amal-donasi": "Charity & donations", "exp:acara-sosial/hadiah": "Gifts",
  "exp:acara-sosial/pemakaman": "Funerals", "exp:acara-sosial/pernikahan": "Weddings",
  "exp:belanja": "Shopping", "exp:belanja/belanja-bulanan": "Monthly groceries", "exp:belanja/fashion": "Fashion", "exp:belanja/gadget-elektronik": "Gadgets & electronics",
  "exp:cicilan": "Installments", "exp:cicilan/kendaraan": "Vehicle", "exp:cicilan/pinjaman": "Loan", "exp:cicilan/rumah": "Home",
  "exp:hiburan": "Entertainment", "exp:hiburan/film-musik": "Movies/Music", "exp:hiburan/games": "Games", "exp:hiburan/hobi": "Hobbies",
  "exp:hiburan/konser": "Concerts", "exp:hiburan/layanan-streaming": "Streaming services", "exp:hiburan/liburan": "Holidays", "exp:hiburan/nongkrong": "Hangouts",
  "exp:keluarga": "Family", "exp:keluarga/asisten-rumah-tangga": "Domestic help", "exp:keluarga/kebutuhan-anak": "Kids",
  "exp:keluarga/kebutuhan-orang-tua": "Parents' needs", "exp:keluarga/laundry": "Laundry", "exp:keluarga/peliharaan": "Pets", "exp:keluarga/renovasi": "Renovation",
  "exp:kesehatan": "Health", "exp:kesehatan/biaya-dokter": "Doctor fees", "exp:kesehatan/gym-fitness": "Gym/Fitness", "exp:kesehatan/obat": "Medicine",
  "exp:kesehatan/olahraga": "Sports", "exp:kesehatan/perawatan-diri": "Personal care",
  "exp:makanan-minuman": "Food & drink", "exp:makanan-minuman/kafe": "Cafés", "exp:makanan-minuman/pesanan-makanan": "Food delivery", "exp:makanan-minuman/restoran": "Restaurants",
  "exp:pembayaran-pinjaman": "Loan payments",
  "exp:pendidikan": "Education", "exp:pendidikan/buku": "Books", "exp:pendidikan/uang-sekolah-kuliah": "School/Tuition fees",
  "exp:tagihan": "Bills", "exp:tagihan/air": "Water", "exp:tagihan/asuransi": "Insurance", "exp:tagihan/biaya-pemeliharaan": "Maintenance fees", "exp:tagihan/gas": "Gas",
  "exp:tagihan/internet": "Internet", "exp:tagihan/kartu-kredit": "Credit card", "exp:tagihan/langganan": "Subscriptions", "exp:tagihan/listrik": "Electricity",
  "exp:tagihan/pulsa-data": "Phone credit & data", "exp:tagihan/sewa": "Rent", "exp:tagihan/tv-kabel": "Cable TV", "exp:tagihan/telepon-rumah": "Landline",
  "exp:transportasi": "Transport", "exp:transportasi/bensin": "Fuel", "exp:transportasi/biaya-parkir": "Parking", "exp:transportasi/servis-kendaraan": "Vehicle service",
  "exp:transportasi/taksi-ojol": "Taxi/ride-hailing", "exp:transportasi/tiket-perjalanan": "Travel tickets", "exp:transportasi/transportasi-publik": "Public transport",
  "exp:investasi": "Investment", "exp:investasi/penurunan-nilai": "Value decrease",
  "exp:lainnya": "Other", "exp:lainnya/biaya": "Fees", "exp:lainnya/pajak": "Taxes", "exp:lainnya/pelunasan": "Settlement", "exp:lainnya/uang-keluar": "Money out",
  // Income roots and sub-categories.
  "inc:gaji": "Salary", "inc:gaji/gaji-pokok": "Base salary", "inc:gaji/tunjangan": "Allowances", "inc:gaji/lembur": "Overtime", "inc:gaji/thr": "Holiday bonus (THR)", "inc:gaji/bonus": "Bonus",
  "inc:usaha-freelance": "Business & freelance", "inc:usaha-freelance/penjualan": "Sales", "inc:usaha-freelance/jasa-proyek": "Services/Projects",
  "inc:usaha-freelance/komisi": "Commission", "inc:usaha-freelance/hasil-hobi": "Hobby income",
  "inc:investasi": "Investment", "inc:investasi/dividen": "Dividends", "inc:investasi/bunga-bagi-hasil": "Interest/Profit sharing",
  "inc:investasi/keuntungan-jual": "Capital gains", "inc:investasi/sewa-properti": "Property rent", "inc:investasi/kenaikan-nilai": "Value increase",
  "inc:acara-sosial": "Social events", "inc:acara-sosial/hadiah": "Gifts", "inc:acara-sosial/angpao": "Red envelopes", "inc:acara-sosial/pernikahan": "Weddings", "inc:acara-sosial/pemakaman": "Funerals",
  "inc:keluarga": "Family", "inc:keluarga/dari-orang-tua": "From parents", "inc:keluarga/dari-pasangan": "From partner", "inc:keluarga/uang-saku": "Pocket money",
  "inc:pengembalian-dana": "Refunds", "inc:pengembalian-dana/refund": "Refund", "inc:pengembalian-dana/cashback": "Cashback",
  "inc:pengembalian-dana/reimburse": "Reimbursement", "inc:pengembalian-dana/klaim-asuransi": "Insurance claims",
  "inc:pendidikan": "Education", "inc:pendidikan/beasiswa": "Scholarships",
  "inc:pinjaman": "Loans", "inc:pinjaman/pinjaman-diterima": "Loan received", "inc:pinjaman/titipan-pembayaran-pinjaman": "Loan payment deposits", "inc:pinjaman/pelunasan-piutang": "Receivable repaid",
  "inc:lainnya": "Other", "inc:lainnya/penjualan-barang": "Sale of goods", "inc:lainnya/uang-masuk": "Money in",
  // Transfer roots and sub-categories.
  "trf:antar-rekening": "Between accounts", "trf:antar-rekening/pindah-dana": "Move funds", "trf:antar-rekening/tarik-tunai": "Cash withdrawal", "trf:antar-rekening/setor-tunai": "Cash deposit",
  "trf:top-up": "Top up", "trf:top-up/e-wallet": "E-wallet", "trf:top-up/kartu-uang-elektronik": "E-money card", "trf:top-up/saldo-aplikasi": "App balance",
  "trf:tabungan": "Savings", "trf:tabungan/dana-darurat": "Emergency fund", "trf:tabungan/liburan": "Holidays",
  "trf:tabungan/pendidikan": "Education", "trf:tabungan/pensiun": "Retirement", "trf:tabungan/rumah-apartemen": "House/Apartment",
  "trf:investasi": "Investment", "trf:investasi/beli-investasi": "Buy investment", "trf:investasi/cairkan-investasi": "Cash out investment",
  "trf:kartu-kredit": "Credit card", "trf:kartu-kredit/bayar-tagihan-kartu": "Card bill payment",
  "trf:cicilan": "Installments", "trf:cicilan/kendaraan": "Vehicle", "trf:cicilan/pinjaman": "Loan", "trf:cicilan/rumah": "Home",
  "trf:pinjaman": "Loans", "trf:pinjaman/pembayaran-pinjaman": "Loan payments", "trf:pinjaman/titipan-pembayaran-pinjaman": "Loan payment deposits", "trf:pinjaman/pelunasan": "Settlement",
  "trf:lainnya": "Other",
  // Retired income/transfer defaults (still shown while a transaction uses them).
  "inc:hiburan": "Entertainment", "inc:hiburan/hobi": "Hobbies", "inc:keluarga/kebutuhan-orang-tua": "Parents' needs", "inc:pendidikan/uang-sekolah-kuliah": "School/Tuition fees",
  "inc:tabungan": "Savings", "inc:tabungan/investasi": "Investment", "inc:tagihan": "Bills", "inc:tagihan/asuransi": "Insurance",
  "inc:titipan-pembayaran-pinjaman": "Loan payment deposits", "inc:lainnya/pelunasan": "Settlement",
  "trf:pembayaran-pinjaman": "Loan payments", "trf:tabungan/investasi": "Investment", "trf:tagihan": "Bills", "trf:tagihan/kartu-kredit": "Credit card",
  "trf:titipan-pembayaran-pinjaman": "Loan payment deposits", "trf:lainnya/pelunasan": "Settlement", "trf:lainnya/tarik-tunai": "Cash withdrawal", "trf:lainnya/top-up": "Top up",
};

/** Indonesian name of each default/retired key as it was seeded (for "renamed?" checks). */
const SEEDED_NAMES: Record<string, string> = Object.fromEntries(DEFAULT_CATEGORIES.map((d) => [d.key, d.name]));

/**
 * Name to show. English only for default and retired keys whose name the user has not changed; everything else shows
 * `name` as typed (a renamed default included).
 */
export const categoryLabel = (c: { key: string | null; name: string }, english: boolean) =>
  english && c.key && CATEGORY_NAMES_EN[c.key] && (SEEDED_NAMES[c.key] === undefined || SEEDED_NAMES[c.key] === c.name) ? CATEGORY_NAMES_EN[c.key]! : c.name;

/**
 * Icons a category can take. Names are stored on the category (`Category.icon`); the drawing lives in ui.ts.
 * Same list and meanings as the phone's `categoryIconKeys` / categoryIconOf() in ui/Molecules.kt.
 */
export const CATEGORY_ICONS = [
  "food", "shopping", "bills", "transport", "entertainment", "home", "health", "credit", "savings", "gift",
  "cash", "transfer", "work", "store", "trending", "school", "refund", "loan", "bank", "topup",
] as const;
export type CategoryIcon = (typeof CATEGORY_ICONS)[number];

const DEFAULT_ICON: Record<string, CategoryIcon> = Object.fromEntries(DEFAULT_CATEGORIES.filter((d) => d.icon).map((d) => [d.key, d.icon!]));
const LEGACY_ICON: Record<string, CategoryIcon> = {
  food: "food", shopping: "shopping", bills: "bills", transport: "transport", fuel: "transport", fun: "entertainment", home: "home",
  health: "health", salary: "work", other_income: "cash", transfer: "transfer",
};

/** The icon a category shows: its own, else its default's (by root key), else a legacy mapping, else `cash`. Same as the phone. */
export function categoryIconName(c: { key: string | null; icon?: string | null }): CategoryIcon {
  if (c.icon && (CATEGORY_ICONS as readonly string[]).includes(c.icon)) return c.icon as CategoryIcon;
  if (!c.key) return "cash";
  const root = c.key.split("/")[0]!;
  if (DEFAULT_ICON[root]) return DEFAULT_ICON[root]!;
  if (LEGACY_ICON[c.key]) return LEGACY_ICON[c.key]!;
  return c.key.startsWith("trf:") ? "transfer" : "cash";
}

/** Live roots of one kind, in order (sub-categories are excluded). */
export const rootCategories = (cats: Category[], kind: EntryKind) =>
  cats.filter((c) => c.deletedAt === null && (c.parentId ?? null) === null && c.kind === kind).sort((a, b) => a.position - b.position);
/** Live sub-categories of one root, in order. */
export const subCategories = (cats: Category[], parentId: string) =>
  cats.filter((c) => c.deletedAt === null && c.parentId === parentId).sort((a, b) => a.position - b.position);

/** Ids that live transactions (category or sub-category), recurring entries or budgets point at. */
export function usedCategoryIds(txs: Tx[], recurring: Recurring[], budgets: Budget[]): Set<string> {
  const out = new Set<string>();
  for (const t of txs) if (t.deletedAt === null) { if (t.categoryId) out.add(t.categoryId); if (t.subCategoryId) out.add(t.subCategoryId); }
  for (const r of recurring) if (r.deletedAt === null) out.add(r.categoryId);
  for (const b of budgets) if (b.deletedAt === null) out.add(b.categoryId);
  return out;
}

/**
 * Records to save when the defaults are ensured (same as defaultCategoryWrites on the phone):
 * - missing default keys are added with id `cat_<key>` (a default the user deleted stays deleted: its tombstone keeps the key);
 * - retired defaults nothing uses are deleted; used ones stay as ordinary categories;
 * - nothing stays hidden (there is no hide switch any more);
 * - defaults keep the list order.
 * Empty list = nothing to do.
 */
export function categoryWrites(existing: Category[], used: Set<string>, now: number): Category[] {
  const have = new Set(existing.map((c) => c.key).filter((k): k is string => !!k));
  const out: Category[] = DEFAULT_CATEGORIES.flatMap((d, index): Category[] => have.has(d.key) ? [] : [{
    id: `cat_${d.key}`, key: d.key, name: d.name, kind: d.kind, color: d.color, hidden: false, position: index,
    updatedAt: 0, deletedAt: null, parentId: d.parent ? `cat_${d.parent}` : null, icon: d.icon,
  }]);
  const position = new Map(DEFAULT_CATEGORIES.map((d, i) => [d.key, i]));
  const liveCats = existing.filter((c) => c.deletedAt === null);
  // A retired root stays when one of its live sub-categories is used, so no sub is left without its root.
  const keep = new Set([...used, ...liveCats.filter((c) => used.has(c.id) && c.parentId).map((c) => c.parentId!)]);
  for (const c of liveCats) {
    if (c.key !== null && RETIRED_CATEGORY_KEYS.has(c.key) && !keep.has(c.id)) { out.push({ ...c, deletedAt: now }); continue; }
    const p = c.key !== null ? position.get(c.key) : undefined;
    if (c.hidden || (p !== undefined && p !== c.position)) out.push({ ...c, hidden: false, position: p ?? c.position });
  }
  return out;
}

/**
 * Records to save after a root is edited (name, colour, icon). A sub-category has no icon of its own and its colour
 * follows the root, so every live sub whose colour differs is rewritten too. Returns the root first.
 */
export function rootEdit(root: Category, all: Category[], now: number): Category[] {
  const subs = all.filter((c) => c.deletedAt === null && c.parentId === root.id && c.color !== root.color)
    .map((c) => ({ ...c, color: root.color, updatedAt: now }));
  return [{ ...root, updatedAt: now }, ...subs];
}

/** Where a category (and, for a root, its live subs) is used. */
export function categoryUsage(id: string, cats: Category[], txs: Tx[], recurring: Recurring[], budgets: Budget[]) {
  const ids = new Set([id, ...cats.filter((c) => c.parentId === id && c.deletedAt === null).map((c) => c.id)]);
  const tx = txs.filter((t) => t.deletedAt === null && ((t.categoryId && ids.has(t.categoryId)) || (t.subCategoryId && ids.has(t.subCategoryId)))).length;
  const rec = recurring.filter((r) => r.deletedAt === null && ids.has(r.categoryId)).length;
  const bud = budgets.filter((b) => b.deletedAt === null && ids.has(b.categoryId)).length;
  return { txs: tx, recurring: rec, budgets: bud, total: tx + rec + bud };
}

/**
 * Deletes a category for good (same as categoryDeletion on the phone). A root takes its subs with it and whatever used
 * them moves to `replacementId` (a live root of the same kind; null only when unused). A budget moves too, unless the
 * replacement already has one, then it is dropped. Deleting a sub keeps its transactions in the root.
 */
export function categoryDeletion(id: string, replacementId: string | null, cats: Category[], txs: Tx[], recurring: Recurring[], budgets: Budget[], now: number) {
  const target = cats.find((c) => c.id === id)!;
  if (target.parentId) {
    return {
      categories: [{ ...target, deletedAt: now }],
      txs: txs.filter((t) => t.deletedAt === null && t.subCategoryId === id).map((t) => ({ ...t, subCategoryId: null })),
      recurring: [] as Recurring[], budgets: [] as Budget[],
    };
  }
  const subs = new Set(cats.filter((c) => c.deletedAt === null && c.parentId === id).map((c) => c.id));
  if (categoryUsage(id, cats, txs, recurring, budgets).total > 0 && !replacementId) throw new Error("category in use needs a replacement");
  const replacementBudget = budgets.some((b) => b.deletedAt === null && b.categoryId === replacementId);
  return {
    categories: cats.filter((c) => c.deletedAt === null && (c.id === id || subs.has(c.id))).map((c) => ({ ...c, deletedAt: now })),
    txs: txs.filter((t) => t.deletedAt === null && (t.categoryId === id || (t.subCategoryId !== null && t.subCategoryId !== undefined && subs.has(t.subCategoryId))))
      .map((t) => (t.categoryId === id ? { ...t, categoryId: replacementId, subCategoryId: null } : { ...t, subCategoryId: null })),
    recurring: recurring.filter((r) => r.deletedAt === null && r.categoryId === id).map((r) => ({ ...r, categoryId: replacementId! })),
    budgets: budgets.filter((b) => b.deletedAt === null && b.categoryId === id)
      .map((b) => (replacementBudget ? { ...b, deletedAt: now } : { ...b, categoryId: replacementId! })),
  };
}

/** Roots of `kind` that can take over from `id` when it is deleted. */
export const replacementCategories = (id: string, kind: EntryKind, cats: Category[]) => rootCategories(cats, kind).filter((c) => c.id !== id);

/** Position for a new category: after every other one. */
export const nextCategoryPosition = (cats: Category[]) => Math.max(-1, ...cats.map((c) => c.position)) + 1;
