# ORION · Website KKM UIN Malang

Landing page kelompok KKM ORION, Desa Oro-Oro Ombo, Kota Batu.
Stack: Astro + Tailwind CSS + GSAP + Three.js.

## Menjalankan

```sh
npm install
npm run dev      # http://localhost:4321
npm run build    # hasil statis di dist/
```

## Struktur penting

| Path | Isi |
|---|---|
| `src/pages/index.astro` | Halaman Home |
| `src/pages/dokumentasi/[id].astro` | Halaman detail tiap dokumentasi |
| `src/content/` | Konten yang diedit dari admin panel: proker, anggota, divisi, dokumentasi, `site.json` |
| `src/content.config.ts`, `src/data/content.ts` | Schema konten dan pemuatnya (build gagal kalau ada entri yang salah) |
| `src/data/site.ts` | Teks yang terikat desain: akronim, navigasi, anatomi logo |
| `public/admin/` | Admin panel (Sveltia CMS) dan `config.yml` |
| `src/styles/global.css` | Palet ORION dan font |
| `src/scripts/emblem3d.ts` | Emblem 3D (Three.js) |
| `src/scripts/motion.ts` | Animasi GSAP |
| `src/data/emblem.json`, `public/emblem/` | Bentuk dan tekstur potongan logo (dibuat otomatis) |
| `scripts/trace-logo.py` | Mengubah potongan logo PNG menjadi data 3D |

## Kalau logo berubah

Ganti PNG di folder `Logo + Filosofi`, lalu jalankan:

```sh
python scripts/trace-logo.py "../Logo + Filosofi"
```

Butuh Python dengan `opencv-python-headless`, `numpy`, dan `Pillow`.

## Kalau foto anggota berubah

Taruh PNG tanpa latar di `foto no bg/` (nama file = nama file anggota di `src/content/anggota/`), lalu jalankan:

```sh
python scripts/prep-members.py
```

Skrip menyamakan skala semua orang (dari kepala sampai kaki) dan membuat crop wajah untuk avatar.

## Admin panel

Admin panel ada di `/admin/` (Sveltia CMS). Isinya disimpan sebagai commit ke repo GitHub, lalu hosting membangun ulang situs (±1–2 menit).

Menu di admin panel:

| Menu | Isi | File |
|---|---|---|
| Pemaparan Proker | Kartu bertumpuk: nama, kategori, subjudul, tagline, penjelasan, mitra, sasaran, lokasi, rangkaian kegiatan, dampak, foto latar | `src/content/pemaparan/` |
| Program Kerja | Kartu ringkas di grid (juga pilihan proker di Dokumentasi) | `src/content/proker/` |
| Dokumentasi | Foto di tali jemuran (sampul + galeri), keterangan, ringkasan, tanggal, cerita | `src/content/dokumentasi/`, foto di `src/assets/dokumentasi/` |
| Teks Judul Halaman | Label, judul, deskripsi, tombol tiap bagian di atas | `src/content/halaman/` |
| Anggota, Divisi, Info Situs | Carousel anggota, lokasi, periode, DPL | `src/content/anggota/`, `divisi/`, `site.json` |

Setiap menu bisa menambah, mengedit, dan menghapus entri (kecuali Teks Judul Halaman dan Info Situs, yang hanya diedit).
Foto yang diunggah otomatis dikecilkan ke WebP maks. 2400 px.

Di `npm run dev`, buka `http://localhost:4321/admin/index.html` (bukan `/admin/`). Tombol "Work with Local Repository" di Chrome/Edge mengedit file di folder ini langsung, tanpa login.

## Deploy (Cloudflare Pages + GitHub)

1. **Repo.** Buat repo di GitHub (private boleh), lalu dari folder ini:
   ```sh
   git init -b main
   git add .
   git commit -m "ORION web"
   git remote add origin https://github.com/USERNAME/orion-web.git
   git push -u origin main
   ```
   `foto no bg/` dan `no bg.zip` sudah di `.gitignore`.
2. **Hosting (Cloudflare Workers).** Dashboard → Compute → Workers & Pages → Create application → Import a repository → `ayhayys/ORION`.
   Nama Worker: `kkm-orion` (harus sama dengan `name` di `wrangler.jsonc`). Build command `npm run build`, deploy command `npx wrangler deploy`.
   `wrangler.jsonc` menyajikan `dist/` sebagai file statis. Node diambil dari `.nvmrc`.
   Setiap push ke `main` (termasuk dari admin panel) otomatis deploy.
3. **Login admin (GitHub OAuth).**
   - Deploy worker [sveltia-cms-auth](https://github.com/sveltia/sveltia-cms-auth) ke Cloudflare (tombol "Deploy to Cloudflare" di README-nya).
   - GitHub → Settings → Developer settings → OAuth Apps → New. Homepage = URL situs, callback = `https://<worker>.workers.dev/callback`.
   - Isi variabel worker: `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` (sebagai secret), dan `ALLOWED_DOMAINS` = domain situs.
4. **Config.** Di `public/admin/config.yml`, ganti `base_url` (baris `GANTI`) dengan URL worker, commit, push. `repo` sudah diisi `ayhayys/ORION`.
5. **Admin lain.** Undang akun GitHub anggota sebagai collaborator repo (Settings → Collaborators). Hanya collaborator yang bisa menyimpan.

Tanpa langkah 3, admin tetap bisa masuk lewat "Sign In Using Access Token" (fine-grained token GitHub dengan izin Contents: Read and write untuk repo ini).

## Catatan

- Font judul memakai Fraunces sebagai pengganti Kinder (font display brand). Ganti `--font-display` di `global.css` kalau webfont Kinder berlisensi sudah ada.
- Sky Blue (`#5BA2E3`) hanya dipakai untuk teks di latar gelap. Di latar terang kontrasnya terlalu rendah.
- Emblem 3D dimuat setelah halaman tampil. Tanpa WebGL atau dengan pengaturan "kurangi gerakan", tampil gambar atau render statis.
