// Loads the admin-editable content (src/content/) into the shapes the pages use.
import { getCollection } from "astro:content";
import { z } from "astro/zod";
import siteJson from "../content/site.json";
import pemaparanJson from "../content/halaman/pemaparan.json";
import prokerJson from "../content/halaman/proker.json";
import dokumentasiJson from "../content/halaman/dokumentasi.json";
import komentarJson from "../content/halaman/komentar.json";

// src/content/site.json is one record, edited as a single file in the CMS
const siteSchema = z.object({
  village: z.string(),
  city: z.string(),
  period: z.string(),
  days: z.number(),
  address: z.string(),
  geo: z.object({ lat: z.number(), lng: z.number(), dms: z.string() }),
  distanceFromCampus: z.string(),
  dpl: z.object({ name: z.string(), nip: z.string(), institution: z.string(), photo: z.string() }),
  teamGhost: z.string(),
  // usernames without "@"; links are built from them (no tracking parameters)
  social: z.object({ instagram: z.string(), tiktok: z.string(), email: z.string().email() }),
});
export const site = siteSchema.parse(siteJson);

// headings and intro text of the sections, one file each in src/content/halaman/ (CMS: "Teks Halaman")
const heading = { label: z.string(), title: z.string(), titleAccent: z.string(), desc: z.string() };
export const pageText = {
  pemaparan: z.object(heading).parse(pemaparanJson),
  proker: z.object({ ...heading, ctaText: z.string(), ctaButton: z.string() }).parse(prokerJson),
  dokumentasi: z.object({ ...heading, hint: z.string(), emptyTitle: z.string(), emptyAccent: z.string(), emptyCard: z.string() })
    .parse(dokumentasiJson),
  komentar: z.object({ ...heading, listTitle: z.string(), empty: z.string() }).parse(komentarJson),
};

// images referenced from site.json by their path from the project root ("/src/assets/...")
const assets = import.meta.glob<{ default: ImageMetadata }>("/src/assets/**/*.{jpg,jpeg,png,webp,avif}", { eager: true });
export function siteImage(path: string) {
  const img = assets[path];
  if (!img) throw new Error(`Gambar tidak ditemukan: ${path} (cek src/content/site.json)`);
  return img.default;
}

const byOrder = <T extends { data: { order: number } }>(a: T, b: T) => a.data.order - b.data.order;

export async function getPrograms() {
  return (await getCollection("proker")).sort(byOrder)
    .map((p, i) => ({ ...p.data, id: p.id, no: String(i + 1).padStart(2, "0") }));
}

export async function getPemaparan() {
  return (await getCollection("pemaparan")).sort(byOrder)
    .map((p, i) => ({ ...p.data, id: p.id, no: String(i + 1).padStart(2, "0") }));
}

// "91 162 227" for rgb(var(--team-glow) / a) in global.css
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(" ");

export async function getDivisions() {
  const members = (await getCollection("anggota")).sort(byOrder);
  return (await getCollection("divisi")).sort(byOrder).map((d) => ({
    id: d.id,
    short: d.data.short,
    name: d.data.name,
    title: [d.data.titleTop, d.data.titleBottom],
    motto: d.data.motto,
    desc: d.data.desc,
    icon: d.data.icon,
    bg: d.data.bg,
    glow: rgb(d.data.glow),
    members: members.filter((m) => m.data.division.id === d.id).map((m) => ({
      slug: m.id,
      name: m.data.name,
      role: m.data.role,
      prodi: m.data.prodi,
      motto: m.data.motto,
      photo: m.data.photo,
      face: m.data.face ?? m.data.photo,
    })),
  })).filter((d) => d.members.length > 0);
}

export async function getDocs() {
  const programs = await getCollection("proker");
  return (await getCollection("dokumentasi", (e) => !e.data.draft))
    .sort((a, b) => b.data.date.getTime() - a.data.date.getTime())
    .map((entry) => {
      const { cover, coverAlt, coverIsDocumentary, photos } = entry.data;
      // Older entries can predate both status fields. Use their existing photo metadata once here.
      const legacyCover = !!coverAlt?.trim() && !/coming\s*soon|segera\s*hadir|placeholder/i.test(coverAlt);
      const hasDocumentaryCover = coverIsDocumentary ?? (entry.data.status === undefined && legacyCover);
      const availablePhotos = cover && hasDocumentaryCover ? [{ image: cover, caption: coverAlt }, ...photos] : photos;
      const requestedStatus = entry.data.status ?? (availablePhotos.length ? "terdokumentasi" : "rencana");
      const status = requestedStatus === "terdokumentasi" && !availablePhotos.length ? "terlaksana" : requestedStatus;
      return {
        ...entry,
        status,
        documentaryPhotos: status === "terdokumentasi" ? availablePhotos : [],
        prokerName: programs.find((p) => p.id === entry.data.proker)?.data.name,
      };
    });
}

export const documentationStatus = {
  rencana: "Rencana / konfirmasi",
  terlaksana: "Terlaksana · foto menyusul",
  terdokumentasi: "Dokumentasi tersedia",
} as const;

export const formatDate = (d: Date) =>
  d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" });
