// Shared wallets on the web. Group keys come from the phone (mirrored into the vault as `groupkey` records);
// everything here is encrypted client-side exactly like the phone does (docs/protocol.md).
import * as C from "./crypto";
import * as G from "./groupcrypto";
import { WALLET_ICONS, formatMinor, toMajor, toMinor, evaluateAmount, newId } from "./model";
import { pickers } from "./pages";
import { avatar } from "./avatar";
import { session } from "./session";
import { DEMO, demoGroupRows, demoGroupView } from "./demo";
import { dialog, emptyState, esc, field, select, t, toast, icon } from "./ui";

/** Group meta (decrypted). icon/color are optional: missing or null = the default wallet icon and the default green. */
interface Meta { name: string; kind: string; currency: string; targetMinor?: number | null; targetDay?: number | null; icon?: string | null; color?: string | null }
/** A face on a list card: an active member's name and photo. */
export interface MemberPreview { name: string; photo: string | null }
/**
 * `preview` (member faces) and `total` (amount collected, minor units of the group's currency) are filled after the list
 * shows (see loadPreviews). Missing = not loaded yet, or the group's key isn't on this device.
 */
export interface GroupRow { id: string; role: string; status: string; epoch: number; memberCount: number; meta: Meta | null; preview?: MemberPreview[]; total?: number }
interface Contribution { id: string; vaultId: string; kind: "contribution" | "withdrawal"; amountMinor: number; note: string; at: number; updatedAt: number; deletedAt: number | null }
/** photo: the member's profile photo (base64 JPEG) or null. Read from the encrypted member profile. */
interface Member { vaultId: string; role: string; status: string; name: string; photo: string | null; boxPub: Uint8Array; kemPub: Uint8Array }
interface Approval { id: string; status: string; required: number; approvals: number; amountMinor: number; note: string }

const DEFAULT_ACCENT = "#1B6D35";
const LOCKED_ACCENT = "#8A8F87";
const HEX = /^#[0-9A-Fa-f]{6}$/;

const keyFor = (id: string, epoch: number) => session.groupKeys().get(id)?.get(epoch) ?? null;
/** The key to seal new data with: this epoch's key, else the newest one the phone mirrored. */
function currentKey(groupId: string, epoch: number): Uint8Array | null {
  const keys = session.groupKeys().get(groupId);
  if (!keys || keys.size === 0) return null;
  return keys.get(epoch) ?? keys.get([...keys.keys()].sort((a, b) => b - a)[0]!) ?? null;
}
/** Decrypts meta/profile/activity/approval JSON with the newest key that works (older keys survive a rotation). */
const decAny = (groupId: string, text: string, aad: string) => {
  const json = G.openWithAnyKey(session.groupKeys().get(groupId), text, aad);
  if (json === null) return null;
  try { return JSON.parse(json); } catch { return null; }
};

/** Group colour for tiles, avatars and accents. Anything that isn't a 6-digit hex falls back to the default green. */
export const accentOf = (m: Meta | null | undefined): string => (m?.color && HEX.test(m.color) ? m.color : DEFAULT_ACCENT);
/** Glyph colour on a tile: white on dark fills, near-black on light ones (the yellows and oranges). */
export function inkOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const lum = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return lum > 170 ? "#1A1C19" : "#FFFFFF";
}
const glyphFor = (key: string | null | undefined) => {
  const k = key && WALLET_ICONS.includes(key) ? key : "wallet";
  return k === "wallet" ? "wallet" : "wi_" + k;
};
const kindLabel = (kind: string | undefined) => (kind === "investasi" ? t("Investasi", "Investment") : t("Tabungan", "Savings"));

/** Filled rounded tile in the group colour with its icon. `lg` for the detail header. */
export function groupTile(m: Meta | null, size: "sm" | "lg" = "sm"): string {
  const fill = m ? accentOf(m) : LOCKED_ACCENT;
  return `<span class="gtile gtile-${size}" style="--gc:${fill};--gi:${inkOn(fill)}">${icon(glyphFor(m?.icon))}</span>`;
}

export async function listGroups(): Promise<GroupRow[]> {
  if (DEMO) return demoGroupRows();
  const res = await session.api.call<{ groups: any[] }>("GET", "/v1/groups");
  return res.groups.map((g) => {
    const key = keyFor(g.id, g.epoch);
    return { id: g.id, role: g.role, status: g.status, epoch: g.epoch, memberCount: g.memberCount, meta: key && g.meta ? (decAny(g.id, g.meta, G.metaAad(g.id)) as Meta | null) : null };
  });
}

/** Contributions minus withdrawals, decrypted from the group's records. */
async function collectedOf(id: string, epoch: number, key: Uint8Array): Promise<{ total: number; contributions: Contribution[] }> {
  const sync = await session.api.call<{ records: any[] }>("POST", `/v1/groups/${id}/sync`, { epoch, cursor: 0, records: [] }).catch(() => ({ records: [] as any[] }));
  const contributions: Contribution[] = sync.records.filter((r) => r.entity === "contribution" && r.deletedAt === null).map((r) => { const j = G.openRecord(key, id, epoch, "contribution", r.id, r.payload); try { return j ? JSON.parse(j) : null; } catch { return null; } }).filter(Boolean).sort((a: Contribution, b: Contribution) => b.at - a.at);
  return { total: contributions.reduce((n, c) => n + (c.kind === "withdrawal" ? -c.amountMinor : c.amountMinor), 0), contributions };
}

/**
 * Fills `preview` (the active members' name and photo) and `total` (amount collected) for each group whose key is on
 * this device. Requests per group run in parallel; a group that fails keeps just its count.
 */
export async function loadPreviews(list: GroupRow[]): Promise<void> {
  if (DEMO) return;
  await Promise.all(list.filter((g) => g.status === "active" && g.meta).map(async (g) => {
    try {
      const d = await session.api.call<any>("GET", `/v1/groups/${g.id}`);
      const key = keyFor(g.id, d.epoch);
      if (!key) return;
      g.total = (await collectedOf(g.id, d.epoch, key)).total;
      g.preview = d.members.filter((m: any) => m.status === "active").map((m: any) => {
        const p = decAny(g.id, m.profile, G.profileAad(g.id));
        return { name: p?.name ?? "—", photo: typeof p?.photo === "string" ? p.photo : null };
      });
    } catch {
      // keep the count
    }
  }));
}

export interface GroupView { row: GroupRow; members: Member[]; contributions: Contribution[]; approvals: Approval[]; activity: { text: string; at: number }[]; locked: boolean }

export async function loadGroup(id: string): Promise<GroupView> {
  if (DEMO) return demoGroupView(id);
  const d = await session.api.call<any>("GET", `/v1/groups/${id}`);
  const key = keyFor(id, d.epoch);
  const row: GroupRow = { id, role: d.role, status: "active", epoch: d.epoch, memberCount: d.members.filter((m: any) => m.status === "active").length, meta: key ? decAny(id, d.meta, G.metaAad(id)) : null };
  if (!key) return { row, members: [], contributions: [], approvals: [], activity: [], locked: true };
  const members: Member[] = d.members.map((m: any) => {
    const p = decAny(id, m.profile, G.profileAad(id));
    return { vaultId: m.vaultId, role: m.role, status: m.status, name: p?.name ?? "—", photo: typeof p?.photo === "string" ? p.photo : null, boxPub: C.unb64(m.boxPub), kemPub: C.unb64(m.kemPub) };
  });
  const { contributions } = await collectedOf(id, d.epoch, key);
  const ap = await session.api.call<{ approvals: any[] }>("GET", `/v1/groups/${id}/approvals`).catch(() => ({ approvals: [] }));
  const approvals: Approval[] = ap.approvals.map((a) => { const p = decAny(id, a.payload, G.approvalAad(id)); return p ? { id: a.id, status: a.status, required: a.required, approvals: a.approvals, amountMinor: p.amountMinor, note: p.note } : null; }).filter(Boolean) as Approval[];
  const act = await session.api.call<{ activity: any[] }>("GET", `/v1/groups/${id}/activity`).catch(() => ({ activity: [] }));
  const activity = act.activity.map((a) => decAny(id, a.payload, G.activityAad(id))).filter(Boolean).reverse();
  return { row, members, contributions, approvals, activity, locked: false };
}

/**
 * Member faces on a list card: up to four overlapping avatars, then "+N" for the rest. Four or fewer need no text.
 * Without the faces (locked, or not loaded yet) it falls back to the count.
 */
function facepile(g: GroupRow): string {
  const count = t(`${g.memberCount} anggota`, g.memberCount === 1 ? "1 member" : `${g.memberCount} members`);
  if (!g.preview?.length) return `<span>${esc(count)}</span>`;
  const color = accentOf(g.meta);
  const shown = g.preview.slice(0, 4);
  const more = g.preview.length - shown.length;
  return `<span class="facepile" role="img" aria-label="${esc(count)}">${shown.map((p) => avatar(p.name, p.photo, "sm", color)).join("")}</span>${more > 0 ? `<span class="fp-more">+${more}</span>` : ""}`;
}

/** One card per shared wallet: colour tile, name, kind, member faces, and the target when there is one. */
function groupCard(g: GroupRow): string {
  const m = g.meta;
  // The amount collected is always shown (it is the point of a shared wallet); the target follows it when there is one.
  const collected = m && g.total !== undefined ? formatMinor(g.total, m.currency) : null;
  const target = m?.targetMinor ? `${collected ? t("dari", "of") : t("Target", "Target")} ${formatMinor(m.targetMinor, m.currency)}` : collected ? t("tanpa target", "no target") : "";
  return `<button class="gcard${m ? "" : " locked"}" style="--gc:${accentOf(m)}" data-act="open-group" data-id="${esc(g.id)}">
      ${groupTile(m)}
      <span class="gbody"><span class="gname">${esc(m?.name ?? t("Terkunci", "Locked"))}</span>
        <span class="gsub">${m ? `<span class="badge tertiary">${kindLabel(m.kind)}</span>` : ""}${facepile(g)}</span>
        <span class="gsub muted">${m ? `${collected ? `<b class="gcollected">${esc(collected)}</b>` : ""}${esc(target)}` : t("Kunci belum disalin dari HP", "Key not mirrored from the phone yet")}</span></span>
      <span class="gchev" aria-hidden="true">›</span></button>`;
}

export function groupsPage(groups: GroupRow[] | null, error: boolean): string {
  if (error) return `<div class="card"><b>${t("Tidak bisa memuat wallet bareng.", "Couldn't load shared wallets.")}</b><p class="muted">${t("Periksa koneksi lalu coba lagi.", "Check your connection and try again.")}</p><button class="btn" data-act="reload-groups">${t("Coba lagi", "Try again")}</button></div>`;
  if (!groups) return `<p class="muted">${t("Memuat…", "Loading…")}</p>`;
  const active = groups.filter((g) => g.status === "active");
  if (!active.length) return `<div class="page-empty">${emptyState("happy-coin", t("Belum ada wallet bareng.", "No shared wallets yet."))}</div>`;
  return `<div class="grid cols-2">${active.map(groupCard).join("")}</div>`;
}

function memberRow(x: Member, isMe: boolean, m: Meta, roleLabel: (r: string) => string): string {
  return `<div class="mrow">${avatar(x.name, x.photo, "md", accentOf(m))}<span class="mtext"><b>${esc(x.name)}${isMe ? ` <span class="muted small">(${t("kamu", "you")})</span>` : ""}</b></span><span class="role role-${esc(x.role)}">${roleLabel(x.role)}</span></div>`;
}

export function groupDetailPage(v: GroupView, me: string): string {
  if (v.locked) return `<div class="card"><b>${t("Kunci grup belum tersedia", "Group key not available yet")}</b><p class="muted">${t("Buka wallet ini sekali di HP agar kuncinya disalin ke web, lalu muat ulang.", "Open this wallet once on your phone so its key is mirrored to the web, then reload.")}</p></div>`;
  const m = v.row.meta!; const collected = v.contributions.reduce((n, c) => n + (c.kind === "withdrawal" ? -c.amountMinor : c.amountMinor), 0);
  const manager = v.row.role === "owner" || v.row.role === "admin"; const writer = v.row.role !== "viewer";
  const roleLabel = (r: string) => r === "owner" ? "Owner" : r === "admin" ? "Admin" : r === "member" ? t("Anggota", "Member") : t("Hanya lihat", "View only");
  const pct = m.targetMinor ? Math.round((collected * 100) / m.targetMinor) : null;
  const active = v.members.filter((x) => x.status === "active");
  const pending = v.members.filter((x) => x.status === "pending");
  return `<div class="stack"><button class="link" data-act="back-groups">← ${t("Semua wallet bareng", "All shared wallets")}</button>
  <div class="card ghead" style="--gc:${accentOf(m)}">
    <div class="ghead-top">${groupTile(m, "lg")}
      <div class="gbody"><span class="gname big">${esc(m.name)}</span><span class="gsub"><span class="badge tertiary">${kindLabel(m.kind)}</span><span>${esc(t(`${active.length} anggota`, active.length === 1 ? "1 member" : `${active.length} members`))}</span></span></div>
      ${manager ? `<button class="btn tonal sm" data-act="edit-group" data-id="${esc(v.row.id)}">${t("Ikon & warna", "Icon & colour")}</button>` : ""}
    </div>
    <div class="gamount">${esc(formatMinor(collected, m.currency))}</div>
    ${m.targetMinor ? `<span class="muted small">${t("dari", "of")} ${esc(formatMinor(m.targetMinor, m.currency))} · ${pct}%</span><div class="bar"><i style="width:${Math.min(100, pct ?? 0)}%"></i></div>` : `<span class="muted small">${t("tanpa target", "no target")}</span>`}
    ${writer ? `<div class="chips"><button class="btn" data-act="contribute" data-id="${esc(v.row.id)}">${icon("add")}${t("Tambah kontribusi", "Add contribution")}</button><button class="btn tonal" data-act="withdraw" data-id="${esc(v.row.id)}">${t("Tarik dana", "Withdraw")}</button>${manager ? `<button class="btn outlined" data-act="invite" data-id="${esc(v.row.id)}">${t("Undang", "Invite")}</button>` : ""}</div>` : ""}
  </div>
  <div class="section-title">${t("Anggota", "Members")}</div>
  <div class="card members">${active.map((x) => memberRow(x, x.vaultId === me, m, roleLabel)).join("")}
    ${pending.map((x) => `<div class="mrow">${avatar(x.name, x.photo, "md", accentOf(m))}<span class="mtext"><b>${esc(x.name)}</b><span class="muted small">${t("Menunggu persetujuan", "Awaiting approval")}</span></span>${manager ? `<button class="btn sm" data-act="approve-member" data-id="${esc(v.row.id)}" data-v="${esc(x.vaultId)}">${t("Setujui", "Approve")}</button>` : ""}</div>`).join("")}
  </div>
  ${v.approvals.filter((a) => a.status === "pending").length ? `<div class="section-title">${t("Persetujuan", "Approvals")}</div>${v.approvals.filter((a) => a.status === "pending").map((a) => `<div class="card"><b>${t("Penarikan", "Withdrawal")} ${esc(formatMinor(a.amountMinor, m.currency))}</b><span class="muted small">${t(`Butuh ${a.required} persetujuan. Saat ini: ${a.approvals}.`, `Needs ${a.required} approvals. So far: ${a.approvals}.`)} ${esc(a.note)}</span>${manager ? `<div class="chips"><button class="btn sm" data-act="vote" data-id="${esc(v.row.id)}" data-a="${esc(a.id)}" data-vote="approve">${t("Setujui", "Approve")}</button><button class="btn outlined sm" data-act="vote" data-id="${esc(v.row.id)}" data-a="${esc(a.id)}" data-vote="reject">${t("Tolak", "Reject")}</button></div>` : ""}</div>`).join("")}` : ""}
  <div class="section-title">${t("Aktivitas", "Activity")}</div>
  <div class="card activity">${v.activity.length ? v.activity.slice(0, 10).map((a) => `<p>• ${esc(a.text)} · ${new Date(a.at).toLocaleDateString(document.documentElement.lang === "en" ? "en-GB" : "id-ID", { day: "numeric", month: "short", year: "numeric" })}</p>`).join("") : emptyState("sleepy", t("Belum ada aktivitas.", "No activity yet."), true)}</div></div>`;
}

const pushRecord = async (v: GroupView, c: Contribution) => {
  const key = keyFor(v.row.id, v.row.epoch)!; const now = Date.now(); const rec = { ...c, updatedAt: now };
  await session.api.call("POST", `/v1/groups/${v.row.id}/sync`, { epoch: v.row.epoch, cursor: 0, records: [{ entity: "contribution", id: rec.id, updatedAt: now, deletedAt: null, payload: G.sealRecord(key, v.row.id, v.row.epoch, "contribution", rec.id, JSON.stringify(rec)) }] });
};
const log = async (v: GroupView, text: string) => {
  const key = keyFor(v.row.id, v.row.epoch)!;
  await session.api.call("POST", `/v1/groups/${v.row.id}/activity`, { payload: C.sealText(key, JSON.stringify({ text, at: Date.now() }), G.activityAad(v.row.id)) }).catch(() => {});
};
const myName = () => session.ledger().profile?.name ?? "—";
/** Rp1.000.000 for IDR; other currencies keep 1.000.000 minor units. */
export const withdrawThreshold = (currency: string) => toMinor(currency === "IDR" ? 1_000_000 : 10_000, currency);

export async function contribute(v: GroupView, withdraw: boolean): Promise<boolean> {
  const m = v.row.meta!;
  const f = await dialog(withdraw ? t("Tarik dana", "Withdraw") : t("Tambah kontribusi", "Add contribution"), `${field("amount", `${t("Nominal", "Amount")} (${m.currency})`, "", { required: true, amount: m.currency, hint: withdraw ? t(`Di atas ${formatMinor(withdrawThreshold(m.currency), m.currency)} butuh persetujuan 2 anggota.`, `Above ${formatMinor(withdrawThreshold(m.currency), m.currency)} needs 2 approvals.`) : "" })}${field("note", t("Catatan (opsional)", "Note (optional)"))}`);
  if (!f) return false;
  const value = evaluateAmount(String(f.get("amount")), m.currency); if (!value || value <= 0) { toast(t("Nominal tidak valid.", "Invalid amount.")); return false; }
  const minor = toMinor(value, m.currency); const note = String(f.get("note") ?? "").trim();
  try {
    if (withdraw && minor > withdrawThreshold(m.currency)) {
      const key = keyFor(v.row.id, v.row.epoch)!;
      await session.api.call("POST", `/v1/groups/${v.row.id}/approvals`, { kind: "withdrawal", required: 2, payload: C.sealText(key, JSON.stringify({ amountMinor: minor, note }), G.approvalAad(v.row.id)) });
      await log(v, `${myName()} ${t("meminta penarikan", "requested a withdrawal")}`);
      toast(t("Permintaan penarikan dikirim.", "Withdrawal request sent."));
    } else {
      await pushRecord(v, { id: newId(), vaultId: session.vaultId, kind: withdraw ? "withdrawal" : "contribution", amountMinor: minor, note, at: Date.now(), updatedAt: 0, deletedAt: null });
      await log(v, `${myName()} ${withdraw ? t("menarik dana", "withdrew funds") : t("menambah kontribusi", "added a contribution")}`);
      toast(t("Tersimpan.", "Saved."));
    }
    return true;
  } catch { toast(t("Gagal. Periksa koneksi.", "Failed. Check your connection.")); return false; }
}

export async function vote(v: GroupView, approvalId: string, approve: boolean) {
  await session.api.call("POST", `/v1/groups/${v.row.id}/approvals/${approvalId}/vote`, { vote: approve ? "approve" : "reject" });
  await log(v, `${myName()} ${approve ? t("menyetujui penarikan", "approved a withdrawal") : t("menolak penarikan", "rejected a withdrawal")}`);
}

export async function approveMember(v: GroupView, vaultId: string) {
  const member = v.members.find((m) => m.vaultId === vaultId); const key = keyFor(v.row.id, v.row.epoch); if (!member || !key) return;
  await session.api.call("POST", `/v1/groups/${v.row.id}/members/${vaultId}/approve`, { envelope: G.wrapKey(key, v.row.epoch, member.boxPub, member.kemPub) });
}

export async function createInvite(v: GroupView): Promise<void> {
  const f = await dialog(t("Undang anggota", "Invite a member"), select("role", t("Peran", "Role"), [["member", t("Anggota", "Member")], ["viewer", t("Hanya lihat", "View only")]], "member"), t("Buat tautan", "Create link"));
  if (!f) return;
  const ik = C.randomBytes(32);
  const res = await session.api.call<{ token: string }>("POST", `/v1/groups/${v.row.id}/invites`, { role: String(f.get("role")), maxUses: 10, preview: C.sealText(ik, v.row.meta!.name, G.INVITE_PREVIEW_AAD) });
  const link = `${session.api.base}/invite/${res.token}#${C.b64url(ik)}`;
  await dialog(t("Tautan undangan", "Invite link"), `<p class="muted">${t("Berlaku 7 hari, maks 10 anggota. Kamu tetap yang menyetujui.", "Valid 7 days, max 10 members. You still approve each request.")}</p><div class="field"><input readonly value="${esc(link)}" onfocus="this.select()"></div>`, t("Selesai", "Done"));
}

/**
 * Writes new meta (other fields kept) sealed with the current group key. Owner or admin only, enforced by the server.
 * Throws when there is no key or the request fails; the caller decides what to tell the user.
 */
export async function writeGroupMeta(v: GroupView, patch: Partial<Meta>): Promise<Meta> {
  const key = currentKey(v.row.id, v.row.epoch);
  if (!key || !v.row.meta) throw new Error("group key not available");
  const meta: Meta = { ...v.row.meta, ...patch };
  await session.api.call("PUT", `/v1/groups/${v.row.id}/meta`, { meta: C.sealText(key, JSON.stringify(meta), G.metaAad(v.row.id)) });
  v.row.meta = meta;
  return meta;
}

/** Icon and colour of a shared wallet (owner or admin). Resolves true when saved. */
export async function editGroupAppearance(v: GroupView): Promise<boolean> {
  const m = v.row.meta; if (!m) return false;
  const f = await dialog(t("Ikon dan warna grup", "Group icon and colour"), pickers(m.icon ?? "wallet", m.color ?? ""));
  if (!f) return false;
  const iconKey = String(f.get("icon") ?? "wallet"); const color = String(f.get("color") ?? "");
  try {
    await writeGroupMeta(v, { icon: WALLET_ICONS.includes(iconKey) ? iconKey : "wallet", color: HEX.test(color) ? color : null });
    toast(t("Tersimpan.", "Saved."));
    return true;
  } catch {
    toast(t("Gagal. Periksa koneksi.", "Failed. Check your connection."));
    return false;
  }
}

/**
 * Sends this person's name and photo to every shared wallet they're active in, sealed with that group's key. Returns how
 * many groups accepted it. Groups whose key isn't mirrored here are skipped; the next change sends again.
 */
export async function publishProfile(name: string, photo: string | null): Promise<number> {
  let groups: GroupRow[];
  try { groups = await listGroups(); } catch { return 0; }
  let ok = 0;
  for (const g of groups) {
    if (g.status !== "active") continue;
    const key = currentKey(g.id, g.epoch); if (!key) continue;
    const payload = JSON.stringify(photo ? { name, photo } : { name });
    try {
      await session.api.call("PUT", `/v1/groups/${g.id}/profile`, { profile: C.sealText(key, payload, G.profileAad(g.id)) });
      ok++;
    } catch { /* offline or no access; the next change sends it again */ }
  }
  return ok;
}

void toMajor;
