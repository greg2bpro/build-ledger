# Build Ledger

A tracker for your apps, websites, themes, videos and other projects. It runs in the
browser, installs on your Android phone like an app, works without internet, and keeps
your list in your own Google Drive so the phone and PC share it.

## Run it on this PC

You don't have to: the online version (https://greg2bpro.github.io/build-ledger/) works on
the PC too, and Chrome or Edge can install it as an app (address bar › Install icon).

To run your local copy instead, double-click **Start Build Ledger.vbs**. No window opens;
a Build Ledger icon appears in the system tray (bottom right, maybe under the ^ arrow) and
the app opens in your browser. Right-click the tray icon to open it again or to stop it.
If something goes wrong, the reason is written to `%TEMP%uild-ledger-tray.log`.

**Launching apps (local copy only).** When Build Ledger runs from this PC, an entry whose
**Launch** field names a `.vbs`, `.bat`, `.cmd`, `.exe` or `.lnk` file in its first local folder
gets a **▶ Launch** button, and double-clicking its icon in Desktop view starts it. Local
folders get an **Open folder** button. The online and phone versions don't show these.
How it stays safe is described in `BUILD_NOTES.md`.

`Start Build Ledger.bat` does the same with a visible window, which is handy for spotting errors.
(For changing the code: `npm run dev` starts a live-reloading version on the same address.)

## Connect Google Drive (once per device)

1. In the app, click **Connect Google Drive** (top right, or in **Settings**).
2. Pick your Google account (only the owner's account is allowed in). Google may warn that
   the app "hasn't been verified". That is normal for a private app: click **Continue**.
3. Tick the box that lets Build Ledger use Google Drive, and click **Continue**.

Your list is saved to **My Drive › Build Ledger › build-ledger-data.json**. The app uses
the `drive.file` permission, so it can only see files it created itself, nothing else in
your Drive.

Google's sign-in lasts about an hour. After that the top-right button says
**Sign in to sync**: one tap and it carries on. Everything you do while signed out is kept
on the device and sent to Drive the next time you sign in.

### Google Cloud settings this needs

In the Google Cloud console, for the project that owns the OAuth client:

- **APIs & Services › Library › Google Drive API** must be **Enabled**.
- **OAuth consent screen** is published (In production), so sign-in isn't limited to test users.
- **Credentials › your Web client › Authorised JavaScript origins** must list every address
  the app is opened from. Today that is `http://localhost:5173` and `https://greg2bpro.github.io`.

## How syncing works

- Each device keeps its own copy, so the app opens instantly and works offline.
- When you make a change, it is sent to Drive a few seconds later. When you come back to
  the app, or every 90 seconds while it is open, it picks up changes from your other devices.
- Entries, notes and tasks are saved as separate pieces. If you add a note on your phone and
  rename the project on your PC, both changes are kept. If the same thing is changed on
  both, the most recent change wins.
- **Settings › Download a backup** saves everything to a file. **Import or restore**
  merges a backup back in and never deletes anything.

## What it can't do from a browser

A web page isn't allowed to open folders or start programs on your PC. Folder paths and
launch commands are stored as text with a **Copy** button, so you can paste them into
File Explorer or a terminal. Web addresses open with the **Open** button.

## Installing on Android

The app is online at https://greg2bpro.github.io/build-ledger/ .

Open the app's web address in Chrome on the phone, tap the **⋮** menu and choose
**Add to Home screen** (or **Install app**). It then opens full screen like any other app.

## Project files

- `src/main.js`: the screens and buttons
- `src/store.js`: the data saved on each device and the merge rules
- `src/sync.js` and `src/drive.js`: Google sign-in and Drive saving
- `src/style.css`: the look
- `scripts/make-icons.mjs`: draws the app icons (`npm run icons`)
- `tests/merge.test.mjs`: checks the merge rules (`node tests/merge.test.mjs`)
- `tests/duplicate.test.mjs`: checks the Duplicate action (`node tests/duplicate.test.mjs`)

## Duplicate and sorting

- **Duplicate**: the button in an entry's panel (and the Duplicate link on each row of All projects) makes a copy called "name (copy)" and opens it for editing. Only the entry itself is copied, not its add-ons, notes or tasks.
- **Sort on a phone**: narrow screens show a small Sort bar above the list (a field picker plus an up/down button). It shares its setting with the column headers.

## More

- `BUILD_NOTES.md`: how the app was built, step by step
- `ADDING_PROJECTS.md`: how to add or update one project from another session
