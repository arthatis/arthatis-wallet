// Default categories and sub-categories. Mirror of mobile/core/.../core/Model.kt (`defaultCategories`, `legacyCategoryKeys`)
// and of Repository.ensureDefaults() in the phone app. Keep the tree in sync with the Kotlin file: the phone is the source of truth.
import type { Category, EntryKind } from "./model";

export interface DefaultCategory { key: string; name: string; kind: EntryKind; color: string; parent: string | null }

/** Keys of the 0.0.5 defaults. They are replaced by DEFAULT_CATEGORIES and hidden (not deleted), so old transactions keep their category. */
export const LEGACY_CATEGORY_KEYS = new Set(["food", "shopping", "bills", "transport", "fuel", "fun", "home", "health", "salary", "other_income", "transfer"]);

/** Colours a root category can take (defaults cycle through them; the settings dialog offers the same list). */
export const CATEGORY_COLORS = ["#1B6D35", "#6750A4", "#8B5000", "#3A646F", "#00696E", "#B3261E", "#506352", "#717970"];
const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const PREFIX: Record<EntryKind, string> = { expense: "exp", income: "inc", transfer: "trf" };

/** Roots (kind, name, sub-category names). Same order as the phone: the colour follows the root's index. */
const TREE: [EntryKind, string, string[]][] = [
  ["expense", "Acara Sosial", ["Amal & Donasi", "Hadiah", "Pemakaman", "Pernikahan"]],
  ["expense", "Belanja", ["Belanja Bulanan", "Fashion", "Gadget & Elektronik"]],
  ["expense", "Cicilan", ["Kendaraan", "Pinjaman", "Rumah"]],
  ["expense", "Hiburan", ["Film/Musik", "Games", "Hobi", "Konser", "Layanan Streaming", "Liburan", "Nongkrong"]],
  ["expense", "Keluarga", ["Asisten Rumah Tangga", "Kebutuhan Anak", "Kebutuhan Orang Tua", "Laundry", "Peliharaan", "Renovasi"]],
  ["expense", "Kesehatan", ["Biaya Dokter", "Gym/Fitness", "Obat", "Olahraga", "Perawatan Diri"]],
  ["expense", "Makanan & Minuman", ["Kafe", "Pesanan Makanan", "Restoran"]],
  ["expense", "Pembayaran Pinjaman", []],
  ["expense", "Pendidikan", ["Buku", "Uang Sekolah/Kuliah"]],
  ["expense", "Tagihan", ["Air", "Asuransi", "Biaya Pemeliharaan", "Gas", "Internet", "Kartu Kredit", "Langganan", "Listrik", "Pulsa & Data", "Sewa", "TV Kabel", "Telepon Rumah"]],
  ["expense", "Transportasi", ["Bensin", "Biaya Parkir", "Servis Kendaraan", "Taksi/Ojol", "Tiket Perjalanan", "Transportasi Publik"]],
  ["expense", "Lainnya", ["Biaya", "Pajak", "Pelunasan", "Uang Keluar"]],
  ["income", "Acara Sosial", ["Hadiah", "Pemakaman", "Pernikahan"]],
  ["income", "Hiburan", ["Hobi"]],
  ["income", "Keluarga", ["Kebutuhan Orang Tua"]],
  ["income", "Pendidikan", ["Uang Sekolah/Kuliah"]],
  ["income", "Tabungan", ["Investasi"]],
  ["income", "Tagihan", ["Asuransi"]],
  ["income", "Titipan Pembayaran Pinjaman", []],
  ["income", "Lainnya", ["Pelunasan"]],
  ["transfer", "Cicilan", ["Kendaraan", "Pinjaman", "Rumah"]],
  ["transfer", "Pembayaran Pinjaman", []],
  ["transfer", "Tabungan", ["Dana Darurat", "Investasi", "Liburan", "Pendidikan", "Pensiun", "Rumah/Apartemen"]],
  ["transfer", "Tagihan", ["Kartu Kredit"]],
  ["transfer", "Titipan Pembayaran Pinjaman", []],
  ["transfer", "Lainnya", ["Pelunasan", "Tarik Tunai", "Top Up"]],
];

/** Flat list: each root followed by its subs. `key` is stable across installs; a sub's `parent` is its root's key. */
export const DEFAULT_CATEGORIES: DefaultCategory[] = TREE.flatMap(([kind, name, subs], index) => {
  const key = `${PREFIX[kind]}:${slug(name)}`;
  const color = CATEGORY_COLORS[index % CATEGORY_COLORS.length]!;
  return [
    { key, name, kind, color, parent: null },
    ...subs.map((sub) => ({ key: `${key}/${slug(sub)}`, name: sub, kind, color, parent: key })),
  ];
});

/**
 * English labels, keyed by key (defaults and legacy 0.0.5 keys). Used only when the UI is in English; `Category.name`
 * keeps the Indonesian name. User categories keep what the user typed.
 */
export const CATEGORY_NAMES_EN: Record<string, string> = {
  // Legacy 0.0.5 defaults (hidden, but old transactions still show them).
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
  "exp:lainnya": "Other", "exp:lainnya/biaya": "Fees", "exp:lainnya/pajak": "Taxes", "exp:lainnya/pelunasan": "Settlement", "exp:lainnya/uang-keluar": "Money out",
  // Income roots and sub-categories.
  "inc:acara-sosial": "Social events", "inc:acara-sosial/hadiah": "Gifts", "inc:acara-sosial/pemakaman": "Funerals", "inc:acara-sosial/pernikahan": "Weddings",
  "inc:hiburan": "Entertainment", "inc:hiburan/hobi": "Hobbies",
  "inc:keluarga": "Family", "inc:keluarga/kebutuhan-orang-tua": "Parents' needs",
  "inc:pendidikan": "Education", "inc:pendidikan/uang-sekolah-kuliah": "School/Tuition fees",
  "inc:tabungan": "Savings", "inc:tabungan/investasi": "Investment",
  "inc:tagihan": "Bills", "inc:tagihan/asuransi": "Insurance",
  "inc:titipan-pembayaran-pinjaman": "Loan payment deposits",
  "inc:lainnya": "Other", "inc:lainnya/pelunasan": "Settlement",
  // Transfer roots and sub-categories.
  "trf:cicilan": "Installments", "trf:cicilan/kendaraan": "Vehicle", "trf:cicilan/pinjaman": "Loan", "trf:cicilan/rumah": "Home",
  "trf:pembayaran-pinjaman": "Loan payments",
  "trf:tabungan": "Savings", "trf:tabungan/dana-darurat": "Emergency fund", "trf:tabungan/investasi": "Investment", "trf:tabungan/liburan": "Holidays",
  "trf:tabungan/pendidikan": "Education", "trf:tabungan/pensiun": "Retirement", "trf:tabungan/rumah-apartemen": "House/Apartment",
  "trf:tagihan": "Bills", "trf:tagihan/kartu-kredit": "Credit card",
  "trf:titipan-pembayaran-pinjaman": "Loan payment deposits",
  "trf:lainnya": "Other", "trf:lainnya/pelunasan": "Settlement", "trf:lainnya/tarik-tunai": "Cash withdrawal", "trf:lainnya/top-up": "Top up",
};

/** Name to show. English only for default and legacy keys; everything else (user categories) shows `name` as typed. */
export const categoryLabel = (c: { key: string | null; name: string }, english: boolean) =>
  english && c.key && CATEGORY_NAMES_EN[c.key] ? CATEGORY_NAMES_EN[c.key]! : c.name;

/**
 * Icons a root category can take. Names are stored on the category (`Category.icon`); the drawing lives in ui.ts.
 * Same meanings as the phone's categoryIcon() in ui/Molecules.kt.
 */
export const CATEGORY_ICONS = ["food", "shopping", "bills", "transport", "entertainment", "home", "health", "credit", "savings", "gift", "cash", "transfer"] as const;
export type CategoryIcon = (typeof CATEGORY_ICONS)[number];

/** Icon derived from the key when a root has none stored (same mapping as the phone). */
const SLUG_ICON: Record<string, CategoryIcon> = {
  "makanan-minuman": "food", belanja: "shopping", tagihan: "bills", transportasi: "transport", hiburan: "entertainment",
  keluarga: "home", kesehatan: "health", cicilan: "credit", tabungan: "savings", "acara-sosial": "gift",
};
const LEGACY_ICON: Record<string, CategoryIcon> = {
  food: "food", shopping: "shopping", bills: "bills", transport: "transport", fuel: "transport", fun: "entertainment", home: "home",
  health: "health", salary: "cash", other_income: "cash", transfer: "transfer",
};

/** The icon a category shows: its stored icon, else one derived from its key. Sub-categories show their root's icon instead. */
export function categoryIconName(c: { key: string | null; icon?: string | null }): CategoryIcon {
  if (c.icon && (CATEGORY_ICONS as readonly string[]).includes(c.icon)) return c.icon as CategoryIcon;
  if (c.key?.startsWith("trf:")) return "transfer";
  if (!c.key) return "cash";
  if (LEGACY_ICON[c.key]) return LEGACY_ICON[c.key]!;
  const slugPart = c.key.substring(c.key.indexOf(":") + 1).split("/")[0]!;
  return SLUG_ICON[slugPart] ?? "cash";
}

/** Live roots of one kind that the chooser may offer (sub-categories are excluded). */
export const rootCategories = (cats: Category[], kind: EntryKind) =>
  cats.filter((c) => c.deletedAt === null && (c.parentId ?? null) === null && c.kind === kind && !c.hidden);
/** Visible live sub-categories of one root. */
export const subCategories = (cats: Category[], parentId: string) =>
  cats.filter((c) => c.deletedAt === null && c.parentId === parentId && !c.hidden);

/**
 * Records to save when the defaults are ensured (same as Repository.ensureDefaults on the phone):
 * - default keys that are missing are added with id `cat_<key>`; a sub's parentId is `cat_<parent key>`;
 * - legacy 0.0.5 defaults still visible are hidden (never deleted), so old transactions keep their category.
 * Anything already present (even deleted) is left alone. Empty list = nothing to do.
 */
export function categoryWrites(existing: Category[], now: number): Category[] {
  const have = new Set(existing.map((c) => c.key).filter((k): k is string => !!k));
  const added = DEFAULT_CATEGORIES.flatMap((d, index): Category[] => have.has(d.key) ? [] : [{
    id: `cat_${d.key}`, key: d.key, name: d.name, kind: d.kind, color: d.color, hidden: false, position: index,
    updatedAt: 0, deletedAt: null, parentId: d.parent ? `cat_${d.parent}` : null,
  }]);
  const hidden = existing
    .filter((c) => c.key !== null && LEGACY_CATEGORY_KEYS.has(c.key) && !c.hidden && c.deletedAt === null)
    .map((c) => ({ ...c, hidden: true, updatedAt: now }));
  return [...added, ...hidden];
}

/**
 * Records to save after a root's colour and icon are edited in Settings. A sub-category has no icon of its own, and
 * its colour follows the root, so every live sub whose colour differs is rewritten too. Returns the root first.
 */
export function rootEdit(root: Category, all: Category[], color: string, icon: CategoryIcon | null, now: number): Category[] {
  const subs = all.filter((c) => c.deletedAt === null && c.parentId === root.id && c.color !== color)
    .map((c) => ({ ...c, color, updatedAt: now }));
  return [{ ...root, color, icon, updatedAt: now }, ...subs];
}
