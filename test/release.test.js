import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import { listFiles } from "../tools/release.mjs";
import { REPO, RELEASES_URL, HOW_TO_UPDATE_URL } from "../lib/config.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("the release leaves out the Google connection test page and every test helper", () => {
  const files = listFiles(root);
  assert.ok(files.includes("sync/engine.js") && files.includes("sync/google.js") && files.includes("sync/sheets.js"));
  assert.deepEqual(files.filter((f) => /(^|\/)test(\.|\/)/.test(f)), []);
});

test("the release is the extension and its notes: no hidden folders, no developer files", () => {
  const files = listFiles(root);
  for (const need of ["manifest.json", "background/service-worker.js", "background/update.js", "lib/update.js", "library/library.html", "README.md", "CHANGELOG.md", "LICENSE"]) {
    assert.ok(files.includes(need), `${need} is missing`);
  }
  assert.deepEqual(files.filter((f) => f.split("/").some((part) => part.startsWith("."))), [], "nothing hidden, such as .git");
  assert.deepEqual(files.filter((f) => /^(tools|dist|node_modules)\//.test(f) || /^package(-lock)?\.json$/.test(f)), []);
});

test("the README's pictures are in the project and stay out of the release", () => {
  const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
  const pictures = [
    ...[...readme.matchAll(/!\[([^\]]*)\]\(([^)]+)\)/g)].map((m) => ({ alt: m[1], file: m[2] })),
    ...[...readme.matchAll(/<img src="([^"]+)"[^>]*alt="([^"]*)"/g)].map((m) => ({ alt: m[2], file: m[1] })),
  ];
  assert.ok(pictures.length >= 7, "the step-by-step guide has its pictures");
  for (const { alt, file } of pictures) {
    assert.match(file, /^docs\/screenshots\/[a-z-]+\.png$/, `${file} is a relative path, so it shows on GitHub`);
    assert.ok(fs.existsSync(path.join(root, file)), `${file} is missing`);
    assert.ok(fs.statSync(path.join(root, file)).size < 250 * 1024, `${file} is over 250 KB`);
    assert.ok(alt.length >= 30, `${file} needs words for people who cannot see it`);
  }
  assert.deepEqual(listFiles(root).filter((f) => f.startsWith("docs/") || f.endsWith(".png") && !f.startsWith("assets/")), []);
});

test("the library's \"How to update\" link lands on a section the README really has", () => {
  const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
  const anchors = [...readme.matchAll(/^## (.+)$/gm)].map((m) => m[1].toLowerCase().replace(/[^a-z0-9 -]/g, "").replace(/ /g, "-"));
  assert.equal(HOW_TO_UPDATE_URL, `https://github.com/${REPO}#updating`);
  assert.ok(anchors.includes(HOW_TO_UPDATE_URL.split("#")[1]));
  assert.ok(readme.includes(RELEASES_URL));
  assert.doesNotMatch(readme, /no network requests|nothing is sent anywhere|Nothing leaves your computer unless/i);
});

test("the changelog has an entry for the version in the manifest", () => {
  const { version } = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
  assert.ok(fs.readFileSync(path.join(root, "CHANGELOG.md"), "utf8").split("\n").includes(`## ${version}`));
});
