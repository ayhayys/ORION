// Brand content fixed by the logo and page structure (not edited from the admin panel).
// Editable content lives in src/content/ and is loaded by src/data/content.ts.

// Brand Guidelines, "Akronim"
export const acronym = [
  { letter: "OR", title: "Oro-Oro Ombo Ramatur", text: "Hadir dengan ramah di tengah warga desa tempat kami mengabdi." },
  { letter: "I", title: "Inovatif", text: "Ujung pena yang runcing: gagasan baru yang tajam dan terarah." },
  { letter: "O", title: "Optimis", text: "Api yang menjulang: semangat yang menyala dan tidak padam." },
  { letter: "N", title: "Nyata", text: "Sayap yang turun menyentuh desa: ilmu menjadi aksi nyata." },
];

export const nav = [
  { label: "Beranda", href: "#beranda" },
  { label: "Tentang", href: "#tentang" },
  { label: "Filosofi", href: "#filosofi" },
  { label: "Lokasi", href: "#lokasi" },
  { label: "Anggota", href: "#anggota" },
  { label: "Proker", href: "#proker" },
  { label: "Pemaparan", href: "#pemaparan" },
  { label: "Timeline", href: "#timeline" },
  { label: "Dokumentasi", href: "#dokumentasi" },
  { label: "Capaian", href: "#capaian" },
  { label: "Penutup", href: "#penutup" },
  { label: "Komentar", href: "#komentar" },
];

// The CMS allows the detail collection to be empty. In that case there is no
// Pemaparan section, so do not publish links to an anchor that does not exist.
export function navigationFor(hasProgramDetails: boolean) {
  return nav.filter(item => hasProgramDetails || item.href !== "#pemaparan");
}

// Logo anatomy (Brand Guidelines, "Anatomi Logo"), in the order the 3D section focuses them.
export const anatomy = [
  { piece: "api", no: "01", name: "Dua Api Navy", value: "Optimis",
    text: "Dua api navy yang menjulang adalah semangat yang menyala dan tidak padam. Tiga ujung api: tiga peran dalam satu kobaran.",
    colors: ["#315B93", "#234474", "#173058", "#081836"] },
  { piece: "pena", no: "02", name: "Nib Pena", value: "Inovatif · Nyata",
    text: "Ujung pena runcing ke atas adalah gagasan baru yang tajam dan terarah. Ekornya menancap ke dasar api: ilmu yang berakar.",
    colors: ["#5BA2E3", "#75AFE2", "#A4C8E0"] },
  { piece: "lingkaran", no: "03", name: "Tiga Lingkaran", value: "Oro-Oro Ombo",
    text: "Tiga lingkaran per sisi: huruf O dari Oro-Oro Ombo sekaligus bintang sabuk Orion. Makin besar ke bawah: langkah kecil jadi dampak.",
    colors: ["#5BA2E3", "#75AFE2", "#A4C8E0"] },
  { piece: "sayap", no: "04", name: "Sayap Bawah", value: "Ombo · Nyata",
    text: "Sayap biru yang membentang adalah jangkauan luas (ombo). Kedua ujungnya bertemu di satu titik: banyak peran, satu tujuan nyata.",
    colors: ["#A7C9E0", "#5BA2E3"] },
  { piece: "api-pendamping", no: "05", name: "Api Pendamping", value: "Kebersamaan",
    text: "Dua api kecil di sisi luar adalah semangat yang menular, merangkul masyarakat desa dan mitra di sekitar kelompok.",
    colors: ["#A4C8E0", "#5BA2E3"] },
] as const;


