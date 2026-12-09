// Port of the Kotlin `core` model/ledger. Field names match the JSON the phone writes.
import { sha256 } from "@noble/hashes/sha2";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils";
import { DEFAULT_CATEGORIES, type CategoryIcon } from "./categories";

export type WalletKind = "rekening" | "tunai" | "ewallet" | "investasi" | "biasa" | "kartu";
export type EntryKind = "expense" | "income" | "transfer";
export type Frequency = "daily" | "weekly" | "monthly" | "yearly";

interface Syncable { id: string; updatedAt: number; deletedAt: number | null }
/** creditLimitMinor/dueDay: credit cards only. The limit is information, never a balance. */
/**
 * parentId set = sub-wallet of that investment wallet (one level only; kind `investasi` and the parent's currency).
 * A parent's shown balance is its own ("not allocated") plus its subs' (walletTotal); `position` orders subs within the parent.
 */
export interface Wallet extends Syncable { name: string; kind: WalletKind; currency: string; openingMinor: number; position: number; icon?: string | null; color?: string | null; creditLimitMinor?: number | null; dueDay?: number | null; parentId?: string | null }
/**
 * parentId set = sub-category (no colour or icon of its own: it inherits the root's colour). Missing or null = root category.
 * icon: roots only; a CategoryIcon name, null/missing = derived from the key (see categoryIconName).
 */
export interface Category extends Syncable { key: string | null; name: string; kind: EntryKind; color: string; hidden: boolean; position: number; parentId?: string | null; icon?: CategoryIcon | null }
export interface Tx extends Syncable {
  walletId: string; toWalletId: string | null; categoryId: string | null; kind: EntryKind; amountMinor: number;
  toAmountMinor: number | null; rate: string | null; note: string; occurredAt: number; recurringId: string | null;
  /** Transfers: fee taken from what the recipient gets (destination currency); toAmountMinor is already net of it. */
  feeMinor?: number | null;
  /** Optional sub-category. categoryId is always the parent (root) category. Missing = null. */
  subCategoryId?: string | null;
}
export interface Recurring extends Syncable {
  name: string; walletId: string; categoryId: string; kind: EntryKind; amountMinor: number; frequency: Frequency;
  dayOfMonth: number | null; weekday: number | null; month: number | null; reminder: boolean; paused: boolean; lastRunDay: number | null;
}
export interface RateOverride extends Syncable { rate: string }
export interface Budget extends Syncable { categoryId: string; monthlyMinor: number }
/** photo: base64 JPEG, 256 px square, no data: prefix. Missing or null = no photo. */
export interface Profile extends Syncable { name: string; primaryCurrency: string; photo?: string | null }

export const ENTITY = { wallet: "wallet", category: "category", tx: "transaction", recurring: "recurring", rate: "rate_override", setting: "setting", budget: "budget" } as const;

export interface Ledger {
  wallets: Wallet[]; categories: Category[]; txs: Tx[]; recurring: Recurring[]; overrides: RateOverride[]; budgets: Budget[]; profile: Profile | null;
}
export const emptyLedger = (): Ledger => ({ wallets: [], categories: [], txs: [], recurring: [], overrides: [], budgets: [], profile: null });

/** group = thousands separator, decimal = fraction mark. IDR and EUR use `.` / `,`; the rest `,` / `.`. Same as the phone. */
/** Every currency keeps 4 decimals (1 minor = 1/10.000). [min] = fraction digits always shown (IDR hides an all-zero fraction). */
export const CURRENCIES = [
  { code: "IDR", scale: 4, symbol: "Rp", group: ".", decimal: ",", min: 0 }, { code: "USD", scale: 4, symbol: "$", group: ",", decimal: ".", min: 2 },
  { code: "SGD", scale: 4, symbol: "S$", group: ",", decimal: ".", min: 2 }, { code: "MYR", scale: 4, symbol: "RM", group: ",", decimal: ".", min: 2 },
  { code: "EUR", scale: 4, symbol: "\u20ac", group: ".", decimal: ",", min: 2 },
];
const info = (code: string): { code: string; scale: number; symbol: string; group: string; decimal: string; min: number } => CURRENCIES.find((c) => c.code === code) ?? { code, scale: 4, symbol: code, group: ",", decimal: ".", min: 2 };

export const WALLET_ICONS = ["wallet", "bank", "cash", "phone", "card", "savings", "trending", "gift", "home", "car", "shopping", "coin"];
export const WALLET_COLORS = ["#2E7D32", "#00897B", "#1E88E5", "#3949AB", "#8E24AA", "#D81B60", "#E53935", "#FB8C00", "#FDD835", "#6D4C41"];
const LEGACY_ICON: Record<string, string> = { rekening: "bank", tunai: "cash", ewallet: "phone", investasi: "trending", kartu: "card", biasa: "wallet" };
export const walletIconKey = (w: Wallet) => w.icon ?? LEGACY_ICON[w.kind] ?? "wallet";

/** Groups every run of digits in [raw] (the whole expression, so `12000+5000` works too). The decimal mark is left as typed. */
export function groupAmount(raw: string, currency: string): string {
  const { group } = info(currency); const dec = info(currency).decimal;
  let out = ""; let i = 0;
  while (i < raw.length) {
    if (/\d/.test(raw[i]!)) {
      let j = i; while (j < raw.length && /\d/.test(raw[j]!)) j++;
      const inFraction = i > 0 && raw[i - 1] === dec;
      const run = raw.slice(i, j);
      out += inFraction ? run : run.replace(/\B(?=(\d{3})+(?!\d))/g, group);
      i = j;
    } else { out += raw[i]; i++; }
  }
  return out;
}

/** A stored amount as it should appear in an input: grouped, with the currency's decimal mark. */
export function amountText(minor: number, currency: string): string {
  const { scale, decimal } = info(currency);
  if (!minor) return "";
  let plain = (minor / 10 ** scale).toFixed(scale);
  if (scale) plain = plain.replace(/\.?0+$/, "");
  return groupAmount(plain.replace(".", decimal), currency);
}

/** Reads text typed with the currency's own separators: `1,234.50` (USD), `1.234,50` (EUR), `1.234.567` (IDR). */
export function evaluateAmount(raw: string, currency: string): number | null {
  const { group, decimal } = info(currency);
  const plain = raw.split(group).join("").split(decimal).join(".");
  return evaluate(plain);
}

export type Sign = "none" | "plus" | "minus";
/** `Rp14.125.000`, `$1,060.79`, `\u20ac1.060,79`, `+Rp8.500.000`, `−Rp25.000` — same as the phone. */
export function formatMinor(minor: number, currency: string, sign: Sign = "none"): string {
  const { scale, symbol, min } = info(currency);
  const abs = Math.abs(minor);
  const { group, decimal } = info(currency);
  const whole = Math.floor(abs / 10 ** scale).toString().replace(/\B(?=(\d{3})+(?!\d))/g, group);
  const raw = scale ? (abs % 10 ** scale).toString().padStart(scale, "0") : "";
  const digits = raw.replace(/0+$/, "").padEnd(min, "0");
  const frac = digits ? decimal + digits : "";
  const prefix = sign === "plus" ? "+" : sign === "minus" ? "−" : minor < 0 ? "−" : "";
  return `${prefix}${symbol}${whole}${frac}`;
}
/** Short form for amounts that do not fit: `Rp4,1k`, `$6.7m`, `Rp7,2b`, `$1.5t`. Below 1.000 the full amount. Same as the phone. */
export function formatCompact(minor: number, currency: string, sign: Sign = "none"): string {
  const { scale, symbol, decimal } = info(currency);
  const major = Math.abs(minor) / 10 ** scale;
  const unit = ([[1e12, "t"], [1e9, "b"], [1e6, "m"], [1e3, "k"]] as const).find(([d]) => major >= d);
  if (!unit) return formatMinor(minor, currency, sign);
  const short = (Math.floor((major / unit[0]) * 10) / 10).toString().replace(".", decimal);
  const prefix = sign === "plus" ? "+" : sign === "minus" ? "−" : minor < 0 ? "−" : "";
  return `${prefix}${symbol}${short}${unit[1]}`;
}

/** Compact form of a string made by [formatMinor]; null when it is not a money string. */
export function compactOf(formatted: string): string | null {
  const first = formatted[0]; const sign: Sign = first === "+" ? "plus" : first === "−" || first === "-" ? "minus" : "none";
  const body = sign === "none" ? formatted : formatted.slice(1);
  const cur = [...CURRENCIES].sort((a, b) => b.symbol.length - a.symbol.length).find((c) => body.startsWith(c.symbol)); if (!cur) return null;
  const num = Number(body.slice(cur.symbol.length).split(cur.group).join("").replace(cur.decimal, "."));
  if (!Number.isFinite(num)) return null;
  const minor = toMinor(num, cur.code);
  return formatCompact(sign === "minus" ? -minor : minor, cur.code, sign === "plus" ? "plus" : "none");
}

export const toMinor = (major: number, currency: string) => Math.round(major * 10 ** info(currency).scale);
export const toMajor = (minor: number, currency: string) => minor / 10 ** info(currency).scale;

/** Keypad-style input: `45k`, `12rb+20rb`, `1,5`. Null when invalid. */
export function evaluate(raw: string): number | null {
  const s = raw.trim().toLowerCase().replace(/rb/g, "k").replace(/,/g, ".").replace(/\s+/g, "");
  if (!s) return null;
  let i = 0;
  const peek = () => s[i];
  const num = (): number => {
    if (peek() === "-") { i++; return -num(); }
    const start = i;
    while (i < s.length && /[0-9.]/.test(s[i]!)) i++;
    if (start === i) throw new Error("number");
    let v = parseFloat(s.slice(start, i));
    if (peek() === "k") { i++; v *= 1000; }
    return v;
  };
  const term = (): number => { let v = num(); while (peek() === "*" || peek() === "/") { const op = s[i++]; const r = num(); if (op === "/" && r === 0) throw new Error("zero"); v = op === "*" ? v * r : v / r; } return v; };
  const expr = (): number => { let v = term(); while (peek() === "+" || peek() === "-") { const op = s[i++]; const r = term(); v = op === "+" ? v + r : v - r; } return v; };
  try { const v = expr(); return i === s.length && isFinite(v) ? v : null; } catch { return null; }
}

export const pairKey = (from: string, to: string) => (to === "IDR" ? `${from}/IDR` : from === "IDR" ? `${to}/IDR` : `${from}/${to}`);

export class Rates {
  constructor(private toIdr: Record<string, number> = {}, private manual: Record<string, number> = {}) {}
  private cross(base: string, quote: string): number | null {
    const b = base === "IDR" ? 1 : this.toIdr[base]; const q = quote === "IDR" ? 1 : this.toIdr[quote];
    return b && q ? b / q : null;
  }
  api(from: string, to: string) { const [b, q] = pairKey(from, to).split("/"); return this.cross(b!, q!); }
  effective(from: string, to: string) { const k = pairKey(from, to); return this.manual[k] ?? this.api(from, to); }
  isManual(from: string, to: string) { return pairKey(from, to) in this.manual; }
  convert(minor: number, from: string, to: string): number | null {
    if (from === to) return minor;
    const rate = this.effective(from, to);
    if (!rate) return null;
    const base = pairKey(from, to).split("/")[0];
    const major = toMajor(minor, from);
    return toMinor(base === from ? major * rate : major / rate, to);
  }
}

export const live = <T extends Syncable>(xs: T[]) => xs.filter((x) => x.deletedAt === null);

// --- Manual wallet order (Wallet.position, synced). Mirror of mobile/core/.../core/WalletOrder.kt. ---------------------
/** `list` with the item at `from` moved to `to`. */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const out = [...list]; const [x] = out.splice(from, 1); out.splice(to, 0, x!); return out;
}
/** Wallets whose `position` differs from their index in `ordered`, with the new position. */
export const walletPositionWrites = (ordered: Wallet[]): Wallet[] => ordered.flatMap((w, i) => (w.position === i ? [] : [{ ...w, position: i }]));
/**
 * Where a new wallet goes in `liveWallets` (already in order): a credit card at the end, anything else just above the
 * first card, so cards start out at the bottom. Returns the new position and the wallets that shift down.
 */
export function walletInsertion(liveWallets: Wallet[], isCard: boolean): { at: number; shifted: Wallet[] } {
  const firstCard = liveWallets.findIndex((w) => w.kind === "kartu");
  const at = isCard || firstCard < 0 ? liveWallets.length : firstCard;
  const shifted = liveWallets.flatMap((w, i) => { const p = i < at ? i : i + 1; return w.position === p ? [] : [{ ...w, position: p }]; });
  return { at, shifted };
}
/** The first `count` cash/investment wallets in the user's order (dashboard). Credit cards are never shown there. */
export const homeWallets = (liveWallets: Wallet[], count: number) =>
  topWallets(liveWallets).filter((w) => w.kind !== "kartu").slice(0, count);
/** Wallets without a parent (sub-wallets are left out), in the user's order. The wallet list, arrange mode and new-wallet placement use these. */
export const topWallets = (wallets: Wallet[]) => live(wallets).filter((w) => !w.parentId).sort((a, b) => a.position - b.position);

export function balance(w: Wallet, txs: Tx[]): number {
  let t = w.openingMinor;
  for (const x of txs) {
    if (x.deletedAt !== null) continue;
    if (x.kind === "income" && x.walletId === w.id) t += x.amountMinor;
    else if (x.kind === "expense" && x.walletId === w.id) t -= x.amountMinor;
    else if (x.kind === "transfer") { if (x.walletId === w.id) t -= x.amountMinor; if (x.toWalletId === w.id) t += x.toAmountMinor ?? x.amountMinor; }
  }
  return t;
}

// --- Sub-wallets (investment wallets only). Mirror of the phone's Ledger.kt. ----------------------------------------
/** Only a top-level investment wallet can have sub-wallets. */
export const canHaveSubs = (w: Wallet) => w.kind === "investasi" && !w.parentId;
/** Live sub-wallets of `parent`, in their order. */
export const subWallets = (parent: Wallet, wallets: Wallet[]) =>
  live(wallets).filter((w) => w.parentId === parent.id).sort((a, b) => a.position - b.position);
/** Shown balance: the wallet's own balance plus every live sub-wallet's. totalBalance sums per record, so nothing counts twice. */
export const walletTotal = (w: Wallet, wallets: Wallet[], txs: Tx[]) =>
  subWallets(w, wallets).reduce((n, s) => n + balance(s, txs), balance(w, txs));
/** True when `sub` may be a sub-wallet of `parent`: an investment wallet in the parent's currency, one level only. */
export const validSubWallet = (sub: Pick<Wallet, "kind" | "currency" | "id">, parent: Wallet) =>
  canHaveSubs(parent) && sub.id !== parent.id && sub.kind === "investasi" && sub.currency === parent.currency;
/** "Binance / BTC" for a sub-wallet, the plain name otherwise (CSV, lists, reports). */
export function walletPath(w: Wallet, wallets: Wallet[]): string {
  const parent = w.parentId ? wallets.find((x) => x.id === w.parentId) : undefined;
  return parent ? `${parent.name} / ${w.name}` : w.name;
}
/** Position for a new sub-wallet of `parent`: after its other subs. */
export const nextSubPosition = (parent: Wallet, wallets: Wallet[]) => Math.max(-1, ...subWallets(parent, wallets).map((s) => s.position)) + 1;

/** Default categories of a value adjustment (ids of the seeded defaults). */
export const REVALUATION_CATEGORIES = {
  gain: { categoryId: "cat_inc:investasi", subCategoryId: "cat_inc:investasi/kenaikan-nilai" },
  loss: { categoryId: "cat_exp:investasi", subCategoryId: "cat_exp:investasi/penurunan-nilai" },
} as const;
export const REVALUATION_NOTE = "Penyesuaian nilai";

/**
 * "Perbarui nilai": the income (gain) or expense (loss) that takes `w`'s own balance to `newValueMinor`, with the
 * "Kenaikan Nilai" / "Penurunan Nilai" defaults unless `category` is given. Null when nothing changes.
 */
export function revaluation(w: Wallet, txs: Tx[], newValueMinor: number, at: number,
  category?: { categoryId: string | null; subCategoryId: string | null }): Tx | null {
  const diff = newValueMinor - balance(w, txs);
  if (diff === 0) return null;
  const kind: EntryKind = diff > 0 ? "income" : "expense";
  const cat = category ?? REVALUATION_CATEGORIES[diff > 0 ? "gain" : "loss"];
  return {
    id: newId(), walletId: w.id, toWalletId: null, categoryId: cat.categoryId, subCategoryId: cat.subCategoryId, kind,
    amountMinor: Math.abs(diff), toAmountMinor: null, rate: null, note: REVALUATION_NOTE, occurredAt: at, recurringId: null, updatedAt: 0, deletedAt: null,
  };
}

/**
 * Deleting a sub-wallet: its transactions and recurring entries move to the parent and its opening balance is added to
 * the parent's, so the parent's total stays the same. Returns every record to save (the sub with deletedAt set first).
 */
export function subWalletDeletion(sub: Wallet, wallets: Wallet[], txs: Tx[], recurring: Recurring[], now: number) {
  const parent = wallets.find((w) => w.id === sub.parentId);
  if (!parent) throw new Error("not a sub-wallet");
  return {
    wallets: [{ ...sub, deletedAt: now }, { ...parent, openingMinor: parent.openingMinor + sub.openingMinor }],
    // Same as the phone: a parent-sub transfer would become parent to parent. Without a fee it never changed the total,
    // so it is deleted; with a fee it stays, so the fee is still counted.
    txs: live(txs).filter((t) => t.walletId === sub.id || t.toWalletId === sub.id).map((t) => {
      const m = { ...t, walletId: t.walletId === sub.id ? parent.id : t.walletId, toWalletId: t.toWalletId === sub.id ? parent.id : t.toWalletId };
      return m.kind === "transfer" && m.walletId === m.toWalletId && !m.feeMinor ? { ...m, deletedAt: now } : m;
    }),
    recurring: live(recurring).filter((r) => r.walletId === sub.id).map((r) => ({ ...r, walletId: parent.id })),
  };
}

/** Net worth: cash + investments + credit cards (card debt is negative and subtracts). Same as the phone. */
export const totalBalance = (l: Ledger, currency: string, rates: Rates) => sumKinds(l, currency, rates, () => true);
/** Cash wallets only. */
export const cashTotal = (l: Ledger, currency: string, rates: Rates) => sumKinds(l, currency, rates, (w) => w.kind !== "kartu" && w.kind !== "investasi");
export const investmentTotal = (l: Ledger, currency: string, rates: Rates) => sumKinds(l, currency, rates, (w) => w.kind === "investasi");
/** Negative = debt. */
export const creditTotal = (l: Ledger, currency: string, rates: Rates) => sumKinds(l, currency, rates, (w) => w.kind === "kartu");
function sumKinds(l: Ledger, currency: string, rates: Rates, pick: (w: Wallet) => boolean): number | null {
  let t = 0;
  for (const w of live(l.wallets).filter(pick)) { const v = rates.convert(balance(w, l.txs), w.currency, currency); if (v === null) return null; t += v; }
  return t;
}

export const monthRange = (year: number, month0: number): [number, number] => [Date.UTC(year, month0, 1), Date.UTC(year, month0 + 1, 1)];

/** Income and expense in [currency] for [from, until). Transfers are neutral. */
export function flow(l: Ledger, currency: string, rates: Rates, from: number, until: number, categoryId?: string) {
  const byId = new Map(l.wallets.map((w) => [w.id, w]));
  let income = 0, expense = 0;
  for (const x of l.txs) {
    if (x.deletedAt !== null || x.occurredAt < from || x.occurredAt >= until || x.kind === "transfer") continue;
    if (categoryId && x.categoryId !== categoryId) continue;
    const w = byId.get(x.walletId); if (!w) continue;
    const v = rates.convert(x.amountMinor, w.currency, currency); if (v === null) continue;
    if (x.kind === "income") income += v; else expense += v;
  }
  return { income, expense };
}

export function spendByCategory(l: Ledger, currency: string, rates: Rates, from: number, until: number) {
  const byId = new Map(l.wallets.map((w) => [w.id, w]));
  const out = new Map<string, number>();
  for (const x of l.txs) {
    if (x.deletedAt !== null || x.kind !== "expense" || x.occurredAt < from || x.occurredAt >= until) continue;
    const w = byId.get(x.walletId); const v = w && rates.convert(x.amountMinor, w.currency, currency);
    if (v == null) continue;
    const k = x.categoryId ?? "";
    out.set(k, (out.get(k) ?? 0) + v);
  }
  return [...out.entries()].map(([categoryId, minor]) => ({ categoryId, minor })).sort((a, b) => b.minor - a.minor);
}

export const newId = () => crypto.randomUUID().replaceAll("-", "").slice(0, 20);
export const dayStart = (ms: number) => Math.floor(ms / 86_400_000) * 86_400_000;

/**
 * Same as the phone: the destination amount comes from the rate (manual wins) or, when only both amounts are known,
 * from [receivedMinor] (gross, destination currency; the rate is derived). An optional fee is taken from the recipient.
 */
export function buildTransfer(from: Wallet, to: Wallet, minor: number, rates: Rates, manualRate: number | null, at: number,
  opts: { receivedMinor?: number | null; feeMinor?: number; categoryId?: string | null; subCategoryId?: string | null } = {}): Tx | null {
  const fee = opts.feeMinor ?? 0;
  if (from.id === to.id || minor <= 0 || fee < 0) return null;
  const base = { id: newId(), walletId: from.id, toWalletId: to.id, categoryId: opts.categoryId ?? null, subCategoryId: opts.subCategoryId ?? null, kind: "transfer" as const, amountMinor: minor, note: "", occurredAt: at, recurringId: null, updatedAt: 0, deletedAt: null, feeMinor: fee > 0 ? fee : null };
  if (from.currency === to.currency) return minor - fee < 0 ? null : { ...base, toAmountMinor: minor - fee, rate: null };
  let gross: number | null; let rate: number | null;
  if (opts.receivedMinor) { gross = opts.receivedMinor; rate = rateFromAmounts(minor, from.currency, gross, to.currency); }
  else {
    rate = manualRate ?? rates.effective(from.currency, to.currency);
    if (!rate) return null;
    gross = new Rates({}, { [pairKey(from.currency, to.currency)]: rate }).convert(minor, from.currency, to.currency);
  }
  if (gross === null || gross - fee < 0) return null;
  return { ...base, toAmountMinor: gross - fee, rate: String(Number(rate.toPrecision(10))) };
}

/** The pair rate implied by sending [sent] and receiving [received]: quote per base, as pairKey orients it (USD/IDR = IDR per USD). */
export function rateFromAmounts(sent: number, fromCur: string, received: number, toCur: string): number {
  const s = toMajor(sent, fromCur), r = toMajor(received, toCur);
  return pairKey(fromCur, toCur).startsWith(fromCur + "/") ? r / s : s / r;
}

// --- Archive (.arthatis JSON) and CSV: identical shapes to the phone's `ArchiveData` ------------
export interface ArchiveData {
  version: number; createdAt: number; device: string; wallets: Wallet[]; categories: Category[]; transactions: Tx[];
  recurring: Recurring[]; rates: RateOverride[]; profile: Profile | null; sharedWallets: string[];
}

/** Same header as the phone. The 9-column header (before sub-categories) is still accepted on import. */
const CSV_HEADER = "date,wallet,kind,category,amount,currency,to_wallet,to_amount,note";
const CSV_HEADER_SUB = `${CSV_HEADER},subcategory`;

export function toCsv(l: Ledger): string {
  const w = new Map(l.wallets.map((x) => [x.id, x])); const c = new Map(l.categories.map((x) => [x.id, x]));
  const q = (s: string) => `"${s.replaceAll('"', '""')}"`;
  const rows = [CSV_HEADER_SUB];
  for (const t of [...live(l.txs)].sort((a, b) => a.occurredAt - b.occurredAt)) {
    const src = w.get(t.walletId); const cur = src?.currency ?? "IDR"; const dst = t.toWalletId ? w.get(t.toWalletId) : undefined;
    rows.push([new Date(t.occurredAt).toISOString().slice(0, 10), q(src ? walletPath(src, l.wallets) : ""), t.kind, q(c.get(t.categoryId ?? "")?.name ?? ""), toMajor(t.amountMinor, cur), src?.currency ?? "", q(dst ? walletPath(dst, l.wallets) : ""), t.toAmountMinor != null && dst ? toMajor(t.toAmountMinor, dst.currency) : "", q(t.note), q(c.get(t.subCategoryId ?? "")?.name ?? "")].join(","));
  }
  return rows.join("\n") + "\n";
}

/** Splits one CSV line: quoted fields, `""` inside quotes, commas inside quotes. Mirror of the phone's splitCsv. */
function splitCsv(line: string): string[] {
  const out: string[] = []; let cur = ""; let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (quoted && ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
    else if (ch === '"') quoted = !quoted;
    else if (ch === "," && !quoted) { out.push(cur); cur = ""; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

/** Same ids as stableId() in the phone's Archive.kt: prefix + first 10 bytes of SHA-256(parts joined by NUL), lowercase hex. */
export function stableId(prefix: string, ...parts: string[]): string {
  return prefix + bytesToHex(sha256(utf8ToBytes(parts.join("\u0000")))).slice(0, 20);
}

/**
 * Reads the CSV written by toCsv (9 or 10 columns). Wallets and categories are matched by name and created when missing.
 * A sub-category column creates or reuses a sub under the row's category. Ids come from the row (stableId, same as the phone), so importing the same file twice adds nothing.
 * Roots are matched by kind + name, sub-categories by parent + name. Mirror of csvToArchive in the phone's Archive.kt.
 */
export function csvToArchive(csv: string, l: Ledger): ArchiveData | null {
  const rows = csv.split(/\r?\n/).filter((r) => r.trim() !== "");
  const header = rows[0]?.trim();
  if (header !== CSV_HEADER && header !== CSV_HEADER_SUB) return null;
  const now = Date.now();
  const out: ArchiveData = { version: 1, createdAt: now, device: "CSV", wallets: [], categories: [], transactions: [], recurring: [], rates: [], profile: null, sharedWallets: [] };
  // Keyed by the CSV name: "Binance / BTC" for a sub-wallet (walletPath), the plain name otherwise.
  const wallets = new Map<string, Wallet>(live(l.wallets).map((w) => [walletPath(w, l.wallets), w]));
  // Existing live categories, so a row points at them instead of creating a copy. Roots: by kind + name; subs: by parent id + name.
  const cats = new Map<string, Category>();
  for (const k of l.categories) if (k.deletedAt === null) cats.set(k.parentId ? `sub|${k.parentId}|${k.name}` : `root|${k.kind}|${k.name}`, k);
  // "Parent / Sub" names a sub-wallet of an investment wallet. Parents only named that way are created as investment wallets.
  const names = rows.slice(1).flatMap((line) => { const f = splitCsv(line); return [f[1] ?? "", f[6] ?? ""]; }).filter((n) => n.trim());
  const split = (name: string): [string, string] | null => { const i = name.indexOf(" / "); return i > 0 && i + 3 < name.length ? [name.slice(0, i), name.slice(i + 3)] : null; };
  const subParents = new Set(names.filter((n) => !wallets.has(n)).map(split).filter((x): x is [string, string] => !!x).map(([p]) => p));
  const wallet = (name: string, currency: string): Wallet => {
    let w = wallets.get(name); if (w) return w;
    const parts = split(name);
    const parent = parts && (wallets.get(parts[0]) ?? (subParents.has(parts[0]) ? wallet(parts[0], currency) : undefined));
    if (parts && parent && canHaveSubs(parent)) {
      const subs = [...wallets.values()].filter((x) => x.parentId === parent.id);
      w = { id: stableId("w", name, parent.currency), name: parts[1], kind: "investasi", currency: parent.currency, openingMinor: 0, position: subs.length, updatedAt: now, deletedAt: null, parentId: parent.id };
    } else {
      const top = [...wallets.values()].filter((x) => !x.parentId).length;
      w = { id: stableId("w", name, currency), name, kind: subParents.has(name) ? "investasi" : "biasa", currency, openingMinor: 0, position: top, updatedAt: now, deletedAt: null };
    }
    wallets.set(name, w); out.wallets.push(w);
    return w;
  };
  const category = (name: string, kind: EntryKind, parent?: Category): Category => {
    const key = parent ? `sub|${parent.id}|${name}` : `root|${kind}|${name}`;
    const found = cats.get(key); if (found) return found;
    const d = parent ? undefined : DEFAULT_CATEGORIES.find((x) => x.parent === null && x.kind === kind && x.name.toLowerCase() === name.toLowerCase());
    const k: Category = parent
      ? { id: stableId("c", parent.id, name), key: null, name, kind, color: parent.color, hidden: false, position: 100 + cats.size, updatedAt: now, deletedAt: null, parentId: parent.id }
      : d ? { id: `cat_${d.key}`, key: d.key, name: d.name, kind: d.kind, color: d.color, hidden: false, position: 0, updatedAt: 0, deletedAt: null, parentId: null }
      : { id: stableId("c", name), key: null, name, kind, color: "#717970", hidden: false, position: 100 + cats.size, updatedAt: now, deletedAt: null, parentId: null };
    cats.set(key, k); out.categories.push(k);
    return k;
  };
  // A transfer's destination wallet has no currency column: take it from rows where that wallet is the source.
  const sourceCurrency = new Map<string, string>();
  for (const line of rows.slice(1)) { const f = splitCsv(line); if (f.length >= 9 && f[1]?.trim()) sourceCurrency.set(f[1]!, f[5]?.trim() ? f[5]! : "IDR"); }
  const txs: Tx[] = [];
  rows.slice(1).forEach((line, i) => {
    const f = splitCsv(line); if (f.length < 9) return;
    const kind = f[2] as EntryKind; if (!["expense", "income", "transfer"].includes(kind)) return;
    const cur = f[5]?.trim() ? f[5]! : "IDR"; const day = Date.parse(`${f[0]}T00:00:00Z`); const amount = parseFloat(f[4]!);
    if (!isFinite(day) || !isFinite(amount)) return;
    const from = wallet(f[1]!, cur);
    const to = f[6]?.trim() ? wallet(f[6]!, sourceCurrency.get(f[6]!) ?? "IDR") : null;
    const toAmount = f[7]?.trim() ? parseFloat(f[7]!) : NaN;
    const cat = f[3]?.trim() ? category(f[3]!, kind) : null;
    const subName = f[9]?.trim() ? f[9]! : null;
    const sub = cat && subName ? category(subName, kind, cat) : null;
    txs.push({
      id: stableId("t", line, String(i)), walletId: from.id, toWalletId: to?.id ?? null, categoryId: cat?.id ?? null, subCategoryId: sub?.id ?? null,
      kind, amountMinor: toMinor(amount, cur), toAmountMinor: isFinite(toAmount) ? toMinor(toAmount, to?.currency ?? cur) : null,
      rate: null, note: f[8] ?? "", occurredAt: day, recurringId: null, updatedAt: now, deletedAt: null,
    });
  });
  out.transactions = txs;
  return out;
}

const txSig = (t: Tx) => JSON.stringify([t.walletId, t.toWalletId, t.categoryId, t.subCategoryId ?? null, t.kind, t.amountMinor, t.toAmountMinor, t.note, dayStart(t.occurredAt)]);

/**
 * Run after csvToArchive (which already points rows at the local wallets and categories by name). Drops every incoming
 * transaction identical to a live local one, one-to-one, so importing your own export changes nothing. The signature is
 * the phone's (wallet, to-wallet, category, kind, amount, to-amount, note, day) plus the sub-category.
 * Mirror of reconcileCsv in the phone's Archive.kt.
 */
export function reconcileCsv(incoming: ArchiveData, local: Ledger): ArchiveData {
  const seen = new Map<string, number>();
  for (const t of live(local.txs)) { const k = txSig(t); seen.set(k, (seen.get(k) ?? 0) + 1); }
  const transactions = incoming.transactions.filter((t) => {
    const k = txSig(t); const n = seen.get(k) ?? 0;
    if (n > 0) { seen.set(k, n - 1); return false; }
    return true;
  });
  const wallets = new Set(live(local.wallets).map((w) => w.id)); const categories = new Set(live(local.categories).map((c) => c.id));
  return { ...incoming, wallets: incoming.wallets.filter((w) => !wallets.has(w.id)), categories: incoming.categories.filter((c) => !categories.has(c.id)), transactions };
}

/**
 * Saves an edited transfer from the transaction dialog. Only its category, sub-category, note and date change; the wallets,
 * amounts, rate and fee stay as they were (the dialog does not offer them for transfers).
 */
export function editTransfer(tx: Tx, edit: { categoryId: string | null; subCategoryId: string | null; note: string; occurredAt: number }): Tx {
  return { ...tx, kind: "transfer", categoryId: edit.categoryId, subCategoryId: edit.subCategoryId, note: edit.note, occurredAt: edit.occurredAt };
}
