import { readFileSync } from "node:fs";

/**
 * Every email the server sends, in one look: a green header with Ollie, a white card, an optional code box and
 * button, and a short footer. Table layout with inline styles so Gmail, Outlook and Apple Mail render it the same.
 * Ollie travels as an inline attachment (cid), so it shows on self-hosted servers without a public image URL.
 */

export type Attachment = { filename: string; content: Buffer; cid: string; contentType: string };
export type MailContent = { subject: string; html: string; text: string; attachments: Attachment[] };

const C = {
  primary: "#1B6D35",
  onPrimary: "#FFFFFF",
  page: "#EAEFE7",
  card: "#FFFFFF",
  text: "#181D18",
  muted: "#414941",
  faint: "#6B756B",
  codeBg: "#E3F4E5",
  line: "#C1C9BF",
};
const FONT = "Roboto,'Segoe UI',Helvetica,Arial,sans-serif";
const MONO = "'Roboto Mono',Menlo,Consolas,'Courier New',monospace";

let ollie: Buffer | null = null;
const ollieAttachment = (): Attachment => {
  ollie ??= readFileSync(new URL("../assets/ollie-mail.png", import.meta.url));
  return { filename: "ollie.png", content: ollie, cid: "ollie@arthatis", contentType: "image/png" };
};

export const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

type Layout = {
  subject: string;
  /** Hidden first line most inboxes show next to the subject. */
  preheader: string;
  title: string;
  /** Paragraphs, already escaped HTML. */
  intro: string[];
  code?: { label: string; value: string; size: "short" | "long" };
  button?: { label: string; href: string; hint?: string };
  note?: string;
  footer: string;
  /** Plain-text version, in reading order. */
  text: string[];
};

function layout(m: Layout): MailContent {
  const p = (html: string) => `<p style="margin:0 0 14px;font:400 15px/1.6 ${FONT};color:${C.muted}">${html}</p>`;
  const codeBox = m.code
    ? `<tr><td style="padding:6px 0 18px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.codeBg};border:1px dashed ${C.primary};border-radius:14px">
          <tr><td align="center" style="padding:16px 12px 6px;font:600 11px/1 ${FONT};letter-spacing:1.5px;text-transform:uppercase;color:${C.primary}">${esc(m.code.label)}</td></tr>
          <tr><td align="center" style="padding:4px 12px 18px;font:700 ${m.code.size === "short" ? "34px/1.2" : "18px/1.5"} ${MONO};letter-spacing:${m.code.size === "short" ? "8px" : "0.3px"};color:${C.text};-webkit-user-select:all;user-select:all">${esc(m.code.value)}</td></tr>
        </table>
      </td></tr>`
    : "";
  const button = m.button
    ? `<tr><td align="center" style="padding:4px 0 ${m.button.hint ? "8px" : "18px"}">
        <table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:999px;background:${C.primary}">
          <a href="${esc(m.button.href)}" style="display:inline-block;padding:14px 28px;font:600 15px/1 ${FONT};color:${C.onPrimary};text-decoration:none;border-radius:999px">${esc(m.button.label)}</a>
        </td></tr></table>
      </td></tr>${m.button.hint ? `<tr><td align="center" style="padding:0 0 18px;font:400 12px/1.5 ${FONT};color:${C.faint}">${m.button.hint}</td></tr>` : ""}`
    : "";
  const note = m.note
    ? `<tr><td style="padding:14px 0 0;border-top:1px solid ${C.line};font:400 13px/1.6 ${FONT};color:${C.faint}">${m.note}</td></tr>`
    : "";

  const html = `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(m.subject)}</title></head>
<body style="margin:0;padding:0;background:${C.page}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(m.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page}"><tr><td align="center" style="padding:28px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">
    <tr><td align="center" style="background:${C.primary};border-radius:20px 20px 0 0;padding:26px 24px 18px">
      <img src="cid:ollie@arthatis" width="96" height="96" alt="Ollie" style="display:block;border:0;width:96px;height:96px;margin:0 auto 10px">
      <div style="font:700 17px/1.2 ${FONT};color:${C.onPrimary};letter-spacing:.2px">Arthatis Wallet</div>
    </td></tr>
    <tr><td style="background:${C.card};border-radius:0 0 20px 20px;padding:28px 28px 24px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr><td style="padding:0 0 12px;font:700 22px/1.3 ${FONT};color:${C.text}">${esc(m.title)}</td></tr>
        <tr><td>${m.intro.map(p).join("")}</td></tr>
        ${codeBox}${button}${note}
      </table>
    </td></tr>
    <tr><td align="center" style="padding:18px 16px 0;font:400 12px/1.6 ${FONT};color:${C.faint}">${m.footer}</td></tr>
  </table>
</td></tr></table>
</body></html>`;
  return { subject: m.subject, html, text: m.text.join("\n\n"), attachments: [ollieAttachment()] };
}

const IGNORE = "Kalau bukan kamu yang meminta, abaikan saja email ini. Tidak ada yang berubah.";

export function registerCodeMail(code: string): MailContent {
  return layout({
    subject: "Kode pendaftaran Arthatis Wallet",
    preheader: `Kodemu: ${code}. Berlaku 15 menit.`,
    title: "Satu langkah lagi",
    intro: ["Masukkan kode ini di aplikasi untuk mendaftar di server Arthatis Wallet."],
    code: { label: "Kode pendaftaran", value: code, size: "short" },
    note: "Kode berlaku 15 menit dan hanya bisa dipakai sekali.",
    footer: IGNORE,
    text: ["Kode pendaftaran Arthatis Wallet:", code, "Berlaku 15 menit.", IGNORE],
  });
}

export function emailVerifyMail(code: string): MailContent {
  return layout({
    subject: "Verifikasi email pemulihan Arthatis Wallet",
    preheader: `Kodemu: ${code}. Berlaku 15 menit.`,
    title: "Pastikan ini emailmu",
    intro: ["Kamu menambahkan email ini untuk memulihkan Arthatis Wallet di HP baru. Masukkan kode ini di aplikasi untuk memastikannya."],
    code: { label: "Kode verifikasi", value: code, size: "short" },
    note: "Kode berlaku 15 menit. Email ini hanya dipakai untuk mengirim kode pemulihan, tidak untuk promosi.",
    footer: IGNORE,
    text: ["Kode verifikasi email pemulihan Arthatis Wallet:", code, "Berlaku 15 menit.", IGNORE],
  });
}

export function recoveryMail(code: string, link: string): MailContent {
  return layout({
    subject: "Pulihkan Arthatis Wallet",
    preheader: `Kode pemulihanmu: ${code}`,
    title: "Pulihkan akunmu",
    intro: ["Salin kode ini ke layar <b>Pulihkan akun</b> di aplikasi, atau buka email ini di HP barumu lalu ketuk tombol di bawah."],
    code: { label: "Kode pemulihan", value: code, size: "long" },
    button: { label: "Buka di aplikasi", href: link },
    note: "Kode berlaku 15 menit dan hanya bisa dipakai sekali. Untuk membuka datamu, kamu tetap butuh <b>recovery key</b>.",
    footer: IGNORE,
    text: ["Kode pemulihan Arthatis Wallet:", code, `Atau buka di HP: ${link}`, "Berlaku 15 menit. Kamu tetap butuh recovery key untuk membuka data.", IGNORE],
  });
}

export function contactMail(m: { name: string; email: string; message: string }): MailContent {
  return layout({
    subject: `Kontak Arthatis dari ${m.name}`,
    preheader: m.message.slice(0, 90),
    title: "Pesan baru",
    intro: [`Dari <b>${esc(m.name)}</b> &lt;<a href="mailto:${esc(m.email)}" style="color:${C.primary}">${esc(m.email)}</a>&gt;`,
      `<span style="display:block;padding:14px 16px;border-left:3px solid ${C.primary};background:${C.page};border-radius:0 10px 10px 0;color:${C.text}">${esc(m.message).replace(/\n/g, "<br>")}</span>`],
    button: { label: "Balas", href: `mailto:${m.email}` },
    footer: "Dikirim dari formulir kontak Arthatis.",
    text: [`Dari ${m.name} <${m.email}>`, m.message],
  });
}

const dateId = (ms: number) => new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" }).format(new Date(ms));
const daysLeft = (ms: number, now: number) => Math.max(1, Math.ceil((ms - now) / 86_400_000));
const OPEN_APP = "Kamu juga bisa memperpanjang dari aplikasi: Pengaturan → Keamanan → Perpanjang.";

/** Sent 7 days and 1 day before the paid-until date. */
export function expiryReminderMail(until: number, graceDays: number, payLink: string | null, now: number): MailContent {
  const date = dateId(until);
  const days = daysLeft(until, now);
  return layout({
    subject: days <= 1 ? "Masa aktif Arthatis Wallet berakhir besok" : `Masa aktif Arthatis Wallet berakhir ${date}`,
    preheader: `Perpanjang sebelum ${date} supaya sinkron tetap jalan.`,
    title: days <= 1 ? "Masa aktifmu berakhir besok" : `Masa aktifmu tinggal ${days} hari`,
    intro: [
      `Akses sinkron Arthatis Wallet-mu aktif sampai <b>${esc(date)}</b>. Perpanjang sebelum tanggal itu supaya HP dan web tetap tersinkron.`,
      `Kalau terlambat, sinkron masih berjalan ${graceDays} hari lagi, lalu berhenti sampai kamu membayar. Data di HP tetap aman.`,
    ],
    button: payLink ? { label: "Perpanjang sekarang", href: payLink } : undefined,
    note: OPEN_APP,
    footer: "Email ini dikirim karena kamu memakai email pemulihan di Arthatis Wallet.",
    text: [`Akses sinkron Arthatis Wallet-mu aktif sampai ${date}.`, payLink ? `Perpanjang: ${payLink}` : OPEN_APP, `Kalau terlambat, sinkron masih berjalan ${graceDays} hari lagi.`],
  });
}

/** Sent 30 days and 7 days before a lapsed vault's data is deleted from the server. */
export function deletionWarningMail(deleteAt: number, payLink: string | null): MailContent {
  const date = dateId(deleteAt);
  return layout({
    subject: `Data Arthatis Wallet di server akan dihapus ${date}`,
    preheader: `Perpanjang sebelum ${date} supaya data di server tidak dihapus.`,
    title: "Data di server akan dihapus",
    intro: [
      `Masa aktifmu sudah berakhir, jadi sinkron berhenti. Data terenkripsimu di server akan <b>dihapus pada ${esc(date)}</b> kalau belum diperpanjang.`,
      "Data di HP-mu tidak ikut terhapus. Kalau kamu perpanjang sebelum tanggal itu, semuanya kembali tersinkron seperti biasa.",
    ],
    button: payLink ? { label: "Perpanjang sekarang", href: payLink } : undefined,
    note: `${OPEN_APP} Untuk berjaga-jaga, kamu bisa mengekspor data dari HP (Data & backup).`,
    footer: "Email ini dikirim karena kamu memakai email pemulihan di Arthatis Wallet.",
    text: [`Data Arthatis Wallet-mu di server akan dihapus pada ${date} kalau belum diperpanjang.`, payLink ? `Perpanjang: ${payLink}` : OPEN_APP, "Data di HP tidak ikut terhapus."],
  });
}
