// Komentar section: sends the form to /api/komentar (worker/index.ts) and lists the published comments.
// Images are shrunk in the browser before upload (avatar 256px square, photo up to 1600px), so uploads stay small.

type Comment = { id: number; name: string; body: string; createdAt: number; avatar: string | null; photo: string | null };

const API = "/api/komentar";
const BODY_MAX = 1000;
const localPreview = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);

// draws the image onto a canvas at most `max` px on its long side (or a centred square) and encodes it
async function shrink(file: File, max: number, square: boolean, quality: number): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const side = Math.min(bmp.width, bmp.height);
  const sw = square ? side : bmp.width;
  const sh = square ? side : bmp.height;
  const scale = Math.min(1, max / Math.max(sw, sh));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(sw * scale);
  canvas.height = Math.round(sh * scale);
  canvas.getContext("2d")!.drawImage(bmp, (bmp.width - sw) / 2, (bmp.height - sh) / 2, sw, sh, 0, 0, canvas.width, canvas.height);
  bmp.close();
  const encode = (type: string) => new Promise<Blob | null>((ok) => canvas.toBlob(ok, type, quality));
  // browsers that cannot write WebP hand back PNG; JPEG is smaller then
  const webp = await encode("image/webp");
  const blob = webp?.type === "image/webp" ? webp : await encode("image/jpeg");
  if (!blob) throw new Error("encode");
  return blob;
}

async function shrinkPhoto(file: File) {
  let blob = await shrink(file, 1600, false, 0.82);
  if (blob.size > 900 * 1024) blob = await shrink(file, 1200, false, 0.72);
  return blob;
}

const rtf = new Intl.RelativeTimeFormat("id", { numeric: "auto" });
const dateFmt = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric" });
function when(seconds: number) {
  const diff = seconds - Date.now() / 1000;
  const abs = Math.abs(diff);
  if (abs < 60) return "baru saja";
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  if (abs < 7 * 86400) return rtf.format(Math.round(diff / 86400), "day");
  return dateFmt.format(seconds * 1000);
}

export function initComments(root: HTMLElement) {
  const form = root.querySelector<HTMLFormElement>("[data-comment-form]")!;
  const nameInput = form.elements.namedItem("name") as HTMLInputElement;
  const bodyInput = form.elements.namedItem("body") as HTMLTextAreaElement;
  const avatarInput = form.querySelector<HTMLInputElement>("[data-avatar-input]")!;
  const avatarPreview = form.querySelector<HTMLImageElement>("[data-avatar-preview]")!;
  const avatarIcon = form.querySelector<SVGElement>("[data-avatar-icon]")!;
  const photoInput = form.querySelector<HTMLInputElement>("[data-photo-input]")!;
  const photoChip = form.querySelector<HTMLElement>("[data-photo-chip]")!;
  const photoPreview = form.querySelector<HTMLImageElement>("[data-photo-preview]")!;
  const photoName = form.querySelector<HTMLElement>("[data-photo-name]")!;
  const submit = form.querySelector<HTMLButtonElement>("[data-comment-submit]")!;
  const status = form.querySelector<HTMLElement>("[data-comment-status]")!;
  const counter = form.querySelector<HTMLElement>("[data-body-count]")!;

  const list = root.querySelector<HTMLUListElement>("[data-comment-list]")!;
  const template = root.querySelector<HTMLTemplateElement>("[data-comment-template]")!;
  const empty = root.querySelector<HTMLElement>("[data-comment-empty]")!;
  const loadError = root.querySelector<HTMLElement>("[data-comment-error]")!;
  const more = root.querySelector<HTMLButtonElement>("[data-comment-more]")!;
  const dialog = root.querySelector<HTMLDialogElement>("[data-comment-dialog]")!;
  const dialogImg = root.querySelector<HTMLImageElement>("[data-comment-dialog-img]")!;

  let avatar: Blob | null = null;
  let photo: Blob | null = null;
  const urls: Record<"avatar" | "photo", string | null> = { avatar: null, photo: null };
  const preview = (kind: "avatar" | "photo", blob: Blob | null) => {
    if (urls[kind]) URL.revokeObjectURL(urls[kind]!);
    urls[kind] = blob ? URL.createObjectURL(blob) : null;
    return urls[kind] ?? "";
  };

  const say = (text: string, tone: "ok" | "error" | "info" = "info") => {
    status.textContent = text;
    status.className = `mt-4 min-h-[1.25rem] text-sm ${tone === "error" ? "text-[#d14b4b]" : tone === "ok" ? "text-accent" : "text-ink/55"}`;
  };

  // ---- form ----
  const updateCount = () => { counter.textContent = `${bodyInput.value.length}/${BODY_MAX}`; };
  bodyInput.addEventListener("input", updateCount);
  [nameInput, bodyInput].forEach((el) => el.addEventListener("input", () => el.removeAttribute("aria-invalid")));

  avatarInput.addEventListener("change", async () => {
    const file = avatarInput.files?.[0];
    avatarInput.value = "";
    if (!file) return;
    try {
      avatar = await shrink(file, 256, true, 0.85);
      avatarPreview.src = preview("avatar", avatar);
      avatarPreview.classList.remove("hidden");
      avatarIcon.classList.add("hidden");
    } catch { say("Foto profil tidak bisa dibaca. Coba gambar JPG atau PNG lain.", "error"); }
  });

  photoInput.addEventListener("change", async () => {
    const file = photoInput.files?.[0];
    photoInput.value = "";
    if (!file) return;
    try {
      photo = await shrinkPhoto(file);
      photoPreview.src = preview("photo", photo);
      photoName.textContent = file.name;
      photoChip.hidden = false;
    } catch { say("Foto tidak bisa dibaca. Coba gambar JPG atau PNG lain.", "error"); }
  });
  form.querySelector("[data-photo-remove]")!.addEventListener("click", () => {
    photo = null;
    preview("photo", null);
    photoChip.hidden = true;
  });

  const resetForm = () => {
    form.reset();
    avatar = photo = null;
    preview("avatar", null);
    preview("photo", null);
    avatarPreview.classList.add("hidden");
    avatarIcon.classList.remove("hidden");
    photoChip.hidden = true;
    updateCount();
  };

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = nameInput.value.trim();
    const body = bodyInput.value.trim();
    if (name.length < 2) { nameInput.setAttribute("aria-invalid", "true"); nameInput.focus(); return say("Isi nama minimal 2 karakter.", "error"); }
    if (body.length < 2) { bodyInput.setAttribute("aria-invalid", "true"); bodyInput.focus(); return say("Tulis komentar dulu, ya.", "error"); }

    const data = new FormData();
    data.set("name", name);
    data.set("body", body);
    data.set("website", (form.elements.namedItem("website") as HTMLInputElement).value);
    if (avatar) data.set("avatar", avatar, "avatar");
    if (photo) data.set("photo", photo, "photo");

    submit.disabled = true;
    say("Mengirim…");
    try {
      const res = await fetch(API, { method: "POST", body: data });
      const out = await res.json().catch(() => ({}));
      if (localPreview && (res.status === 404 || !res.headers.get("content-type")?.includes("application/json"))) {
        throw new Error("Komentar belum aktif di preview statis. Gunakan server Worker untuk mengujinya.");
      }
      if (!res.ok) throw new Error(out.error || "Komentar gagal dikirim. Coba lagi.");
      // A static server may return an HTML page with HTTP 200; this is not a
      // successful submission. Never clear the form unless the API confirms it.
      if (!out.comment || typeof out.comment.id !== "number") throw new Error("Server belum mengonfirmasi komentar. Coba lagi.");
      empty.hidden = true;
      list.prepend(card(out.comment, true));
      total += 1;
      showTotal();
      resetForm();
      say("Terima kasih! Komentarmu sudah tampil di bawah.", "ok");
    } catch (err) {
      say(err instanceof Error && err.message !== "Failed to fetch" ? err.message : "Tidak bisa terhubung. Periksa koneksi lalu coba lagi.", "error");
    } finally {
      submit.disabled = false;
    }
  });

  // ---- list ----
  const totalEl = root.querySelector<HTMLElement>("[data-comment-total]")!;
  let total = 0;
  let moreLeft = false;
  const showTotal = () => { totalEl.textContent = total ? `${total}${moreLeft ? "+" : ""} komentar` : ""; };

  function card(c: Comment, fresh = false) {
    const li = template.content.firstElementChild!.cloneNode(true) as HTMLLIElement;
    if (fresh) li.classList.add("is-new");
    const av = li.querySelector<HTMLElement>("[data-c-avatar]")!;
    if (c.avatar) {
      const img = document.createElement("img");
      img.src = c.avatar; img.alt = ""; img.loading = "lazy"; img.className = "size-full object-cover";
      av.append(img);
    } else av.textContent = [...c.name][0]?.toUpperCase() ?? "?";
    li.querySelector("[data-c-name]")!.textContent = c.name;
    const date = li.querySelector<HTMLElement>("[data-c-date]")!;
    date.textContent = when(c.createdAt);
    date.title = new Date(c.createdAt * 1000).toLocaleString("id-ID");
    li.querySelector("[data-c-body]")!.textContent = c.body;
    if (c.photo) {
      const btn = document.createElement("button");
      btn.type = "button"; btn.className = "comment-photo"; btn.setAttribute("aria-label", `Perbesar foto dari ${c.name}`);
      const img = document.createElement("img");
      img.src = c.photo; img.alt = `Foto dari ${c.name}`; img.loading = "lazy";
      btn.append(img);
      btn.addEventListener("click", () => { dialogImg.src = c.photo!; dialogImg.alt = img.alt; dialog.showModal(); });
      li.append(btn);
    }
    return li;
  }

  let oldest: number | null = null;
  let loading = false;
  async function load() {
    if (loading) return;
    loading = true;
    more.disabled = true;
    try {
      const res = await fetch(oldest ? `${API}?before=${oldest}` : API);
      if (!res.ok) throw new Error();
      const { comments, more: hasMore } = (await res.json()) as { comments: Comment[]; more: boolean };
      comments.forEach((c) => list.append(card(c)));
      if (comments.length) oldest = comments[comments.length - 1].id;
      total += comments.length;
      moreLeft = hasMore;
      more.hidden = !hasMore;
      empty.hidden = list.children.length > 0;
      loadError.hidden = true;
      showTotal();
    } catch {
      if (localPreview) loadError.textContent = "Komentar tidak tersedia di preview statis. Gunakan server Worker untuk pengujian.";
      loadError.hidden = list.children.length > 0;
    } finally {
      loading = false;
      more.disabled = false;
    }
  }
  more.addEventListener("click", load);

  // fetch the list only when the section comes near, not on every page load
  const io = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) { io.disconnect(); load(); }
  }, { rootMargin: "800px 0px" });
  io.observe(root);

  dialog.querySelector("[data-comment-dialog-close]")!.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
}
