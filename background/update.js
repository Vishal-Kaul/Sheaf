// Chrome updates only Web Store extensions by itself. A copy loaded from a folder asks
// GitHub at most once a day which version is the latest, and the library says when a newer one is
// out. The request carries nothing about the person or their sites.
import { UPDATE_API } from "../lib/config.js";
import { parseRelease, isNewer, isReleaseUrl, parseVersion } from "../lib/update.js";

export const UPDATE_ALARM = "update-check";
// The alarm comes round every few hours; the day between two requests is kept by check().
// (An alarm once a day would land a moment before or after the day is up, and a day's
// check would then be skipped now and again.)
export const UPDATE_PERIOD_MIN = 180;
const DAY_MS = 24 * 60 * 60 * 1000;
const TIMEOUT_MS = 15000;

export async function ensureUpdateAlarm(alarms) {
  // Also replaces the once-a-day alarm an earlier copy left behind.
  if ((await alarms.get(UPDATE_ALARM))?.periodInMinutes !== UPDATE_PERIOD_MIN) {
    alarms.create(UPDATE_ALARM, { periodInMinutes: UPDATE_PERIOD_MIN, delayInMinutes: UPDATE_PERIOD_MIN });
  }
}

// GitHub's latest release, or null for anything else: offline, too slow, rate-limited
// (403), no release yet (404), not JSON, a draft, a link to somewhere else.
async function latestRelease(fetchFn, timeoutMs) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetchFn(UPDATE_API, {
      signal: ctl.signal,
      credentials: "omit",
      cache: "no-store",
      headers: { Accept: "application/vnd.github+json" },
    });
    if (!res?.ok) return null;
    return parseRelease(await res.json());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

//   store, serial: the library's store and the worker's one queue for writing to it
//   current():     the installed version (the manifest's)
//   fetch:         how GitHub is asked; tests pass their own
export function createUpdater({ store, serial, current, fetch: defaultFetch, timeoutMs = TIMEOUT_MS }) {
  let line = Promise.resolve(); // one check at a time

  async function check({ now = Date.now(), fetch: fetchFn = defaultFetch } = {}) {
    const last = (await store.getMeta()).update?.checkedAt;
    if (typeof last === "number" && now - last >= 0 && now - last < DAY_MS) return { status: "skipped" };
    // GitHub is asked outside the queue: a save never waits for it.
    const found = await latestRelease(fetchFn, timeoutMs);
    await serial(async () => {
      const known = (await store.getMeta()).update || {};
      // No answer: what is already known stays, and tomorrow asks again.
      const next = found ? { latest: found.version, url: found.url } : { latest: known.latest ?? null, url: known.url ?? null };
      await store.setMeta({ update: { ...next, checkedAt: now } });
    });
    return { status: found ? "checked" : "failed" };
  }

  return {
    // At most one request a day, however often this is called.
    check(opts) {
      const p = line.then(() => check(opts));
      line = p.catch(() => {});
      return p;
    },
    // { current, latest, url, available }. Worked out from the installed version each
    // time, so the notice is gone the moment the newer copy is running.
    async status() {
      const cur = current();
      const known = (await store.getMeta()).update || {};
      const ok = parseVersion(known.latest) !== null && isReleaseUrl(known.url);
      const available = ok && isNewer(cur, known.latest);
      return { current: cur, latest: ok ? known.latest : null, url: available ? known.url : null, available };
    },
  };
}
