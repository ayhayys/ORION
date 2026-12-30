// Content edited from the admin panel (Sveltia CMS, public/admin/config.yml).
// Field names here must match the CMS fields; the build fails on a bad entry instead of shipping a broken page.
import { defineCollection, reference } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "warna harus format #rrggbb");

// "Program Kerja": the grid of short cards
const proker = defineCollection({
  loader: glob({ pattern: "*.json", base: "./src/content/proker" }),
  schema: z.object({
    order: z.number(),
    name: z.string(),
    tagline: z.string(),
    text: z.string(),
    tag: z.string(),
  }),
});

// "Pemaparan Proker": the stacked cards with the full detail of each program
const pemaparan = defineCollection({
  loader: glob({ pattern: "*.json", base: "./src/content/pemaparan" }),
  schema: ({ image }) => z.object({
    order: z.number(),
    name: z.string(),
    tag: z.string(),
    tagline: z.string(),
    subtitle: z.string().optional(),
    about: z.string().optional(),
    partner: z.string().optional(),
    audience: z.string().optional(),
    place: z.string().optional(),
    activities: z.array(z.string()).default([]),
    impact: z.string().optional(),
    image: image().optional(),
  }),
});

const divisi = defineCollection({
  loader: glob({ pattern: "*.json", base: "./src/content/divisi" }),
  schema: z.object({
    order: z.number(),
    short: z.string(),
    name: z.string(),
    titleTop: z.string(),
    titleBottom: z.string(),
    motto: z.string(),
    desc: z.string(),
    icon: z.enum(["nib", "camera", "chat", "mic"]),
    bg: hex,
    glow: hex,
  }),
});

const anggota = defineCollection({
  loader: glob({ pattern: "*.json", base: "./src/content/anggota" }),
  schema: ({ image }) => z.object({
    order: z.number(),
    name: z.string(),
    division: reference("divisi"),
    role: z.string(),
    prodi: z.string(),
    motto: z.string(),
    photo: image(),
    // round crop for the member chips; made by scripts/prep-members.py, falls back to the photo
    face: image().optional(),
  }),
});

const dokumentasi = defineCollection({
  loader: glob({ pattern: "*.md", base: "./src/content/dokumentasi" }),
  schema: ({ image }) => z.object({
    title: z.string(),
    date: z.coerce.date(),
    proker: z.string().optional(),
    summary: z.string().optional(),
    status: z.enum(["rencana", "terlaksana", "terdokumentasi"]).optional(),
    cover: image().optional(),
    coverIsDocumentary: z.boolean().optional(),
    coverAlt: z.string().optional(),
    photos: z.array(z.object({ image: image(), caption: z.string().optional() })).default([]),
    draft: z.boolean().default(false),
  }),
});

export const collections = { proker, pemaparan, divisi, anggota, dokumentasi };
