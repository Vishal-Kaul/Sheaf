// Takes the pictures used in the README's step-by-step guide, from the real extension
// loaded in Chromium. Run it again whenever the look of Sheaf changes:
//
//   node tools/screenshots.mjs            writes docs/screenshots/*.png
//   node tools/screenshots.mjs some/dir   writes there instead
//
// Needs Playwright and Chromium, like the browser tests. Nothing here touches the network:
// the sample sites are stood in for, Google is the in-memory fake the tests use, and the
// "newer version" answer is handed to the worker. The sample library is made up.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { createFakeGoogle } from "../test/fake-google.js";
import { shrinkPng } from "./png.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.resolve(process.argv[2] || path.join(root, "docs", "screenshots"));
const ACCENT = "#C93A22";
const NEWER = "0.2.0"; // the version the update notice offers in its picture
const SCALE = 2; // twice the pixels, so the pictures stay sharp on dense screens
const DAY = 86400000;
const WIDTH = 980; // the library's window, in CSS pixels: about the narrowest that keeps its wide layout, so the text stays large in the README

// [address, name, main category, subcategory, visits, saved this many days ago]
const SITES = [
  ["https://www.nngroup.com/articles/ten-usability-heuristics/", "10 Usability Heuristics for User Interface Design", "Blog", "UX research", 14, 0.01],
  ["https://www.figma.com/", "Figma: The Collaborative Interface Design Tool", "Product", "Design tool", 42, 0.2],
  ["https://linear.app/", "Linear – Plan and build products", "Product", "Productivity", 27, 1],
  ["https://www.nngroup.com/articles/progressive-disclosure/", "Progressive Disclosure", "Blog", "Design", 6, 2],
  ["https://m3.material.io/", "Material Design 3", "Other", "UI reference", 19, 3],
  ["https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_grid_layout", "CSS grid layout - MDN Web Docs", "Other", "Docs", 31, 4],
  ["https://www.notion.com/", "Notion – The connected workspace", "Product", "Productivity", 11, 6],
  ["https://stripe.com/", "Stripe | Financial Infrastructure to Grow Your Revenue", "Product", "Fintech", 4, 8],
  ["https://www.smashingmagazine.com/articles/", "Articles — Smashing Magazine", "Blog", "Design", 9, 11],
  ["https://www.pentagram.com/", "Pentagram — The world's largest independent design consultancy", "Service", "Agency", 3, 15],
  ["https://www.w3.org/WAI/standards-guidelines/wcag/", "WCAG 2 Overview | Web Accessibility Initiative", "Other", "Docs", 8, 21],
  ["https://www.awwwards.com/", "Awwwards - Website Awards", "Other", "Inspiration", 5, 30],
];

// The pages behind the popup and the toast: a plain stand-in served at a sample
// address, so the popup shows a real-looking site name without any site being visited.
const ARTICLE_URL = SITES[0][0];
const NEXT_URL = SITES[3][0];
const article = (title) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title>
<meta name="description" content="A sample article used for the pictures in the Sheaf guide.">
<meta property="og:type" content="article">
<style>
  body{margin:0;background:#fff;color:#1c1b18;font:17px/1.6 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
  article{max-width:640px;margin:0 auto;padding:56px 24px}
  h1{font-size:34px;line-height:1.2;margin:0 0 12px}
  .by{color:#77736a;font-size:14px;margin:0 0 28px}
  i{display:block;height:12px;border-radius:6px;background:#eceae4;margin:14px 0}
</style></head><body><article><h1>${title}</h1><p class="by">Sample article</p>
${Array.from({ length: 16 }, (_, n) => `<i style="width:${[100, 96, 88, 100, 93, 60][n % 6]}%"></i>`).join("")}
</article></body></html>`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const done = [];
async function save(name, target, options = {}) {
  const file = path.join(outDir, `${name}.png`);
  fs.writeFileSync(file, shrinkPng(await target.screenshot({ animations: "disabled", ...options })));
  done.push([name, fs.statSync(file).size]);
}
// A 2 px rounded outline in the accent colour around a control, drawn in the page itself.
const outline = (locator) => locator.evaluate((node, colour) => {
  node.style.outline = `2px solid ${colour}`;
  node.style.outlineOffset = "4px";
  node.style.borderRadius = "8px";
}, ACCENT);

async function main() {
  fs.mkdirSync(outDir, { recursive: true });
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "sheaf-shots-"));
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: "chromium",
    headless: true,
    deviceScaleFactor: SCALE,
    viewport: { width: WIDTH, height: 720 },
    colorScheme: "light",
    args: [`--disable-extensions-except=${root}`, `--load-extension=${root}`, "--no-proxy-server", "--host-rules=MAP * 127.0.0.1:9"],
  });
  try {
    let worker = context.serviceWorkers()[0];
    if (!worker) worker = await context.waitForEvent("serviceworker");
    const id = new URL(worker.url()).host;
    const w = (fn, arg) => worker.evaluate(fn, arg);
    // No sample site is really visited: each address answers with the plain stand-in page.
    await context.route(/^https?:\/\//, (route) => {
      const hit = SITES.find((s) => s[0] === route.request().url());
      return hit ? route.fulfill({ contentType: "text/html; charset=utf-8", body: article(hit[1]) }) : route.abort();
    });
    await w(`self.__fake = (${createFakeGoogle.toString()})({ email: "you@example.com" }); self.__sheaf.useGoogle(self.__fake.transport); true`);
    const latestIs = (version) => w(({ version, now }) => self.__sheaf.checkUpdate({
      now,
      fetch: async () => ({ ok: true, status: 200, json: async () => ({ tag_name: `v${version}`, html_url: `https://github.com/Vishal-Kaul/Sheaf/releases/tag/v${version}`, draft: false, prerelease: false }) }),
    }), { version, now: Date.now() + 2 * DAY * (latestIs.n = (latestIs.n || 0) + 1) });
    const installed = (await w(() => chrome.runtime.getManifest())).version;
    await latestIs(installed);

    // a. chrome://extensions, Developer mode on, Load unpacked in view, the Sheaf card
    {
      const page = await context.newPage();
      await page.setViewportSize({ width: 880, height: 440 });
      await page.goto("chrome://extensions");
      const toggle = page.locator("extensions-toolbar #devMode");
      await toggle.click();
      const load = page.locator("extensions-toolbar #loadUnpacked");
      await load.waitFor({ state: "visible" });
      await page.locator("extensions-item").first().waitFor({ state: "visible" });
      // "Your browser is managed by your organization" shows only on a machine set up by an
      // employer (the one taking these pictures is); a home computer has no such line.
      await page.locator("managed-footnote").evaluateAll((notes) => notes.forEach((n) => { n.style.display = "none"; }));
      await page.mouse.move(440, 150);
      await sleep(600); // the developer bar slides open
      await outline(toggle);
      await outline(load);
      await save("install-load-unpacked", page);
      await page.close();
    }

    // b. the toolbar popup on a page that is not saved yet
    const reading = await context.newPage();
    await reading.goto(ARTICLE_URL);
    const tabId = await w(async (u) => (await chrome.tabs.query({})).find((t) => t.url === u)?.id, ARTICLE_URL);
    {
      const popup = await context.newPage();
      await popup.setViewportSize({ width: 300, height: 400 });
      await popup.goto(`chrome-extension://${id}/popup/popup.html?tab=${tabId}`);
      await popup.waitForSelector("[data-ready]");
      await popup.evaluate(() => document.fonts.ready);
      await popup.waitForFunction(() => !document.getElementById("filed").hidden);
      const height = await popup.evaluate(() => Math.ceil(document.querySelector("main").getBoundingClientRect().bottom));
      await popup.setViewportSize({ width: 300, height });
      await save("popup-save", popup);
      await popup.close();
    }

    // c. the note on the next tab after a save: "Saved · tab closed". The page saved here has
    // a short name, so the whole second line (name and category) fits in the note.
    {
      const saving = await context.newPage();
      await saving.goto(NEXT_URL);
      const savingId = await w(async (u) => (await chrome.tabs.query({})).find((t) => t.url === u)?.id, NEXT_URL);
      await reading.setViewportSize({ width: 760, height: 300 });
      await saving.bringToFront();
      const signals = { url: NEXT_URL, title: SITES[3][1], description: "", ogType: "article" };
      const toast = reading.waitForSelector("#sheaf-toast", { state: "attached" });
      await w((o) => self.__sheaf.saveActive(o), { tabId: savingId, signals });
      await toast;
      await reading.bringToFront();
      await sleep(400); // the note fades in
      await save("saved-toast", reading);
      await reading.close();
    }

    // The sample library: a dozen well-known sites with made-up visit counts.
    await w(async ({ sites, day }) => {
      const s = self.__sheaf.store;
      await s.remove((await s.all()).map((r) => r.key));
      const now = Date.now();
      await s.putMany(sites.map(([url, name, category, subcategory, visits, ago]) => {
        const at = Math.round(now - ago * day);
        return { ...self.__sheaf.newRecord({ url, name, category, subcategory, categorySource: "rules" }, at), visits, visitsBy: { base: visits } };
      }));
    }, { sites: SITES, day: DAY });

    const library = await context.newPage();
    await library.setViewportSize({ width: WIDTH, height: 720 });
    await library.goto(`chrome-extension://${id}/library/library.html`);
    await library.waitForSelector("[data-ready]");
    await library.evaluate(() => document.fonts.ready);
    await library.locator(".row.body").nth(SITES.length - 1).waitFor();
    const fit = async () => {
      await library.setViewportSize({ width: WIDTH, height: 400 });
      const height = await library.evaluate(() => Math.ceil(document.getElementById("settings").getBoundingClientRect().bottom + window.scrollY) + 16);
      await library.setViewportSize({ width: WIDTH, height });
      await library.mouse.move(0, 0);
    };

    // d. the library, Google not connected
    await fit();
    await save("library", library);

    // f. a row under the mouse: Open, Copy link, Edit, Delete
    {
      const row = library.locator(".row.body").nth(1);
      await row.hover({ position: { x: 300, y: 10 } });
      await row.locator(".pill").waitFor({ state: "visible" });
      const top = (await library.locator("#thead").boundingBox()).y;
      const bottom = await library.locator(".row.body").nth(3).evaluate((n) => n.getBoundingClientRect().bottom);
      await save("library-row-actions", library, { clip: { x: 0, y: top, width: WIDTH, height: bottom - top } });
      await library.mouse.move(0, 0);
    }

    // g. the footer when a newer version is out
    {
      await latestIs(NEWER);
      await library.waitForSelector("#version a");
      const foot = await library.locator("#settings").boundingBox();
      const from = await library.locator(".row.body").nth(SITES.length - 1).evaluate((n) => n.getBoundingClientRect().top);
      await outline(library.locator("#version"));
      // only the left of the footer, so the line reads at its real size in the README
      await save("update-notice", library, { clip: { x: 0, y: from, width: 640, height: foot.y + foot.height + 16 - from } });
      await library.locator("#version").evaluate((n) => n.removeAttribute("style"));
      await latestIs(installed);
      await library.waitForFunction(() => !document.querySelector("#version a"));
    }

    // e. the library connected to Google
    {
      await library.locator("#sync button", { hasText: "Connect Google" }).click();
      await library.waitForFunction(() => /Synced with Google · just now/.test(document.getElementById("sync").innerText.replace(/\s+/g, " ")), null, { timeout: 15000 });
      await library.waitForFunction(() => !document.getElementById("notice")?.innerText.trim(), null, { timeout: 20000 }).catch(() => {});
      await library.mouse.move(0, 0);
      const bottom = await library.locator(".row.body").nth(4).evaluate((n) => n.getBoundingClientRect().bottom);
      await save("library-google-connected", library, { clip: { x: 0, y: 0, width: WIDTH, height: bottom } });
    }
  } finally {
    await context.close();
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
  for (const [name, bytes] of done) console.log(`${path.join(path.relative(process.cwd(), outDir), name)}.png  ${(bytes / 1024).toFixed(0)} KB`);
}

main().catch((e) => { console.error(e); process.exit(1); });
