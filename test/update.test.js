import test from "node:test";
import assert from "node:assert/strict";
import { compareVersions, isNewer, isReleaseUrl, parseRelease, parseVersion } from "../lib/update.js";
import { REPO, RELEASES_URL, UPDATE_API, HOW_TO_UPDATE_URL } from "../lib/config.js";
import { createUpdater, ensureUpdateAlarm, UPDATE_ALARM, UPDATE_PERIOD_MIN } from "../background/update.js";
import { createStore, memoryArea } from "../lib/store.js";

const PAGE = `https://github.com/${REPO}/releases/tag/v0.2.0`;
const release = (over = {}) => ({ tag_name: "v0.2.0", html_url: PAGE, draft: false, prerelease: false, ...over });
const DAY = 24 * 60 * 60 * 1000;
const T0 = Date.UTC(2026, 0, 10);

test("the addresses all belong to the project's own repository", () => {
  assert.equal(REPO, "Vishal-Kaul/Sheaf");
  assert.equal(RELEASES_URL, "https://github.com/Vishal-Kaul/Sheaf/releases/latest");
  assert.equal(UPDATE_API, "https://api.github.com/repos/Vishal-Kaul/Sheaf/releases/latest");
  assert.equal(HOW_TO_UPDATE_URL, "https://github.com/Vishal-Kaul/Sheaf#updating");
});

test("compareVersions orders dotted numbers, with or without a leading v", () => {
  assert.equal(compareVersions("0.2.0", "0.1.0"), 1);
  assert.equal(compareVersions("0.1.0", "0.2.0"), -1);
  assert.equal(compareVersions("v0.1.0", "0.1.0"), 0);
  assert.equal(compareVersions("1.2", "1.2.0"), 0);
  assert.equal(compareVersions("0.10.0", "0.9.9"), 1, "numbers, not text");
  assert.equal(compareVersions("1.0.0", "0.99.99"), 1);
  assert.equal(compareVersions("v2", "1.9.9.9"), 1);
});

test("a version that cannot be read is never newer", () => {
  for (const bad of ["", "latest", "1.2-beta", "v", "1..2", "1.2.3.4.5", "-1.0", " ", "0x10", null, undefined, 12, {}]) {
    assert.equal(parseVersion(bad), null, String(bad));
    assert.equal(compareVersions(bad, "0.1.0"), 0, String(bad));
    assert.equal(isNewer("0.1.0", bad), false, String(bad));
    assert.equal(isNewer(bad, "0.2.0"), false, String(bad));
  }
});

test("isNewer: only a higher number counts", () => {
  assert.equal(isNewer("0.1.0", "0.2.0"), true);
  assert.equal(isNewer("0.1.0", "v0.1.1"), true);
  assert.equal(isNewer("0.1.0", "0.1.0"), false);
  assert.equal(isNewer("0.2.0", "0.1.0"), false);
});

test("parseRelease takes a finished release of this project and nothing else", () => {
  assert.deepEqual(parseRelease(release()), { version: "0.2.0", url: PAGE });
  assert.deepEqual(parseRelease(release({ tag_name: "0.3" })), { version: "0.3", url: `https://github.com/${REPO}/releases/tag/0.3` });
  assert.equal(parseRelease(release({ draft: true })), null);
  assert.equal(parseRelease(release({ prerelease: true })), null);
  assert.equal(parseRelease(release({ tag_name: "nightly" })), null);
  assert.equal(parseRelease(release({ tag_name: undefined })), null);
  assert.equal(parseRelease(release({ html_url: "https://example.com/Vishal-Kaul/Sheaf/releases/tag/v0.2.0" })), null);
  assert.equal(parseRelease(release({ html_url: "https://github.com.example.com/Vishal-Kaul/Sheaf/releases/tag/v0.2.0" })), null);
  assert.equal(parseRelease(release({ html_url: `https://someone@github.com/${REPO}/releases/tag/v0.2.0` })), null);
  assert.equal(parseRelease(release({ html_url: `http://github.com/${REPO}/releases/tag/v0.2.0` })), null);
  assert.equal(parseRelease(release({ html_url: "https://github.com/" })), null);
  assert.equal(parseRelease(release({ draft: "false" })), null);
  assert.equal(parseRelease(release({ draft: undefined })), null);
  assert.equal(parseRelease(release({ html_url: "javascript:alert(1)" })), null);
  assert.equal(parseRelease(release({ html_url: undefined })), null);
  for (const bad of [null, undefined, "", "v0.2.0", 7, []]) assert.equal(parseRelease(bad), null);
  assert.equal(parseRelease({ message: "Not Found" }), null);
});

test("the download link is built from the project's name and the tag, never taken from the answer", () => {
  // The project was once called sSheaf; GitHub answers with whatever it is called now.
  for (const html_url of [
    "https://github.com/Vishal-Kaul/Sheaf/releases/tag/v0.2.0",
    "https://github.com/Vishal-Kaul/sSheaf/releases/tag/v0.2.0",
    "https://github.com/Vishal-Kaul/Renamed-Later/releases/tag/v0.2.0",
    // An address that reads as this project's but resolves to another one.
    `https://github.com/${REPO}/releases/../../../evil/repo/releases/tag/v0.2.0`,
    `https://github.com/${REPO}/releases/%2e%2e/%2e%2e/%2e%2e/evil/repo/releases/tag/v0.2.0`,
  ]) {
    assert.deepEqual(parseRelease(release({ html_url })), { version: "0.2.0", url: PAGE }, html_url);
  }
  assert.equal(parseRelease(release({ tag_name: "0.3" })).url, `https://github.com/${REPO}/releases/tag/0.3`);
  assert.equal(parseRelease(release({ html_url: `https://github.com/${REPO}/../../evil/repo` })), null, "not a release page at all");
});

test("isReleaseUrl reads the address the way the browser will", () => {
  assert.equal(isReleaseUrl(PAGE), true);
  assert.equal(isReleaseUrl(`https://github.com/${REPO}/releases/latest`), true);
  for (const bad of [
    `https://github.com/${REPO}/../../evil/repo/releases`,
    `https://github.com/${REPO}/%2e%2e/%2e%2e/evil/repo`,
    `https://github.com/${REPO}/releases/../../../evil/repo/releases/tag/v1`,
    `https://github.com/${REPO}/releases/%2E%2E/%2e%2e/%2e%2e/evil/repo/releases/`,
    `https://github.com/${REPO}-evil/releases/tag/v1`,
    `https://github.com/${REPO}`,
    `https://github.com/${REPO}/issues`,
    `https://x:y@github.com/${REPO}/releases/tag/v1`,
    `https://github.com.example.com/${REPO}/releases/tag/v1`,
    `http://github.com/${REPO}/releases/tag/v1`,
    "javascript:alert(1)", "", "not an address", null, undefined, 7,
  ]) assert.equal(isReleaseUrl(bad), false, String(bad));
});

// ---- the worker's daily check ----

const answer = (status, body) => async () => ({ ok: status >= 200 && status < 300, status, json: async () => { if (body === undefined) throw new SyntaxError("not JSON"); return body; } });

function setup({ current = "0.1.0", fetch = answer(200, release()), timeoutMs } = {}) {
  const store = createStore(memoryArea());
  const calls = [];
  const queued = [];
  let chain = Promise.resolve();
  const serial = (fn) => { queued.push(fn); const p = chain.then(fn); chain = p.catch(() => {}); return p; };
  const state = { current, fetch };
  const updater = createUpdater({
    store, serial, timeoutMs,
    current: () => state.current,
    fetch: (url, init) => { calls.push({ url, init }); return state.fetch(url, init); },
  });
  return { store, updater, calls, queued, state };
}

test("a newer release is noticed, with where to download it", async () => {
  const { store, updater, calls } = setup();
  assert.deepEqual(await updater.status(), { current: "0.1.0", latest: null, url: null, available: false }, "nothing known before the first check");
  assert.deepEqual(await updater.check({ now: T0 }), { status: "checked" });
  assert.deepEqual(await updater.status(), { current: "0.1.0", latest: "0.2.0", url: PAGE, available: true });
  assert.deepEqual((await store.getMeta()).update, { latest: "0.2.0", url: PAGE, checkedAt: T0 });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, UPDATE_API);
  assert.equal(calls[0].init.credentials, "omit", "nothing about the person is sent");
  assert.ok(calls[0].init.signal instanceof AbortSignal);
  assert.equal(calls[0].init.body, undefined);
});

test("the same or an older release is not offered", async () => {
  for (const tag of ["v0.1.0", "0.1", "v0.0.9"]) {
    const { updater } = setup({ fetch: answer(200, release({ tag_name: tag })) });
    assert.deepEqual(await updater.check({ now: T0 }), { status: "checked" });
    const s = await updater.status();
    assert.equal(s.available, false, tag);
    assert.equal(s.url, null, tag);
  }
});

test("anything that is not a finished release of this project is no answer", async () => {
  const cases = {
    garbage: release({ tag_name: "banana" }),
    draft: release({ draft: true }),
    prerelease: release({ prerelease: true }),
    "wrong host": release({ html_url: "https://example.com/download" }),
    "not a release page": release({ html_url: "https://github.com/evil" }),
    "not an object": "v0.2.0",
  };
  for (const [name, body] of Object.entries(cases)) {
    const { store, updater } = setup({ fetch: answer(200, body) });
    assert.deepEqual(await updater.check({ now: T0 }), { status: "failed" }, name);
    assert.deepEqual(await updater.status(), { current: "0.1.0", latest: null, url: null, available: false }, name);
    assert.equal((await store.getMeta()).update.checkedAt, T0, `${name}: asked again tomorrow, not sooner`);
  }
});

test("403, 404, bad JSON and no connection are silent", async () => {
  const fetches = {
    403: answer(403, { message: "API rate limit exceeded" }),
    404: answer(404, { message: "Not Found" }),
    500: answer(500, {}),
    "bad JSON": answer(200, undefined),
    offline: async () => { throw new TypeError("Failed to fetch"); },
    "no answer object": async () => undefined,
  };
  for (const [name, fetch] of Object.entries(fetches)) {
    const { updater } = setup({ fetch });
    assert.deepEqual(await updater.check({ now: T0 }), { status: "failed" }, name);
    assert.equal((await updater.status()).available, false, name);
  }
});

test("a request that never answers is given up on", async () => {
  let aborted = false;
  const hang = (url, init) => new Promise((_, reject) => {
    init.signal.addEventListener("abort", () => { aborted = true; reject(new DOMException("aborted", "AbortError")); });
  });
  const { updater } = setup({ fetch: hang, timeoutMs: 20 });
  assert.deepEqual(await updater.check({ now: T0 }), { status: "failed" });
  assert.equal(aborted, true);
});

test("GitHub is asked at most once in 24 hours, also after a failed check", async () => {
  for (const fetch of [answer(200, release()), answer(403, {})]) {
    const { updater, calls } = setup({ fetch });
    await updater.check({ now: T0 });
    assert.deepEqual(await updater.check({ now: T0 + 1000 }), { status: "skipped" });
    assert.deepEqual(await updater.check({ now: T0 + DAY - 1 }), { status: "skipped" });
    assert.equal(calls.length, 1);
    await updater.check({ now: T0 + DAY });
    assert.equal(calls.length, 2);
  }
});

test("the alarm comes round every few hours, so a wake-up a moment early never costs a day", async () => {
  const { updater, calls } = setup();
  const asked = [];
  const tick = UPDATE_PERIOD_MIN * 60 * 1000;
  let now = T0;
  await updater.check({ now }); // on start-up
  asked.push(now);
  // 30 days of alarms, each landing up to a few seconds early or late.
  for (let i = 1; i <= (30 * DAY) / tick; i++) {
    const jitter = ((i * 7919) % 6001) - 3000;
    now = T0 + i * tick + jitter;
    if ((await updater.check({ now })).status !== "skipped") asked.push(now);
  }
  assert.equal(calls.length, asked.length);
  assert.ok(asked.length >= 25, `asked ${asked.length} times in 30 days`);
  for (let i = 1; i < asked.length; i++) {
    const gap = asked[i] - asked[i - 1];
    assert.ok(gap >= DAY, "never twice in 24 hours");
    assert.ok(gap <= 30 * 60 * 60 * 1000, `no more than about 30 hours apart (was ${gap / 3600000} h)`);
  }
});

test("checks asked for at the same moment make one request", async () => {
  const { updater, calls } = setup();
  const results = await Promise.all([updater.check({ now: T0 }), updater.check({ now: T0 }), updater.check({ now: T0 + 5 })]);
  assert.deepEqual(results.map((r) => r.status), ["checked", "skipped", "skipped"]);
  assert.equal(calls.length, 1);
});

test("a clock set back does not stop the checks for good", async () => {
  const { updater, calls } = setup();
  await updater.check({ now: T0 });
  await updater.check({ now: T0 - 5 * DAY });
  assert.equal(calls.length, 2);
});

test("a known newer version survives a failed check", async () => {
  const { store, updater, state } = setup();
  await updater.check({ now: T0 });
  for (const [i, fetch] of [answer(403, {}), answer(404, {}), async () => { throw new TypeError("offline"); }, answer(200, release({ draft: true }))].entries()) {
    state.fetch = fetch;
    const now = T0 + (i + 1) * DAY;
    assert.deepEqual(await updater.check({ now }), { status: "failed" });
    assert.deepEqual(await updater.status(), { current: "0.1.0", latest: "0.2.0", url: PAGE, available: true });
    assert.deepEqual((await store.getMeta()).update, { latest: "0.2.0", url: PAGE, checkedAt: now });
  }
});

test("the notice clears once the newer version is the one installed", async () => {
  const { updater, state, calls } = setup();
  await updater.check({ now: T0 });
  assert.equal((await updater.status()).available, true);
  state.current = "0.2.0"; // the folder was replaced and the extension reloaded
  assert.deepEqual(await updater.status(), { current: "0.2.0", latest: "0.2.0", url: null, available: false });
  state.current = "0.3.0";
  assert.equal((await updater.status()).available, false);
  assert.equal(calls.length, 1, "no request was needed to notice");
});

test("a stored link that is not this project's is never handed to a page", async () => {
  const { store, updater } = setup();
  await store.setMeta({ update: { latest: "9.9.9", url: "https://example.com/evil", checkedAt: T0 } });
  assert.deepEqual(await updater.status(), { current: "0.1.0", latest: null, url: null, available: false });
  await store.setMeta({ update: { latest: "soon", url: PAGE, checkedAt: T0 } });
  assert.equal((await updater.status()).available, false);
});

test("the answer is written through the save queue, and the request is made outside it", async () => {
  let inFetch = 0;
  const { store, updater, queued } = setup({ fetch: async () => { inFetch = queued.length; return answer(200, release())(); } });
  await store.setMeta({ settings: { backup: false }, lastBackupAt: 5 });
  await updater.check({ now: T0 });
  assert.equal(inFetch, 0, "nothing was queued while GitHub was being asked");
  assert.equal(queued.length, 1);
  const meta = await store.getMeta();
  assert.equal(meta.settings.backup, false, "the rest of the settings are left alone");
  assert.equal(meta.lastBackupAt, 5);
});

test("the alarm is made once, and replaces the once-a-day alarm of an earlier copy", async () => {
  const made = [];
  const map = new Map();
  const alarms = { get: async (n) => map.get(n), create: (n, o) => { made.push([n, o]); map.set(n, o); } };
  const want = { periodInMinutes: UPDATE_PERIOD_MIN, delayInMinutes: UPDATE_PERIOD_MIN };
  await ensureUpdateAlarm(alarms);
  await ensureUpdateAlarm(alarms);
  assert.deepEqual(made, [[UPDATE_ALARM, want]]);
  assert.ok(UPDATE_PERIOD_MIN >= 60 && UPDATE_PERIOD_MIN <= 360, "well inside a day");
  map.set(UPDATE_ALARM, { name: UPDATE_ALARM, periodInMinutes: 1440, scheduledTime: T0 });
  await ensureUpdateAlarm(alarms);
  await ensureUpdateAlarm(alarms);
  assert.deepEqual(made, [[UPDATE_ALARM, want], [UPDATE_ALARM, want]]);
});
