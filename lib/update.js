// Is there a newer version to download? Pure: no network, no storage.
import { REPO } from "./config.js";

// "0.2.0" or "v0.2.0" -> [0, 2, 0]; anything else -> null.
export function parseVersion(v) {
  if (typeof v !== "string") return null;
  const m = /^v?(\d{1,9}(?:\.\d{1,9}){0,3})$/.exec(v.trim());
  return m ? m[1].split(".").map(Number) : null;
}

// 1 when a is newer than b, -1 when older, 0 when the same ("1.2" equals "1.2.0").
// A version that cannot be read is never newer: the answer is then 0.
export function compareVersions(a, b) {
  const x = parseVersion(a);
  const y = parseVersion(b);
  if (!x || !y) return 0;
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

export const isNewer = (current, latest) => compareVersions(latest, current) > 0;

// Only a page of this project's own releases is ever offered as a download. The address
// is read the way the browser will read it, so "/../" cannot lead anywhere else.
export function isReleaseUrl(url) {
  if (typeof url !== "string") return false;
  try {
    const u = new URL(url);
    return u.origin === "https://github.com" && !u.username && !u.password && u.pathname.startsWith(`/${REPO}/releases/`);
  } catch {
    return false;
  }
}

// Is this GitHub's own page for some release? (Any project: the name may have changed.)
function isGithubReleasePage(url) {
  if (typeof url !== "string") return false;
  try {
    const u = new URL(url);
    return u.origin === "https://github.com" && !u.username && !u.password && /^\/[^/]+\/[^/]+\/releases\//.test(u.pathname);
  } catch {
    return false;
  }
}

// GitHub's answer for releases/latest -> { version, url }, or null when it is not a
// finished release. The link is built here from the project's name and the tag, never
// taken from the answer: it cannot point anywhere else, and it keeps working (GitHub
// forwards it) if the project is renamed later.
export function parseRelease(json) {
  if (!json || typeof json !== "object" || json.draft !== false || json.prerelease !== false) return null;
  const parts = parseVersion(json.tag_name);
  if (!parts || !isGithubReleasePage(json.html_url)) return null;
  return { version: parts.join("."), url: `https://github.com/${REPO}/releases/tag/${json.tag_name.trim()}` };
}
