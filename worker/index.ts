// Cloudflare Worker in front of the static Astro build.
// Only /api/* reaches this code (wrangler.jsonc "run_worker_first"); every other path is a static asset.
//
// Visitor comments ("Kesan & Pesan") live in the D1 database bound as DB:
//   GET    /api/komentar?before=<id>        published comments, newest first, 12 per page
//   POST   /api/komentar                    multipart form: name, body, avatar?, photo?, website (honeypot)
//   GET    /api/komentar/<id>/avatar|photo  the image, only while the comment is published
//   GET    /api/admin/komentar              every comment, including hidden ones      (Bearer ADMIN_KEY)
//   PATCH  /api/admin/komentar/<id>         {"hidden": true|false}                     (Bearer ADMIN_KEY)
//   DELETE /api/admin/komentar/<id>         remove for good                            (Bearer ADMIN_KEY)
// Comments show at once; the moderation page (/moderasi/) hides or deletes them.

// Minimal shapes of the Workers runtime APIs used here (no @cloudflare/workers-types dependency).
interface D1Result<T> { results: T[] }
interface D1Prepared {
  bind(...values: unknown[]): D1Prepared;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run(): Promise<{ meta: { last_row_id: number; changes: number } }>;
}
interface D1Database { prepare(sql: string): D1Prepared; batch(statements: D1Prepared[]): Promise<unknown> }
interface Env {
  DB: D1Database;
  ASSETS: { fetch(request: Request): Promise<Response> };
  ADMIN_KEY?: string;
}

const PAGE = 12;
const NAME_MAX = 60;
const BODY_MAX = 1000;
const AVATAR_MAX = 300 * 1024; // the page resizes images in the browser first, so these are generous ceilings
const PHOTO_MAX = 1024 * 1024;
const RATE_WINDOW = 10 * 60; // seconds
const RATE_LIMIT = 6; // comments per address per window (people on one village Wi-Fi share an address)

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS comments (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     name TEXT NOT NULL,
     body TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     hidden INTEGER NOT NULL DEFAULT 0,
     sender TEXT NOT NULL,
     avatar BLOB, avatar_type TEXT,
     photo BLOB, photo_type TEXT
   )`,
  `CREATE INDEX IF NOT EXISTS comments_visible ON comments (hidden, id)`,
  `CREATE INDEX IF NOT EXISTS comments_sender ON comments (sender, created_at)`,
];

// the table is created on first use, so a fresh database needs no migration step
let schemaReady: Promise<unknown> | null = null;
const ensureSchema = (db: D1Database) => (schemaReady ??= db.batch(SCHEMA.map((s) => db.prepare(s))).catch((e) => { schemaReady = null; throw e; }));

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" },
  });
const fail = (status: number, message: string) => json({ error: message }, status);

type Row = { id: number; name: string; body: string; created_at: number; hidden: number; has_avatar: number; has_photo: number };
const LIST_COLUMNS = "id, name, body, created_at, hidden, avatar IS NOT NULL AS has_avatar, photo IS NOT NULL AS has_photo";
const toPublic = (r: Row) => ({
  id: r.id, name: r.name, body: r.body, createdAt: r.created_at, hidden: !!r.hidden,
  avatar: r.has_avatar ? `/api/komentar/${r.id}/avatar` : null,
  photo: r.has_photo ? `/api/komentar/${r.id}/photo` : null,
});

// trims, folds runs of blank lines, drops control characters (newlines kept in the body)
const clean = (v: FormDataEntryValue | null, multiline: boolean) =>
  typeof v !== "string" ? "" :
  v.replace(multiline ? /[^\P{Cc}\n]/gu : /\p{Cc}/gu, "").replace(/\n{3,}/g, "\n\n").trim();

// the bytes decide the type, not the browser's claim
const sniff = (b: Uint8Array): string | null => {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  return null;
};

async function readImage(v: FormDataEntryValue | null, max: number, label: string): Promise<{ bytes: Uint8Array; type: string } | null | string> {
  if (!v || typeof v === "string" || v.size === 0) return null;
  if (v.size > max) return `${label} terlalu besar (maks ${Math.round(max / 1024)} KB).`;
  const bytes = new Uint8Array(await v.arrayBuffer());
  const type = sniff(bytes);
  return type ? { bytes, type } : `${label} harus berupa gambar JPG, PNG, atau WebP.`;
}

const sha256 = async (text: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, "0")).join("");

async function isAdmin(request: Request, env: Env) {
  const key = env.ADMIN_KEY;
  const sent = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!key || !sent) return false;
  // compare digests so the comparison takes the same time whatever the input
  const [a, b] = await Promise.all([sha256(key), sha256(sent)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function list(url: URL, env: Env) {
  const before = Number(url.searchParams.get("before")) || Number.MAX_SAFE_INTEGER;
  const { results } = await env.DB
    .prepare(`SELECT ${LIST_COLUMNS} FROM comments WHERE hidden = 0 AND id < ? ORDER BY id DESC LIMIT ?`)
    .bind(before, PAGE + 1).all<Row>();
  return json({ comments: results.slice(0, PAGE).map(toPublic), more: results.length > PAGE });
}

async function create(request: Request, env: Env) {
  const type = request.headers.get("content-type") ?? "";
  if (!type.startsWith("multipart/form-data")) return fail(415, "Format kiriman tidak dikenal.");
  if (Number(request.headers.get("content-length") ?? 0) > AVATAR_MAX + PHOTO_MAX + 64 * 1024) return fail(413, "Kiriman terlalu besar.");

  let form: FormData;
  try { form = await request.formData(); } catch { return fail(400, "Kiriman tidak bisa dibaca."); }

  // bots fill every field; people never see this one
  if (clean(form.get("website"), false)) return json({ ok: true }, 201);

  const name = clean(form.get("name"), false);
  const body = clean(form.get("body"), true);
  if (name.length < 2 || name.length > NAME_MAX) return fail(400, `Nama harus 2–${NAME_MAX} karakter.`);
  if (body.length < 2 || body.length > BODY_MAX) return fail(400, `Komentar harus 2–${BODY_MAX} karakter.`);

  const avatar = await readImage(form.get("avatar"), AVATAR_MAX, "Foto profil");
  const photo = await readImage(form.get("photo"), PHOTO_MAX, "Foto");
  if (typeof avatar === "string") return fail(400, avatar);
  if (typeof photo === "string") return fail(400, photo);

  // rate limit per address; only a salted hash is stored, never the address itself
  const sender = await sha256(`${request.headers.get("cf-connecting-ip") ?? "local"}|${env.ADMIN_KEY ?? "orion"}`);
  const now = Math.floor(Date.now() / 1000);
  const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM comments WHERE sender = ? AND created_at > ?").bind(sender, now - RATE_WINDOW).first<{ n: number }>();
  if ((recent?.n ?? 0) >= RATE_LIMIT) return fail(429, "Terlalu banyak komentar. Coba lagi beberapa menit lagi.");

  const { meta } = await env.DB
    .prepare("INSERT INTO comments (name, body, created_at, sender, avatar, avatar_type, photo, photo_type) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(name, body, now, sender, avatar?.bytes ?? null, avatar?.type ?? null, photo?.bytes ?? null, photo?.type ?? null)
    .run();
  const row = await env.DB.prepare(`SELECT ${LIST_COLUMNS} FROM comments WHERE id = ?`).bind(meta.last_row_id).first<Row>();
  return json({ comment: row && toPublic(row) }, 201);
}

async function image(id: number, kind: "avatar" | "photo", env: Env, admin: boolean) {
  const row = await env.DB
    .prepare(`SELECT ${kind} AS data, ${kind}_type AS type, hidden FROM comments WHERE id = ?`)
    .bind(id).first<{ data: ArrayBuffer | number[] | null; type: string | null; hidden: number }>();
  if (!row?.data || !row.type || (row.hidden && !admin)) return fail(404, "Tidak ditemukan.");
  const bytes = row.data instanceof ArrayBuffer ? row.data : new Uint8Array(row.data);
  return new Response(bytes, {
    headers: {
      "content-type": row.type,
      "x-content-type-options": "nosniff",
      // short public cache: a hidden comment's image stops being served soon after
      "cache-control": admin ? "no-store" : "public, max-age=300",
      "content-security-policy": "default-src 'none'",
    },
  });
}

async function api(request: Request, env: Env, url: URL): Promise<Response> {
  const path = url.pathname.replace(/\/+$/, "");
  const method = request.method;
  await ensureSchema(env.DB);

  if (path === "/api/komentar") {
    if (method === "GET") return list(url, env);
    if (method === "POST") return create(request, env);
    return fail(405, "Metode tidak didukung.");
  }

  const img = path.match(/^\/api\/komentar\/(\d+)\/(avatar|photo)$/);
  if (img && method === "GET") return image(Number(img[1]), img[2] as "avatar" | "photo", env, url.searchParams.has("admin") && (await isAdmin(request, env)));

  if (path.startsWith("/api/admin/")) {
    if (!env.ADMIN_KEY) return fail(503, "ADMIN_KEY belum diatur di Cloudflare.");
    if (!(await isAdmin(request, env))) return fail(401, "Kata sandi admin salah.");

    if (path === "/api/admin/komentar" && method === "GET") {
      const { results } = await env.DB.prepare(`SELECT ${LIST_COLUMNS} FROM comments ORDER BY id DESC LIMIT 500`).all<Row>();
      return json({ comments: results.map(toPublic) });
    }
    const one = path.match(/^\/api\/admin\/komentar\/(\d+)$/);
    if (one) {
      const id = Number(one[1]);
      if (method === "PATCH") {
        let hidden: unknown;
        try { hidden = ((await request.json()) as { hidden?: unknown }).hidden; } catch { /* handled below */ }
        if (typeof hidden !== "boolean") return fail(400, "Isi 'hidden' harus true atau false.");
        const { meta } = await env.DB.prepare("UPDATE comments SET hidden = ? WHERE id = ?").bind(hidden ? 1 : 0, id).run();
        return meta.changes ? json({ ok: true }) : fail(404, "Tidak ditemukan.");
      }
      if (method === "DELETE") {
        const { meta } = await env.DB.prepare("DELETE FROM comments WHERE id = ?").bind(id).run();
        return meta.changes ? json({ ok: true }) : fail(404, "Tidak ditemukan.");
      }
    }
  }
  return fail(404, "Tidak ditemukan.");
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    try {
      return await api(request, env, url);
    } catch (err) {
      console.error(err);
      return fail(500, "Terjadi kesalahan di server. Coba lagi nanti.");
    }
  },
};
