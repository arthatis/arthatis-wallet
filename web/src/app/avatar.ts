// Avatars (photo or initial) and the profile-photo editor. Photos are encrypted with the rest of the profile; this
// module only turns a picked file into the 256 px square the rest of the app stores.
import { PHOTO_SIDE, centerSquare, fitPhoto, photoSrc } from "./photo";
import { dialog, esc, t, toast } from "./ui";

/** Reads an image file and returns a centered 256 px square JPEG as base64. Throws when it can't be read or is too big. */
export async function photoFromFile(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    const [x, y, side] = centerSquare(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = PHOTO_SIDE; canvas.height = PHOTO_SIDE;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, x, y, side, side, 0, 0, PHOTO_SIDE, PHOTO_SIDE);
    const b64 = fitPhoto((q) => canvas.toDataURL("image/jpeg", q));
    if (!b64) throw new Error("too large");
    return b64;
  } finally {
    bitmap.close();
  }
}

/**
 * Circle avatar: the photo when there is one, else the initial. `color` tints the initial's circle (a group's colour);
 * without it the primary colour is used.
 */
export function avatar(name: string, photo: string | null | undefined, size: "sm" | "md" | "lg" | "xl" = "md", color?: string | null): string {
  const style = color ? ` style="--av:${esc(color)}"` : "";
  const src = photoSrc(photo);
  const initial = esc((name.trim().charAt(0) || "?").toUpperCase());
  return `<span class="av av-${size}"${style}>${src ? `<img src="${src}" alt="">` : initial}</span>`;
}

// Camera glyph for the photo actions (the shared icon set has no camera).
const CAMERA = "M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM9 2 7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9zm3 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5z";
const cameraSvg = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${CAMERA}"/></svg>`;

/** Full-size look at a photo. Click anywhere to close. The stored photo is 256 px, so it enlarges rather than sharpens. */
function openPhotoZoom(photo: string, name: string): void {
  const d = document.createElement("dialog");
  d.className = "photo-zoom";
  d.innerHTML = `<img src="${photoSrc(photo)}" alt="${esc(name)}">`;
  d.addEventListener("click", () => d.close());
  d.addEventListener("close", () => d.remove());
  document.body.append(d);
  d.showModal();
}

/**
 * Change or remove the profile photo. Resolves with the new photo (bare base64), with `null` when the photo is removed,
 * or with `undefined` when cancelled or left unchanged.
 *
 * With a photo: tap it to see it large, tap the camera badge to change it, or remove it. Without one: the initial is
 * plain (tapping it does nothing) and "Add photo" picks the first picture.
 */
export async function avatarDialog(name: string, current: string | null): Promise<string | null | undefined> {
  let photo: string | null = current;
  // What Save will apply: undefined = unchanged, null = removed, a string = the new photo.
  let next: string | null | undefined = undefined;
  const body = `<div class="avatar-edit"><div class="avatar-stage"></div>
    <p class="avatar-name">${esc(name)}</p>
    <div class="avatar-actions"></div>
    <input type="file" accept="image/*" data-file style="display:none"></div>`;
  const f = await dialog(t("Foto profil", "Profile photo"), body, t("Simpan", "Save"), false, (form) => {
    const file = form.querySelector<HTMLInputElement>("[data-file]")!;
    const stage = form.querySelector<HTMLElement>(".avatar-stage")!;
    const actions = form.querySelector<HTMLElement>(".avatar-actions")!;
    const draw = () => {
      stage.innerHTML = photo
        ? `<div class="avatar-wrap"><button type="button" class="avatar-zoom" data-zoom aria-label="${esc(t("Lihat foto", "View photo"))}">${avatar(name, photo, "xl")}</button><button type="button" class="avatar-cam" data-pick aria-label="${esc(t("Ganti foto", "Change photo"))}">${cameraSvg}</button></div>`
        : `<div class="avatar-wrap"><span class="avatar-plain">${avatar(name, null, "xl")}</span></div>`;
      actions.innerHTML = photo
        ? `<button type="button" class="btn text danger" data-remove>${t("Hapus foto", "Remove photo")}</button>`
        : `<button type="button" class="btn tonal" data-pick>${cameraSvg}${t("Tambah foto", "Add photo")}</button>`;
    };
    // One listener for the whole form: the stage and the actions are redrawn after every change.
    form.addEventListener("click", (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>("[data-pick],[data-zoom],[data-remove]");
      if (!el || !form.contains(el)) return;
      if (el.hasAttribute("data-zoom")) { if (photo) openPhotoZoom(photo, name); return; }
      if (el.hasAttribute("data-remove")) { photo = null; next = null; draw(); return; }
      file.click();
    });
    file.addEventListener("change", async () => {
      const picked = file.files?.[0];
      if (!picked) return;
      try {
        const b64 = await photoFromFile(picked);
        photo = b64; next = b64; draw();
      } catch {
        toast(t("Foto tidak bisa dibaca.", "Couldn't read that photo."));
      }
      file.value = "";
    });
    draw();
  });
  return f ? next : undefined;
}
