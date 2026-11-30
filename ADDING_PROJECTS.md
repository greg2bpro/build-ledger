# Adding or updating a project from another session

This guide is for a Claude session (or a person) working on some other project that wants
to add that project to **Build Ledger**, or record progress on it.

Sessions can't write to the app's Google Drive data directly; only the app itself, signed in
as the owner, can do that. So the method is: **write a small "project update" file, then
the owner imports it** in the app. Importing merges it in; it never deletes anything.

## Steps

1. Write a JSON file into the imports folder:
   `F:\PROJECTS\PERSONAL\GenApplications\ProjectTracker\imports\`
   Name it after the project and date, e.g. `weather-alerts-2026-12-01.json`.
   (This folder is git-ignored, so nothing in it is published.)
2. Tell the owner: *"Open Build Ledger › Settings › Import or restore and pick
   `imports\<file name>`."* Several files can be selected at once.
3. The app shows what changed (for example "1 updated, 1 note, 2 task changes") and syncs it
   to Drive, so it appears on the phone too.

## File format

```json
{
  "projects": [
    {
      "id": "weather-alerts",
      "name": "Weather Alerts",
      "kind": "Android app",
      "status": "In progress",
      "madeWith": "Claude",
      "description": "Posts weather notifications so a Fitbit Inspire 3 shows them.",
      "locations": [
        "F:\\PROJECTS\\PERSONAL\\GenLearn\\weather-alerts",
        { "type": "Code repo", "label": "GitHub", "where": "https://github.com/owner/repo" }
      ],
      "launch": "Open in Android Studio",
      "builtWith": ["Claude Code", "Kotlin"],
      "updated": "2026-12-01",
      "parent": "",
      "archived": false,
      "notes": ["Added hourly rain alerts. Next: test on the watch."],
      "tasks": ["Test on the Fitbit", { "text": "Fix the icon", "done": true }]
    }
  ]
}
```

### Rules

- **`id` is the key.** Use a short lowercase slug, normally the folder name
  (`weather-alerts`). The same id always means the same project, so importing again
  updates it rather than making a copy. Projects from the first bulk import use these ids:
  `postkeeper`, `postkeeper-ext`, `postkeeper-android`, `build-ledger`, `songfinder`,
  `drumbot`, `livecut`, `head-matte`, `rsvp`, `story-reader`, `photo-scanner`,
  `weather-alerts`, `sequencer-plus`, `naruto`, `naruto-proto`, `chicken`, `eureka`,
  `flash-tools`, `rust-guess`, `time-war`, `mirror`, `avatar`, `pride`, `grace-fellowship`.
  Projects the owner added by hand in the app have random ids and can't be updated this way.
  Add a note in the app instead, or ask the owner.
- **Only include what you want to change.** Every field except `id` is optional for an
  existing project. Fields you leave out keep whatever is in the app. A new project needs at
  least `id` and `name`.
- **To record progress, prefer `notes` and `tasks`** over rewriting `description`. Notes are
  added to the project's dated log (today's date, or `{ "date": "2026-12-01", "text": "..." }`).
  The same note text and date is never added twice.
- **Tasks** are matched by their text. A new text adds a task; an existing text with
  `"done": true/false` ticks or unticks it. Tasks are never removed by an import.
- **`status`** can be a label shown in the app (`Built`, `In progress`, `Ideas`) or any new
  label, which is then added to the status list. Same for `kind` and `madeWith`.
- **`locations`**: a plain string is treated as a local folder, or a live site if it starts
  with `http`. Use the object form for code repos, cloud storage or hosting dashboards.
  Location types in the app: Local folder, Live site, Code repo, Cloud storage, Hosting or admin.
  Giving `locations` replaces the whole list, so include the existing ones too.
- **`builtWith`** replaces the list of tools.
- **`parent`**: the id of another project, to show this one as its add-on; `""` for none.
- **`archived`**: `true` moves the project to the Archive tab (hidden from Applications and
  All projects); `false` brings it back. Add-ons of an archived project are hidden with it.
- **`updated`** is set to today automatically when anything changes, unless given.
- A project the owner removed in the app is not brought back by an import.
- Never put passwords, API keys or tokens in these files.

Options can be renamed in the app (Edit filters › click a name), so use the names as they
appear in the app today; an unknown name is added as a new option.

## Kinds already in the app

App, Web app, Android app, Browser extension, Workflow, Website, WordPress theme,
WordPress plugin, Script, Game, Audiobook, AI model, Learning, Design, Video, Other.
Kinds ticked as "App" (shown on the Applications tab): App, Web app, Android app,
Browser extension, Workflow, Script.
