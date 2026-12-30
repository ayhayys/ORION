import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { nav } from "../src/data/site.ts";

const root = new URL("../", import.meta.url);
const url = process.argv[2];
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

const details = (await readdir(new URL("src/content/pemaparan/", root)))
  .filter((name) => name.endsWith(".json"))
  .map((name) => name.slice(0, -5));
const chapters = tags.filter((tag) => /\sdata-program-item(?:[\s=>])/.test(tag));
assert.equal(chapters.length, details.length, "One rendered chapter per program");
for (const slug of details) {
  assert.ok(anchors.has(`program-${slug}`), `Missing program chapter: ${slug}`);
}
for (const marker of ["data-location-relief", "data-program-journey", "data-timeline", "data-closing"]) {
  assert.ok(tags.some((tag) => new RegExp(`\\s${marker}(?:[\\s=>])`).test(tag)), `Missing immersive section: ${marker}`);
}
console.log(`OK: ${nav.length} navigation targets, ${chapters.length} program chapters, all internal links, immersive sections. (${url ?? "dist/index.html"})`);
