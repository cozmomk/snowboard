# SNOWboard for ServiceNow

**See more on your ServiceNow sprint board, and roll unfinished stories into the next sprint in a few clicks.**

SNOWboard is a browser script for Visual Task Boards. It shows points, notes and missing fields on every card, opens a story with all its fields in one place, and walks you through sprint planning. It runs only on ServiceNow pages, as you, with your own permissions.

[Install](#install) · [Plan a sprint](#plan-a-sprint) · [Settings](#settings) · [Something wrong?](#something-wrong) · [More detail](#more-detail) · [For IT and security](IT-REVIEW.md)

## What you get

### The board

**Without**

<img src="docs/images/board-before.png" alt="A plain sprint board with four columns and a story count on each">

**With**

<img src="docs/images/board-after.png" alt="The same board with points on every card and column, a sprint total beside the title and capacity rings around people">

- **Sprint total** against the team's capacity, and points per column
- **Rings around people:** their points against their own capacity
- **Red letters:** a required field is empty, such as **T** for Theme
- **Amber:** no work note, or no change of step, for 14 days


* stories shown are examples from a test site.

### A card

| Without | With |
| --- | --- |
| <img src="docs/images/card-before.png" width="400" alt="A plain board card: title, a label dot, the assignee's initials, a checklist count, the story number and its age"> | <img src="docs/images/card-after.png" width="400" alt="The same card with days in this step, the label's name, the enhancement, the latest work note, the checklist and an 8-point column"> |

**Double-click** the points to change them. **Hover** over the note to read it in full, or click its speech bubble to write one.

### Card style: Original, with circles

Prefer the board's own cards? Choose **Original** in ⚙ and add only what you want, as text or as small circles.

<img src="docs/images/circles-after.png" alt="The same board with its own cards, the description and enhancement under each title, and small rings beside the avatar for blocked, missing fields, project, checklist, time in step, days since the last comment, and points">

- **Points:** share of the sprint's capacity
- **Last comment:** days since the last work note
- **Time in step:** days since the story changed state
- **Checklist:** items done
- **Project:** its status colour
- **Missing fields:** red for each empty one
- **Blocked:** only on blocked stories; hover for the reason

### Opening a story

**Without**

<img src="docs/images/story-before.png" width="760" alt="The board's own card view: work notes and field changes mixed in one list">

**With**

<img src="docs/images/story-after.png" width="760" alt="The story view: key facts along the top, tabs for the description and criteria, work notes, field changes and related stories with a status dot, and editable fields in the side column">

- **Click any value** in the side column to edit it
- **A dot on a tab** says whether it needs a look; hover for the reason
- **Board card**, at the top, switches back to ServiceNow's own view

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/). Chrome may ask you to allow userscripts for it.
2. Open [the install link](https://raw.githubusercontent.com/cozmomk/snowboard/main/snowboard.user.js) and click **Install**.
3. Reload your ServiceNow tab.

Updates arrive by themselves, usually within a day. To get one right away, open the install link again.

<details>
<summary>Install as a Chrome extension instead</summary>

Use one or the other, not both.

1. Download this repository and keep the folder somewhere permanent.
2. Go to `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and pick the folder.
3. Reload your ServiceNow tab. You need Chrome 111 or later, and this version doesn't update by itself.

</details>

## Plan a sprint

Turn on **Sprint planning** at the bottom right of the board (or press **Alt+Shift+S**). Then choose how to work:

### The whole sprint

Click **▶ Plan the sprint** to go through the unfinished stories one at a time.

<img src="docs/images/plan-after.png" width="780" alt="The planning window: Delivered part is picked out of four answers, a line says what Submit will do, and one card for the work completed, with points, an update and a green Complete sign, has an arrow to the dashed place in the next sprint it moves to">

| Pick | What happens to the story |
| --- | --- |
| **Delivered part** | A completed copy stays in this sprint, and the story moves to the next one |
| **No progress** | It moves to the next sprint |
| **Finished** | It's marked Complete |
| **Cancelled** | It's marked Cancelled |

**Nothing is saved until you click Submit.**

### One story

Click **⇥** on its card. A copy opens beside the original.

<img src="docs/images/rollover-after.png" alt="The copy on the left set to Complete and the original on the right moved to the next sprint, with the next steps in a bar along the bottom">

1. **Copy, left:** enter the points you completed and add a note.
2. **Original, right:** check the sprint and points, then click **Save**.
3. **Copy, left:** click **Update**.

## Settings

Click **⚙** at the bottom right to choose the card style, what shows on cards, and the capacity per person. **Script on**, at the top, turns everything off and gives you plain ServiceNow. [All settings](docs/settings.md)

## Something wrong?

| What you see | What to do |
| --- | --- |
| Nothing appears | Check that Tampermonkey is on and allowed to run userscripts, then reload |
| An older version keeps running | Open the install link, click **Update**, then reload |
| An amber dot on ⚙ | Open ⚙ to see what didn't work. **Copy details** gives you text to report |
| Something looks out of place | Turn that part off in ⚙, and report it with a screenshot |
| Tampermonkey asks about a new update address | That's expected once: the script moved here in December 2026. Confirm it and your settings are kept |
| A red warning about another copy | Remove the older copy in Tampermonkey or `chrome://extensions` |

## More detail

- [Every feature](docs/features.md)
- [All settings](docs/settings.md)
- [What it reads, writes and stores, and its safeguards](docs/what-it-touches.md)
- [IT and security review](IT-REVIEW.md)
- [Other board setups, ServiceNow upgrades and known limits](docs/compatibility.md)
- [Development, tests and design standards](docs/development.md)
- [Version history](CHANGELOG.md)

SNOWboard was called **Sprint Plan Mode** until December 2026. It's written with an AI coding assistant (Claude Code).
