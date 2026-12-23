import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { launch, allRecords } from "./fixtures.mjs";

let env;
test.before(async () => {
  env = await launch();
});
test.after(async () => {
  await env.close();
});

import { readPage } from "../../content/read-page.js";

// activeTab is only granted by a real shortcut press, so run readPage in the page
// ourselves and hand the signals to the worker's test hook.
const saveWithSignals = async (page, worker) => {
  const signals = await page.evaluate(`(${readPage.toString()})()`);
  return worker.evaluate((s) => self.__sheaf.saveActive({ signals: s }), signals);
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, ms = 5000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error("timeout");
    await sleep(50);
  }
}

const tabIdOf = (worker, url) =>
  worker.evaluate(async (u) => (await chrome.tabs.query({})).find((t) => t.url === u)?.id, url);
const tabOf = (worker, tabId) => worker.evaluate((id) => chrome.tabs.get(id).catch(() => null), tabId);
const badge = (worker, tabId) => worker.evaluate((id) => chrome.action.getBadgeText({ tabId: id }), tabId);
const byUrl = async (worker, url) => (await allRecords(worker)).find((r) => r.url === url);
// What Chrome does when the shortcut is pressed: the worker's own command listener runs.
const pressShortcut = (worker) => worker.evaluate(() => chrome.commands.onCommand.dispatch("save-and-close"));
// Every note the worker sends to a page, as [tabId, title, detail]. The note itself sits
// in a sealed shadow root, so its words are read here, on their way to the page.
const notes = (worker) => worker.evaluate(() => {
  if (!self.__notes) {
    self.__notes = [];
    const send = chrome.tabs.sendMessage.bind(chrome.tabs);
    chrome.tabs.sendMessage = (tabId, msg, ...rest) => {
      if (msg?.type === "sheaf-toast") self.__notes.push([tabId, msg.title, msg.detail]);
      return send(tabId, msg, ...rest);
    };
  }
  return self.__notes.splice(0);
});
const noteGone = (page) => waitFor(async () => (await page.locator("#sheaf-toast").count()) === 0, 6000);
// Nothing a save might disturb: the tab, its address, its place among the tabs, the page
// loaded in it, how far it is scrolled and where the keyboard is.
const snapshot = async (page, worker, tabId) => {
  const { id, url, active, pinned, index, windowId, status } = await tabOf(worker, tabId);
  const inPage = await page.evaluate(() => ({ loaded: (window.__loaded ??= Math.random()), y: scrollY, focus: document.activeElement?.id || document.activeElement?.tagName, hasFocus: document.hasFocus() }));
  return { id, url, active, pinned, index, windowId, status, ...inPage };
};
// A tall page with a field the keyboard is in, scrolled part of the way down.
const settle = (page) => page.evaluate(() => {
  document.body.insertAdjacentHTML("beforeend", '<div style="height:3000px"></div><input id="field">');
  document.getElementById("field").focus({ preventScroll: true });
  scrollTo(0, 420);
});

test("the shortcut saves the page and leaves its tab exactly as it is, with a note on that tab only", async () => {
  const { context, worker, serverUrl } = env;
  const other = await context.newPage();
  await other.goto(`${serverUrl}/blog.html?other=1`);
  const page = await context.newPage();
  const url = `${serverUrl}/portfolio.html`;
  await page.goto(url);
  await page.bringToFront();
  await settle(page);
  const tabId = await tabIdOf(worker, url);
  const tabs = (await worker.evaluate(() => chrome.tabs.query({}))).map((t) => t.id);
  const before = await snapshot(page, worker, tabId);
  assert.deepEqual([before.active, before.y, before.focus], [true, 420, "field"]);
  await notes(worker);

  await pressShortcut(worker);
  await waitFor(() => page.locator("#sheaf-toast").count());
  const recs = await allRecords(worker);
  assert.equal(recs.length, 1);
  assert.equal(recs[0].category, "Portfolio");

  // the tab: still there, still in front, same address, not reloaded, not scrolled, keyboard where it was
  assert.deepEqual(await snapshot(page, worker, tabId), before);
  assert.equal(page.isClosed(), false);
  assert.deepEqual((await worker.evaluate(() => chrome.tabs.query({}))).map((t) => t.id), tabs, "no tab was closed or opened");

  // the note: on the saved tab, and nowhere else
  assert.deepEqual(await notes(worker), [[tabId, "Saved", `${recs[0].name} — Portfolio · ${recs[0].subcategory}`]]);
  assert.equal(await other.locator("#sheaf-toast").count(), 0);
  // it takes no clicks and no focus, and goes away by itself
  assert.equal(await page.locator("#sheaf-toast").evaluate((n) => getComputedStyle(n).pointerEvents), "none");
  await noteGone(page);
  assert.equal(await other.locator("#sheaf-toast").count(), 0);
  assert.deepEqual(await snapshot(page, worker, tabId), before);

  // the toolbar icon on that tab says "saved" at once
  await waitFor(async () => (await badge(worker, tabId)) === "1", 1000);
  await other.close();
  await page.close();
});

test("pressing the shortcut again says Already saved: no second entry, the same saved date, the tab untouched", async () => {
  const { context, worker, serverUrl } = env;
  const page = await context.newPage();
  const url = `${serverUrl}/portfolio.html`; // saved by the first test
  await page.goto(url);
  await page.bringToFront();
  const first = await waitFor(async () => { const r = await byUrl(worker, url); return r.visits === 2 ? r : null; }); // opening it again was a visit
  await settle(page);
  const tabId = await tabIdOf(worker, url);
  const before = await snapshot(page, worker, tabId);
  const count = (await allRecords(worker)).length;
  await notes(worker);
  for (let press = 0; press < 2; press++) {
    await pressShortcut(worker);
    await waitFor(async () => (await notes(worker)).some(([id, title, detail]) => id === tabId && title === "Already saved" && detail === `${first.name} — ${first.category} · ${first.subcategory}`));
    await waitFor(() => page.locator("#sheaf-toast").count());
  }
  assert.equal(await page.locator("#sheaf-toast").count(), 1, "one note at a time");
  assert.equal((await allRecords(worker)).length, count);
  const again = await byUrl(worker, url);
  assert.deepEqual([again.savedAt, again.editedAt, again.visits], [first.savedAt, first.editedAt, 2], "pressing again is not a save, an edit or a visit");
  assert.deepEqual(await snapshot(page, worker, tabId), before);
  await page.close();
});

test("the keys pressed twice in one go on a new page: one entry, and the note still says Saved", async () => {
  const { context, worker, serverUrl } = env;
  const page = await context.newPage();
  const url = `${serverUrl}/portfolio.html?twice=1`;
  await page.goto(url);
  await page.bringToFront();
  const tabId = await tabIdOf(worker, url);
  await notes(worker);
  await pressShortcut(worker);
  await pressShortcut(worker);
  await waitFor(() => page.locator("#sheaf-toast").count());
  await sleep(600);
  const saved = (await allRecords(worker)).filter((r) => r.url === url);
  assert.equal(saved.length, 1);
  assert.deepEqual(await notes(worker), [[tabId, "Saved", `${saved[0].name} — ${saved[0].category} · ${saved[0].subcategory}`]]);
  assert.equal(await page.locator("#sheaf-toast").count(), 1);
  // pressed again later, it is a question about a saved page and gets its answer
  await sleep(1500);
  await pressShortcut(worker);
  await waitFor(async () => (await notes(worker)).some(([id, title]) => id === tabId && title === "Already saved"));
  assert.equal((await allRecords(worker)).filter((r) => r.url === url).length, 1);
  assert.equal(page.isClosed(), false);
  await page.close();
});

test("a long name in the note is cut to fit: the dash follows it at the same small gap, and the category is whole", async () => {
  const { context, serverUrl } = env;
  const page = await context.newPage();
  await page.setViewportSize({ width: 420, height: 300 });
  await page.goto(`${serverUrl}/blog.html?gap=1`);
  // The note's own code, run in the page with its sealed root left open so it can be measured.
  const src = fs.readFileSync(new URL("../../content/key.js", import.meta.url), "utf8").replace('mode: "closed"', 'mode: "open"');
  const measure = (name) => page.evaluate(({ src, name }) => {
    let listener;
    window.chrome = { runtime: { sendMessage: async () => ({}), onMessage: { addListener: (f) => { listener = f; } } } };
    delete globalThis.__sheafKey;
    (0, eval)(src);
    listener({ type: "sheaf-toast", title: "Saved", detail: `${name} — Blog · Design`, name, filed: "Blog · Design" });
    const root = document.getElementById("sheaf-toast").shadowRoot;
    const [n, c, t] = [".n", ".c", ".t"].map((q) => root.querySelector(q));
    const out = { name: n.textContent, filed: c.textContent, gap: c.getBoundingClientRect().left - n.getBoundingClientRect().right, fits: n.scrollWidth <= n.clientWidth, left: t.getBoundingClientRect().left, right: innerWidth - t.getBoundingClientRect().right };
    document.getElementById("sheaf-toast").remove();
    return out;
  }, { src, name });
  const short = await measure("Progressive Disclosure");
  assert.equal(short.name, "Progressive Disclosure");
  const long = await measure("A very long page name that goes on and on and on past the end of the note");
  assert.match(long.name, /^A very long page name.*…$/);
  assert.equal(long.filed, "— Blog · Design");
  assert.ok(long.fits, "the cut name fits its box");
  assert.ok(Math.abs(long.gap - short.gap) < 0.5 && short.gap > 2 && short.gap < 6, `gaps ${short.gap} and ${long.gap}`);
  assert.ok(long.left >= 16 && long.right >= 16, "the note stays inside the window");
  await page.close();
});

test("visits are counted across same-tab navigation", async () => {
  const { context, worker, serverUrl } = env;
  const save = async (path) => {
    const p = await context.newPage();
    await p.goto(`${serverUrl}/${path}`);
    await p.bringToFront();
    await saveWithSignals(p, worker);
    assert.equal(p.isClosed(), false);
    await p.close();
  };
  await save("blog.html"); // portfolio.html was saved, and opened once more, by the tests above
  const visits = async (path) =>
    (await allRecords(worker)).find((r) => r.url === `${serverUrl}/${path}`)?.visits;
  const had = await visits("portfolio.html");
  assert.equal(had, 2);
  assert.equal(await visits("blog.html"), 1);

  const tab = await context.newPage();
  await tab.goto(`${serverUrl}/portfolio.html`);
  await waitFor(async () => (await visits("portfolio.html")) === had + 1);
  await tab.goto(`${serverUrl}/blog.html`);
  await waitFor(async () => (await visits("blog.html")) === 2);
  assert.equal(await visits("portfolio.html"), had + 1);
  await tab.goBack();
  await waitFor(async () => (await visits("portfolio.html")) === had + 2);
  assert.equal(await visits("blog.html"), 2);
  await tab.close();
});

test("two hash routes of one page are saved as two entries", async () => {
  const { context, worker, serverUrl } = env;
  const open = async (hash) => {
    const p = await context.newPage();
    await p.goto(`${serverUrl}/portfolio.html${hash}`);
    await p.bringToFront();
    return p;
  };
  const before = (await allRecords(worker)).length;
  const a = await open("#/projects/alpha");
  assert.equal((await saveWithSignals(a, worker)).status, "saved");
  const b = await open("#/projects/beta");
  assert.equal((await saveWithSignals(b, worker)).status, "saved");
  assert.equal((await allRecords(worker)).length, before + 2);
  assert.ok(await byUrl(worker, `${serverUrl}/portfolio.html#/projects/beta`));
  // both tabs are still open, each on its own route
  await sleep(300);
  assert.deepEqual([a.isClosed(), b.isClosed()], [false, false]);
  assert.deepEqual([a.url(), b.url()], [`${serverUrl}/portfolio.html#/projects/alpha`, `${serverUrl}/portfolio.html#/projects/beta`]);
  await a.close();
  await b.close();
});

test("a tab that went on to another page while it was read: the page read is saved, the tab is left alone and its icon tells the truth", async () => {
  const { context, worker, serverUrl } = env;
  const page = await context.newPage();
  await page.goto(`${serverUrl}/portfolio.html#/stale`);
  const stale = await page.evaluate(`(${readPage.toString()})()`);
  const now = `${serverUrl}/blog.html#/now-showing`;
  await page.goto(now);
  await page.bringToFront();
  const tabId = await tabIdOf(worker, now);
  const before = await snapshot(page, worker, tabId);
  await notes(worker);
  // The page was read while it showed #/stale; by the time it is saved the tab shows something else.
  const result = await worker.evaluate((s) => self.__sheaf.saveActive({ signals: s }), stale);
  assert.equal(result.status, "saved");
  const saved = await byUrl(worker, `${serverUrl}/portfolio.html#/stale`);
  assert.ok(saved);
  assert.equal(await byUrl(worker, now), undefined);
  // the note names the page that was saved, so it cannot be read as "this page"
  await waitFor(() => page.locator("#sheaf-toast").count());
  assert.deepEqual(await notes(worker), [[tabId, "Saved", `${saved.name} — ${saved.category} · ${saved.subcategory}`]]);
  await sleep(300);
  assert.deepEqual(await snapshot(page, worker, tabId), before);
  assert.equal(await badge(worker, tabId), "", "the page now in the tab is not saved, and the icon does not say it is");
  await page.close();
});

test("the same page open in two tabs: the note goes to the tab the save came from, not to its twin", async () => {
  const { context, worker, serverUrl } = env;
  const url = `${serverUrl}/blog.html?twin=1`;
  const twin = await context.newPage();
  await twin.goto(url);
  const twinId = await tabIdOf(worker, url);
  const page = await context.newPage();
  await page.goto(url);
  const tabId = (await worker.evaluate(async (u) => (await chrome.tabs.query({})).filter((t) => t.url === u).map((t) => t.id), url)).find((id) => id !== twinId);
  await twin.bringToFront(); // the twin is in front; the save names the other tab
  await notes(worker);
  assert.equal((await worker.evaluate((id) => self.__sheaf.saveActive({ tabId: id }), tabId)).status, "saved");
  await waitFor(() => page.locator("#sheaf-toast").count());
  assert.deepEqual((await notes(worker)).map(([id, title]) => [id, title]), [[tabId, "Saved"]]);
  assert.equal(await twin.locator("#sheaf-toast").count(), 0);
  assert.equal((await tabOf(worker, twinId)).active, true, "the tab in front stays in front");
  assert.equal((await tabOf(worker, tabId)).active, false, "the saved tab is not brought forward");
  await noteGone(page);
  assert.equal(await twin.locator("#sheaf-toast").count(), 0);
  await twin.close();
  await page.close();
});

test("when the page cannot be read the tab title is used", async () => {
  const { context, worker, serverUrl } = env;
  const page = await context.newPage();
  const url = `${serverUrl}/portfolio.html#/unread`;
  await page.goto(url);
  await page.bringToFront();
  // No override: executeScript is refused here (no activeTab grant), like a page that cannot be read.
  const t0 = Date.now();
  const result = await worker.evaluate(() => self.__sheaf.saveActive());
  assert.equal(result.status, "saved");
  assert.ok(Date.now() - t0 < 3000);
  assert.equal((await byUrl(worker, url)).name, "Jane Doe - Designer");
  // the note still shows there, and the tab stays
  await waitFor(() => page.locator("#sheaf-toast").count());
  assert.equal(page.isClosed(), false);
  assert.equal(page.url(), url);
  await page.close();
});

test("a page that has no listener yet (it was open before Sheaf was installed) is given one, and still shows the note", async () => {
  const { context, worker, serverUrl } = env;
  const other = await context.newPage();
  await other.goto(`${serverUrl}/blog.html?other=2`);
  const page = await context.newPage();
  const url = `${serverUrl}/blog.html?late=1`;
  await page.goto(url);
  await page.bringToFront();
  const tabId = await tabIdOf(worker, url);
  // The first try finds nobody listening, as on such a page; the worker's own second try is real.
  await worker.evaluate(() => {
    self.__injected = [];
    const send = chrome.tabs.sendMessage.bind(chrome.tabs);
    const inject = chrome.scripting.executeScript.bind(chrome.scripting);
    let failed = false;
    chrome.tabs.sendMessage = (...args) => {
      if (args[1]?.type !== "sheaf-toast" || failed) return send(...args);
      failed = true;
      return Promise.reject(new Error("Could not establish connection. Receiving end does not exist."));
    };
    chrome.scripting.executeScript = (details) => { self.__injected.push([details.target.tabId, details.files]); return inject(details); };
  });
  assert.equal((await saveWithSignals(page, worker)).status, "saved");
  await waitFor(() => page.locator("#sheaf-toast").count());
  assert.deepEqual(await worker.evaluate(() => self.__injected), [[tabId, ["content/key.js"]]]);
  assert.equal(await page.locator("#sheaf-toast").count(), 1);
  assert.equal(await other.locator("#sheaf-toast").count(), 0);
  // given the listener a second time, the page still answers the keys once (see content/key.js)
  await noteGone(page);
  await other.close();
  await page.close();
});

test("a pinned tab is saved like any other: it stays open, pinned and in place, with the same note", async () => {
  const { context, worker, serverUrl } = env;
  const page = await context.newPage();
  const url = `${serverUrl}/blog.html#/pinned`;
  await page.goto(url);
  await page.bringToFront();
  const tabId = await tabIdOf(worker, url);
  await worker.evaluate((id) => chrome.tabs.update(id, { pinned: true }), tabId);
  const before = await snapshot(page, worker, tabId);
  assert.equal(before.pinned, true);
  await notes(worker);
  const result = await saveWithSignals(page, worker);
  assert.equal(result.status, "saved");
  await waitFor(() => page.locator("#sheaf-toast").count());
  const saved = await byUrl(worker, url);
  assert.deepEqual(await notes(worker), [[tabId, "Saved", `${saved.name} — ${saved.category} · ${saved.subcategory}`]]);
  await sleep(300);
  assert.equal(page.isClosed(), false);
  assert.deepEqual(await snapshot(page, worker, tabId), before);
  await page.close();
});

test("the icon files load, a saved tab shows its visit count, and the error mark clears", async () => {
  const { context, worker, serverUrl } = env;
  for (const kind of ["idle", "saved", "done"]) {
    await worker.evaluate((k) => chrome.action.setIcon({ path: self.__sheaf.icon.paths(k) }), kind);
  }
  await worker.evaluate(() => chrome.action.setIcon({ path: self.__sheaf.icon.paths("idle") }));

  const page = await context.newPage();
  const url = `${serverUrl}/blog.html`; // saved earlier in this file
  await page.goto(url);
  await page.bringToFront();
  const tabId = await tabIdOf(worker, url);
  const visits = (await byUrl(worker, url)).visits;
  await waitFor(async () => (await badge(worker, tabId)) === String((await byUrl(worker, url)).visits) && (await byUrl(worker, url)).visits >= visits);
  assert.notEqual(await badge(worker, tabId), "");
  await page.close();

  const bad = await context.newPage();
  await bad.goto("chrome://version");
  await bad.bringToFront();
  const badId = await tabIdOf(worker, "chrome://version/");
  await notes(worker);
  const result = await worker.evaluate(() => self.__sheaf.saveActive());
  assert.equal(result.status, "unsaveable");
  assert.deepEqual(await notes(worker), [], "Chrome keeps extensions out of this page: the icon's mark is the answer, no note is tried");
  await waitFor(async () => (await badge(worker, badId)) === "✕");
  // A late tab update or a write to the library must not wipe the mark early.
  await worker.evaluate(async (id) => {
    await self.__sheaf.icon.showFor(id, null);
    const rec = self.__sheaf.newRecord({ url: "https://unrelated.example.com/", name: "Unrelated", category: "Other", subcategory: "Resource", categorySource: "rules" }, Date.now());
    await self.__sheaf.store.put(rec);
    await self.__sheaf.store.remove([rec.key]);
  }, badId);
  await sleep(400);
  assert.equal(await badge(worker, badId), "✕");
  await waitFor(async () => (await badge(worker, badId)) === "", 4000);
  assert.equal(bad.isClosed(), false);
  await bad.close();
});

test("saving the only tab in a window leaves the window as it was: that one tab, nothing opened beside it", async () => {
  const { worker, serverUrl } = env;
  const url = `${serverUrl}/blog.html#/only-tab`;
  const { windowId, tabId } = await worker.evaluate(async (u) => {
    const w = await chrome.windows.create({ url: u });
    return { windowId: w.id, tabId: w.tabs[0].id };
  }, url);
  await waitFor(() => worker.evaluate(async (id) => (await chrome.tabs.get(id)).status === "complete", tabId));
  const result = await worker.evaluate((id) => self.__sheaf.saveActive({ tabId: id }), tabId);
  assert.equal(result.status, "saved");
  assert.ok(await byUrl(worker, url));
  await sleep(400);
  const tabs = await worker.evaluate((id) => chrome.tabs.query({ windowId: id }), windowId);
  assert.deepEqual(tabs.map((t) => [t.id, t.url]), [[tabId, url]]);
  await worker.evaluate((id) => chrome.windows.remove(id), windowId);
});

test("a deleted page saved again comes back with its history and its tombstone goes", async () => {
  const { context, worker, serverUrl, extensionId } = env;
  const url = `${serverUrl}/blog.html?again=1`;
  const key = await worker.evaluate((u) => self.__sheaf.newRecord({ url: u }, 0).key, url);
  const stored = () => worker.evaluate((k) => self.__sheaf.store.get(k), key);
  const open = async () => {
    const page = await context.newPage();
    await page.goto(url);
    await page.bringToFront();
    return page;
  };
  assert.equal((await saveWithSignals(await open(), worker)).status, "saved");
  const first = await stored();
  const dev = await worker.evaluate(() => self.__sheaf.store.deviceId());
  assert.deepEqual(first.visitsBy, { [dev]: 1 });
  const visit = await open(); // coming back to a saved page is a visit, counted for this device
  const second = await waitFor(async () => { const r = await stored(); return r.visits === 2 ? r : null; });
  assert.deepEqual(second.visitsBy, { [dev]: 2 });
  assert.equal(second.editedAt, first.editedAt); // a visit is not an edit
  await visit.close();

  const library = await context.newPage();
  await library.goto(`chrome-extension://${extensionId}/library/library.html`);
  await library.waitForSelector("body[data-ready]");
  await library.locator("#search").fill("again=1");
  await library.locator("#thead .cb").click();
  await library.locator(".bulk .del").click();
  const gone = await waitFor(() => worker.evaluate((k) => self.__sheaf.store.getTombstone(k), key));
  assert.equal(await stored(), null);
  assert.equal(gone.record.visits, 2);
  await library.close();

  assert.equal((await saveWithSignals(await open(), worker)).status, "saved");
  const back = await stored();
  assert.deepEqual([back.savedAt, back.visits], [first.savedAt, 3]);
  assert.ok(back.editedAt > gone.deletedAt);
  assert.equal(await worker.evaluate((k) => self.__sheaf.store.getTombstone(k), key), null);
});

test("the 20th saved page writes the first backup without waiting a week", async () => {
  const { context, worker, serverUrl } = env;
  const have = (await allRecords(worker)).length;
  assert.equal((await worker.evaluate(() => self.__sheaf.store.getMeta())).lastBackupAt, null);
  await worker.evaluate(async (n) => {
    const recs = [];
    for (let i = 0; i < n; i++) {
      recs.push(self.__sheaf.newRecord({
        url: `https://first-backup${i}.example.com/`, name: `Page ${i}`,
        category: "Product", subcategory: "Productivity", categorySource: "rules",
      }, Date.now()));
    }
    await self.__sheaf.store.putMany(recs);
  }, 19 - have);
  const page = await context.newPage();
  await page.goto(`${serverUrl}/blog.html?first-backup=1`);
  await page.bringToFront();
  assert.equal((await saveWithSignals(page, worker)).status, "saved");
  const meta = await waitFor(async () => {
    const m = await worker.evaluate(() => self.__sheaf.store.getMeta());
    return m.lastBackupAt ? m : null;
  });
  assert.equal(meta.lastBackupCount, 20);
  assert.equal(meta.backups.length, 1);
  const [item] = await worker.evaluate((id) => chrome.downloads.search({ id }), meta.backups[0]);
  assert.equal(item.state, "complete");
  const alarms = await worker.evaluate(() => chrome.alarms.getAll());
  assert.deepEqual(alarms.map((a) => a.name).sort(), ["update-check", "weekly-backup"]); // the first-backup alarm is retired; the daily version check has its own
});
