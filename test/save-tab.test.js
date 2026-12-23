import test from "node:test";
import assert from "node:assert/strict";
import * as saveTab from "../lib/save-tab.js";
import { readWithTimeout, signalsFor } from "../lib/save-tab.js";

const never = () => new Promise(() => {});

test("a page read that never answers gives up after the timeout", async () => {
  const t0 = Date.now();
  assert.equal(await readWithTimeout(never, 30), null);
  assert.ok(Date.now() - t0 < 1000);
});

test("a page read that throws or rejects resolves to null", async () => {
  assert.equal(await readWithTimeout(() => Promise.reject(new Error("no access")), 30), null);
  assert.equal(await readWithTimeout(() => { throw new Error("sync"); }, 30), null);
});

test("a quick page read wins the race", async () => {
  assert.deepEqual(await readWithTimeout(async () => ({ url: "https://a.com/" }), 30), { url: "https://a.com/" });
});

test("without page signals the tab's own title and url are used", () => {
  const tab = { url: "https://a.com/x", title: "A page" };
  assert.deepEqual(signalsFor(tab, null), { url: "https://a.com/x", title: "A page" });
  assert.equal(signalsFor({ url: "https://a.com/x", title: "" }, null), null);
  assert.equal(signalsFor({ url: "", title: "New Tab" }, null), null);
});

test("page signals with an empty title borrow the tab title", () => {
  const tab = { url: "https://a.com/x", title: "A page" };
  assert.equal(signalsFor(tab, { url: "https://a.com/x", title: "" }).title, "A page");
  assert.equal(signalsFor(tab, { url: "https://a.com/x", title: "Real" }).title, "Real");
  // ...but not when the page that answered is a different page from the tab's
  assert.equal(signalsFor(tab, { url: "https://a.com/other", title: "" }).title, "");
});

test("saving has no step that closes, moves or reloads a tab", () => {
  assert.deepEqual(Object.keys(saveTab).sort(), ["READ_MS", "readWithTimeout", "signalsFor"]);
});
