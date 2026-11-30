# Build Ledger

A tracker for your apps, websites, themes, videos and other projects. It runs in the
browser, installs on your Android phone like an app, works without internet, and keeps
your list in your own Google Drive so the phone and PC share it.

## Run it on this PC

Double-click **Start Build Ledger.bat**. A black window opens and then your browser opens
at http://localhost:5173. Keep the black window open while you use the app; close it to stop.

(For changing the code: `npm run dev` starts a live-reloading version on the same address.)

## Connect Google Drive (once per device)

1. In the app, click **Connect Google Drive** (top right, or in **Settings**).
2. Pick your Google account. Google will warn that the app "hasn't been verified". That is
   normal for a private app in Testing mode: click **Continue**.
3. Tick the box that lets Build Ledger use Google Drive, and click **Continue**.

Your list is saved to **My Drive â€º Build Ledger â€º build-ledger-data.json**. The app uses
the `drive.file` permission, so it can only see files it created itself, nothing else in
your Drive.

Google's sign-in lasts about an hour. After that the top-right button says
**Sign in to sync**: one tap and it carries on. Everything you do while signed out is kept
on the device and sent to Drive the next time you sign in.

### Google Cloud settings this needs

In the Google Cloud console, for the project that owns the OAuth client:

- **APIs & Services â€º Library â€º Google Drive API** must be **Enabled**.
- **OAuth consent screen â€º Test users** must include your Google account (while the app is in Testing mode).
- **Credentials â€º your Web client â€º Authorised JavaScript origins** must list every address
  the app is opened from. Today that is `http://localhost:5173`. When the app is hosted
  online, add that address too (for example `https://yourname.github.io`).

## How syncing works

- Each device keeps its own copy, so the app opens instantly and works offline.
- When you make a change, it is sent to Drive a few seconds later. When you come back to
  the app, or every 90 seconds while it is open, it picks up changes from your other devices.
- Entries, notes and tasks are saved as separate pieces. If you add a note on your phone and
  rename the project on your PC, both changes are kept. If the same thing is changed on
  both, the most recent change wins.
- **Settings â€º Download a backup** saves everything to a file. **Import or restore**
  merges a backup back in and never deletes anything.

## What it can't do from a browser

A web page isn't allowed to open folders or start programs on your PC. Folder paths and
launch commands are stored as text with a **Copy** button, so you can paste them into
File Explorer or a terminal. Web addresses open with the **Open** button.

## Installing on Android (after it is hosted online)

Open the app's web address in Chrome on the phone, tap the **â‹®** menu and choose
**Add to Home screen** (or **Install app**). It then opens full screen like any other app.

## Project files

- `src/main.js`: the screens and buttons
- `src/store.js`: the data saved on each device and the merge rules
- `src/sync.js` and `src/drive.js`: Google sign-in and Drive saving
- `src/style.css`: the look
- `scripts/make-icons.mjs`: draws the app icons (`npm run icons`)
- `tests/merge.test.mjs`: checks the merge rules (`node tests/merge.test.mjs`)

## More

- `BUILD_NOTES.md`: how the app was built, step by step
- `ADDING_PROJECTS.md`: how to add or update one project from another session
