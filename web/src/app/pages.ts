import * as C from "./crypto";
import { barChart, donut, lineChart } from "./charts";
import {
  ENTITY, Rates, balance, buildTransfer, editTransfer, evaluate, evaluateAmount, amountText, WALLET_ICONS, WALLET_COLORS, walletIconKey, investmentTotal, creditTotal, cashTotal, formatCompact, compactOf, flow, formatMinor, live, monthRange, newId, pairKey, spendByCategory, toCsv, toMinor, totalBalance, dayStart,
  CURRENCIES, csvToArchive, reconcileCsv, type ArchiveData, type Category, type EntryKind, type Frequency, type Ledger, type Recurring, type Tx, type Wallet, type WalletKind,
} from "./model";
import { CATEGORY_COLORS, CATEGORY_ICONS, categoryIconName, categoryLabel, categoryWrites, rootCategories, rootEdit, subCategories, type CategoryIcon } from "./categories";
import { session } from "./session";
import { categoryIcon, confirmDialog, dialog, download, emptyState, esc, field, icon, lang, select, t, toast } from "./ui";
import { fetchRates } from "./rates";
import { groupTile, type GroupRow } from "./bareng";

/** groups: shared wallets for the dashboard card; null while loading, undefined when not asked for. */
export interface Ctx { ledger: Ledger; rates: Rates; currency: string; navigate: (page: string) => void; rerender: () => void; groups?: GroupRow[] | null }

const KIND: Partial<Record<WalletKind, [string, string]>> = { biasa: ["Tunai", "Cash"], investasi: ["Investasi", "Investment"], kartu: ["Kartu kredit", "Credit card"] };
const kindLabel = (k: WalletKind) => t(...(KIND[k] ?? KIND.biasa!));
/** Old rekening/tunai/ewallet wallets count as regular. */
const typeOf = (k: WalletKind): WalletKind => (k === "investasi" || k === "kartu" ? k : "biasa");
/** Shown name: the stored (Indonesian) name, or the English label for default categories when the UI is in English. */
const catName = (c?: Category) => !c ? t("Tanpa kategori", "Uncategorised") : categoryLabel(c, lang() === "en");
const dateLong = (ms: number) => new Intl.DateTimeFormat(document.documentElement.lang === "en" ? "en" : "id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(ms);
const dateShort = (ms: number) => new Intl.DateTimeFormat(document.documentElement.lang === "en" ? "en" : "id-ID", { day: "numeric", month: "short", timeZone: "UTC" }).format(ms);
const monthShort = (ms: number) => new Intl.DateTimeFormat(document.documentElement.lang === "en" ? "en" : "id-ID", { month: "short", timeZone: "UTC" }).format(ms);
const monthLong = (ms: number) => new Intl.DateTimeFormat(document.documentElement.lang === "en" ? "en" : "id-ID", { month: "long", year: "numeric", timeZone: "UTC" }).format(ms);
const sign = (k: EntryKind) => (k === "income" ? "plus" : k === "expense" ? "minus" : "none") as "plus" | "minus" | "none";
/** Only root categories have icons; a sub-category shows its parent's icon (the tx's categoryId is always the root). */
const iconFor = (c?: Category) => (c ? categoryIcon(categoryIconName(c)) : icon("cat"));
/** Label of a transaction's category: the sub-category when set, else the category. */
export const txCategoryName = (tx: Tx, l: Ledger) => {
  const sub = tx.subCategoryId ? l.categories.find((x) => x.id === tx.subCategoryId) : undefined;
  return sub ? catName(sub) : catName(l.categories.find((x) => x.id === tx.categoryId));
};

export function txRow(tx: Tx, l: Ledger, edit = true): string {
  const w = l.wallets.find((x) => x.id === tx.walletId); const c = l.categories.find((x) => x.id === tx.categoryId);
  const cur = w?.currency ?? "IDR"; const label = txCategoryName(tx, l);
  const title = tx.note || (tx.kind === "transfer" ? t("Transfer", "Transfer") : label);
  const to = tx.toWalletId ? l.wallets.find((x) => x.id === tx.toWalletId) : undefined;
  const fee = tx.feeMinor ? ` · fee ${formatMinor(tx.feeMinor, to?.currency ?? cur)}` : "";
  const sub = tx.kind === "transfer" ? `${w?.name ?? "?"} → ${to?.name ?? "?"}${fee} · ${dateShort(tx.occurredAt)}` : `${label} · ${w?.name ?? "?"} · ${dateShort(tx.occurredAt)}`;
  return `<${edit ? `button data-act="edit-tx" data-id="${tx.id}"` : "div"} class="row"><span class="icon">${iconFor(c)}</span><span class="texts"><b>${esc(title)}</b><span class="muted small">${esc(sub)}</span></span><span class="amount ${tx.kind === "income" ? "in" : ""}">${esc(formatMinor(tx.amountMinor, cur, sign(tx.kind)))}</span></${edit ? "button" : "div"}>`;
}

/** Cash/investment wallets by balance (in the main currency), highest first, then credit cards. Same as the phone. */
function byBalance(ws: Wallet[], l: Ledger, currency: string, rates: Rates): Wallet[] {
  const v = (w: Wallet) => { const b = balance(w, l.txs); return rates.convert(b, w.currency, currency) ?? b; };
  return [...ws.filter((w) => w.kind !== "kartu").sort((a, b) => v(b) - v(a)), ...ws.filter((w) => w.kind === "kartu")];
}

function walletRow(w: Wallet, l: Ledger): string {
  const key = walletIconKey(w); const tint = w.color ? ` style="--wc:${esc(w.color)}"` : "";
  // The amount already shows the currency; cash wallets get no second line.
  const left = w.kind === "kartu" && w.creditLimitMinor ? w.creditLimitMinor + Math.min(0, balance(w, l.txs)) : null;
  const meta = typeOf(w.kind) === "biasa" ? "" : left !== null ? `${kindLabel(w.kind)} · ${t("sisa limit", "limit left")} ${formatCompact(left, w.currency)}` : kindLabel(w.kind);
  return `<button class="row wallet" data-act="edit-wallet" data-id="${w.id}"><span class="icon${w.color ? " tinted" : ""}"${tint}>${icon(key === "wallet" ? "wallet" : "wi_" + key)}</span><span class="texts"><b>${esc(w.name)}</b>${meta ? `<span class="muted small">${esc(meta)}</span>` : ""}</span><span class="amount">${amt(formatMinor(balance(w, l.txs), w.currency))}</span></button>`;
}

/** Money that falls back to its compact form (`Rp4,1k`) when it does not fit; see fitAmounts() in ui.ts. */
const amt = (full: string) => { const c = compactOf(full); return c ? `<span class="amt" data-full="${esc(full)}" data-compact="${esc(c)}">${esc(full)}</span>` : esc(full); };

// --- Dashboard (W02) ----------------------------------------------------------------------------
function chartsBlock(c: Ctx): string {
  const { ledger: l, rates, currency } = c;
  const now = new Date(); const [ms, me] = monthRange(now.getUTCFullYear(), now.getUTCMonth());
  const total = totalBalance(l, currency, rates);
  const months = Array.from({ length: 6 }, (_, i) => { const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + i, 1)); return monthRange(d.getUTCFullYear(), d.getUTCMonth()); });
  const bars = months.map(([a, b]) => { const x = flow(l, currency, rates, a, b); return { label: monthShort(a), a: x.income, b: x.expense }; });
  const fmt = (n: number) => formatMinor(n, currency);
  // Balance trend: today's balance minus the net flow of later months.
  let running = total ?? 0; const trend: { label: string; v: number }[] = [];
  for (let i = months.length - 1; i >= 0; i--) { trend.unshift({ label: monthShort(months[i]![0]), v: running }); const x = flow(l, currency, rates, months[i]![0], months[i]![1]); running -= x.income - x.expense; }
  const prev = trend.at(-2)?.v ?? 0; const growth = prev ? (((trend.at(-1)?.v ?? 0) - prev) * 100) / prev : 0;
  return `<div class="card"><div class="section-title">${t("Arus kas 6 bulan", "Cash flow, 6 months")}<span class="grow"></span><span class="legend"><span><i style="background:var(--primary)"></i>${t("Masuk", "Income")}</span><span><i style="background:var(--tertiary)"></i>${t("Keluar", "Expense")}</span></span></div>${(bars.some((b) => b.a || b.b) ? barChart(bars, fmt) : emptyState("sleepy", t("Belum ada arus kas.", "No cash flow yet."), true))}</div>
  <div class="grid cols-2">${categoryCard(c, ms, me)}<div class="card"><div class="section-title">${t("Tren saldo", "Balance trend")}</div><p class="muted small">${t("Saldo", "Balance")} ${monthShort(ms)} ${esc(fmt(trend.at(-1)?.v ?? 0))} · ${growth >= 0 ? "+" : "−"}${Math.abs(growth).toFixed(1).replace(".", ",")}%</p>${lineChart(trend, fmt)}</div></div>
  ${budgetCard(c, ms, me)}`;
}

export function dashboard(c: Ctx): string {
  const { ledger: l, rates, currency } = c;
  const now = new Date(); const [ms, me] = monthRange(now.getUTCFullYear(), now.getUTCMonth());
  const total = totalBalance(l, currency, rates); const f = flow(l, currency, rates, ms, me);
  const wallets = live(l.wallets); const fmt = (n: number) => formatMinor(n, currency);
  const inv = investmentTotal(l, currency, rates), debt = creditTotal(l, currency, rates), cash = cashTotal(l, currency, rates);
  const extras = inv || debt ? [cash !== null ? `${t("Kas", "Cash")} ${formatCompact(cash, currency)}` : "", inv ? `${t("Investasi", "Investments")} ${formatCompact(inv, currency)}` : "", debt ? `${t("Kartu kredit", "Credit cards")} ${formatCompact(debt, currency)}` : ""].filter(Boolean).join(" · ") : "";
  return `<div class="stack">
  <div class="grid cols-top">
    <div class="hero"><div style="display:flex;justify-content:space-between;align-items:center"><span class="small">${t("Total saldo", "Total balance")}</span><span class="pill" style="background:var(--surfaceContainerLowest);color:var(--onSurface)"><i class="dot"></i>${session.online ? t("Tersinkron", "Synced") : t("Offline", "Offline")}</span></div>
      <div class="big">${total === null ? "—" : amt(fmt(total))}</div><span class="small">${t(`${wallets.length} dompet · dalam ${currency}`, `${wallets.length} wallets · in ${currency}`)}${extras ? `<br>${esc(extras)}` : ""}</span><hr>
      <div class="stats"><div><div class="small">${t("Masuk", "Income")}</div><div class="income">${amt(formatMinor(f.income, currency, "plus"))}</div></div><div><div class="small">${t("Keluar", "Expense")}</div><div class="expense">${amt(formatMinor(f.expense, currency, "minus"))}</div></div></div></div>
    ${sharedCard(c)}
  </div>
  ${chartsBlock(c)}
  <div class="section-title">${t("Dompet", "Wallets")}<span class="grow"></span><button class="link" data-act="go" data-page="wallets">${t("Lihat semua", "See all")}</button></div>
  <div class="grid cols-3">${byBalance(wallets, l, currency, rates).slice(0, 3).map((w) => walletRow(w, l)).join("") || emptyState("wave", t("Belum ada dompet.", "No wallets yet."), true)}</div>
  <div class="section-title">${t("Transaksi terbaru", "Recent transactions")}<span class="grow"></span><button class="link" data-act="go" data-page="transactions">${t("Lihat semua", "See all")}</button></div>
  <div class="list">${live(l.txs).slice(0, 5).map((x) => txRow(x, l)).join("") || emptyState("sleepy", t("Belum ada transaksi.", "No transactions yet."), true)}</div>
  </div>`;
}

/** Dashboard card for shared wallets: the total in the main currency, then each wallet with its own amount (W02). */
function sharedCard(c: Ctx): string {
  const head = `<div class="section-title">${t("Bareng", "Shared")}<span class="grow"></span><button class="link" data-act="go" data-page="bareng">${t("Buka", "Open")}</button></div>`;
  const groups = (c.groups ?? []).filter((g) => g.status === "active" && g.meta);
  if (!groups.length) {
    const note = c.groups === null || c.groups === undefined ? t("Memuat wallet bareng…", "Loading shared wallets…") : t("Belum ada wallet bareng. Buat dari HP, lalu undang teman atau keluarga.", "No shared wallets yet. Create one on your phone, then invite friends or family.");
    return `<div class="card shared">${head}<p class="muted">${note}</p></div>`;
  }
  const inMain = (g: GroupRow) => (g.total === undefined ? null : c.rates.convert(g.total, g.meta!.currency, c.currency));
  const known = groups.map(inMain);
  const total = known.every((v) => v !== null) ? known.reduce((n, v) => n! + v!, 0)! : null;
  const people = groups.reduce((n, g) => n + g.memberCount, 0);
  const rows = groups.slice(0, 3).map((g) => {
    const m = g.meta!; const own = g.total === undefined ? "—" : amt(formatMinor(g.total, m.currency));
    return `<button class="row shared-row" data-act="open-group" data-id="${esc(g.id)}">${groupTile(m)}<span class="texts"><b>${esc(m.name)}</b><span class="muted small">${m.targetMinor ? `${t("Target", "Target")} ${esc(formatCompact(m.targetMinor, m.currency))}` : t("Tanpa target", "No target")}</span></span><span class="amount">${own}</span></button>`;
  }).join("");
  return `<div class="card shared">${head}<div class="shared-total">${total === null ? "—" : amt(formatMinor(total, c.currency))}</div><span class="muted small">${t(`${groups.length} wallet · ${people} anggota`, `${groups.length} wallets · ${people} members`)}</span><div class="list">${rows}</div></div>`;
}

const PALETTE = ["var(--primary)", "var(--tertiary)", "#8B5000", "#6750A4", "#B3261E", "#00696E"];
function categoryCard(c: Ctx, from: number, until: number): string {
  const spend = spendByCategory(c.ledger, c.currency, c.rates, from, until);
  const total = spend.reduce((n, s) => n + s.minor, 0);
  const top = spend.slice(0, 5);
  const slices = top.map((s, i) => ({ label: catName(c.ledger.categories.find((x) => x.id === s.categoryId)), value: s.minor, color: PALETTE[i % PALETTE.length]! }));
  const legend = top.map((s, i) => `<div style="display:flex;gap:8px;align-items:center"><i style="width:10px;height:10px;border-radius:2px;background:${PALETTE[i % PALETTE.length]}"></i><span style="flex:1">${esc(catName(c.ledger.categories.find((x) => x.id === s.categoryId)))}</span><span>${esc(formatMinor(s.minor, c.currency))}</span><span class="muted small" style="width:36px;text-align:right">${total ? Math.round((s.minor * 100) / total) : 0}%</span></div>`).join("");
  return `<div class="card"><div class="section-title">${t("Pengeluaran per kategori", "Spending by category")}</div><p class="muted small">${esc(monthLong(from))} · total ${esc(formatMinor(total, c.currency))}</p>
    <div class="donut-wrap">${donut(slices, formatMinor(total, c.currency), t("Keluar", "Spent"))}<div style="display:grid;gap:8px">${legend || `${emptyState("happy-coin", t("Belum ada pengeluaran.", "No spending yet."), true)}`}</div></div></div>`;
}

function budgetCard(c: Ctx, from: number, until: number): string {
  const spend = new Map(spendByCategory(c.ledger, c.currency, c.rates, from, until).map((s) => [s.categoryId, s.minor]));
  const lines = live(c.ledger.budgets);
  const rows = lines.map((b) => {
    const cat = c.ledger.categories.find((x) => x.id === b.categoryId); const spent = spend.get(b.categoryId) ?? 0; const over = spent > b.monthlyMinor;
    return `<div style="display:grid;gap:6px"><div style="display:flex;justify-content:space-between"><b>${esc(catName(cat))}</b><span class="muted small">${esc(formatMinor(spent, c.currency))} ${t("dari", "of")} ${esc(formatMinor(b.monthlyMinor, c.currency))}</span></div><div class="bar ${over ? "over" : ""}"><i style="width:${Math.min(100, (spent * 100) / b.monthlyMinor)}%"></i></div></div>`;
  }).join("");
  return `<div class="card"><div class="section-title">${t("Anggaran vs realisasi", "Budget vs actual")}<span class="grow"></span><button class="link" data-act="edit-budgets">${t("Atur", "Edit")}</button></div><p class="muted small">${esc(monthLong(from))}</p>${rows || emptyState("thinking", t("Belum ada anggaran. Atur di sini atau di HP (Pengaturan → Anggaran).", "No budgets yet. Set them here or on your phone (Settings → Budgets)."), true)}<p class="muted small">${t("Tagihan bersifat tetap — tidak dianggarkan.", "Bills are fixed — not budgeted.")}</p></div>`;
}

// --- Transactions -------------------------------------------------------------------------------
export function transactions(c: Ctx, state: { q: string; f: string }): string {
  const q = state.q.trim().toLowerCase(); const l = c.ledger;
  const items = live(l.txs).filter((x) => (state.f === "all" || (state.f === "income" && x.kind === "income") || (state.f === "expense" && x.kind === "expense")) && (!q || x.note.toLowerCase().includes(q) || l.wallets.find((w) => w.id === x.walletId)?.name.toLowerCase().includes(q) || txCategoryName(x, l).toLowerCase().includes(q)));
  const groups = new Map<number, Tx[]>(); for (const x of items) { const d = dayStart(x.occurredAt); groups.set(d, [...(groups.get(d) ?? []), x]); }
  const chip = (id: string, label: string) => `<button class="chip" data-act="filter" data-f="${id}" aria-pressed="${state.f === id}">${label}</button>`;
  return `<div class="search">${icon("search")}<input id="q" value="${esc(state.q)}" placeholder="${t("Cari transaksi, dompet…", "Search transactions, wallets…")}" autocomplete="off"></div>
  <div class="chips">${chip("all", t("Semua", "All"))}${chip("income", t("Pemasukan", "Income"))}${chip("expense", t("Pengeluaran", "Expenses"))}<span style="flex:1"></span><button class="btn" data-act="add-tx">${icon("add")}${t("Tambah transaksi", "Add transaction")}</button><button class="btn tonal" data-act="transfer">${icon("swap")}${t("Transfer", "Transfer")}</button></div>
  ${[...groups.entries()].sort((a, b) => b[0] - a[0]).map(([d, xs]) => `<p class="muted">${esc(dateLong(d))}</p><div class="list">${xs.map((x) => txRow(x, l)).join("")}</div>`).join("") || emptyState("sleepy", t("Tidak ada transaksi.", "No transactions."))}`;
}

/**
 * Category picker for a transaction, transfer or recurring entry. Roots of the chosen kind (hidden ones are left out,
 * except the one already saved). After a root is picked, its visible sub-categories show as optional chips (`withSub`).
 * The kind select (if any) and the root select are wired by wireCategoryChooser().
 */
function categoryChooser(l: Ledger, kinds: EntryKind[], kind: EntryKind, catId: string | null, subId: string | null, withSub: boolean): string {
  const saved = (id: string | null) => (id ? l.categories.find((x) => x.id === id) : undefined);
  const savedCat = saved(catId); const savedSub = saved(subId);
  const roots = (k: EntryKind) => {
    const list = rootCategories(l.categories, k);
    return savedCat && savedCat.kind === k && !savedCat.parentId && !list.includes(savedCat) ? [...list, savedCat] : list;
  };
  const subsOf = (rootId: string) => {
    const list = withSub ? subCategories(l.categories, rootId) : [];
    return withSub && savedSub && savedSub.parentId === rootId && !list.includes(savedSub) ? [...list, savedSub] : list;
  };
  const tree = Object.fromEntries(kinds.map((k) => [k, roots(k).map((r) => [r.id, catName(r), subsOf(r.id).map((s) => [s.id, catName(s)])])]));
  const rootOptions = roots(kind);
  const selectedRoot = savedCat && rootOptions.includes(savedCat) ? savedCat.id : rootOptions[0]?.id ?? "";
  const subs = withSub ? subsOf(selectedRoot) : [];
  const sub = withSub ? `<div class="cat-sub" ${subs.length ? "" : "hidden"}><span class="small muted">${t("Sub-kategori (opsional)", "Sub-category (optional)")}</span><div class="chips" data-subs></div><input type="hidden" name="subcategory" value="${esc(subs.some((s) => s.id === subId) ? subId : "")}"></div>` : "";
  return `<div class="cat-chooser" data-tree="${esc(JSON.stringify(tree))}" data-kind="${kind}">${select("category", t("Kategori", "Category"), rootOptions.map((r) => [r.id, catName(r)]), selectedRoot)}${sub}</div>`;
}

/** Live wiring for categoryChooser(): kind change rebuilds the roots, root change resets the sub, a chip toggles the sub. */
function wireCategoryChooser(form: HTMLFormElement) {
  const box = form.querySelector<HTMLElement>(".cat-chooser"); if (!box) return;
  const tree = JSON.parse(box.dataset.tree ?? "{}") as Record<EntryKind, [string, string, [string, string][]][]>;
  const kindSel = form.querySelector<HTMLSelectElement>('select[name="kind"]');
  const catSel = box.querySelector<HTMLSelectElement>('select[name="category"]');
  const subWrap = box.querySelector<HTMLElement>(".cat-sub"); const subIn = box.querySelector<HTMLInputElement>('input[name="subcategory"]');
  const chips = box.querySelector<HTMLElement>("[data-subs]");
  if (!catSel) return;
  const kind = (): EntryKind => (kindSel?.value as EntryKind | undefined) ?? (box.dataset.kind as EntryKind);
  const drawSubs = () => {
    if (!subWrap || !subIn || !chips) return;
    const root = (tree[kind()] ?? []).find(([id]) => id === catSel.value);
    const subs = root?.[2] ?? [];
    subWrap.hidden = subs.length === 0;
    if (!subs.some(([id]) => id === subIn.value)) subIn.value = "";
    chips.innerHTML = subs.map(([id, name]) => `<button type="button" class="chip" data-sub="${esc(id)}" aria-pressed="${subIn.value === id}">${esc(name)}</button>`).join("");
  };
  kindSel?.addEventListener("change", () => {
    const roots = tree[kind()] ?? [];
    catSel.innerHTML = roots.map(([id, name]) => `<option value="${esc(id)}">${esc(name)}</option>`).join("");
    catSel.value = roots[0]?.[0] ?? "";
    if (subIn) subIn.value = "";
    drawSubs();
  });
  catSel.addEventListener("change", () => { if (subIn) subIn.value = ""; drawSubs(); });
  chips?.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-sub]"); if (!b || !subIn) return;
    subIn.value = subIn.value === b.dataset.sub ? "" : b.dataset.sub!;
    drawSubs();
  });
  drawSubs();
}

export async function txDialog(c: Ctx, existing?: Tx) {
  const l = c.ledger; const wallets = live(l.wallets);
  if (!wallets.length) { toast(t("Tambah dompet dulu.", "Add a wallet first.")); return; }
  if (existing?.kind === "transfer") { await transferEditDialog(c, existing); return; }
  const kind = existing?.kind === "income" ? "income" : "expense"; const w0 = existing ? l.wallets.find((w) => w.id === existing.walletId) : wallets[0]; const cur = w0?.currency ?? "IDR";
  const body = `${select("kind", t("Jenis", "Type"), [["expense", t("Pengeluaran", "Expense")], ["income", t("Pemasukan", "Income")]], kind)}
    ${field("amount", t("Nominal", "Amount"), existing ? amountText(existing.amountMinor, cur) : "", { placeholder: cur === "IDR" ? "25k" : "", hint: cur === "IDR" ? t("Boleh “45k”, “12rb+20rb”.", "You can type “45k”, “12k+20k”.") : "", required: true, amount: cur })}
    ${categoryChooser(l, ["expense", "income"], kind, existing?.categoryId ?? null, existing?.subCategoryId ?? null, true)}
    ${select("wallet", t("Dompet", "Wallet"), wallets.map((w) => [w.id, `${w.name} · ${w.currency}`]), existing?.walletId ?? wallets[0]!.id)}
    ${field("date", t("Tanggal", "Date"), new Date(existing?.occurredAt ?? Date.now()).toISOString().slice(0, 10), { type: "date" })}
    ${field("note", t("Catatan", "Note"), existing?.note ?? "")}
    ${existing ? `<label class="row" style="background:none;padding:0"><input type="checkbox" name="del" value="1"> <span class="error-text">${t("Hapus transaksi ini", "Delete this transaction")}</span></label>` : ""}`;
  const f = await dialog(existing ? t("Ubah transaksi", "Edit transaction") : t("Tambah transaksi", "Add transaction"), body, t("Simpan", "Save"), false, wireCategoryChooser);
  if (!f) return;
  if (existing && f.get("del") === "1") { await deleteTx(existing); return; }
  const w = wallets.find((x) => x.id === f.get("wallet")); const v = w ? evaluateAmount(String(f.get("amount") ?? ""), w.currency) : null;
  if (!w || v === null || v <= 0) { toast(t("Nominal tidak valid.", "Invalid amount.")); return; }
  session.put(ENTITY.tx, { ...(existing ?? { id: newId(), toWalletId: null, toAmountMinor: null, rate: null, recurringId: null, deletedAt: null, updatedAt: 0 }), walletId: w.id, categoryId: String(f.get("category")) || null, subCategoryId: String(f.get("subcategory") ?? "") || null, kind: String(f.get("kind")) as EntryKind, amountMinor: toMinor(v, w.currency), note: String(f.get("note") ?? "").trim(), occurredAt: Date.parse(String(f.get("date")) + "T00:00:00Z") || Date.now() });
  toast(t("Transaksi disimpan.", "Transaction saved."));
}

/**
 * Editing a transfer from the transaction list. Its wallets, amounts, rate and fee are not offered here (they stay as saved);
 * the category, sub-category, note and date can change. The category chooser offers transfer categories, so the saved one is kept.
 */
async function transferEditDialog(c: Ctx, existing: Tx) {
  const body = `${field("note", t("Catatan", "Note"), existing.note)}
    ${categoryChooser(c.ledger, ["transfer"], "transfer", existing.categoryId, existing.subCategoryId ?? null, true)}
    ${field("date", t("Tanggal", "Date"), new Date(existing.occurredAt).toISOString().slice(0, 10), { type: "date" })}
    <label class="row" style="background:none;padding:0"><input type="checkbox" name="del" value="1"> <span class="error-text">${t("Hapus transaksi ini", "Delete this transaction")}</span></label>`;
  const f = await dialog(t("Ubah transfer", "Edit transfer"), body, t("Simpan", "Save"), false, wireCategoryChooser);
  if (!f) return;
  if (f.get("del") === "1") { await deleteTx(existing); return; }
  session.put(ENTITY.tx, editTransfer(existing, {
    categoryId: String(f.get("category") ?? "") || null, subCategoryId: String(f.get("subcategory") ?? "") || null,
    note: String(f.get("note") ?? "").trim(), occurredAt: Date.parse(String(f.get("date")) + "T00:00:00Z") || existing.occurredAt,
  }));
  toast(t("Transfer disimpan.", "Transfer saved."));
}

export async function deleteTx(tx: Tx) {
  if (await confirmDialog(t("Hapus transaksi ini?", "Delete this transaction?"), t("Saldo dompet dihitung ulang.", "The wallet balance is recalculated."), t("Hapus", "Delete"))) { session.put(ENTITY.tx, { ...tx, deletedAt: Date.now() }); toast(t("Dihapus.", "Deleted.")); }
}

export async function transferDialog(c: Ctx) {
  const wallets = live(c.ledger.wallets);
  if (wallets.length < 2) { toast(t("Butuh minimal dua dompet.", "You need at least two wallets.")); return; }
  const opts: [string, string][] = wallets.map((w) => [w.id, `${w.name} · ${w.currency}`]);
  const f = await dialog(t("Transfer antar dompet", "Transfer between wallets"), `${select("from", t("Dari", "From"), opts, wallets[0]!.id)}${select("to", t("Ke", "To"), opts, wallets[1]!.id)}${field("amount", t("Nominal dikirim", "Amount sent"), "", { required: true, amount: wallets[0]!.currency })}
    ${field("rate", t("Kurs (opsional)", "Rate (optional)"), "", { hint: t("Untuk beda mata uang. Kosong = kurs API.", "For different currencies. Empty = API rate.") })}
    ${field("received", t("Nominal diterima sebelum fee (opsional)", "Amount received before fee (optional)"), "", { hint: t("Beda mata uang: isi ini bila kamu tahu nominal sebelum dan sesudah tanpa tahu kurs; kursnya dihitung otomatis.", "Different currencies: fill this when you know both amounts but not the rate; the rate is derived.") })}
    ${field("fee", t("Fee (opsional)", "Fee (optional)"), "", { hint: t("Dalam mata uang dompet tujuan, dipotong dari yang diterima. Kosongkan bila gratis.", "In the destination wallet's currency, taken from what it receives. Leave empty if free.") })}
    ${categoryChooser(c.ledger, ["transfer"], "transfer", null, null, true)}`, t("Transfer", "Transfer"), false, wireCategoryChooser);
  if (!f) return;
  const from = wallets.find((w) => w.id === f.get("from")), to = wallets.find((w) => w.id === f.get("to"));
  const v = from ? evaluateAmount(String(f.get("amount") ?? ""), from.currency) : null; const manual = evaluate(String(f.get("rate") ?? "").replace(/,/g, "."));
  if (!from || !to || v === null) return;
  const received = from.currency !== to.currency ? evaluateAmount(String(f.get("received") ?? ""), to.currency) : null;
  const fee = evaluateAmount(String(f.get("fee") ?? ""), to.currency);
  const tx = buildTransfer(from, to, toMinor(v, from.currency), c.rates, received ? null : manual, Date.now(), {
    receivedMinor: received ? toMinor(received, to.currency) : null, feeMinor: fee ? toMinor(fee, to.currency) : 0,
    categoryId: String(f.get("category") ?? "") || null, subCategoryId: String(f.get("subcategory") ?? "") || null,
  });
  if (!tx) { toast(t("Transfer gagal: periksa dompet, kurs, dan fee.", "Transfer failed: check wallets, rate and fee.")); return; }
  session.put(ENTITY.tx, tx); toast(t("Transfer disimpan.", "Transfer saved."));
}

// --- Wallets ------------------------------------------------------------------------------------
export function wallets(c: Ctx): string {
  // Cash and investments first; credit cards (debt, not an asset) last.
  const ws = [...live(c.ledger.wallets)].sort((a, b) => Number(a.kind === "kartu") - Number(b.kind === "kartu"));
  return `<div style="display:flex;gap:8px;margin-bottom:20px"><button class="btn" data-act="add-wallet">${icon("add")}${t("Tambah dompet", "Add wallet")}</button><button class="btn tonal" data-act="transfer">${icon("swap")}${t("Transfer", "Transfer")}</button></div>
  <div class="grid cols-2">${ws.map((w) => walletRow(w, c.ledger)).join("") || emptyState("wave", t("Belum ada dompet.", "No wallets yet."))}</div>`;
}

export function pickers(icon0: string, color0: string): string {
  const icons = WALLET_ICONS.map((k) => `<label class="pick"><input type="radio" name="icon" value="${k}" ${k === icon0 ? "checked" : ""}><span>${icon(k === "wallet" ? "wallet" : "wi_" + k)}</span></label>`).join("");
  const colors = [["", t("Bawaan", "Default")] as [string, string], ...WALLET_COLORS.map((x) => [x, x] as [string, string])].map(([v, l]) => `<label class="swatch" title="${esc(l)}"><input type="radio" name="color" value="${v}" ${v === color0 ? "checked" : ""}><span style="${v ? `background:${v}` : ""}">${v ? "" : "A"}</span></label>`).join("");
  return `<div class="field"><label>${t("Ikon", "Icon")}</label><div class="picks">${icons}</div></div><div class="field"><label>${t("Warna", "Colour")}</label><div class="picks">${colors}</div></div>`;
}

export async function walletDialog(c: Ctx, existing?: Wallet) {
  const body = `${field("name", t("Nama dompet", "Wallet name"), existing?.name ?? "", { required: true })}${existing ? `<div class="field"><label>${t("Tipe", "Type")}</label><input value="${esc(kindLabel(existing.kind))}" disabled></div>` : select("kind", t("Tipe", "Type"), (["biasa", "investasi", "kartu"] as WalletKind[]).map((k) => [k, kindLabel(k)]), "biasa")}
    <p class="muted small">${existing ? t("Tipe dan mata uang tidak bisa diubah setelah dompet dibuat.", "Type and currency can't be changed once the wallet is created.") : t("Kartu kredit: saldo boleh minus; utangnya mengurangi total saldo. Investasi: ikut total saldo, tampil terpisah di rincian.", "Credit card: balance may go negative; the debt reduces the total balance. Investment: part of the total, shown apart in the breakdown.")}</p>
    ${pickers(existing ? walletIconKey(existing) : "wallet", existing?.color ?? "")}
    ${existing ? `<div class="field"><label>${t("Mata uang", "Currency")}</label><input value="${existing.currency}" disabled></div>` : select("currency", t("Mata uang", "Currency"), CURRENCIES.map((x) => [x.code, `${x.code} ${x.symbol}`]), c.currency)}
    ${field("opening", t("Saldo awal / tagihan kartu saat ini (opsional)", "Opening balance / current card bill (optional)"), existing ? amountText(Math.abs(existing.openingMinor), existing.currency) : "", { amount: existing?.currency ?? c.currency, hint: t("Uang yang sudah ada sebelum mulai mencatat; bukan pemasukan. Untuk kartu kredit: utang yang sudah ada.", "Money already there before tracking; not income. For a credit card: the debt it already has.") })}
    ${!existing || existing.kind === "kartu" ? `${field("limit", t("Limit kartu (opsional, hanya kartu kredit)", "Card limit (optional, credit cards only)"), existing?.creditLimitMinor ? amountText(existing.creditLimitMinor, existing.currency) : "", { amount: existing?.currency ?? c.currency, hint: t("Hanya info sisa limit; tidak pernah dihitung sebagai saldo.", "Only for the remaining limit; never a balance.") })}
    ${field("due", t("Tanggal jatuh tempo (1–31, hanya kartu kredit)", "Due date (1–31, credit cards only)"), existing?.dueDay ? String(existing.dueDay) : "", { hint: t("Pengingat bayar muncul di HP H-3 dan pada harinya bila ada utang.", "The phone reminds you 3 days before and on the day while there is debt.") })}` : ""}
`;
  // Delete lives at the bottom of the edit form, not on the list. It closes this form and asks to confirm.
  const mountDelete = existing ? (form: HTMLFormElement) => {
    const del = document.createElement("button");
    del.type = "button"; del.className = "btn text danger";
    del.innerHTML = `${icon("del")}${t("Hapus dompet", "Delete wallet")}`;
    del.addEventListener("click", () => { (form.closest("dialog") as HTMLDialogElement | null)?.close(); void deleteWallet(c, existing); });
    const wrap = document.createElement("div"); wrap.style.marginTop = "8px"; wrap.append(del);
    form.querySelector(".actions")?.before(wrap);
  } : undefined;
  const f = await dialog(existing ? t("Ubah dompet", "Edit wallet") : t("Tambah dompet", "Add wallet"), body, undefined, false, mountDelete);
  if (!f) return;
  const currency = existing?.currency ?? String(f.get("currency"));
  const kind = existing ? existing.kind : (String(f.get("kind")) as WalletKind); const card = kind === "kartu";
  const entered = Math.abs(toMinor(evaluateAmount(String(f.get("opening") ?? ""), currency) ?? 0, currency));
  const limit = card ? toMinor(evaluateAmount(String(f.get("limit") ?? ""), currency) ?? 0, currency) || null : null;
  const dueRaw = parseInt(String(f.get("due") ?? ""), 10); const dueDay = card && dueRaw >= 1 && dueRaw <= 31 ? dueRaw : null;
  session.put(ENTITY.wallet, { ...(existing ?? { id: newId(), position: live(c.ledger.wallets).length, deletedAt: null, updatedAt: 0 }), name: String(f.get("name")).trim(), kind, icon: String(f.get("icon") ?? "wallet"), color: String(f.get("color") ?? "") || null, currency, openingMinor: card ? -entered : entered, creditLimitMinor: limit, dueDay });
  toast(t("Dompet disimpan.", "Wallet saved."));
}

// --- Recurring ----------------------------------------------------------------------------------
const FREQ: Record<string, [string, string]> = { daily: ["Harian", "Daily"], weekly: ["Mingguan", "Weekly"], monthly: ["Bulanan", "Monthly"], yearly: ["Tahunan", "Yearly"] };
const WEEKDAYS: [string, string][] = [["1", "Senin|Monday"], ["2", "Selasa|Tuesday"], ["3", "Rabu|Wednesday"], ["4", "Kamis|Thursday"], ["5", "Jumat|Friday"], ["6", "Sabtu|Saturday"], ["7", "Minggu|Sunday"]];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei|May", "Jun", "Jul", "Agu|Aug", "Sep", "Okt|Oct", "Nov", "Des|Dec"];

export function recurringSection(c: Ctx): string {
  const items = live(c.ledger.recurring);
  const rows = items.map((r) => {
    const w = c.ledger.wallets.find((x) => x.id === r.walletId); const cur = w?.currency ?? "IDR";
    return `<div class="row"><button class="row" data-act="edit-recurring" data-id="${r.id}" style="flex:1"><span class="texts"><b>${esc(r.name)}</b><span class="muted small">${t(...FREQ[r.frequency]!)} · ${esc(formatMinor(r.amountMinor, cur))}${r.paused ? ` · ${t("dijeda", "paused")}` : ""}</span></span></button><button class="btn text sm" data-act="toggle-recurring" data-id="${r.id}">${r.paused ? t("Lanjut", "Resume") : t("Jeda", "Pause")}</button><button class="btn text sm danger" data-act="del-recurring" data-id="${r.id}" aria-label="${t("Hapus", "Delete")}">${icon("del")}</button></div>`;
  }).join("");
  return `<div class="card"><div class="section-title">${t("Transaksi berulang", "Recurring")}<span class="grow"></span><button class="btn tonal sm" data-act="add-recurring">${icon("add")}${t("Tambah", "Add")}</button></div>${rows || emptyState("happy-coin", t("Belum ada. Gaji, tagihan, langganan — catat sekali.", "None yet. Salary, bills, subscriptions — log once."), true)}<p class="muted small">${t("Ditambahkan otomatis oleh HP saat harinya tiba.", "Added automatically by your phone when the day comes.")}</p></div>`;
}

const tt = (pair: string) => { const [a, b] = pair.split("|"); return t(a!, b ?? a!); };

export async function recurringDialog(c: Ctx, existing?: Recurring) {
  const wallets = live(c.ledger.wallets);
  if (!wallets.length) { toast(t("Tambah dompet dulu.", "Add a wallet first.")); return; }
  const w0 = wallets.find((w) => w.id === existing?.walletId) ?? wallets[0]!;
  const today = new Date();
  const body = `${field("name", t("Nama", "Name"), existing?.name ?? "", { required: true, placeholder: t("Gaji, Listrik, Netflix", "Salary, Electricity, Netflix") })}
    ${select("kind", t("Jenis", "Type"), [["expense", t("Pengeluaran", "Expense")], ["income", t("Pemasukan", "Income")]], existing?.kind ?? "expense")}
    ${select("wallet", t("Dompet", "Wallet"), wallets.map((w) => [w.id, `${w.name} · ${w.currency}`]), w0.id)}
    ${field("amount", t("Nominal (dalam mata uang dompet)", "Amount (in the wallet's currency)"), existing ? amountText(existing.amountMinor, w0.currency) : "", { required: true, amount: w0.currency })}
    ${categoryChooser(c.ledger, ["expense", "income"], existing?.kind === "income" ? "income" : "expense", existing?.categoryId ?? null, null, false)}
    ${select("frequency", t("Diulang", "Repeats"), Object.keys(FREQ).map((k) => [k, t(...FREQ[k]!)]), existing?.frequency ?? "monthly")}
    ${select("weekday", t("Hari (mingguan)", "Weekday (weekly)"), WEEKDAYS.map(([v, l]) => [v, tt(l)]), String(existing?.weekday ?? ((today.getUTCDay() + 6) % 7) + 1))}
    ${select("month", t("Bulan (tahunan)", "Month (yearly)"), MONTHS.map((m, i) => [String(i + 1), tt(m)]), String(existing?.month ?? today.getUTCMonth() + 1))}
    ${field("day", t("Tanggal 1–28 (bulanan/tahunan)", "Day 1–28 (monthly/yearly)"), String(Math.min(28, existing?.dayOfMonth ?? today.getUTCDate())), { type: "number" })}
    <label class="row" style="background:none;padding:0"><input type="checkbox" name="reminder" value="1" ${existing?.reminder ?? true ? "checked" : ""}> <span>${t("Ingatkan H-1 (notifikasi di HP)", "Remind the day before (phone notification)")}</span></label>`;
  const f = await dialog(existing ? t("Ubah transaksi berulang", "Edit recurring") : t("Tambah transaksi berulang", "Add recurring"), body, t("Simpan", "Save"), false, wireCategoryChooser);
  if (!f) return;
  const w = wallets.find((x) => x.id === f.get("wallet")) ?? w0;
  const v = evaluateAmount(String(f.get("amount") ?? ""), w.currency);
  const name = String(f.get("name") ?? "").trim(); const day = Number(f.get("day"));
  const frequency = String(f.get("frequency")) as Frequency;
  if (!name || v === null || v <= 0 || !String(f.get("category"))) { toast(t("Isi nama, nominal, dan kategori.", "Fill in name, amount and category.")); return; }
  if ((frequency === "monthly" || frequency === "yearly") && !(day >= 1 && day <= 28)) { toast(t("Tanggal harus 1–28.", "Day must be 1–28.")); return; }
  session.put(ENTITY.recurring, {
    ...(existing ?? { id: newId(), paused: false, lastRunDay: null, deletedAt: null, updatedAt: 0 }),
    name, walletId: w.id, categoryId: String(f.get("category")), kind: String(f.get("kind")) as EntryKind, amountMinor: toMinor(v, w.currency), frequency,
    dayOfMonth: frequency === "monthly" || frequency === "yearly" ? day : null, weekday: frequency === "weekly" ? Number(f.get("weekday")) : null,
    month: frequency === "yearly" ? Number(f.get("month")) : null, reminder: f.get("reminder") === "1",
  });
  toast(t("Transaksi berulang disimpan.", "Recurring saved."));
}

export async function deleteRecurring(r: Recurring) {
  if (!(await confirmDialog(t("Hapus transaksi berulang?", "Delete recurring?"), t("Transaksi yang sudah tercatat tidak ikut terhapus.", "Transactions already logged stay."), t("Hapus", "Delete")))) return;
  session.put(ENTITY.recurring, { ...r, deletedAt: Date.now() });
}

export async function deleteWallet(c: Ctx, w: Wallet) {
  const n = live(c.ledger.txs).filter((x) => x.walletId === w.id || x.toWalletId === w.id).length;
  if (!(await confirmDialog(t(`Hapus ${w.name}?`, `Delete ${w.name}?`), t(`Dompet dan ${n} transaksinya dihapus.`, `The wallet and its ${n} transactions are deleted.`), t("Hapus", "Delete")))) return;
  for (const x of live(c.ledger.txs)) if (x.walletId === w.id || x.toWalletId === w.id) session.put(ENTITY.tx, { ...x, deletedAt: Date.now() });
  session.put(ENTITY.wallet, { ...w, deletedAt: Date.now() });
}

// --- Reports ------------------------------------------------------------------------------------
/** Date range for the PDF export; default the last 30 days up to today (kept while the page is open). */
export const reportRange = { from: "", to: "" };
export function reports(c: Ctx): string {
  const today = new Date().toISOString().slice(0, 10); const back = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
  if (!reportRange.to) { reportRange.to = today; reportRange.from = back; }
  return `<div class="card"><div class="section-title">${t("Ekspor laporan keuangan", "Export financial report")}</div><p class="muted small">${t("Ringkasan, per kategori, per dompet, dan daftar transaksi dalam rentang tanggal. Dicetak di browser ini sebagai PDF (pilih “Simpan sebagai PDF”).", "Summary, by category, by wallet and the transaction list for a date range. Printed by this browser as a PDF (choose “Save as PDF”).")}</p>
    <div class="chips" style="align-items:end"><label class="small">${t("Dari", "From")}<br><input type="date" id="rep-from" value="${reportRange.from}" max="${today}"></label><label class="small">${t("Sampai", "To")}<br><input type="date" id="rep-to" value="${reportRange.to}" max="${today}"></label><button class="btn" data-act="export-pdf">${icon("download")}${t("Ekspor PDF", "Export PDF")}</button></div></div>
  ${chartsBlock(c)}`;
}

export async function budgetsDialog(c: Ctx) {
  // Budgets are per root category; sub-categories roll up into their root.
  const cats = rootCategories(c.ledger.categories, "expense");
  const f = await dialog(t("Anggaran bulanan", "Monthly budgets"), cats.map((k) => field(`b_${k.id}`, `${catName(k)} (${c.currency})`, amountText(live(c.ledger.budgets).find((b) => b.categoryId === k.id)?.monthlyMinor ?? 0, c.currency), { hint: "", amount: c.currency })).join(""));
  if (!f) return;
  for (const k of cats) {
    const v = evaluateAmount(String(f.get(`b_${k.id}`) ?? ""), c.currency); const existing = c.ledger.budgets.find((b) => b.categoryId === k.id);
    if (v && v > 0) session.put(ENTITY.budget, { ...(existing ?? { id: `bud_${k.id}`, categoryId: k.id, updatedAt: 0 }), monthlyMinor: toMinor(v, c.currency), deletedAt: null });
    else if (existing && existing.deletedAt === null) session.put(ENTITY.budget, { ...existing, deletedAt: Date.now() });
  }
}

// --- Data & backup ------------------------------------------------------------------------------
export function dataPage(c: Ctx): string {
  const n = live(c.ledger.txs).length;
  return `<div class="grid cols-2"><div class="card"><div class="section-title">${t("Ekspor data", "Export data")}</div><p class="muted">${t(".arthatis dienkripsi dengan recovery key dari HP; atau CSV.", ".arthatis is encrypted with the recovery key from your phone; or CSV.")}</p><div class="chips"><button class="btn" data-act="export-arthatis">${t("Ekspor .arthatis", "Export .arthatis")}</button><button class="btn tonal" data-act="export-csv">CSV</button></div></div>
  <div class="card"><div class="section-title">${t("Impor data", "Import data")}</div><p class="muted">${t("Gabungkan file .arthatis atau CSV. Yang sama dilewati.", "Merge a .arthatis or CSV file. Identical entries are skipped.")}</p><label class="btn outlined" style="width:fit-content">${t("Pilih file", "Choose file")}<input type="file" id="import-file" accept=".arthatis,.csv,text/csv" hidden></label></div></div>
  <p class="muted small">${t(`${n} transaksi di salinan ini.`, `${n} transactions in this copy.`)}</p>`;
}

export async function exportArthatis(c: Ctx) {
  const f = await dialog("Recovery key", `<p class="muted">${t("Masukkan recovery key dari HP untuk mengenkripsi file.", "Enter the recovery key from your phone to encrypt the file.")}</p>${field("rk", "ABCD-EFGH-…", "", { required: true })}`, t("Ekspor", "Export"));
  if (!f) return;
  const rk = C.parseRecoveryKey(String(f.get("rk"))); if (!rk) { toast(t("Recovery key tidak valid.", "Invalid recovery key.")); return; }
  const l = c.ledger;
  const data: ArchiveData = { version: 1, createdAt: Date.now(), device: "Web", wallets: l.wallets, categories: l.categories, transactions: l.txs, recurring: l.recurring, rates: l.overrides, profile: l.profile, sharedWallets: [] };
  const magic = new TextEncoder().encode("ARTHATIS1\n"); const blob = C.wrapWithRecoveryKey(rk, new TextEncoder().encode(JSON.stringify(data)));
  const out = new Uint8Array(magic.length + blob.length); out.set(magic); out.set(blob, magic.length);
  download(`arthatis-${new Date().toISOString().slice(0, 10)}.arthatis`, out as BlobPart);
}

export function exportCsv(c: Ctx) { download(`arthatis-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(c.ledger), "text/csv"); }

export async function importFile(c: Ctx, file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const magic = "ARTHATIS1\n";
  let data: ArchiveData | null = null;
  if (new TextDecoder().decode(bytes.slice(0, magic.length)) === magic) {
    const f = await dialog("Recovery key", field("rk", "ABCD-EFGH-…", "", { required: true }), t("Buka", "Unlock"));
    const rk = f && C.parseRecoveryKey(String(f.get("rk")));
    if (!rk) return;
    try { data = JSON.parse(new TextDecoder().decode(C.unwrapWithRecoveryKey(rk, bytes.slice(magic.length)))) as ArchiveData; } catch { toast(t("Recovery key salah.", "Wrong recovery key.")); return; }
  } else {
    // Rows are matched to local wallets and categories by name (roots: kind + name; subs: parent + name), then identical ones are dropped.
    const parsed = csvToArchive(new TextDecoder().decode(bytes), c.ledger);
    data = parsed && reconcileCsv(parsed, c.ledger);
  }
  if (!data) { toast(t("File tidak dikenali.", "Unrecognised file.")); return; }
  let added = 0;
  const merge = <T extends { id: string; updatedAt: number }>(entity: string, incoming: T[], existing: T[]) => { const by = new Map(existing.map((x) => [x.id, x])); for (const x of incoming) { const cur = by.get(x.id); if (!cur || x.updatedAt > cur.updatedAt) { session.put(entity, x as never); added++; } } };
  merge(ENTITY.wallet, data.wallets, c.ledger.wallets); merge(ENTITY.category, data.categories, c.ledger.categories);
  merge(ENTITY.tx, data.transactions, c.ledger.txs); merge(ENTITY.recurring, data.recurring, c.ledger.recurring); merge(ENTITY.rate, data.rates, c.ledger.overrides);
  toast(t(`Impor selesai: ${added} data baru.`, `Import finished: ${added} new records.`));
}

// --- Categories (settings) and default categories ---------------------------------------------
/** Saves the missing default categories and hides the 0.0.5 legacy ones (same as the phone's ensureDefaults). */
export function ensureDefaultCategories() {
  session.putMany(ENTITY.category, categoryWrites(session.ledger().categories, Date.now()));
}

const CAT_KIND: Record<EntryKind, [string, string]> = { expense: ["Pengeluaran", "Expense"], income: ["Pemasukan", "Income"], transfer: ["Transfer", "Transfer"] };

/** Roots whose sub-categories are open in Settings. Empty = all closed (the default). */
export const openCats = new Set<string>();

/** Settings: root categories per kind with their sub-categories; hide/show any of them; add a sub-category under a root. */
export function categoriesSection(c: Ctx): string {
  const all = live(c.ledger.categories);
  const hideBtn = (k: Category) => `<button class="btn text sm" data-act="cat-hide" data-id="${k.id}">${k.hidden ? t("Tampilkan", "Show") : t("Sembunyikan", "Hide")}</button>`;
  const block = (kind: EntryKind) => {
    const roots = all.filter((k) => !k.parentId && k.kind === kind).sort((a, b) => a.position - b.position);
    const rows = roots.map((r) => {
      const subs = all.filter((k) => k.parentId === r.id).sort((a, b) => a.position - b.position);
      const open = openCats.has(r.id);
      // One card per root. Closed by default; the header toggles the sub-categories, which sit inside the card.
      const head = `<div class="cat-head"><button class="cat-toggle" data-act="cat-toggle" data-id="${r.id}" aria-expanded="${open}" style="--wc:${esc(r.color)}"><i class="cat-dot"></i><span class="texts"><b>${esc(catName(r))}</b>${r.hidden ? `<span class="muted small">${t("disembunyikan", "hidden")}</span>` : ""}</span><span class="chev${open ? " open" : ""}">${icon("chev")}</span></button><button class="btn text sm" data-act="cat-edit" data-id="${r.id}">${t("Ubah", "Edit")}</button>${hideBtn(r)}</div>`;
      const body = open ? `<div class="cat-body">${subs.map((s) => `<div class="cat-sub" style="--wc:${esc(r.color)}"><span class="texts">${esc(catName(s))}</span>${s.hidden ? `<span class="muted small">${t("disembunyikan", "hidden")}</span>` : ""}${hideBtn(s)}</div>`).join("")}<button class="btn text sm cat-add" data-act="cat-add-sub" data-id="${r.id}" aria-label="${t("Tambah sub-kategori", "Add sub-category")}" title="${t("Tambah sub-kategori", "Add sub-category")}">${icon("add")}</button></div>` : "";
      return `<div class="cat-group">${head}${body}</div>`;
    }).join("");
    return `<div class="section-title" style="font-size:14px">${t(...CAT_KIND[kind])}</div><div class="list">${rows || `<p class="muted small">${t("Belum ada.", "None yet.")}</p>`}</div>`;
  };
  return `<div class="card"><div class="section-title">${t("Kategori", "Categories")}</div><p class="muted small">${t("Sub-kategori mewarisi warna dan ikon kategori induk. Kategori bawaan yang lama disembunyikan, tidak dihapus.", "Sub-categories inherit the parent's colour and icon. Older default categories are hidden, not deleted.")}</p>${(["expense", "income", "transfer"] as EntryKind[]).map(block).join("")}</div>`;
}

/** Colour and icon of a root category (sub-categories have neither: they take the root's colour). */
export async function categoryDialog(c: Ctx, root: Category) {
  const body = `<p class="muted small">${esc(catName(root))}</p>${categoryPickers(categoryIconName(root), root.color)}
    <p class="muted small">${t("Sub-kategori di bawah kategori ini ikut warnanya.", "Sub-categories under it take this colour.")}</p>`;
  const f = await dialog(t("Ubah kategori", "Edit category"), body);
  if (!f) return;
  const color = String(f.get("color") ?? "") || root.color;
  const picked = String(f.get("icon") ?? "");
  const iconName = (CATEGORY_ICONS as readonly string[]).includes(picked) ? picked as CategoryIcon : null;
  session.putMany(ENTITY.category, rootEdit(root, c.ledger.categories, color, iconName, Date.now()));
  toast(t("Kategori disimpan.", "Category saved."));
}

function categoryPickers(icon0: CategoryIcon, color0: string): string {
  const icons = CATEGORY_ICONS.map((k) => `<label class="pick"><input type="radio" name="icon" value="${k}" ${k === icon0 ? "checked" : ""}><span>${categoryIcon(k)}</span></label>`).join("");
  const colors = CATEGORY_COLORS.map((x) => `<label class="swatch" title="${x}"><input type="radio" name="color" value="${x}" ${x === color0 ? "checked" : ""}><span style="background:${x}"></span></label>`).join("");
  return `<div class="field"><label>${t("Ikon", "Icon")}</label><div class="picks">${icons}</div></div><div class="field"><label>${t("Warna", "Colour")}</label><div class="picks">${colors}</div></div>`;
}

export async function subCategoryDialog(c: Ctx, parent: Category) {
  const f = await dialog(t("Tambah sub-kategori", "Add sub-category"), `<p class="muted small">${esc(t(`Di bawah ${catName(parent)}. Nama saja; warna dan ikon mengikuti kategori induk.`, `Under ${catName(parent)}. Name only; colour and icon follow the parent.`))}</p>${field("name", t("Nama", "Name"), "", { required: true })}`);
  if (!f) return;
  const name = String(f.get("name") ?? "").trim();
  if (!name) { toast(t("Isi nama sub-kategori.", "Enter a sub-category name.")); return; }
  const position = Math.max(-1, ...c.ledger.categories.map((x) => x.position)) + 1;
  session.put(ENTITY.category, { id: newId(), key: null, name, kind: parent.kind, color: parent.color, hidden: false, position, parentId: parent.id, deletedAt: null, updatedAt: 0 });
  toast(t("Sub-kategori disimpan.", "Sub-category saved."));
}

void pairKey; void fetchRates;
