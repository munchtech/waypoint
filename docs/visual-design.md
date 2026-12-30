# Waypoint 1.18 visual design

Midnight navigation (#172a3b), ivory reading surfaces (#fffdf8), teal actions (#235c62), and restrained brass orientation (#826031). This palette is a creative choice for the app, not a universal claim about color preference.

Research applied:
- Material Design color roles: distinguish surfaces, actions and foreground colors. https://m3.material.io/styles/color/the-color-system
- Nielsen Norman Group: consistent type, restrained palettes, hierarchy and grid alignment. https://www.nngroup.com/articles/why-does-design-look-good/
- W3C ordinary-text contrast threshold of 4.5:1. https://www.w3.org/WAI/WCAG21/Understanding/contrast-minimum.html

Measured selected pairs: body 12.74:1; secondary text 5.56:1; primary button 7.43:1; selected navigation 10.89:1; navigation 10.00:1; eyebrow 4.94:1; hero supporting text 5.19:1. These selected checks do not establish full WCAG conformance.

Implemented in app/globals.css, the single stylesheet (the earlier folio, finish, rules and observatory passes were merged into it in 1.32): semantic colors, narrative heading hierarchy, consistent controls, visible focus rings, reduced-motion support, and a full-width wiki grid until an editor opens. Cards and lists show plain-text previews (lib/plain-text.ts) with Markdown markers removed, without changing source content.

Verified: TypeScript; desktop interaction regression including 900/1420 widths; isolated Seventh Bell navigation and screenshots; selected navigation computed styles; packaged smoke including PDF extraction. Existing campaign data unchanged.

## Dark theme

Every colour in app/globals.css is written as `light-dark(light, dark)`, so the stylesheet holds both themes in place. The dark values were derived by role: surfaces become midnight slate with paper one step above the page, text and accents are lightened, lines become slate, and shadows become black. Keep the pair when adding or changing a colour, and check the dark value with `scripts/ui-audit.cjs --theme dark`.

The theme follows Windows unless the DM picks Light or Dark (sidebar → Theme, or quick navigation → Switch theme). The main process saves the choice in `appearance.json` and sets Electron's `nativeTheme`, which drives `prefers-color-scheme` and the window frame; the renderer also sets `data-theme` on the root element. Print stays light. The player display and the player site keep their own light styles.

## Stylesheet and checks

- One main stylesheet: app/globals.css. The Play screen has its own, app/play.css, and Foundry's parts have app/foundry.css. Rules stay in order only where two rules of equal specificity set the same property; edit an existing declaration in place instead of appending an override block. Tailwind supplies only its reset and theme tokens (utility generation is off).
- Visual tools (run with node_modules/electron/dist/electron.exe after node scripts/build-desktop.mjs): scripts/ui-tour.cjs (screenshots of every screen and dialog, optional pixel comparison), scripts/ui-audit.cjs (contrast, names, labels, overflow), scripts/ui-styles.cjs (computed-style comparison between two builds, with forced hover, focus and active states), scripts/ui-focus.cjs (dialog and Live mode keyboard paths), scripts/ui-play.cjs (a whole night on the Play screen, then its scenes measured at four window sizes), scripts/ui-announce.cjs (live-region announcements) and scripts/ui-player.cjs (the player window).
- scripts/verify.mjs runs every check above plus tsc, lint, the build, the unit suites, the Electron suites and the restore-points UI test, then prints one pass/fail line per step (--quick skips Electron, --tour adds screenshots, --only filters by name). About 4 minutes; logs go to a temp folder.

## Compact header

Each workspace keeps its title, section tabs, session picker and page actions on one row, wrapping only when the window is narrow. On the Session desk the session banner is one slim band that also carries Record outcome and Wrap up session; its summary shows two lines, with the full text on hover. At 1420x940 the desk's content starts about 410px from the top (it was about 610px).

## The Play screen

The whole window while the game runs (app/views/play-screen.tsx, app/play/, app/play.css). Tonight's scenes are on the left, the scene in the middle, who is in it on the right, and along the bottom one button that moves on.

- Pressing anything opens it for the DM alone. Only the big button moves the table and the players' map, and it can be undone.
- Waypoint opens on it while a session is under way (something is recorded in it, or a scene has started), and Run and the top bar's Play screen button lead to it. Opened that way nothing runs: the clock, the scene and Foundry wait for the big button, which names what it starts or carries on with. The rest of Waypoint is the first button along the bottom until then.
- Whatever opens replaces the middle and closes back to where it was pressed. Escape closes one thing at a time.
- Serif type means words to say aloud. Its only other use is a name or a title.
- No text is under 13px. Measures are for a 1420x940 window and grow with a larger one through `zoom` (up to 1.3), so nothing is sized with vw or vh. Under 1100px the scenes become a row across the top. What was just done shows in the bar for a few seconds with its Undo; without room beside the buttons it goes above them, so no button moves.
- A scene is cut from the session's guide by the labels it already uses (lib/scene-page.ts). Text under a label it doesn't know becomes one of the scene's notes, and a scene with no labels is shown as written.
- On a full 1920x1080 screen, all of Session 1 fits without scrolling. scripts/ui-play.cjs checks it.
- Trips and scenes kept from an earlier session are scenes like any other, but are never next by themselves: the plan's own scenes are what the big button goes through.

## Wrap up

One wide dialog (app/wrap-up.tsx, app/night-record.tsx) that is filled in before the DM reads it. What happened is on the left, and what comes of it on the right: the players' recap, what waits for next session, the DM's own notes. In a narrow window they are one column.

- The button that closes the night stays in sight, and nothing has to be filled in first. Notices sit above it.
- Every line is changed where it stands. Escape leaves the line, then the dialog.
- Nothing reaches the players by itself: the recap is copied or sent by hand, and a line whose tick is off is in no recap, only in the DM's notes for next time.
