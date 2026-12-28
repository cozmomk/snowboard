# Development

[← README](../README.md)

- `content.js` is the source; `snowboard.user.js` is the same code with a Tampermonkey header.
- **Never change `@name` or `@namespace`** in the userscript header: userscript managers use them to recognise the script, and a new `@name` can install as a second copy beside the old one. The name people see, SNOWboard, is in `@name:en`. The `sn_spm_…` storage keys keep their names too, since they hold people's settings.
- After changing `content.js`, rebuild the userscript and bump `@version` in it and `version` in `manifest.json`, `VERSION` in `content.js`, and add a line to [CHANGELOG.md](../CHANGELOG.md):

  ```bash
  { sed '/^\/\/ Generated from content.js/q' snowboard.user.js; echo; cat content.js; } > tmp.user.js && mv tmp.user.js snowboard.user.js
  ```

- **Chrome extension:** `manifest.json` runs the same `content.js`. To make the file for the Chrome Web Store, whose `version` must be higher than the last one uploaded:

  ```bash
  rm -f snowboard.zip && zip -r snowboard.zip manifest.json content.js icons LICENSE -x '*.svg'
  ```

- **Tests:** `tests/` holds an automated suite that runs the script in headless Chromium against mock ServiceNow pages. The mocks reproduce the board, popup and form structure captured from a live instance: the frames, the `div.modal` layer, `li.vtb-card`, the number link's handlers, and the footer's styles. No real instance or account is used. Run it before each release:

  ```bash
  cd tests && npm install && npx playwright install chromium && npm test
  ```

  The tests cover: the planning queue, its list of stories, no copy without a click, ⇥ opening the queue at its story, board cards (badges, icons, subheaders, ⇥ on hover), the warnings when the board's layout changes, the `ng-click` check, the settings sections, the mixes of card choices (a set in which every two choices meet; `node tests/lib/mixes.js` checks all of them), the sketch card layout, its checklist boxes, its label tabs, the last-work-note tooltip (including the fallback to the story's Work notes), clicks and single tooltips in the footer, the quiet style (top line, Project folder, no duplicates over time), the metric rail, the Card style setting (including carrying over older settings), column totals on boards without swimlanes, the sprint total, the info icon with the Description, the work-note ladder, the quiet note line, wrapping, writing a note on the card, the story view's tabs and status dots, its Summary tab, arranging its right column, making a new enhancement from a search, the Original card style with its extras as text or circles, dragging a card by every part of it, and the fallbacks for when ServiceNow changes. `npm test -- 05` runs only matching files. `SPM_SCRIPT=path/to/old.js npm test` runs the suite against another build. Run against v2.1, it catches the copy loop that version had.
- **Type checks:** `npm run types` in `tests/` has TypeScript read `content.js` for mistakes such as a misspelled name, in under a second. `npm test` runs it first. It changes nothing in the script, which stays plain JavaScript. When it needs a hint, add a `/** @type … */` comment; what ServiceNow's page provides goes in `tests/globals.d.ts`.
- **Speed:** `node tests/bench/bench.js` measures the script on a 150-card board and a plain page (`SPM_SCRIPT=path/to/old.js` to compare another version, `CARDS=1000 SWIMLANES=190` for a large board). The board is redrawn by `boardPass`, only when it changed: code that changes what a card shows outside a click, a key or a request must call `boardChanged()`. Read sizes, positions and computed styles for all cards before drawing (`cardLook`, `wrapLater` in `boardCards`), not in between. The stories are read again every 20 seconds, and only an answer that differs redraws the board.
- **On a card, use `boardPart`, not `stopCardEvents`:** the board drags a card on a press that reaches its list, so a part that keeps the press to itself can't be grabbed. `boardPart` keeps clicks for the script and hands a press that moves to the board. `stopCardEvents` is for text boxes, panels and the story view.
- **Is it running?** Press F12, open **Console** and look for `[SNOWboard] v… loaded in …`. Problems are logged there as `[SNOWboard]` warnings, and so is every change to the Sprint planning on/off setting.
- **Design standards:** anything new the script draws follows these.
  - **Text:** four sizes only. 11px for labels and chips, 13px for secondary text, 14px for titles and body, 20px for a card's points and the story view's title. The font is the board's own.
  - **Bold:** 600 for labels, chips and buttons, 700 for numbers and headings, set with `font-weight` only. Never name a bold font family: ServiceNow's classic pages keep the bold weights in separate families, and `realBold` in `content.js` joins them to `SourceSansPro`, so plain `font-weight` shows the real bold.
  - **Spacing:** 16px margin in the story view's main column, 12px inside side panels, 28px field rows, 8px 12px padding in panels and tooltips, 4px corners on fields.
  - **Editable fields:** at rest, plain text. On **hover**, a light fill (5% of the text colour) and a thin solid border (28%), never dashed. On **keyboard focus**, the same with the border in the accent colour. While **editing**, white with an accent border and a soft ring. The box stays the same size in all of them, and the text doesn't move. Points in a pill keep the pill shape.
  - **Form fields** in panels (settings, planning window) always show their solid border; hover adds the light fill.
  - **Read-only fields** don't react to hover. A dashed border means an empty slot to fill, such as "+ Add first note".
  - **Complete sign** (planning window): a small pill with a tick and the word, soft green for what will be saved, solid green once it is. Never a dot, which means something else.
  - **Status dot:** one style, `.spm-dot`: 8px, on the tab's top-right corner. Three tones: red (act: something required is missing, or someone is waiting for you), yellow (getting stale), green (up to date). No dot when there is nothing to say; one dot per tab, red first. Color never stands alone: the reason is always in the tooltip and in text for screen readers.
- **Documentation:** the README is for people who use the board, so keep it short: a picture, then a line or two. Details go in `docs/`: [features](features.md), [settings](settings.md), [what it touches](what-it-touches.md) and [compatibility](compatibility.md).
- **IT review:** [IT-REVIEW.md](../IT-REVIEW.md) names the version it was checked against. When a change adds a new kind of read or save, update it and [what it touches](what-it-touches.md), and give each open risk a fix.
- **README pictures:** after a change to how the script looks, run `npm install` in `tests/`, then retake them with `node tests/showcase/shoot.js` (or `… shoot.js card` for one pair). It uses the same mock with made-up data and writes to `docs/images/`. The "without" pictures are the same pages with the script left out.
- **AI assistance:** this code was written with an AI coding assistant (Claude Code), and each pull request is marked "Generated with Claude Code". What that means for a reviewer is in [IT-REVIEW.md](../IT-REVIEW.md#2-nobody-independent-has-read-the-code).
