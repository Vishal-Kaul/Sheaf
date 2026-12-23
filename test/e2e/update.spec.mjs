import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { launch } from "./fixtures.mjs";
import { REPO, HOW_TO_UPDATE_URL } from "../../lib/config.js";

// "A newer version is out": the worker's daily question to GitHub, and the one line the
// library shows for it. GitHub is never really asked: each test hands the worker its answer.
const SHOTS = process.env.SHEAF_SHOTS || "";
const manifest = JSON.parse(fs.readFileSync(new URL("../../manifest.json", import.meta.url), "utf8"));
const INSTALLED = manifest.version;
// One minor version above whatever is installed, so raising the version never breaks this.
const NEWER = INSTALLED.replace(/^(\d+)\.(\d+)\..*$/, (_, major, minor) => `${major}.${Number(minor) + 1}.0`);
const RELEASE = `https://github.com/${REPO}/releases/tag/v${NEWER}`;
const NOTICE = `Version ${NEWER} is available · Download · How to update`;

let env;
let clock = Date.now();
test.before(async () => {
  env = await launch();
  // The two GitHub pages the line links to are stood in for, so a click goes nowhere real.
  await env.context.route("https://github.com/**", (route) => route.fulfill({ contentType: "text/html", body: "<title>stand-in</title>" }));
});
test.after(async () => { await env.close(); });

const w = (fn, arg) => env.worker.evaluate(fn, arg);
// Each check is "two days later", so it is never skipped as too soon.
const githubSays = (status, body) => {
  clock += 2 * 86400000;
  return w(({ status, body, now }) => self.__sheaf.checkUpdate({
    now,
    fetch: async () => ({ ok: status >= 200 && status < 300, status, json: async () => body }),
  }), { status, body, now: clock });
};
const latestIs = (version) => githubSays(200, { tag_name: `v${version}`, html_url: `https://github.com/${REPO}/releases/tag/v${version}`, draft: false, prerelease: false });
const seed = (n) => w(async (n) => {
  const t = Date.now();
  const recs = [];
  for (let i = 0; i < n; i++) recs.push(self.__sheaf.newRecord({ url: `https://example.org/page/${i}`, name: `Example page ${i}`, category: "Product", subcategory: "Design tool", categorySource: "rules" }, t - i * 1000));
  await self.__sheaf.store.putMany(recs);
}, n);
async function open(width = 1440, height = 900) {
  const page = await env.context.newPage();
  await page.setViewportSize({ width, height });
  await page.goto(`chrome-extension://${env.extensionId}/library/library.html`);
  await page.waitForSelector("[data-ready]");
  await page.evaluate(() => document.fonts.ready);
  return page;
}
const line = async (page) => (await page.locator("#version").innerText()).replace(/\s+/g, " ").trim();
const waitLine = (page, want) => page.waitForFunction((want) => document.getElementById("version").innerText.replace(/\s+/g, " ").trim() === want, want, { timeout: 5000 });
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const boxes = (page, selectors) => page.evaluate((sels) => sels.flatMap((s) => [...document.querySelectorAll(s)].filter((n) => n.getClientRects().length).map((n) => {
  const r = n.getBoundingClientRect();
  return [s, ...[r.x, r.y, r.width, r.height].map((v) => Math.round(v * 100) / 100)];
})), selectors);

test("by default the footer says which version is installed, and nothing else", async () => {
  assert.deepEqual(await w(() => self.__sheaf.updateStatus()), { current: INSTALLED, latest: null, url: null, available: false });
  const page = await open();
  assert.equal(await line(page), `Version ${INSTALLED}`);
  assert.equal(await page.locator("#version a, #version button").count(), 0);
  assert.equal(await page.locator("#settings #version").isVisible(), true, "in the footer");
  // the Google line at the top is as it was
  assert.match((await page.locator("#sync").innerText()).replace(/\s+/g, " "), /^Connect Google Your sites are kept on this computer only\./);
  await page.close();
});

test("the worker checks on its own at start-up, at most once a day, with a daily alarm", async () => {
  // The start-up check ran against an address that leads nowhere (see fixtures): it failed
  // quietly and wrote down when it asked.
  await env.worker.evaluate(async () => { for (let i = 0; i < 100 && !(await self.__sheaf.store.getMeta()).update; i++) await new Promise((r) => setTimeout(r, 50)); });
  const first = await w(async () => (await self.__sheaf.store.getMeta()).update);
  assert.equal(typeof first.checkedAt, "number");
  // Where a proxy carries the request past the dead address, GitHub answers for real: then
  // the latest release is a plain version number, never anything else.
  assert.ok(first.latest == null || /^\d+\.\d+\.\d+$/.test(first.latest), String(first.latest));
  assert.deepEqual(await w(() => self.__sheaf.checkUpdate()), { status: "skipped" }, "not asked twice in a day");
  const alarm = await w(() => chrome.alarms.get("update-check"));
  assert.equal(alarm.periodInMinutes, 180); // every few hours; the worker itself keeps a day between two requests
  assert.deepEqual(manifest.host_permissions, ["http://*/*", "https://*/*"], "no new permission was needed");
});

test("a newer version: one line in the footer, with Download and How to update", async () => {
  const page = await open();
  assert.equal(await line(page), `Version ${INSTALLED}`);
  assert.deepEqual(await latestIs(NEWER), { status: "checked" });
  await waitLine(page, NOTICE); // an open library notices without a reload
  assert.deepEqual(await w(() => self.__sheaf.updateStatus()), { current: INSTALLED, latest: NEWER, url: RELEASE, available: true });

  const links = await page.locator("#version a").evaluateAll((as) => as.map((a) => [a.id, a.textContent, a.href, a.target, a.rel, getComputedStyle(a).textDecorationLine]));
  assert.deepEqual(links, [
    ["update-download", "Download", RELEASE, "_blank", "noopener", "underline"],
    ["update-how", "How to update", HOW_TO_UPDATE_URL, "_blank", "noopener", "underline"],
  ]);
  assert.equal(await page.locator("#version button").count(), 0, "nothing to dismiss: it goes once they update");

  for (const [id, url] of [["update-download", RELEASE], ["update-how", HOW_TO_UPDATE_URL]]) {
    const [tab] = await Promise.all([env.context.waitForEvent("page"), page.locator(`#${id}`).click()]);
    await tab.waitForURL(url);
    await tab.close();
  }
  assert.ok(page.url().endsWith("/library/library.html"), "the library stays open behind the new tab");

  // still there after a reload, and after a day when GitHub cannot be reached
  await page.reload();
  await page.waitForSelector("[data-ready]");
  await waitLine(page, NOTICE);
  for (const status of [403, 404]) assert.deepEqual(await githubSays(status, { message: "no" }), { status: "failed" });
  await page.reload();
  await page.waitForSelector("[data-ready]");
  await waitLine(page, NOTICE);

  // once the installed version is the latest, the line is the plain version again
  await latestIs(INSTALLED);
  await waitLine(page, `Version ${INSTALLED}`);
  assert.equal(await page.locator("#version a").count(), 0);
  await page.close();
});

test("a draft, a prerelease or a link to somewhere else is never offered", async () => {
  await latestIs(INSTALLED);
  const page = await open();
  for (const body of [
    { tag_name: "v9.0.0", html_url: RELEASE, draft: true },
    { tag_name: "v9.0.0", html_url: RELEASE, prerelease: true },
    { tag_name: "v9.0.0", html_url: "https://example.com/get" },
    { tag_name: "newest", html_url: RELEASE },
  ]) {
    assert.deepEqual(await githubSays(200, body), { status: "failed" });
    assert.equal((await w(() => self.__sheaf.updateStatus())).available, false);
  }
  await page.reload();
  await page.waitForSelector("[data-ready]");
  assert.equal(await line(page), `Version ${INSTALLED}`);
  await page.close();
});

test("the notice moves nothing: same page with and without it at 1440, 1024, 768 and 390 px", async () => {
  await seed(60); // enough for the footer's own page arrows to be on screen
  const OTHERS = [".logo", ".search", "#import", "#export", "#syncbar", "#sync-status", ".tab", "#range", "#prev", "#next", "#table", "#thead", ".row.body", "#backup-toggle", "#shortcut-foot", "#pager-bottom", "#range-bottom", "#prev-bottom", "#next-bottom", "#settings"];
  for (const width of [1440, 1024, 768, 390]) {
    await latestIs(INSTALLED);
    const page = await open(width, 900);
    await waitLine(page, `Version ${INSTALLED}`);
    const before = await boxes(page, OTHERS);
    assert.equal(before.filter((b) => b[0] === "#prev-bottom").length, 1);
    const plain = await page.locator("#version").boundingBox();
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    if (SHOTS) await shot(page, width, "plain");

    await latestIs(NEWER);
    await waitLine(page, NOTICE);
    assert.deepEqual(await boxes(page, OTHERS), before, `something moved at ${width}`);
    assert.equal(await page.evaluate(() => document.documentElement.scrollHeight), height, `the page grew at ${width}`);
    assert.equal(await sideways(page), 0, `sideways scroll at ${width}`);
    const notice = await page.locator("#version").boundingBox();
    assert.equal(notice.x, plain.x, `the line starts where the version did at ${width}`);
    assert.equal(notice.y, plain.y);
    assert.equal(notice.height, plain.height, `the line is as high as the version was at ${width}`);
    const parts = await page.evaluate(() => [...document.querySelectorAll("#version .what, #version a")].map((n) => {
      const rects = [...n.getClientRects()];
      const r = n.getBoundingClientRect();
      return { text: n.textContent, x: r.x, right: r.right, lines: rects.length, h: r.height, color: getComputedStyle(n).color };
    }));
    assert.equal(parts.length, 3);
    for (const p of parts) {
      assert.ok(p.x >= 0 && p.right <= width, `${p.text} is cut off at ${width}`);
      assert.equal(p.lines, 1, `${p.text} breaks in the middle at ${width}`);
    }
    if (width <= 720) for (const p of parts.slice(1)) assert.ok(p.h >= 40, `${p.text} is ${p.h}px high to tap`);
    if (SHOTS) await shot(page, width, "notice");
    await page.close();
  }
});

test("on the smallest phones the notice takes two lines and still moves nothing", async () => {
  const OTHERS = ["#syncbar", "#table", ".row.body", "#backup-toggle", "#shortcut-foot", "#pager-bottom", "#prev-bottom", "#next-bottom", "#settings"];
  for (const [width, version] of [[360, NEWER], [360, "12.34.56.789"], [320, NEWER], [320, "12.34.56.789"]]) {
    await latestIs(INSTALLED);
    const page = await open(width, 900);
    await waitLine(page, `Version ${INSTALLED}`);
    const before = await boxes(page, [...OTHERS, "#version"]);
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    await latestIs(version);
    await waitLine(page, `Version ${version} is available Download · How to update`); // two lines, so no dot between them
    const tops = await page.evaluate(() => [...document.querySelectorAll("#version .what, #version a")].map((n) => Math.round(n.getClientRects()[0].top)));
    assert.ok(tops[1] > tops[0] && tops[2] === tops[1], "what is out on the first line, what to do on the second");
    assert.deepEqual(await boxes(page, [...OTHERS, "#version"]), before, `something moved at ${width} with ${version}`);
    assert.equal(await page.evaluate(() => document.documentElement.scrollHeight), height);
    assert.equal(await sideways(page), 0, `sideways scroll at ${width}`);
    const parts = await page.evaluate(() => [...document.querySelectorAll("#version .what, #version a")].map((n) => ({ text: n.textContent, x: n.getBoundingClientRect().x, right: n.getBoundingClientRect().right, lines: n.getClientRects().length })));
    for (const p of parts) {
      assert.ok(p.x >= 0 && p.right <= width, `${p.text} is cut off at ${width}`);
      assert.equal(p.lines, 1, `${p.text} breaks in the middle at ${width}`);
    }
    await page.close();
  }
});

async function shot(page, width, name) {
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.locator("#settings").scrollIntoViewIfNeeded();
  const b = await page.locator("#settings").boundingBox();
  await page.screenshot({ path: path.join(SHOTS, `footer-${width}-${name}.png`), clip: { x: 0, y: Math.max(0, b.y - 110), width, height: Math.min(900 - Math.max(0, b.y - 110), b.height + 150) } });
  await page.evaluate(() => window.scrollTo(0, 0));
}

test("the popup: nothing by default; with a newer version, two quiet words on the link to the library", async () => {
  const openPopup = async () => {
    const popup = await env.context.newPage();
    await popup.setViewportSize({ width: 300, height: 400 });
    await popup.goto(`chrome-extension://${env.extensionId}/popup/popup.html`);
    await popup.waitForSelector("[data-ready]");
    await popup.evaluate(() => document.fonts.ready);
    return popup;
  };
  const REST = ["header svg", ".wordmark", "#page", "#title", "#meta", "#google", "#google-line", "#google-do"];
  await latestIs(INSTALLED);
  let popup = await openPopup();
  assert.equal(await popup.innerText("#library"), "Open library ↗");
  const before = await boxes(popup, REST);
  const right = await popup.locator("#library").evaluate((n) => n.getBoundingClientRect().right);
  await popup.close();

  await latestIs(NEWER);
  popup = await openPopup();
  assert.equal((await popup.innerText("#library")).replace(/\s+/g, " "), "New version · Open library ↗");
  assert.deepEqual(await boxes(popup, REST), before, "the rest of the popup, the Google line included, is where it was");
  const link = await popup.locator("#library").evaluate((n) => { const r = n.getBoundingClientRect(); return { x: r.x, right: r.right, lines: n.getClientRects().length, h: r.height }; });
  const mark = await popup.locator(".wordmark").evaluate((n) => n.getBoundingClientRect().right);
  assert.equal(link.right, right);
  assert.ok(link.x >= mark + 8, "clear of the name");
  assert.ok(link.h <= 18, "on one line");
  assert.ok(await popup.evaluate(() => document.body.scrollWidth) <= 300, "nothing sticks out sideways");
  if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await popup.screenshot({ path: path.join(SHOTS, "popup-notice.png") }); }
  await popup.close();
  await latestIs(INSTALLED);
});
