# Changelog

What changed in each version of Sheaf, newest first. To get a version, see "Updating" in the [README](README.md#updating).

## 0.3.0

- A new icon. Sheaf's mark is now a sheaf: loose pages gathered and tied with one band. It is far easier to find in the toolbar than the old outline.
- The icon shows what state the page is in. On a page you have not saved it is the red bundle. On a saved page the middle sheet is a taller ochre one. For two seconds after you save, that sheet is green with a tick.
- The library and the popup carry the new mark beside the name.
- Sheaf has a small website with a home page, a privacy policy and terms of service: https://vishal-kaul.github.io/Sheaf/

## 0.2.0

- Saving no longer closes the tab. Option / Alt + Shift + S now only saves: the page stays open, exactly as it was.
- A short note at the bottom of the page you saved says "Saved", with the name and category it was filed under. Press the keys again on the same page and it says "Already saved"; nothing is saved twice.
- The button in the toolbar popup now reads "Save". After you press it the popup stays and says "Saved" and how the page is filed. On a page you already saved, the popup says the same; the "Close tab" button is gone.
- Until you connect Google, the line at the bottom of the popup reads "Kept on this computer", so it is not mistaken for the "Saved" above it.
- The toolbar icon shows the saved mark on that tab straight away.
- If you gave the shortcut your own keys, they are kept.

## 0.1.1

- The weekly file is now called "Local backup · weekly" in the library footer, so it is not mistaken for the Google sync, which is live. Its status reads "first one tomorrow" and "last saved" with the date.
- The Export menu says "Backup (JSON)", and new weekly files are named `sheaf-backup-` and the date. Older files still import.

## 0.1.0

The first public version. What Sheaf does today:

- Saves the page you are on and closes its tab with one shortcut, Option / Alt + Shift + S, or with one button from the toolbar icon. (Since 0.2.0 the tab stays open.)
- Files every saved page into a main category (Portfolio, Blog, Product, Service or Other) and a subcategory. You can change either, and your choice is kept.
- Keeps a library of everything you saved: search it, sort by any column, filter by category, edit names, copy links, delete several at once and undo.
- Counts how often you come back to a page you saved.
- Optionally keeps the library in step with one Google Sheet in your own Google Drive, so a second computer has the same library and you can read it on your phone.
- Exports to a spreadsheet (CSV) or a backup (JSON), and imports both.
- Writes a local backup of the whole library into your Downloads folder once a week.
- Shows which version is installed at the bottom of the library, and tells you there when a newer one is out.
