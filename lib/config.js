export const PRODUCT_NAME = "Sheaf";
export const PAGE_SIZE = 50;
export const SCHEMA_VERSION = 2;
// Google sign-in for sync. The client ID is public by design (it is not a secret);
// it comes from the owner's Google Cloud project. Empty means sync is not set up.
export const GOOGLE_CLIENT_ID = "604198153314-7ppufckvs0sjmj14bgc0lvvishrtfcdl.apps.googleusercontent.com";
export const GOOGLE_SCOPE = "https://www.googleapis.com/auth/drive.file";
// Where new versions are published. Once a day the extension asks UPDATE_API for the
// latest version number (see background/update.js); the two pages are where it sends people.
export const REPO = "Vishal-Kaul/sSheaf";
export const RELEASES_URL = `https://github.com/${REPO}/releases/latest`;
export const UPDATE_API = `https://api.github.com/repos/${REPO}/releases/latest`;
export const HOW_TO_UPDATE_URL = `https://github.com/${REPO}#updating`;
