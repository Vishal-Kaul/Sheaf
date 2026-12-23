import test from "node:test";
import assert from "node:assert/strict";
import { launch } from "./fixtures.mjs";

let env;
test.before(async () => {
  env = await launch();
});
test.after(async () => {
  await env.close();
});

const tabIdFor = (worker, url) =>
  worker.evaluate(async (u) => (await chrome.tabs.query({})).find((t) => t.url === u)?.id, url);
// `init` runs in the popup before its own script (used to fake the shortcut state).
const openPopup = async (tabId, init) => {
  const p = await env.context.newPage();
  if (init) await p.addInitScript(init);
  await p.goto(`chrome-extension://${env.extensionId}/popup/popup.html?tab=${tabId}`);
  await p.waitForSelector("[data-ready]");
  return p;
};

const text = async (popup, sel) => (await popup.innerText(sel)).replace(/\s+/g, " ").trim();

test("a page not saved yet: its name, where it lives, how it will be filed, one button, and the keys as keycaps", async () => {
  const { context, worker, serverUrl } = env;
  const page = await context.newPage();
  const url = `${serverUrl}/portfolio.html`;
  await page.goto(url);
  const popup = await openPopup(await tabIdFor(worker, url));
  assert.equal(await popup.innerText("#title"), await page.title());
  assert.equal(await popup.getAttribute("#title", "dir"), "auto"); // right-to-left titles read correctly
  assert.equal(await popup.innerText("#meta"), "127.0.0.1:" + new URL(serverUrl).port);
  assert.match(await text(popup, "#filed"), /^Will be filed under (Portfolio|Blog|Product|Service|Other) · \S/);
  assert.equal(await popup.locator("button").first().innerText(), "Save");
  assert.equal(await popup.innerText("#primary"), "Save");
  assert.doesNotMatch(await popup.innerText("main"), /clos/i, "nothing in the popup speaks of closing");
  assert.equal(await text(popup, "#keys"), "or press Option / Alt + Shift + S");
  assert.deepEqual(await popup.locator("#keys kbd").allInnerTexts(), ["Option / Alt", "Shift", "S"]);
  assert.equal(await popup.innerText("#library"), "Open library ↗");
  assert.equal(await popup.evaluate(() => document.body.getBoundingClientRect().width), 300);
  assert.ok(await popup.evaluate(() => document.body.scrollWidth) <= 300, "nothing sticks out sideways");
  // the keys sit on one line under the button, inside the popup
  const [button, keys] = await Promise.all(["#primary", "#keys"].map((s) => popup.locator(s).boundingBox()));
  assert.ok(keys.y >= button.y + button.height && keys.height <= 24, `keys line is ${keys.height}px high`);
  // the filing shown is the one a save gives
  await worker.evaluate(async (id) => self.__sheaf.saveActive({ tabId: id }), await tabIdFor(worker, url));
  const saved = (await worker.evaluate(() => self.__sheaf.store.all())).find((r) => r.url === url);
  assert.equal(await text(popup, "#filed"), `Will be filed under ${saved.category} · ${saved.subcategory}`);
  await worker.evaluate(async (k) => self.__sheaf.store.remove([k]), saved.key);
});

test("a page that does not answer in time gets no category line, never a guess; the popup does not wait for it", async () => {
  const { context, worker, serverUrl } = env;
  const page = await context.newPage();
  const url = `${serverUrl}/blog.html?slow=1`;
  await page.goto(url);
  const tabId = await tabIdFor(worker, url);
  // the page's main thread is busy: nothing can be read from it for a while
  page.evaluate(() => { const end = Date.now() + 2500; while (Date.now() < end); }).catch(() => {});
  await new Promise((r) => setTimeout(r, 200));
  const p = await context.newPage();
  const t0 = Date.now();
  await p.goto(`chrome-extension://${env.extensionId}/popup/popup.html?tab=${tabId}`);
  await p.waitForSelector("[data-painted]");
  assert.ok(Date.now() - t0 < 600, `the popup was up in ${Date.now() - t0} ms`);
  assert.equal(await p.innerText("#primary"), "Save");
  const button = await p.locator("#primary").boundingBox();
  await p.waitForSelector("[data-ready]");
  assert.equal(await text(p, "#filed"), "", "no category guessed from the title");
  assert.equal(await p.locator("#filed-dot").isVisible(), false);
  assert.deepEqual(await p.locator("#primary").boundingBox(), button, "nothing moved");
  await p.close();
  await page.close();
});

test("the popup's keycaps and dots are the size of the library's", async () => {
  const { context, worker, serverUrl } = env;
  const page = await context.newPage();
  const url = `${serverUrl}/portfolio.html?m9=size`;
  await page.goto(url);
  const popup = await openPopup(await tabIdFor(worker, url));
  const size = (sel) => popup.locator(sel).last().evaluate((n) => { const r = n.getBoundingClientRect(); return [r.width, r.height]; });
  assert.deepEqual(await size("#keys kbd"), [20, 20]);
  assert.deepEqual(await size("#filed-dot"), [6, 6]);
  assert.deepEqual(await size("#google-connect").then((s) => s[1]), 28);
  assert.deepEqual(await size("#primary"), [268, 40]);
  await popup.close();
});

test("a saved page: Saved, how it is filed and its visits; no button, nothing that closes the tab", async () => {
  const { context, worker, serverUrl } = env;
  const page = await context.newPage();
  const url = `${serverUrl}/blog.html`;
  await page.goto(url);
  const tabId = await tabIdFor(worker, url);
  await worker.evaluate(async (u) => {
    const rec = self.__sheaf.newRecord({ url: u, name: "Blog", category: "Blog", subcategory: "Design", categorySource: "rules" }, Date.now());
    rec.visits = 1;
    await self.__sheaf.store.put(rec);
  }, url);
  let popup = await openPopup(tabId);
  assert.equal(await popup.innerText("#meta"), `127.0.0.1:${new URL(serverUrl).port} · 1 visit`);
  assert.equal(await text(popup, "#filed"), "Filed under Blog · Design");
  assert.equal(await popup.locator("#filed-dot").evaluate((n) => getComputedStyle(n).backgroundColor), "rgb(201, 138, 11)");
  assert.equal(await text(popup, "#state"), "Saved");
  assert.equal(await popup.getAttribute("#state", "role"), "status");
  assert.equal(await popup.locator("#state .mark").evaluate((n) => getComputedStyle(n).backgroundColor), "rgb(201, 58, 34)");
  assert.equal(await popup.locator("#primary").isVisible(), false);
  assert.equal(await popup.locator("#keys").isVisible(), false);
  // the only controls left are the ones that were always there
  assert.deepEqual(await popup.locator("a:visible, button:visible").allInnerTexts(), ["Open library ↗", "Connect Google"]);
  assert.doesNotMatch(await popup.innerText("main"), /clos/i);
  assert.ok(await popup.evaluate(() => document.body.scrollWidth) <= 300, "nothing sticks out sideways");
  await popup.close();
  await worker.evaluate(async (u) => {
    const all = await self.__sheaf.store.all();
    const r = all.find((x) => x.url === u);
    await self.__sheaf.store.put({ ...r, visits: 3 });
  }, url);
  popup = await openPopup(tabId);
  assert.match(await popup.innerText("#meta"), /· 3 visits$/);
  assert.equal(page.isClosed(), false);
});

test("unsaveable page shows message, no save button and no keys, and still the library link", async () => {
  const { context, worker } = env;
  const page = await context.newPage();
  await page.goto("chrome://version");
  const tabId = await tabIdFor(worker, "chrome://version/");
  const popup = await openPopup(tabId);
  assert.equal(await popup.innerText("#meta"), "This page can’t be saved");
  assert.equal(await popup.locator("#primary").count(), 0);
  assert.equal(await popup.locator("#keys").count(), 0);
  assert.equal(await popup.locator("#filed").isVisible(), false);
  assert.equal(await popup.innerText("#library"), "Open library ↗");
});

test("with no shortcut assigned the popup shows the built-in keys", async () => {
  const { context, worker, serverUrl } = env;
  const page = await context.newPage();
  const url = `${serverUrl}/portfolio.html?m9=unset`;
  await page.goto(url);
  const popup = await openPopup(await tabIdFor(worker, url), () => {
    chrome.commands.getAll = async () => [{ name: "save-and-close", shortcut: "" }];
  });
  assert.equal(await popup.innerText("#primary"), "Save");
  assert.deepEqual(await popup.locator("#keys kbd").allInnerTexts(), ["Option / Alt", "Shift", "S"]);
});

test("a Mac reads the same Option / Alt keycaps; a changed key is shown as set", async () => {
  const { context, worker, serverUrl } = env;
  const page = await context.newPage();
  const url = `${serverUrl}/portfolio.html?m9=mac`;
  await page.goto(url);
  const tabId = await tabIdFor(worker, url);
  let popup = await openPopup(tabId, () => {
    Object.defineProperty(navigator, "userAgentData", { get: () => ({ platform: "macOS" }) });
    chrome.commands.getAll = async () => [{ name: "save-and-close", shortcut: "⌥⇧S" }];
  });
  assert.deepEqual(await popup.locator("#keys kbd").allInnerTexts(), ["Option / Alt", "Shift", "S"]);
  await popup.close();
  popup = await openPopup(tabId, () => {
    chrome.commands.getAll = async () => [{ name: "save-and-close", shortcut: "Ctrl+Shift+Y" }];
  });
  assert.equal(await text(popup, "#keys"), "or press Ctrl + Shift + Y");
});

test("the popup's button saves the page, leaves its tab open and says Saved in place", async () => {
  const { context, worker, serverUrl } = env;
  const other = await context.newPage();
  await other.goto(`${serverUrl}/blog.html?m9=other`);
  const page = await context.newPage();
  const url = `${serverUrl}/portfolio.html?m9=press`;
  await page.goto(url);
  await page.evaluate(() => { window.__loaded = true; document.body.insertAdjacentHTML("beforeend", '<div style="height:3000px"></div>'); scrollTo(0, 420); });
  const tabId = await tabIdFor(worker, url);
  const badge = () => worker.evaluate((id) => chrome.action.getBadgeText({ tabId: id }), tabId);
  assert.equal(await badge(), "");
  const popup = await openPopup(tabId);
  // the worker saves "the active tab": bring the page to the front the way the real popup has it
  await page.bringToFront();
  const tabs = async () => (await worker.evaluate(() => chrome.tabs.query({}))).map((t) => [t.id, t.url, t.active]);
  const before = await tabs();
  const top = await popup.locator("#page").boundingBox();
  const foot = await popup.locator("#google").boundingBox();
  await popup.focus("#primary");
  await popup.keyboard.press("Enter");

  // the popup stays, and says so where the button was
  await popup.waitForFunction(() => document.getElementById("state").innerText.trim() === "Saved");
  assert.equal(popup.isClosed(), false);
  const all = await worker.evaluate(() => self.__sheaf.store.all());
  const saved = all.filter((r) => r.url === url);
  assert.equal(saved.length, 1);
  assert.equal(await text(popup, "#filed"), `Filed under ${saved[0].category} · ${saved[0].subcategory}`);
  assert.equal(await popup.innerText("#meta"), `127.0.0.1:${new URL(serverUrl).port} · 1 visit`);
  assert.equal(await popup.locator("#primary").isVisible(), false);
  assert.equal(await popup.locator("#keys").isVisible(), false);
  assert.deepEqual(await popup.locator("#page").boundingBox(), top, "the page's lines did not move");
  assert.deepEqual(await popup.locator("#google").boundingBox(), foot, "nor did the line at the foot: the window keeps its height");
  // the button the keyboard was on is gone: the keyboard is on the link that is left
  assert.equal(await popup.evaluate(() => document.activeElement.id), "library");

  // the tab: open, in front, same address, not reloaded, not scrolled; no tab closed or opened
  assert.equal(page.isClosed(), false);
  assert.deepEqual(await tabs(), before);
  assert.equal(before.find(([id]) => id === tabId)[2], true);
  assert.deepEqual(await page.evaluate(() => [window.__loaded, scrollY]), [true, 420]);
  // the toolbar icon on that tab says "saved" at once
  assert.equal(await badge(), "1");
  // the popup has said it: no note on the page as well, and none anywhere else
  await new Promise((r) => setTimeout(r, 400));
  assert.equal(await page.locator("#sheaf-toast").count(), 0);
  assert.equal(await other.locator("#sheaf-toast").count(), 0);

  // opened again on the same tab, it reads the same
  const again = await openPopup(tabId);
  assert.equal(await text(again, "#state"), "Saved");
  assert.equal(await text(again, "#filed"), await text(popup, "#filed"));
  assert.equal((await worker.evaluate(() => self.__sheaf.store.all())).filter((r) => r.url === url).length, 1);
});

test("a save that fails says so in the popup and leaves the button to try again", async () => {
  const { context, worker, serverUrl } = env;
  const page = await context.newPage();
  const url = `${serverUrl}/portfolio.html?m9=fail`;
  await page.goto(url);
  const tabId = await tabIdFor(worker, url);
  const popup = await openPopup(tabId);
  await page.goto("chrome://version"); // the tab went somewhere that cannot be saved
  await popup.evaluate(() => document.getElementById("primary").click());
  await popup.focus("#primary");
  await popup.keyboard.press("Enter");
  // said in the line that is read out, where the keys were; the keys are not shown with it
  await popup.waitForFunction(() => document.getElementById("state").innerText.trim() === "Couldn’t save this page");
  assert.equal(await popup.getAttribute("#state", "role"), "status");
  assert.equal(await popup.locator("#keys").isVisible(), false);
  assert.equal(await popup.locator("#state .mark").count(), 0, "no tick on a save that failed");
  assert.equal(await popup.innerText("#primary"), "Save");
  assert.equal(await popup.locator("#primary").isEnabled(), true);
  assert.equal(await popup.evaluate(() => document.activeElement.id), "primary", "the keyboard is still on the button");
  assert.equal(page.isClosed(), false);
  assert.equal((await worker.evaluate(() => self.__sheaf.store.all())).filter((r) => r.url === url).length, 0);
  // the tab comes back to a page that can be saved: the same button now works
  await page.goto(url);
  await popup.keyboard.press("Enter");
  await popup.waitForFunction(() => document.getElementById("state").innerText.trim() === "Saved");
  assert.equal(await popup.locator("#state .mark").count(), 1);
  assert.equal(await popup.locator("#state").evaluate((n) => n.classList.contains("fail")), false);
  assert.equal((await worker.evaluate(() => self.__sheaf.store.all())).filter((r) => r.url === url).length, 1);
});

test("the tab went on to another page while the popup was open: the popup names the page that was saved", async () => {
  const { context, worker, serverUrl } = env;
  const page = await context.newPage();
  const first = `${serverUrl}/portfolio.html?m9=moved`;
  const second = `${serverUrl}/blog.html?m9=movedto`;
  await page.goto(first);
  const tabId = await tabIdFor(worker, first);
  const popup = await openPopup(tabId);
  const firstTitle = await page.title();
  assert.equal(await popup.innerText("#title"), firstTitle);
  await page.goto(second);
  const secondTitle = await page.title();
  assert.notEqual(secondTitle, firstTitle);
  await popup.evaluate(() => document.getElementById("primary").click());
  await popup.waitForFunction(() => document.getElementById("state").innerText.trim() === "Saved");
  const all = await worker.evaluate(() => self.__sheaf.store.all());
  assert.equal(all.filter((r) => r.url === first).length, 0);
  const saved = all.find((r) => r.url === second);
  assert.ok(saved, "the page the tab shows is the one saved");
  assert.equal(await popup.innerText("#title"), secondTitle, "and the one named");
  assert.equal(await text(popup, "#filed"), `Filed under ${saved.category} · ${saved.subcategory}`);
  assert.equal(await popup.innerText("#meta"), `127.0.0.1:${new URL(serverUrl).port} · 1 visit`);
});
