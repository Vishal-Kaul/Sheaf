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

// Only a page of this project's own releases is ever offered as a download.
export const isReleaseUrl = (url) => typeof url === "string" && url.startsWith(`https://github.com/${REPO}/`);

// GitHub's answer for releases/latest -> { version, url }, or null when it is not a
// finished release of this project.
export function parseRelease(json) {
  if (!json || typeof json !== "object" || json.draft || json.prerelease) return null;
  const parts = parseVersion(json.tag_name);
  if (!parts || !isReleaseUrl(json.html_url)) return null;
  return { version: parts.join("."), url: json.html_url };
}
