import test from "node:test";
import assert from "node:assert/strict";

// A minimal chrome.action: records the badge text and the icon per tab.
const badges = new Map();
const icons = new Map();
let active = 1;
globalThis.chrome = {
  tabs: { query: async () => [{ id: active }] },
  action: {
    setIcon: async ({ tabId, path }) => { icons.set(tabId, path[16].match(/(\w+)-16\.png$/)[1]); },
    setBadgeBackgroundColor: async () => {},
    setBadgeText: async ({ tabId, text }) => { badges.set(tabId, text); },
  },
};
const icon = await import("../background/icon.js");

test("the error mark stays for its full time, whatever else redraws the icon", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  icon.setResolver(async () => ({ visits: 7 }));
  await icon.flashError();
  assert.equal(badges.get(1), "✕");
  // a late tab update, or a library write, asks for the tab's normal state
  await icon.showFor(1, null);
  await icon.showFor(1, { visits: 7 });
  assert.equal(badges.get(1), "✕");
  // other tabs are not held up
  await icon.showFor(2, { visits: 3 });
  assert.equal(badges.get(2), "3");

  t.mock.timers.tick(1500);
  await new Promise((r) => setImmediate(r));
  assert.equal(badges.get(1), "7");
  await icon.showFor(1, null);
  assert.equal(badges.get(1), "");
});

test("a second failure on another tab does not strand the first mark", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  icon.setResolver(async () => null);
  active = 1;
  await icon.flashError();
  active = 2;
  await icon.flashError();
  assert.equal(badges.get(2), "✕");
  t.mock.timers.tick(1500);
  await new Promise((r) => setImmediate(r));
  assert.equal(badges.get(1), "");
  assert.equal(badges.get(2), "");
});

test("a save puts the tick and the visit count on the saved tab at once, not on the tab in front", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  icon.setResolver(async () => ({ visits: 1 }));
  active = 1;
  await icon.flashDone(5, { visits: 1 });
  assert.equal(icons.get(5), "done");
  assert.equal(badges.get(5), "1");
  assert.notEqual(icons.get(1), "done");
  // a redraw asked for meanwhile does not wipe the tick
  await icon.showFor(5, { visits: 1 });
  assert.equal(icons.get(5), "done");

  t.mock.timers.tick(2000);
  await new Promise((r) => setImmediate(r));
  assert.equal(icons.get(5), "saved");
  assert.equal(badges.get(5), "1");
});

test("a save on a second tab does not strand the tick on the first", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  icon.setResolver(async () => ({ visits: 2 }));
  await icon.flashDone(6, { visits: 2 });
  await icon.flashDone(7, { visits: 2 });
  assert.equal(icons.get(6), "saved");
  assert.equal(icons.get(7), "done");
  t.mock.timers.tick(2000);
  await new Promise((r) => setImmediate(r));
  assert.equal(icons.get(7), "saved");
});
