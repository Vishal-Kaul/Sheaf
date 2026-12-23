import { normalizeUrl } from "./url-key.js";

export const READ_MS = 1500;

// Runs `read()` (the page-signal reader) but never waits longer than `ms` and
// never rejects: a page that is still loading must not hold the save up.
export function readWithTimeout(read, ms = READ_MS) {
  let timer;
  const timeout = new Promise((resolve) => { timer = setTimeout(() => resolve(null), ms); });
  const work = Promise.resolve().then(read).then((v) => v ?? null, () => null);
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

// What savePage should work from: the page's own signals when it answered,
// otherwise the little the tab itself knows (title and url).
export function signalsFor(tab, pageSignals) {
  const tabUrl = tab?.url || "";
  const tabTitle = tab?.title || "";
  if (!pageSignals) return tabUrl && tabTitle ? { url: tabUrl, title: tabTitle } : null;
  if (pageSignals.title || !tabTitle) return pageSignals;
  const samePage = normalizeUrl(pageSignals.url || "") === normalizeUrl(tabUrl);
  return samePage ? { ...pageSignals, title: tabTitle } : pageSignals;
}
