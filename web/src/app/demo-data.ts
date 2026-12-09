// Sample data for the demo build (PUBLIC_DEMO=1) shown on the Arthatis landing page. Everything here is made up.
// Dates are relative to "now", so the demo never looks stale. The landing's phone replica reads the same file,
// so the phone and the web demo always show the same numbers. Keep it in step with the app: new fields, new screens.
import { DEFAULT_CATEGORIES, categoryWrites } from "./categories";
import type { Budget, Category, EntryKind, Profile, Recurring, Tx, Wallet } from "./model";

const RP = 10_000; // 1 rupiah in minor units (4 decimals)
const DAY = 86_400_000;

export const DEMO_NAME = "Wulan Pratiwi";

/**
 * Target balances (rupiah) after all transactions; the opening balance is derived from them. Net worth = Rp14.125.000.
 * `parent` = sub-wallet of that investment wallet: Reksa Dana's Rp7.500.000 = Saham + Obligasi + Pasar Uang + Rp700.000 not allocated.
 */
const WALLETS: { id: string; name: string; kind: Wallet["kind"]; icon: string; color: string; target: number; creditLimit?: number; dueDay?: number; parent?: string }[] = [
  { id: "demo-bca", name: "BCA", kind: "biasa", icon: "bank", color: "#1E88E5", target: 6_240_000 },
  { id: "demo-tunai", name: "Tunai", kind: "biasa", icon: "cash", color: "#2E7D32", target: 1_180_000 },
  { id: "demo-gopay", name: "GoPay", kind: "biasa", icon: "phone", color: "#00897B", target: 455_000 },
  { id: "demo-reksa", name: "Reksa Dana", kind: "investasi", icon: "trending", color: "#8E24AA", target: 700_000 },
  { id: "demo-reksa-saham", name: "Saham", kind: "investasi", icon: "trending", color: "#3949AB", target: 4_200_000, parent: "demo-reksa" },
  { id: "demo-reksa-obligasi", name: "Obligasi", kind: "investasi", icon: "savings", color: "#00897B", target: 2_000_000, parent: "demo-reksa" },
  { id: "demo-reksa-pasar-uang", name: "Pasar Uang", kind: "investasi", icon: "coin", color: "#FB8C00", target: 600_000, parent: "demo-reksa" },
  { id: "demo-kartu", name: "Kartu Kredit", kind: "kartu", icon: "card", color: "#E53935", target: -1_250_000, creditLimit: 10_000_000, dueDay: 17 },
];

type Line = { day: number; kind: EntryKind; wallet: string; to?: string; cat: string; note: string; amount: number; vary?: boolean };
/** One month of a believable salaried life. `cat` is a default category key (root or `root/sub`). */
const MONTH: Line[] = [
  { day: 1, kind: "income", wallet: "demo-bca", cat: "inc:gaji/gaji-pokok", note: "Gaji {month}", amount: 8_500_000 },
  { day: 1, kind: "expense", wallet: "demo-bca", cat: "exp:tagihan/listrik", note: "Listrik PLN", amount: 410_000, vary: true },
  { day: 2, kind: "transfer", wallet: "demo-bca", to: "demo-reksa", cat: "trf:investasi/beli-investasi", note: "Nabung reksa dana", amount: 1_000_000 },
  { day: 2, kind: "transfer", wallet: "demo-bca", to: "demo-tunai", cat: "trf:antar-rekening/tarik-tunai", note: "Tarik tunai ATM", amount: 800_000 },
  { day: 2, kind: "expense", wallet: "demo-tunai", cat: "exp:makanan-minuman/restoran", note: "Bakso Pak Kumis", amount: 25_000 },
  { day: 2, kind: "expense", wallet: "demo-bca", cat: "exp:transportasi/bensin", note: "Shell Cikini", amount: 186_000, vary: true },
  { day: 3, kind: "transfer", wallet: "demo-reksa", to: "demo-reksa-saham", cat: "trf:investasi/beli-investasi", note: "Alokasi ke saham", amount: 600_000 },
  { day: 3, kind: "transfer", wallet: "demo-reksa", to: "demo-reksa-obligasi", cat: "trf:investasi/beli-investasi", note: "Alokasi ke obligasi", amount: 300_000 },
  { day: 3, kind: "transfer", wallet: "demo-bca", to: "demo-gopay", cat: "trf:top-up/e-wallet", note: "Top up GoPay", amount: 250_000 },
  { day: 3, kind: "income", wallet: "demo-gopay", cat: "inc:pengembalian-dana/cashback", note: "Cashback GoPay", amount: 79_500 },
  { day: 3, kind: "expense", wallet: "demo-gopay", cat: "exp:makanan-minuman/kafe", note: "Kopi susu gula aren", amount: 32_000 },
  { day: 4, kind: "expense", wallet: "demo-kartu", cat: "exp:belanja/belanja-bulanan", note: "Belanja Tokopedia", amount: 259_000, vary: true },
  { day: 5, kind: "expense", wallet: "demo-bca", cat: "exp:tagihan/internet", note: "Internet rumah", amount: 350_000 },
  { day: 6, kind: "expense", wallet: "demo-gopay", cat: "exp:makanan-minuman/pesanan-makanan", note: "Pesan makan malam", amount: 68_000, vary: true },
  { day: 8, kind: "expense", wallet: "demo-kartu", cat: "exp:hiburan/layanan-streaming", note: "Langganan streaming", amount: 186_000 },
  { day: 9, kind: "expense", wallet: "demo-gopay", cat: "exp:transportasi/taksi-ojol", note: "Ojol ke kantor", amount: 24_000 },
  { day: 10, kind: "expense", wallet: "demo-bca", cat: "exp:cicilan/kendaraan", note: "Cicilan motor", amount: 850_000 },
  { day: 10, kind: "expense", wallet: "demo-bca", cat: "exp:belanja/belanja-bulanan", note: "Supermarket", amount: 412_000, vary: true },
  { day: 11, kind: "expense", wallet: "demo-tunai", cat: "exp:makanan-minuman/restoran", note: "Makan siang warteg", amount: 22_000 },
  { day: 12, kind: "expense", wallet: "demo-tunai", cat: "exp:keluarga/laundry", note: "Laundry kiloan", amount: 60_000 },
  { day: 13, kind: "expense", wallet: "demo-tunai", cat: "exp:belanja/belanja-bulanan", note: "Sayur & lauk pasar", amount: 180_000, vary: true },
  { day: 14, kind: "expense", wallet: "demo-tunai", cat: "exp:transportasi/bensin", note: "Bensin motor", amount: 150_000 },
  { day: 15, kind: "expense", wallet: "demo-kartu", cat: "exp:belanja/fashion", note: "Kemeja kerja", amount: 399_000, vary: true },
  { day: 16, kind: "expense", wallet: "demo-bca", cat: "exp:kesehatan/gym-fitness", note: "Gym bulanan", amount: 250_000 },
  { day: 17, kind: "expense", wallet: "demo-bca", cat: "exp:keluarga/kebutuhan-orang-tua", note: "Kirim ke orang tua", amount: 1_000_000 },
  { day: 17, kind: "transfer", wallet: "demo-bca", to: "demo-kartu", cat: "trf:kartu-kredit/bayar-tagihan-kartu", note: "Bayar tagihan kartu", amount: 900_000 },
  { day: 18, kind: "expense", wallet: "demo-bca", cat: "exp:tagihan/sewa", note: "Sewa kos", amount: 1_500_000 },
  { day: 20, kind: "expense", wallet: "demo-gopay", cat: "exp:hiburan/film-musik", note: "Nonton bioskop", amount: 100_000 },
  { day: 21, kind: "expense", wallet: "demo-gopay", cat: "exp:tagihan/pulsa-data", note: "Paket data", amount: 100_000 },
  { day: 22, kind: "expense", wallet: "demo-tunai", cat: "exp:makanan-minuman/kafe", note: "Ngopi akhir pekan", amount: 85_000, vary: true },
  { day: 25, kind: "expense", wallet: "demo-tunai", cat: "exp:transportasi/bensin", note: "Bensin motor", amount: 150_000 },
  { day: 26, kind: "expense", wallet: "demo-tunai", cat: "exp:transportasi/biaya-parkir", note: "Parkir mal", amount: 20_000 },
  { day: 27, kind: "expense", wallet: "demo-tunai", cat: "exp:kesehatan/obat", note: "Apotek", amount: 64_000 },
  // "Perbarui nilai" on a sub-wallet: the gain is income in Investasi → Kenaikan Nilai (same as the app's revaluation()).
  { day: 28, kind: "income", wallet: "demo-reksa-saham", cat: "inc:investasi/kenaikan-nilai", note: "Penyesuaian nilai", amount: 50_000 },
];

const MONTHS_ID = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const BUDGETS: [string, number][] = [["exp:makanan-minuman", 1_500_000], ["exp:belanja", 1_200_000], ["exp:transportasi", 600_000], ["exp:hiburan", 500_000]];

const catId = (key: string) => {
  if (!DEFAULT_CATEGORIES.some((d) => d.key === key)) throw new Error(`demo: unknown category ${key}`);
  return `cat_${key}`;
};

export interface DemoLedger { profile: Profile; wallets: Wallet[]; categories: Category[]; txs: Tx[]; recurring: Recurring[]; budgets: Budget[] }

/** The demo vault: 5 wallets (Reksa Dana with 3 sub-wallets), default categories, six months of transactions, budgets and recurring entries. */
export function demoLedger(now = Date.now()): DemoLedger {
  const today = new Date(now);
  const y = today.getUTCFullYear(), m = today.getUTCMonth(), todayDay = today.getUTCDate();
  const txs: Tx[] = [];
  for (let k = 5; k >= 0; k--) {
    const start = Date.UTC(y, m - k, 1);
    const monthName = MONTHS_ID[new Date(start).getUTCMonth()]!;
    MONTH.forEach((line, i) => {
      // This month: squeeze the whole month into the days so far, so the dashboard is never empty.
      const day = k === 0 ? 1 + Math.floor(((line.day - 1) * todayDay) / 28) : line.day;
      const at = Math.min(start + (day - 1) * DAY + (8 + (i % 12)) * 3_600_000, now - (MONTH.length - i) * 60_000);
      const factor = line.vary ? 1 + (((k * 7 + i) % 5) - 2) * 0.06 : 1;
      const amount = Math.round((line.amount * factor) / 500) * 500 * RP;
      const [root, sub] = line.cat.split("/");
      txs.push({
        id: `demo-tx-${k}-${i}`, walletId: line.wallet, toWalletId: line.to ?? null, categoryId: catId(root!), subCategoryId: sub ? catId(line.cat) : null,
        kind: line.kind, amountMinor: amount, toAmountMinor: line.kind === "transfer" ? amount : null, rate: null,
        note: line.note.replace("{month}", monthName), occurredAt: at, recurringId: null, updatedAt: 0, deletedAt: null,
      });
    });
  }
  const net = (id: string) => txs.reduce((n, x) => {
    if (x.kind === "income" && x.walletId === id) return n + x.amountMinor;
    if (x.kind === "expense" && x.walletId === id) return n - x.amountMinor;
    if (x.kind === "transfer") return n - (x.walletId === id ? x.amountMinor : 0) + (x.toWalletId === id ? x.toAmountMinor ?? 0 : 0);
    return n;
  }, 0);
  // Position: the order among top-level wallets, or among the parent's sub-wallets.
  const wallets: Wallet[] = WALLETS.map((w) => ({
    id: w.id, name: w.name, kind: w.kind, currency: "IDR", openingMinor: w.target * RP - net(w.id), position: WALLETS.filter((x) => x.parent === w.parent).indexOf(w), icon: w.icon, color: w.color,
    creditLimitMinor: w.creditLimit ? w.creditLimit * RP : null, dueDay: w.dueDay ?? null, updatedAt: 0, deletedAt: null, parentId: w.parent ?? null,
  }));
  const recurring: Recurring[] = [
    ["Sewa kos", "demo-bca", "exp:tagihan", 1_500_000, 18], ["Cicilan motor", "demo-bca", "exp:cicilan", 850_000, 10], ["Langganan streaming", "demo-kartu", "exp:hiburan", 186_000, 8],
  ].map(([name, walletId, cat, amount, dayOfMonth], i) => ({
    id: `demo-rec-${i}`, name: name as string, walletId: walletId as string, categoryId: catId(cat as string), kind: "expense", amountMinor: (amount as number) * RP,
    frequency: "monthly", dayOfMonth: dayOfMonth as number, weekday: null, month: null, reminder: true, paused: false, lastRunDay: null, updatedAt: 0, deletedAt: null,
  }));
  return {
    profile: { id: "profile", name: DEMO_NAME, primaryCurrency: "IDR", photo: null, updatedAt: 0, deletedAt: null },
    wallets, categories: categoryWrites([], new Set(), 0), txs, recurring,
    budgets: BUDGETS.map(([cat, amount]) => ({ id: `demo-budget-${cat}`, categoryId: catId(cat), monthlyMinor: amount * RP, updatedAt: 0, deletedAt: null })),
  };
}

// --- Shared wallets (Bareng) ----------------------------------------------------------------------
export interface DemoMember { id: string; name: string; role: "owner" | "admin" | "member" | "viewer"; status: "active" | "pending" }
export interface DemoGroup {
  id: string; role: DemoMember["role"]; name: string; kind: "tabungan" | "investasi"; icon: string; color: string;
  targetRp: number | null; targetInDays: number | null; members: DemoMember[];
  contributions: { member: string; rp: number; daysAgo: number; withdrawal?: boolean; note?: string }[];
  approvals: { id: string; rp: number; note: string; required: number; approvals: number }[];
  activity: { text: string; daysAgo: number }[];
}

/** The demo user's own id inside groups. */
export const DEMO_ME = "demo-me";
const me: DemoMember = { id: DEMO_ME, name: DEMO_NAME, role: "owner", status: "active" };
const arif: DemoMember = { id: "demo-arif", name: "Arif Hidayat", role: "admin", status: "active" };
const mega: DemoMember = { id: "demo-mega", name: "Mega Saraswati", role: "member", status: "active" };
const yoga: DemoMember = { id: "demo-yoga", name: "Yoga Prasetyo", role: "member", status: "active" };

export const DEMO_GROUPS: DemoGroup[] = [
  {
    id: "demo-bali", role: "owner", name: "Liburan Bali", kind: "tabungan", icon: "gift", color: "#FB8C00", targetRp: 12_000_000, targetInDays: 16,
    members: [me, arif, mega, yoga],
    contributions: [
      { member: DEMO_ME, rp: 2_500_000, daysAgo: 70 }, { member: "demo-arif", rp: 2_000_000, daysAgo: 64 }, { member: "demo-mega", rp: 2_000_000, daysAgo: 40 },
      { member: "demo-yoga", rp: 1_500_000, daysAgo: 22 }, { member: DEMO_ME, rp: 500_000, daysAgo: 3 },
    ],
    approvals: [{ id: "demo-ap-1", rp: 1_500_000, note: "DP villa di Ubud", required: 2, approvals: 1 }],
    activity: [
      { text: "Wulan Pratiwi membuat wallet bareng", daysAgo: 72 }, { text: "Arif Hidayat bergabung", daysAgo: 66 }, { text: "Mega Saraswati menambah kontribusi", daysAgo: 40 },
      { text: "Yoga Prasetyo menambah kontribusi", daysAgo: 22 }, { text: "Wulan Pratiwi menambah kontribusi", daysAgo: 3 }, { text: "Arif Hidayat meminta penarikan", daysAgo: 1 },
    ],
  },
  {
    id: "demo-etf", role: "member", name: "ETF Bareng", kind: "investasi", icon: "trending", color: "#3949AB", targetRp: null, targetInDays: null,
    members: [{ ...arif, role: "owner" }, { ...me, role: "member" }, mega, yoga],
    contributions: [
      { member: "demo-arif", rp: 3_000_000, daysAgo: 150 }, { member: DEMO_ME, rp: 2_750_000, daysAgo: 120 }, { member: "demo-mega", rp: 2_500_000, daysAgo: 90 }, { member: "demo-yoga", rp: 2_000_000, daysAgo: 45 },
    ],
    approvals: [],
    activity: [{ text: "Arif Hidayat membuat wallet bareng", daysAgo: 152 }, { text: "Portofolio diseimbangkan ulang", daysAgo: 30 }],
  },
  {
    id: "demo-darurat", role: "owner", name: "Dana Darurat Bareng", kind: "tabungan", icon: "savings", color: "#00897B", targetRp: 5_000_000, targetInDays: 42,
    members: [me, { ...arif, role: "member" }, mega, { id: "demo-dimas", name: "Dimas Saputra", role: "member", status: "pending" }],
    contributions: [{ member: DEMO_ME, rp: 1_500_000, daysAgo: 50 }, { member: "demo-arif", rp: 1_250_000, daysAgo: 35 }, { member: "demo-mega", rp: 1_000_000, daysAgo: 12 }],
    approvals: [],
    activity: [{ text: "Wulan Pratiwi membuat wallet bareng", daysAgo: 52 }, { text: "Dimas Saputra meminta bergabung", daysAgo: 2 }],
  },
];

/** Rupiah collected in a demo group (withdrawals subtract). */
export const groupCollectedRp = (g: DemoGroup) => g.contributions.reduce((n, c) => n + (c.withdrawal ? -c.rp : c.rp), 0);
