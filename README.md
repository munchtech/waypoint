# Waypoint

A desktop companion for running a D&D campaign. Waypoint is an Electron app for Windows. Campaigns, rules, recordings and settings are stored on this computer.

## What it does

- **Session**: the session desk (session notes and guide, prepared plays, combat reference, table card), the Foresight playbook (plays, world state, forecast, endings) and the Play screen for running the game: the night's scenes, each on one page, and one button that moves on. The earlier Run screen is still there, from the Play screen's menu.
- **Off the plan**: on the Play screen, Going elsewhere turns a trip nobody planned into a scene, and Make somebody up gives a new person a name, a voice and something to say. Both are made on this computer; Claude can write them instead when it is on.
- **Are we ready?**: the top of Prep says which scenes have no map, who has no stat block or picture, what may clash and how old the last backup is, and most of it can be put right there.
- **The campaign's days**: Waypoint counts the day the party is on and says what falls due. When something recorded clashes with a later session (somebody dies who is needed, two promises that can't both be kept), it says so and offers ways to put it right. Nothing changes until the DM presses it.
- **Wrap up**: opens filled in with what was recorded, scene by scene. From the lines the DM leaves ticked it writes a recap for the players, to copy or put on the player site. Scenes nobody got to wait on the next session's Play screen.
- **Campaign**: the campaign reader, the world wiki editor, the outline and sessions, the party roster and table preferences.
- **Journal**: session notes and recordings with local transcription, discoveries to review, and the confirmed chronicle.
- **Library**: saved ideas and the rules library (an SRD 5.1 and 5.2 subset, plus JSON import).
- **Players**: handouts, the player site (one `site.html` the DM uploads) and a separate player display window.
- **Claude (optional)**: drafts paths, cards, trips, people and recaps through the Anthropic API, using the DM's own API key. Campaign context is sent to Anthropic only when a generate button is pressed, and nothing generated becomes canon until the DM confirms it. See [Claude](#claude) below.
- **Restore points**: kept automatically on open, before update packs, and during editing. If the last save can't be opened, Waypoint offers them, or a backup file, in its place.
- **Backups**: once the DM picks a folder under AI & backups, Waypoint copies the campaigns there by itself, one file a day. Any of them can be read back in.
- **Light and dark themes**: dark by default; Theme in the sidebar switches to light and back.
- **Now**: on Possibilities, pick the scene the table is in and only its paths stay open; the arrows step to the next scene. All sessions lists each session's paths in its own group, drawn when opened.

The Seventh Bell campaign ships with the app as an update pack (`desktop/data/packs/seventh-bell-v7.json`), built from the sources in `campaign/`. The app reads packs as files when Foresight opens: a new revision saved in the packs folder (Foresight → Open packs folder, which is `%APPDATA%\Waypoint\packs`) replaces the shipped pack with the same id, with no rebuild.

## Repository layout

| Path | What it holds |
|---|---|
| `app/page.tsx`, `app/globals.css` | The UI shell and the main stylesheet. |
| `app/views/play-screen.tsx`, `app/play/`, `app/play.css` | The Play screen: its frame, its parts and its own stylesheet. |
| `components/` | Views and dialogs. |
| `lib/` | Domain logic: the campaign schema, playbook, wiki memory, update packs, rules, search. |
| `desktop/` | The Electron main process (`main.ts`), the SQLite stores, the Claude engine (`cloud-engine.ts`), recordings, the renderer entry and `electron-builder.json`. |
| `campaign/` | The Seventh Bell sources and build tools. See `campaign/README.md`. |
| `scripts/` | The build, the check runner, the test suites and their fixtures. |
| `docs/visual-design.md` | Palette, stylesheet rules and the visual check tools. |

## Build and run

Requires Node 22.13 or newer.

```
npm install
node node_modules/electron/install.js
node scripts/build-desktop.mjs
node_modules/electron/dist/electron.exe desktop/build --preview-test
```

npm no longer fetches Electron's own program, so the second line does. `--preview-test` uses a throwaway data folder. Without it the development build opens the real campaign data in `%APPDATA%\Waypoint`.

## Checks

```
node scripts/verify.mjs
```

Runs TypeScript, ESLint, the build, the unit suites and the Electron UI suites, and prints one pass or fail line per step. `--quick` skips the Electron steps, `--skip-build` reuses the last build, `--only name,name` filters steps, and `--tour` adds the screenshot tour. Logs go to a temp folder, or to `--logs <dir>`.

The suites read their campaign fixtures from `scripts/fixtures/`, so they run from a fresh clone. The Electron suites use isolated data folders and never touch `%APPDATA%\Waypoint`. They run in the dark theme, the app's default: the layout is the same in light, so after a change of colours run `scripts/ui-audit.cjs --theme light` once for its contrast check.

## Claude

Generation uses the official Anthropic SDK from the main process (`desktop/cloud-engine.ts`).

- **Key**: pasted once under AI & backups. It is encrypted with Electron `safeStorage` (Windows DPAPI, tied to the Windows account) and kept in `ai-key.bin`. The renderer never receives it back; it only learns whether a key is saved.
- **Billing**: Anthropic bills the key per request. This is separate from any Claude subscription.
- **Models**: Claude Opus 5.6 (default), Claude Sonnet 5.6 or Claude Haiku 5.5, chosen in the same dialog. A saved choice moves to the newer model of the same family. Anthropic keeps Opus 5.6 requests for 30 days, so an account with zero data retention needs one of the other two.
- **Request**: the task instructions go in a cached system block, the campaign context in the user turn, and the reply is constrained to a JSON schema and validated again before anything is saved. Opus and Sonnet requests opt in to Anthropic's server-side fallback, so a request the model declines is retried on the recommended fallback model.
- **Checks**: `node scripts/test-cloud-engine.mjs` needs no key or network. Add `--live` with `ANTHROPIC_API_KEY` set in the environment to send one real request, which costs a few cents.

## Packaging

```
node scripts/build-desktop.mjs
node node_modules/electron-builder/cli.js --config desktop/electron-builder.json --publish never
```

This writes the installer `Waypoint-Setup-<version>.exe`, its `.blockmap` and `latest.yml` to `../waypoint-packaged`. The installer needs no administrator rights: it installs Waypoint for the current Windows account in `%LOCALAPPDATA%\Programs\Waypoint` and adds Start menu and desktop shortcuts. Uninstalling keeps `%APPDATA%\Waypoint`.

Session transcription needs the `Waypoint-Speech` folder, which is too large to ship in the app. The installed app looks for it at `%LOCALAPPDATA%\Waypoint\Waypoint-Speech` (an update replaces the install folder, so it must not go there).

## Updates

The installed app checks the latest release of `munchtech/waypoint` on GitHub when it opens and every six hours, and downloads a newer one in the background. The update installs when Waypoint closes, or straight away from **Restart to update** in the sidebar. AI & backups → Updates shows the running version and the status. The repository is public, so no token is involved.

To release a version: raise `version` in `package.json`, build the installer as above, then create a GitHub release tagged `v<version>` and attach the three files from `../waypoint-packaged`. The installer is not code-signed, so Windows SmartScreen warns on the first install; updates are checked against the SHA-512 in `latest.yml`.

## Version

The app version lives in `package.json` only. `scripts/build-desktop.mjs` writes it into the packaged app's manifest.

## Data

Everything is stored in `%APPDATA%\Waypoint`:

| File | Contents |
|---|---|
| `waypoint.sqlite` | Campaigns (one row per campaign, session, event, card, wiki page and note, with a search index), the previous save and restore points. Each map and token picture is stored once, however many saves use it. |
| `waypoint-before-v3.sqlite` | The current and previous save as they were before that change, kept once. An older Waypoint can open it. |
| `packs/` | Update packs you add. A pack here replaces the shipped pack with the same id. |
| `rules.sqlite` | The rules library, including imported collections. |
| `recordings/` | Session audio and transcripts. |
| `ai.json`, `ai-key.bin` | The chosen Claude model, and the encrypted Anthropic API key. |
| `appearance.json` | The chosen theme, dark (the default) or light. |
| `site.json` | The player site's location. |

## Licences

The bundled rules data is an SRD subset under CC BY 4.0. See `desktop/data/SRD-NOTICE.txt`. Waypoint is not endorsed by Wizards of the Coast.

`scripts/fetch-srd.py` rebuilds that subset. It downloads the 5etools data at its newest commit, keeps only the entries marked SRD and writes `desktop/data/srd-5etools.json`, with the commit and date in `_meta`. Run `python scripts/fetch-srd.py` from the repository root, then compare the counts it prints with the old file before committing.
