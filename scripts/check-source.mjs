import assert from "node:assert/strict";
import { readFile, readdir, stat } from "node:fs/promises";
import { nav, navigationFor } from "../src/data/site.ts";

const root = new URL("../", import.meta.url);
const content = new URL("src/content/", root);

async function collection(name) {
  const dir = new URL(`${name}/`, content);
  const files = (await readdir(dir)).filter(file => file.endsWith(".json"));
  return Promise.all(files.map(async file => {
    const url = new URL(file, dir);
    return { id: file.slice(0, -5), url, data: JSON.parse(await readFile(url, "utf8")) };
  }));
}

async function asset(path, relativeTo, label) {
  assert.equal(typeof path, "string", `Missing asset: ${label}`);
  const url = path.startsWith("/src/") ? new URL(path.slice(1), root) : new URL(path, relativeTo);
  assert.ok(url.href.startsWith(new URL("src/assets/", root).href), `Invalid asset path: ${label}`);
  assert.ok((await stat(url)).isFile(), `Missing asset file: ${label}`);
}

const [programs, details, divisions, members] = await Promise.all([
  collection("proker"), collection("pemaparan"), collection("divisi"), collection("anggota"),
]);
const divisionIds = new Set(divisions.map(entry => entry.id));
const programIds = new Set(programs.map(entry => entry.id));
const detailIds = new Set(details.map(entry => entry.id));
for (const member of members) {
  assert.ok(divisionIds.has(member.data.division), `Invalid division for ${member.id}`);
  await asset(member.data.photo, member.url, `${member.id} photo`);
  if (member.data.face) await asset(member.data.face, member.url, `${member.id} face`);
}
for (const detail of details) {
  if (!programIds.has(detail.id)) console.warn(`WARN: Pemaparan ${detail.id} has no matching program index entry`);
  if (detail.data.image) await asset(detail.data.image, detail.url, `${detail.id} image`);
}
for (const program of programs) {
  if (!detailIds.has(program.id)) console.warn(`WARN: ${program.id} has no Pemaparan entry (the index remains readable)`);
}
const site = JSON.parse(await readFile(new URL("site.json", content), "utf8"));
await asset(site.dpl.photo, content, "DPL photo");

assert.deepEqual(navigationFor(true), nav);
assert.deepEqual(navigationFor(false), nav.filter(item => item.href !== "#pemaparan"));
assert.equal(new Set(nav.map(item => item.href)).size, nav.length, "Duplicate navigation targets");
const pages = await readdir(new URL("src/pages/", root));
assert.ok(!pages.some(name => /^presentasi(?:\.|$)/i.test(name)), "Obsolete presentation route");
console.log(`OK: ${programs.length} programs, ${details.length} details, ${divisions.length} divisions, ${members.length} members; asset references and navigation verified.`);
