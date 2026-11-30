# Build Ledger: how it was built

Built 30 November 2026 in one working session with Claude. These notes record the steps in
order and the decisions behind them. No passwords, keys or personal details are kept here.

## 1. Goal

One place to see every project (apps, websites, themes, games, audiobooks and so on), usable
on the PC and on an Android phone, without leaving the PC switched on.

## 2. Design

- A clickable prototype ("Build Ledger", a Claude artifact) went through four rounds before
  building. The approved design has:
  - **Applications**: only app-like kinds, shown as **Desktop** icons (grouped by status or
    location) or a **Ledger** table, with search and status filters.
  - **All projects**: every kind in a sortable table with kind, made-with, status and
    location filters, and add-ons nested under their parent (switchable).
  - A **detail panel** that closes when you click empty space, a dated **notes** log, an
    ordered **task list** with tick boxes, and **Edit filters** for statuses (with colours),
    kinds (with an "App" tick) and made-with options.

## 3. Architecture choices

| Need | Choice | Why |
|---|---|---|
| Works on phone and PC, PC can be off | Static web app, hosted free on GitHub Pages | Nothing to run or pay for |
| Install on Android, work offline | PWA (web app manifest + service worker via `vite-plugin-pwa`) | Chrome's "Install app" gives it an icon and full screen |
| Where the data lives | One JSON file in the owner's Google Drive (`My Drive › Build Ledger`) | Owner already uses Drive; no server needed |
| Sign-in | Google Identity Services token flow in the browser | No server, no client secret |
| Drive permission | `drive.file` only | The app sees only files it created, nothing else in Drive |
| Phone and PC editing | Each device keeps a local copy and merges with Drive | Works offline; edits on two devices don't overwrite each other |
| Folders and launchers | Stored as text with a Copy button | A web page can't open folders or start programs |

The earlier PC tools (PostKeeper, Time War Reader) used the Drive desktop folder or
Android's folder picker. A browser can use neither, which is why this one uses the Drive API.

## 4. Steps, in order

1. **Google Cloud setup (done by the owner):** created a Google Cloud project, an OAuth
   **Web application** client, and added `http://localhost:5173` as an authorised
   JavaScript origin. Enabled the **Google Drive API**. Adding a test user failed, so the
   OAuth consent screen was **published to production** instead, which works for
   `drive.file` without Google's review.
2. **Project set up** with Vite 6 and `vite-plugin-pwa`, plain JavaScript (no framework),
   relative paths (`base: './'`) so it runs from any address.
3. **Screens ported** from the prototype into `src/main.js` and `src/style.css`, with a
   full-screen detail sheet on phones and a Settings panel (Drive, light/dark mode, accent
   colour, backup download, import).
4. **Data store** (`src/store.js`): entries, notes, tasks and filter options are separate
   records, each with an id and an `updatedAt` time. Deletions leave a small "deleted"
   marker so they reach the other devices. Merge rule: for each record, the newer change wins.
5. **Drive sync** (`src/drive.js`, `src/sync.js`): sign in, read the Drive file, merge,
   save locally, write back if Drive was missing anything. Runs a few seconds after each
   edit, when the app comes back into view, and every 90 seconds while open.
6. **Icons** drawn by `scripts/make-icons.mjs` (green tile with three list lines).
7. **Tests**: `tests/merge.test.mjs` (merge rules) and `tests/import.test.mjs` (project
   update imports). Offline start was checked in a headless browser with the network off.
8. **Bulk import** of existing projects: a scan of the two project folders produced 24
   entries (descriptions taken from each project's notes files, newest file date as
   "Updated"). The script and its output are kept out of the public repo because they list
   local folders.
9. **Hosting**: installed GitHub CLI, the owner signed in, created the public repo
   `build-ledger`, and added a GitHub Actions workflow (`.github/workflows/pages.yml`) that
   tests, builds and publishes to GitHub Pages on every push to `main`. The Pages address
   was added to the OAuth client's authorised JavaScript origins.
10. **Privacy**: a `noindex` tag keeps the site out of search engines, and the app only
    lets the owner's Google account in. The allowed account is stored in `src/owner.js` as a
    one-way SHA-256 fingerprint, not as an email address. Other accounts see a lock screen
    and their sign-in is refused and revoked.
11. **Single-project imports** ("project update" files) so other sessions can add or update
    one project at a time. See `ADDING_PROJECTS.md`.

12. **Launching apps from the local copy.** A web page can't start programs, so the local
    copy now runs a tiny server of its own (`server/local-server.mjs`, Node, no extra
    packages) instead of `vite preview`. Besides serving the app it can open a launcher file
    or a folder, with these limits:
    - it listens on `127.0.0.1` only, so other computers on the network can't reach it;
    - it only answers the Build Ledger page itself: the request must come from
      `http://localhost:5173`, to the right host name, with a custom header that other
      websites can't send without permission (this blocks any other site open in the browser);
    - it never runs a typed command. It only opens an existing `.vbs`, `.bat`, `.cmd`, `.exe`
      or `.lnk` file that sits inside the entry's own local folder, exactly like
      double-clicking it in File Explorer;
    - the online version has no such server, so the buttons simply don't appear there.

## 5. Running and changing it

- Use it: open the GitHub Pages address, or double-click `Start Build Ledger.bat` on the PC.
- Change it: edit the code, run `npm run dev` (http://localhost:5173), then commit and push
  to `main`. The live site updates itself in about a minute. Installed copies pick up the
  new version the next time they are opened.
- Allow another Google account: see the comment at the top of `src/owner.js`.

## 6. Possible next steps

- A native Android app could use the same Cloud project and Drive file (it needs an extra
  OAuth client of type "Android"). It would add widgets, background sync and notifications.
- Reading "last updated" from git or folder dates automatically would need a small PC helper,
  since a web page can't read local folders.
