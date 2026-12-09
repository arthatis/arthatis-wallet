// Demo build (PUBLIC_DEMO=1, `npm run build:demo`): the real web app with sample data, embedded on the Arthatis landing.
// View only: no network, no IndexedDB, and every action that would change something shows a toast instead.
// In a normal build __DEMO__ is the literal `false`, so this code and the sample data are dropped from the bundle.
import type { GroupRow, GroupView } from "./bareng";
import { DEMO_GROUPS, DEMO_ME, groupCollectedRp, type DemoGroup } from "./demo-data";
import { toMinor } from "./model";
import { t, toast } from "./ui";

declare const __DEMO__: boolean | undefined;
export const DEMO: boolean = typeof __DEMO__ !== "undefined" && __DEMO__ === true;

const DAY = 86_400_000;

/** Actions that only look around: navigation, filters, opening a shared wallet, theme and language. */
const ALLOWED = new Set(["go", "filter", "open-group", "back-groups", "open-wallet", "back-wallets", "reload-groups", "cat-toggle", "cat-tab", "theme", "lang"]);

export const demoLocked = () => toast(t("Mode demo: hanya lihat. Unduh aplikasinya untuk mencoba semuanya.", "Demo mode: view only. Get the app to try everything."));

/** Blocks every action outside ALLOWED before the app's own click handler sees it. */
export function installDemoGuard(root: HTMLElement) {
  root.addEventListener("click", (e) => {
    const target = e.target as HTMLElement;
    const act = target.closest<HTMLElement>("[data-act]")?.dataset.act;
    const control = target.closest("input[type=checkbox], input[type=file], select, label.row");
    if ((act && !ALLOWED.has(act)) || control) { e.preventDefault(); e.stopImmediatePropagation(); demoLocked(); }
  }, true);
  root.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.target as HTMLElement).id === "chat-in") { e.preventDefault(); e.stopImmediatePropagation(); demoLocked(); }
  }, true);
}

const meta = (g: DemoGroup) => ({
  name: g.name, kind: g.kind, currency: "IDR", targetMinor: g.targetRp ? toMinor(g.targetRp, "IDR") : null,
  targetDay: g.targetInDays ? Math.floor((Date.now() + g.targetInDays * DAY) / DAY) : null, icon: g.icon, color: g.color,
});
const activeMembers = (g: DemoGroup) => g.members.filter((m) => m.status === "active");

export const demoGroupRows = (): GroupRow[] => DEMO_GROUPS.map((g) => ({
  id: g.id, role: g.role, status: "active", epoch: 1, memberCount: activeMembers(g).length, meta: meta(g),
  preview: activeMembers(g).map((m) => ({ name: m.name, photo: null })), total: toMinor(groupCollectedRp(g), "IDR"),
}));

export function demoGroupView(id: string): GroupView {
  const g = DEMO_GROUPS.find((x) => x.id === id) ?? DEMO_GROUPS[0]!;
  const now = Date.now();
  return {
    row: demoGroupRows().find((r) => r.id === g.id)!,
    members: g.members.map((m) => ({ vaultId: m.id, role: m.role, status: m.status, name: m.name, photo: null, boxPub: new Uint8Array(), kemPub: new Uint8Array() })),
    contributions: g.contributions.map((c, i) => ({ id: `${g.id}-c${i}`, vaultId: c.member, kind: c.withdrawal ? "withdrawal" as const : "contribution" as const, amountMinor: toMinor(c.rp, "IDR"), note: c.note ?? "", at: now - c.daysAgo * DAY, updatedAt: 0, deletedAt: null })),
    approvals: g.approvals.map((a) => ({ id: a.id, status: "pending", required: a.required, approvals: a.approvals, amountMinor: toMinor(a.rp, "IDR"), note: a.note })),
    activity: g.activity.map((a) => ({ text: a.text, at: now - a.daysAgo * DAY })).reverse(),
    locked: false,
  };
}

export { DEMO_ME };
