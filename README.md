# Sheaf

Sheaf is a Chrome extension that saves the web pages you want to keep, files each one into a category, and keeps a searchable library of them. Press one shortcut on any page: it is saved, and the page stays open in front of you.

It is free. There is no account to make and no Sheaf server: your library lives in your own browser.

"Sheaf" is a placeholder name and may change.

## Step-by-step guide

From nothing to your first saved page takes about two minutes. Sheaf is not in the Chrome Web Store, so you install it from a folder. The pictures show Sheaf with a made-up sample library. If you are reading this file from inside the Sheaf folder and the pictures are missing, they are on [Sheaf's GitHub page](https://github.com/Vishal-Kaul/Sheaf#step-by-step-guide).

### 1. Download the zip

Open the [latest release](https://github.com/Vishal-Kaul/Sheaf/releases/latest). Under **Assets**, click the file whose name starts with `sheaf-v` (for example `sheaf-v0.2.0.zip`), not the ones called "Source code".

### 2. Unzip it and keep the folder

Double-click the zip (on Windows: right-click it and choose **Extract All**). Rename the folder to plain `Sheaf` and move it somewhere it can stay, such as Documents. Chrome runs Sheaf from this folder, so do not delete or move it later.

### 3. Load the folder in Chrome

Type `chrome://extensions` in Chrome's address bar and press Enter. Turn on **Developer mode** (top right), press **Load unpacked** (top left), and choose your `Sheaf` folder. A Sheaf card appears on the page.

![Chrome's Extensions page with the Developer mode switch turned on at the top right, the Load unpacked button at the top left, and the Sheaf card below](docs/screenshots/install-load-unpacked.png)

### 4. Pin Sheaf to the toolbar

Look at the top right of Chrome. If the Sheaf icon is already there, skip this step. If not, click the puzzle-piece icon, find Sheaf in the list, and click the pin next to it, so the icon stays in the toolbar.

### 5. Save a page

On any page you want to keep, press **Option + Shift + S** on a Mac or **Alt + Shift + S** on Windows. A short note at the bottom of the page says "Saved", then goes away by itself.

![A dark note at the bottom of the saved web page that reads Saved, with the page's name and its category, Blog · Design, under it](docs/screenshots/saved-toast.png)

Or click the Sheaf icon and press **Save**. The popup then says "Saved" and how the page is filed.

<img src="docs/screenshots/popup-save.png" width="300" alt="The Sheaf popup on an article: the page's name, the line Will be filed under Blog · UX research, the Save button, the keys Option / Alt + Shift + S, and a Connect Google button">

Either way the page stays open, just as it was.

### 6. Open your library

Click the Sheaf icon and choose **Open library**. Every page you saved is listed, newest first. Search at the top, or click a category tab to narrow the list.

![The Sheaf library listing twelve saved sites with their link, category and visit count, a search box, category tabs, and a Connect Google button at the top](docs/screenshots/library.png)

Move the mouse over a row to open the page, copy its link, edit it or delete it.

![A library row under the mouse showing four actions at its right end: Open, Copy link, Edit and Delete](docs/screenshots/library-row-actions.png)

### 7. Optional: connect Google

At the top of the library, press **Connect Google** to keep your library in one Google Sheet in your own Drive, so a second computer and your phone have it too. Sheaf works fully without this.

![The top of the library after connecting: the line reads Synced with Google · just now, with Open sheet and Disconnect at its right end](docs/screenshots/library-google-connected.png)

Google sign-in for Sheaf is still in a testing stage, so Google may answer "Access blocked". Nothing is wrong with your copy; see [Sync with Google](#sync-with-google-optional).

### 8. Updating later

When a newer version is out, the bottom of the library says so. Click **Download**, then follow the three steps under [Updating](#updating). Your saved pages stay.

<img src="docs/screenshots/update-notice.png" width="640" alt="The bottom of the library, where the line Version 0.3.0 is available · Download · How to update is outlined">

## What it does

- Press **Option / Alt + Shift + S** on any page (the first key is Option on a Mac, Alt on Windows). Sheaf saves it and files it into a category. The page stays open; a short note on it says "Saved".
- Click the toolbar icon to see how the page will be filed, save it with one button, or open your library.
- Your library lists every saved page, 50 per page, newest first. You can search, sort by any column, and filter by category.
- Sheaf counts how many times you come back to a page you saved.
- Optionally, **Connect Google** keeps your library in step with one Google Sheet in your own Drive, as you go: a save, an edit and a delete each reach the sheet a few seconds later. A second computer gets the same library and you can read it on your phone. See "Sync with Google" below.

## Install

The steps are in the [step-by-step guide](#step-by-step-guide) above. A few things worth knowing:

- **Keep the folder.** Chrome runs Sheaf from the folder you chose, so if you delete or move it, Sheaf stops working.
- **The reminder at start-up.** Chrome may show a reminder about "developer mode extensions" when it starts. That is expected for extensions installed this way. Dismiss it.
- **Another way to download.** The green **Code** button at the top of this page, then **Download ZIP**, also works. Unzip it and choose the unzipped folder itself when you press **Load unpacked**. There is no folder inside it to pick.

## Updating

Chrome only updates extensions from its Web Store by itself, so Sheaf tells you instead. When a new version is out, a line at the bottom of the library reads "Version 0.3.0 is available · Download · How to update". Then:

1. Click **Download** (or open the [latest release](https://github.com/Vishal-Kaul/Sheaf/releases/latest)) and download the file whose name starts with `sheaf-v` (not the ones called "Source code").
2. Unzip the new file. Open the new folder, select everything in it, and move it into your `Sheaf` folder, the **same folder** you installed from. Choose **Replace** when asked. (Unzipping straight over that folder does the same thing, if your computer offers it.)
3. Go to `chrome://extensions` and press the round reload arrow on the Sheaf card.

The line goes away once the new version is running. The bottom of the library always shows which version you have, for example "Version 0.2.0".

**Your saved sites stay.** They are kept in Chrome's own storage for the extension, not in the folder, so replacing the files does not touch them. Do not press **Remove** on the Sheaf card, though: removing the extension is the one thing that deletes the library on this computer.

**How Sheaf knows.** Once a day it asks GitHub's public address for this project what the latest version number is. Like any website you visit, GitHub sees your internet address and browser type; Sheaf adds nothing to that: no sign-in, no ID, no list of pages. If GitHub cannot be reached, Sheaf tries again the next day and shows nothing in the meantime.

## Versions

Versions are numbered like 0.1.0. A bigger number is a newer version. What changed in each one is listed in [CHANGELOG.md](CHANGELOG.md), and every version can be downloaded from the [Releases page](https://github.com/Vishal-Kaul/Sheaf/releases).

## Using it

**The shortcut.** Option / Alt + Shift + S saves the page you are on. The tab stays open and nothing on the page changes: a short note at the bottom says "Saved", with the name and category it was filed under. Press the keys again on a saved page and the note says "Already saved"; nothing is saved twice. Chrome's own pages, the Web Store and the library itself cannot be saved: the icon shows a red ✕ for a moment, and the popup says "This page can’t be saved". Sheaf shows the keys the same way everywhere, so they read right on a Mac and on Windows. To change the keys, go to `chrome://extensions/shortcuts` and set a new shortcut for Sheaf.

**The icon.** Its popup shows the page's name and the category it will be filed under, with one **Save** button. Once the page is saved the popup says "Saved" and how it is filed; the tab stays open. At the bottom is one line about Google: **Connect Google** if you have not connected, "Synced with Google" if you have. The icon itself shows when the current page is already saved.

**The library.** Besides the icon's popup, you can open it by right-clicking the icon and choosing **Options**. Click a page's name to open it. In a narrow window, click a row to see its actions.

**Categories.** Every page is filed as a main category and a subcategory, for example "Product · Productivity". The main categories are Portfolio, Blog, Product, Service and Other. You can change any page's category in the library; your choice is never overwritten afterwards.

**Visit counting.** Only pages you have saved are counted, and each exact link is counted separately. Pages you have not saved are not tracked.

**Selecting several pages.** Tick the boxes like in Gmail. Shift-click to select a range. Delete them together, and use **Undo** if you change your mind.

**Smarter sorting (optional).** On computers where Chrome has its built-in AI, Sheaf can use it to file pages more accurately. It runs on your computer. If your computer cannot do this, Sheaf quietly uses its simpler built-in rules instead.

## Sync with Google (optional)

Sheaf works without this. Until you press **Connect Google**, the line at the top of the library reads "Your sites are kept on this computer only" and none of your sites are sent anywhere. The button is at the top of the library and at the bottom of the toolbar popup; both do the same thing.

**Google sign-in is still in a "testing" stage.** Google lets a new project sign in only the people its owner has added by hand, until the owner opens it up to everyone. Until then, pressing **Connect Google** may answer "Access blocked" if the project owner has not added your Google account. Nothing is wrong with your copy, and the rest of Sheaf works without Google: saving, the library, export, import and the weekly backup.

**What Connect Google does.** Google asks you to sign in and to allow Sheaf to use files it creates. Sheaf then makes one spreadsheet in your Google Drive, called "Sheaf library", and keeps it in step with your library: one row per saved page, with Site, Link, Category, Visits and the date you saved it. The line at the top of the library then reads "Synced with Google" and how long ago, with **Open sheet** and **Disconnect** at the end of it.

**What Sheaf can see.** Only that one sheet. The permission it asks for covers files Sheaf itself created, and nothing else in your Drive: not your other sheets, documents or folders. There is no Sheaf server. Your library goes from your browser to your own Google Drive and nowhere else.

**A second computer.** Install Sheaf there and press **Connect Google** with the same Google account. It finds the sheet, brings your library in, and from then on both computers stay in step. If that computer already had saved pages, the two libraries are joined, and a short line tells you how many pages came in and how many were sent. The first time the sheet changes a library, Sheaf first keeps a copy of that library as it was, and writes a backup file if that is on. If pages on that computer were deleted on another one, the line reads "Sync paused · it would remove 2 of 14 sites" and nothing is removed until you press **Go ahead**; press **Disconnect** instead to keep everything as it is.

**On your phone.** Open the Google Sheets app, signed in to the same account, and open "Sheaf library". Tap a link to open it. You can change a name in the Site column or a category (written like "Product · Productivity"; "Product - Productivity" works too, and so does the main category alone), or paste a link into a new row, and your computers pick it up at their next sync. The sheet also has a hidden column and a hidden tab that Sheaf uses to keep computers in step; leave those as they are.

**Deleting.** Delete pages in the library, not in the sheet. A page you delete in the library is removed on your other computers too. A row you delete in the sheet is not treated as a delete: Sheaf puts it back at the next sync, so a slip of the finger on a phone cannot lose a saved page. The first time a sheet would remove any page from a computer, Sheaf stops and asks first. After that it asks only when a sync would remove ten or more pages and more than half of the library at once.

**When it syncs.** As you go: a few seconds after you save, edit or delete, and every 20 minutes while Chrome is open. Nothing waits for a weekly run. Delete a site in the library and its row leaves the sheet a few seconds later. Visit counts from each computer are added together, and when the same page was renamed in two places the later change is kept.

**Offline.** Saving never waits for Google. With no connection the line reads "Not synced yet · will retry", everything keeps working on this computer, and Sheaf catches up by itself when the connection is back. Google's sign-in lasts about an hour and Sheaf renews it quietly; if Google wants you to sign in again, the line reads "Google needs you to sign in again" with a **Reconnect Google** button (the toolbar popup points you to the library for it). Nothing is lost while you wait.

**Disconnect.** Sheaf forgets the Google sign-in on this computer and stops syncing. It asks nothing and deletes nothing: your library stays here, and the sheet stays in your Drive. You can connect again later, or delete the sheet yourself in Drive if you no longer want it. (If you delete the sheet while still connected, Sheaf makes a new one from your library.)

## Export, import and the local backup

- **Export** (top right of the library) downloads your saved pages as a backup (JSON) or a spreadsheet (CSV, opens in Sheets or Excel).
- **Import** reads a Sheaf JSON or CSV file. It also reads a spreadsheet you made or edited yourself, as long as it has a column of links (a "Link" or "URL" heading helps; "Site", "Category" and "Visits" columns are picked up by name). Pages you already have are merged, not duplicated.
- **Local backup, once a week.** The library footer reads "Local backup · weekly: on"; click "on" to switch it off. This is separate from the Google sync, which is live. After the first day (or your 20th saved page), and then once a week, Sheaf writes one file with your whole library (`sheaf-backup-` and the date) into your Downloads folder, in a folder called `Sheaf`. It keeps the latest 4. It is a spare in case something goes wrong, and it works whether or not you connect Google.

To restore: open the library, click **Import**, and choose a backup file.

## Permissions, in plain words

Chrome shows a warning when you install: **"Read and change all your data on all websites"**. Two things need it. Sheaf listens for the save keys on every page, so the shortcut works straight after install even when Chrome did not assign it. It also notices when you open a page you saved, so it can count visits. The only thing it reads from a page is the title and description of a page you save.

**What Sheaf sends, and to whom.**

- Once a day, Sheaf asks GitHub (`api.github.com`) for the latest Sheaf version number, so the library can tell you when there is an update. Like any website you visit, GitHub sees your internet address and browser type; Sheaf adds nothing to that: no sign-in, no ID, no list of pages.
- Nothing else leaves your computer unless you press **Connect Google**. After that Sheaf also talks to Google, and only to Google: `accounts.google.com` to sign in, `sheets.googleapis.com` and `www.googleapis.com` for your one sheet.

| Permission | Why |
| --- | --- |
| `storage`, `unlimitedStorage` | Keep your library on this computer, however big it grows |
| `tabs` | Know the address and title of the page you save, and count visits to saved pages |
| `activeTab`, `scripting` | Read the page you are saving (its title and description) to file it, and show the "Saved" note on it |
| Access to all websites | Hear the save keys on any page when Chrome has not assigned the shortcut. The same access lets Sheaf ask GitHub for the latest version number |
| `alarms` | Write the weekly local backup file, check once a day for a new version, and sync every 20 minutes once you connect Google |
| `downloads` | Write the local backup file and exports into your Downloads folder |
| `identity` | Sign in to Google when you press Connect Google, and keep that sign-in fresh afterwards. Not used unless you connect |

## Where your data lives

On this computer, in Chrome's extension storage. Your saved sites are not uploaded anywhere unless you connect Google; then a copy also lives in the "Sheaf library" sheet in your own Google Drive. The daily version check carries none of your data. Removing the extension deletes the library on this computer (the sheet, if you have one, stays in your Drive), so use **Export** first if you want to keep it.

## For developers

No build step and no dependencies. Needs Node 22. The extension is the project folder itself: `manifest.json` is at the top.

- Unit tests: `npm test`
- Browser tests (need Playwright and Chromium installed): `npm run e2e`. This includes a check that 20,000 saved pages stay fast, and a check that the release zip loads.
- The tests never use the network. Sync runs against an in-memory stand-in for Drive and Sheets (`test/fake-google.js`), and the version check is handed its answer.
- Release zip: `node tools/release.mjs` writes `dist/sheaf-v<version>.zip`, without tests, tools or the README's pictures.
- The pictures in the guide: `node tools/screenshots.mjs` takes them again from the real extension, with a made-up sample library, and writes them to `docs/screenshots/`. Run it when the look of Sheaf changes.

**Cutting a release**

1. Raise `version` in `manifest.json` (for example 0.2.0 to 0.3.0).
2. Add an entry for it at the top of `CHANGELOG.md`.
3. Run `npm test`, `npm run e2e` and `node tools/release.mjs`.
4. Commit and push to `main`.
5. On GitHub, open **Releases**, choose **Draft a new release**, type the tag `vX.Y.Z` (for example `v0.2.0`) and choose "Create new tag on publish". Give it a title, leave "pre-release" unticked, and publish.
6. Wait about a minute. GitHub runs the tests, builds `sheaf-vX.Y.Z.zip` and attaches it to the release by itself (`.github/workflows/release.yml`). The tag must match the version in `manifest.json`, or nothing is attached.

Installed copies see the new release within about a day and show the line in their library. Drafts and pre-releases are ignored.

## Licence

MIT. See `LICENSE`.
