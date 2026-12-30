import assert from "node:assert/strict";
import { readFile, readdir, stat } from "node:fs/promises";
import { navigationFor } from "../src/data/site.ts";

const root = new URL("../", import.meta.url);
const url = process.argv[2];
const details = (await readdir(new URL("src/content/pemaparan/", root)))
  .filter((name) => name.endsWith(".json"))
  .map((name) => name.slice(0, -5));
const nav = navigationFor(details.length > 0);
// Do not report a stale production build as passing after source changes.
if (!url) {
  const built = (await stat(new URL("dist/index.html", root))).mtimeMs;
  const changed = [];
  async function scan(dir, prefix) {
    for (const item of await readdir(dir, { withFileTypes: true })) {
      const path = `${prefix}${item.name}`;
      const file = new URL(item.name + (item.isDirectory() ? "/" : ""), dir);
      if (item.isDirectory()) await scan(file, `${path}/`);
      else if (item.isFile() && (await stat(file)).mtimeMs > built + 1000) changed.push(path);
    }
  }
  await scan(new URL("src/", root), "src/");
  if ((await stat(new URL("astro.config.mjs", root))).mtimeMs > built + 1000) changed.push("astro.config.mjs");
  assert.ok(!changed.length, `Build is stale: ${changed.slice(0, 4).join(", ")}. Run npm run build again.`);
}
const html = url
  ? await fetch(url).then((response) => {
      assert.ok(response.ok, `HTTP ${response.status} from ${url}`);
      return response.text();
    })
  : await readFile(new URL("dist/index.html", root), "utf8");

// Match attributes in rendered opening tags, not data-* attributes or bundled scripts.
const tags = html.match(/<[a-z][^>]*>/gi) ?? [];
const ids = tags.flatMap((tag) => [...tag.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]));
const anchors = new Set(ids);
const duplicates = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
assert.deepEqual(duplicates, [], "Duplicate IDs in the home page");

for (const { href } of nav) {
  assert.ok(anchors.has(href.slice(1)), `Missing navigation section: ${href}`);
}
for (const tag of tags) {
  for (const [, id] of tag.matchAll(/\shref="#([^"]+)"/g)) {
    assert.ok(anchors.has(id), `Broken internal link: #${id}`);
  }
}

assert.ok(tags.some((tag) => /^<main\b/.test(tag) && tag.includes('id="konten-utama"')), "Home must have a main landmark");
assert.ok(tags.some((tag) => tag.includes('href="#konten-utama"')), "Missing skip link");

const timelineLinks = tags.flatMap((tag) => {
  const match = tag.match(/\shref="(\/dokumentasi\/[^/"]+\/)"/);
  return match ? [match[1]] : [];
});
for (const path of new Set(timelineLinks)) {
  const detail = url
    ? await fetch(new URL(path, url)).then((response) => {
        assert.ok(response.ok, `HTTP ${response.status} from ${path}`);
        return response.text();
      })
    : await readFile(new URL(`dist${path}index.html`, root), "utf8");
  assert.match(detail, /data-doc-status="(?:rencana|terlaksana|terdokumentasi)"/, `Missing status on ${path}`);
}

const chapters = tags.filter((tag) => /\sdata-program-item(?:[\s=>])/.test(tag));
assert.equal(chapters.length, details.length, "One rendered chapter per program");
for (const slug of details) {
  assert.ok(anchors.has(`program-${slug}`), `Missing program chapter: ${slug}`);
}
const markers = ["data-location-relief", "data-timeline", "data-closing"];
if (details.length) markers.push("data-program-journey");
for (const marker of markers) {
  assert.ok(tags.some((tag) => new RegExp(`\\s${marker}(?:[\\s=>])`).test(tag)), `Missing immersive section: ${marker}`);
}
assert.ok(!tags.some((tag) => /\shref="\/presentasi(?:[\/#?"])/i.test(tag)), "Obsolete presentation link");
if (!url) {
  const output = await readdir(new URL("dist/", root));
  assert.ok(!output.includes("presentasi"), "Obsolete presentation output");
}
console.log(`OK: ${nav.length} navigation targets, ${chapters.length} program chapters, all internal links, immersive sections. (${url ?? "dist/index.html"})`);
