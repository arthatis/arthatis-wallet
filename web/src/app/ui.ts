import type { CategoryIcon } from "./categories";
// Tiny rendering helpers. No framework: pages return HTML strings, `on()` wires delegated events.
/** A file under public/, honouring the build base (the demo build lives under /wallet/demo/). */
export const asset = (path: string) => `${import.meta.env.BASE_URL.replace(/\/?$/, "/")}${path}`;
export const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export type Lang = "id" | "en";
export const lang = (): Lang => (localStorage.getItem("lang") === "en" ? "en" : "id");
export const t = (id: string, en: string) => (lang() === "en" ? en : id);
export const setLang = (l: Lang) => { localStorage.setItem("lang", l); document.documentElement.lang = l; };

declare const __DEMO__: boolean | undefined;
/** The demo build sits on the (light) landing page, so it starts light; the app itself follows the system. */
const DEFAULT_THEME = typeof __DEMO__ !== "undefined" && __DEMO__ ? "light" : "system";
export function applyTheme() {
  const choice = localStorage.getItem("theme") ?? DEFAULT_THEME;
  const dark = choice === "dark" || (choice === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}
export const theme = () => localStorage.getItem("theme") ?? DEFAULT_THEME;
export const setTheme = (v: string) => { localStorage.setItem("theme", v); applyTheme(); };

const P: Record<string, string> = {
  download: "M5 20h14v-2H5v2zM19 9h-4V3H9v6H5l7 7 7-7z",
  dashboard: "M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z",
  tx: "M19.5 3.5 18 2l-1.5 1.5L15 2l-1.5 1.5L12 2l-1.5 1.5L9 2 7.5 3.5 6 2v14H3v3c0 1.66 1.34 3 3 3h12c1.66 0 3-1.34 3-3V2l-1.5 1.5zM19 19c0 .55-.45 1-1 1s-1-.45-1-1v-3H8V5h11v14z",
  wallet: "M21 18v1c0 1.1-.9 2-2 2H5c-1.11 0-2-.9-2-2V5c0-1.1.89-2 2-2h14c1.1 0 2 .9 2 2v1h-9c-1.11 0-2 .9-2 2v8c0 1.1.89 2 2 2h9zm-9-2h10V8H12v8zm4-2.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z",
  groups: "M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z",
  chart: "M5 9.2h3V19H5V9.2zM10.6 5h2.8v14h-2.8V5zm5.6 8H19v6h-2.8v-6z",
  ai: "m19 9 1.25-2.75L23 5l-2.75-1.25L19 1l-1.25 2.75L15 5l2.75 1.25L19 9zm-7.5.5L9 4 6.5 9.5 1 12l5.5 2.5L9 20l2.5-5.5L17 12l-5.5-2.5zM19 15l-1.25 2.75L15 19l2.75 1.25L19 23l1.25-2.75L23 19l-2.75-1.25L19 15z",
  data: "M2 20h20v-4H2v4zm2-3h2v2H4v-2zM2 4v4h20V4H2zm4 3H4V5h2v2zm-4 7h20v-4H2v4zm2-3h2v2H4v-2z",
  settings: "M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.49.49 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z",
  add: "M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z",
  del: "M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z",
  edit: "M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a.996.996 0 0 0 0-1.41l-2.34-2.34a.996.996 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z",
  swap: "M6.99 11 3 15l3.99 4v-3H14v-2H6.99v-3zM21 9l-3.99-4v3H10v2h7.01v3L21 9z",
  food: "M11 9H9V2H7v7H5V2H3v7c0 2.12 1.66 3.84 3.75 3.97V22h2.5v-9.03C11.34 12.84 13 11.12 13 9V2h-2v7zm5-3v8h2.5v8H21V2c-2.76 0-5 2.24-5 4z",
  cat: "M12 2 2 7l10 5 10-5-10-5zm0 13L2 10v2l10 5 10-5v-2l-10 5z",
  lock: "M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z",
  search: "M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z",
  visibility: "M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z",
  visibilityOff: "M12 7c2.76 0 5 2.24 5 5 0 .65-.13 1.26-.36 1.83l2.92 2.92c1.51-1.26 2.7-2.89 3.43-4.75-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7zM2 4.27l2.28 2.28.46.46C3.08 8.3 1.78 10.02 1 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84l.42.42L19.73 22 21 20.73 3.27 3 2 4.27zM7.53 9.8l1.55 1.55c-.05.21-.08.43-.08.65 0 1.66 1.34 3 3 3 .22 0 .44-.03.65-.08l1.55 1.55c-.67.33-1.41.53-2.2.53-2.76 0-5-2.24-5-5 0-.79.2-1.53.53-2.2zm4.31-.78 3.15 3.15.02-.16c0-1.66-1.34-3-3-3l-.17.01z",
  logout: "m17 7-1.41 1.41L18.17 11H8v2h10.17l-2.58 2.58L17 17l5-5-5-5zM4 5h8V3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h8v-2H4V5z",
  wi_bank: "M4 10v7h3v-7H4zm6 0v7h3v-7h-3zM2 22h19v-3H2v3zm14-12v7h3v-7h-3zm-4.5-9L2 6v2h19V6l-9.5-5z",
  wi_cash: "M19 14V6c0-1.1-.9-2-2-2H3c-1.1 0-2 .9-2 2v8c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zm-9-1c-1.66 0-3-1.34-3-3s1.34-3 3-3 3 1.34 3 3-1.34 3-3 3zm13-6v11c0 1.1-.9 2-2 2H4v-2h17V7h2z",
  wi_phone: "M17 1.01 7 1c-1.1 0-2 .9-2 2v18c0 1.1.9 2 2 2h10c1.1 0 2-.9 2-2V3c0-1.1-.9-1.99-2-1.99zM17 19H7V5h10v14z",
  wi_card: "M20 4H4c-1.11 0-1.99.89-1.99 2L2 18c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V6c0-1.11-.89-2-2-2zm0 14H4v-6h16v6zm0-10H4V6h16v2z",
  wi_savings: "M19.83 7.5l-2.27-2.27c.07-.42.18-.81.32-1.15.1-.25.03-.54-.17-.72-.2-.18-.5-.2-.73-.07-.88.5-1.68 1.2-2.37 2.1C13.7 5.1 12.9 5 12 5 8.13 5 5 7.69 5 11c0 1.7.83 3.23 2.16 4.33L6.5 19h4v-1.5h3V19h4l-.67-3.67C18.17 14.23 19 12.7 19 11c0-.35-.04-.7-.1-1.03L21 9.5V7.5h-1.17zM15 11.25a1 1 0 1 1 0-2 1 1 0 0 1 0 2z",
  wi_trending: "m16 6 2.29 2.29-4.88 4.88-4-4L2 16.59 3.41 18l6-6 4 4 6.3-6.29L22 12V6z",
  wi_gift: "M20 6h-2.18c.11-.31.18-.65.18-1 0-1.66-1.34-3-3-3-1.05 0-1.96.54-2.5 1.35l-.5.67-.5-.68C10.96 2.54 10.05 2 9 2 7.34 2 6 3.34 6 5c0 .35.07.69.18 1H4c-1.11 0-1.99.89-1.99 2L2 19c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V8c0-1.11-.89-2-2-2zm-5-2c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zM9 4c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zm11 15H4v-2h16v2zm0-5H4V8h5.08L7 10.83 8.62 12 11 8.76l1-1.36 1 1.36L15.38 12 17 10.83 14.92 8H20v6z",
  wi_home: "M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z",
  wi_car: "M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z",
  wi_shopping: "M18 6h-2c0-2.21-1.79-4-4-4S8 3.79 8 6H6c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm-8 4c0 .55-.45 1-1 1s-1-.45-1-1V8h2v2zm2-6c1.1 0 2 .9 2 2h-4c0-1.1.9-2 2-2zm4 6c0 .55-.45 1-1 1s-1-.45-1-1V8h2v2z",
  wi_coin: "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm.31-8.86c-1.77-.45-2.34-.94-2.34-1.67 0-.84.79-1.43 2.1-1.43 1.38 0 1.9.66 1.94 1.64h1.71c-.05-1.34-.87-2.57-2.49-2.97V5H10.9v1.69c-1.51.32-2.72 1.3-2.72 2.81 0 1.79 1.49 2.69 3.66 3.21 1.95.46 2.34 1.15 2.34 1.87 0 .53-.39 1.39-2.1 1.39-1.6 0-2.23-.72-2.32-1.64H8.04c.1 1.7 1.36 2.66 2.86 2.97V19h2.34v-1.67c1.52-.29 2.72-1.16 2.73-2.77-.01-2.2-1.9-2.96-3.66-3.42z",
  send: "M2.01 21 23 12 2.01 3 2 10l15 2-15 2z",
  bolt: "M7 2v11h3v9l7-12h-4l4-8z",
  movie: "M18 4l2 4h-3l-2-4h-2l2 4h-4l-2-4H8l2 4H7L5 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V4h-4z",
  heart: "M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z",
};
P.chev = "M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6z";
P.drag = "M11 18c0 1.1-.9 2-2 2s-2-.9-2-2 .9-2 2-2 2 .9 2 2zm-2-8c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0-6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm6 4c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z";
P.reorder = "M16 17.01V10h-2v7.01h-3L15 21l4-3.99h-3zM9 3 5 6.99h3V14h2V6.99h3L9 3z";
// Category glyphs added with the reviewed defaults (9 Dec 2026); same meanings as the phone's categoryIconOf().
P.work = "M20 6h-4V4c0-1.11-.89-2-2-2h-4c-1.11 0-2 .89-2 2v2H4c-1.11 0-1.99.89-1.99 2L2 19c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V8c0-1.11-.89-2-2-2zm-6 0h-4V4h4v2z";
P.store = "M20 4H4v2h16V4zm1 10v-2l-1-5H4l-1 5v2h1v6h10v-6h4v6h2v-6h1zm-9 4H6v-4h6v4z";
P.school = "M5 13.18v4L12 21l7-3.82v-4L12 17l-7-3.82zM12 3 1 9l11 6 9-4.91V17h2V9L12 3z";
P.refund = "M12 5V1L7 6l5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z";
P.loan = "M11.8 10.9c-2.27-.59-3-1.2-3-2.15 0-1.09 1.01-1.85 2.7-1.85 1.78 0 2.44.85 2.5 2.1h2.21c-.07-1.72-1.12-3.3-3.21-3.81V3h-3v2.16c-1.94.42-3.5 1.68-3.5 3.61 0 2.31 1.91 3.46 4.7 4.13 2.5.6 3 1.48 3 2.41 0 .69-.49 1.79-2.7 1.79-2.06 0-2.87-.92-2.98-2.1h-2.2c.12 2.19 1.76 3.42 3.68 3.83V21h3v-2.15c1.95-.37 3.5-1.5 3.5-3.55 0-2.84-2.43-3.81-4.7-4.4z";
P.topup = "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm5 11h-4v4h-2v-4H7v-2h4V7h2v4h4v2z";
export const icon = (name: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${P[name] ?? P.cat}"/></svg>`;
/** Empty list: Ollie in a pose with one line. `compact` for a small list inside a card. Full width inside a grid. */
export const emptyState = (pose: "wave" | "happy-coin" | "thinking" | "sleepy" | "worried" | "mail", text: string, compact = false) =>
  `<div class="empty${compact ? " compact" : ""}"><img src="${asset(`design/${pose}.png`)}" alt=""><p class="muted">${esc(text)}</p></div>`;
/** Drawing for a category icon name (categories.ts CATEGORY_ICONS). Same meanings as the phone's categoryIcon(). */
const CATEGORY_GLYPH: Record<CategoryIcon, string> = {
  food: "food", shopping: "wi_shopping", bills: "bolt", transport: "wi_car", entertainment: "movie", home: "wi_home",
  health: "heart", credit: "wi_card", savings: "wi_savings", gift: "wi_gift", cash: "wi_cash", transfer: "swap",
  work: "work", store: "store", trending: "wi_trending", school: "school", refund: "refund", loan: "loan", bank: "wi_bank", topup: "topup",
};
export const categoryIcon = (name: CategoryIcon) => icon(CATEGORY_GLYPH[name]);

export const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel);
export const $$ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => [...root.querySelectorAll<T>(sel)];

/** Delegated click handling: `<button data-act="save" data-id="1">` → handlers.save("1", el). */
export function onAct(root: HTMLElement, handlers: Record<string, (el: HTMLElement) => void>) {
  root.addEventListener("click", (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-act]");
    if (el && root.contains(el)) { const h = handlers[el.dataset.act!]; if (h) { e.preventDefault(); h(el); } }
  });
}

export function toast(message: string) {
  document.querySelector(".toast")?.remove();
  const el = Object.assign(document.createElement("div"), { className: "toast", textContent: message, role: "status" });
  document.body.append(el); setTimeout(() => el.remove(), 3200);
}

/** Opens a modal form. Resolves with the form data, or null when cancelled. */
/** `mount` runs once the form is in the DOM and before it is shown, for fields that need live wiring. */
export function dialog(title: string, body: string, ok = t("Simpan", "Save"), danger = false, mount?: (form: HTMLFormElement) => void): Promise<FormData | null> {
  return new Promise((resolve) => {
    const d = document.createElement("dialog");
    d.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2>${body}<div class="actions"><button type="button" class="btn text" data-x>${t("Batal", "Cancel")}</button><button class="btn${danger ? " danger" : ""}" value="ok">${esc(ok)}</button></div></form>`;
    document.body.append(d);
    let result: FormData | null = null;
    d.querySelector("form")!.addEventListener("submit", () => { result = new FormData(d.querySelector("form")!); });
    d.querySelector("[data-x]")!.addEventListener("click", () => d.close());
    d.addEventListener("close", () => { d.remove(); resolve(result); });
    mount?.(d.querySelector("form")!);
    d.showModal();
  });
}

/**
 * Text field. `secret`: a password-style field that shows the stored value masked (never an empty box when something
 * is saved), with an eye button to reveal it. Editing it replaces the stored value.
 */
export const field = (name: string, label: string, value = "", opts: { type?: string; hint?: string; placeholder?: string; required?: boolean; amount?: string; secret?: boolean } = {}) => {
  const input = `<input id="f-${name}" name="${name}" ${opts.amount ? `data-amount="${esc(opts.amount)}" inputmode="decimal"` : ""} type="${opts.secret ? "password" : opts.type ?? "text"}" value="${esc(value)}" placeholder="${esc(opts.placeholder ?? "")}" ${opts.required ? "required" : ""} autocomplete="off"${opts.secret ? ' spellcheck="false"' : ""}>`;
  const control = opts.secret
    ? `<span class="secret">${input}<button type="button" class="secret-eye" aria-label="${esc(lang() === "en" ? "Show" : "Tampilkan")}" aria-pressed="false">${icon("visibility")}</button></span>`
    : input;
  return `<div class="field"><label for="f-${name}">${esc(label)}</label>${control}${opts.hint ? `<span class="hint">${esc(opts.hint)}</span>` : ""}</div>`;
};

/** Eye buttons of secret fields: one listener for the whole document (fields are re-rendered as HTML strings). */
if (typeof document !== "undefined") document.addEventListener("click", (e) => {
  const eye = (e.target as HTMLElement).closest<HTMLButtonElement>(".secret-eye");
  if (!eye) return;
  const input = eye.previousElementSibling as HTMLInputElement;
  const show = input.type === "password";
  input.type = show ? "text" : "password";
  eye.setAttribute("aria-pressed", String(show));
  eye.setAttribute("aria-label", lang() === "en" ? (show ? "Hide" : "Show") : (show ? "Sembunyikan" : "Tampilkan"));
  eye.innerHTML = icon(show ? "visibilityOff" : "visibility");
});

export const select = (name: string, label: string, options: [string, string][], value = "") =>
  `<div class="field"><label for="f-${name}">${esc(label)}</label><select id="f-${name}" name="${name}">${options.map(([v, l]) => `<option value="${esc(v)}" ${v === value ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></div>`;

export const confirmDialog = async (title: string, body: string, ok: string) => (await dialog(title, `<p class="muted">${esc(body)}</p>`, ok, true)) !== null;

export function download(name: string, data: BlobPart, type = "application/octet-stream") {
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([data], { type })), download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** Live thousands separators in `[data-amount]` inputs, keeping the caret on the same digit. */
export function bindAmountInputs(groupAmount: (raw: string, currency: string) => string) {
  document.addEventListener("input", (e) => {
    const el = e.target as HTMLInputElement;
    if (!(el instanceof HTMLInputElement) || !el.dataset.amount) return;
    const cur = el.dataset.amount; const group = groupAmount("1000", cur).replace(/\d/g, "")[0] ?? ",";
    const caret = el.selectionStart ?? el.value.length;
    const significant = el.value.slice(0, caret).split(group).join("").length;
    const next = groupAmount(el.value.split(group).join(""), cur);
    if (next === el.value) return;
    el.value = next;
    let seen = 0; let pos = 0;
    while (pos < next.length && seen < significant) { if (next[pos] !== group) seen++; pos++; }
    el.setSelectionRange(pos, pos);
  });
}

/** After a render: every `.amt` that overflows its box switches to its compact form (and back when there is room). */
export function fitAmounts(root: ParentNode = document) {
  root.querySelectorAll<HTMLElement>(".amt[data-compact]").forEach((el) => {
    el.textContent = el.dataset.full ?? el.textContent;
    if (el.scrollWidth > el.clientWidth + 1) el.textContent = el.dataset.compact ?? el.textContent;
  });
}
