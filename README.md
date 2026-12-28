# SNOWboard for ServiceNow

**Your ServiceNow sprint board, with the things you keep opening stories to find out.**

<img src="docs/images/board-after.png" alt="The same board with points on every card and column, a sprint total beside the title and capacity rings around people">

*Stories shown are examples from a test site.*

- **See it on the board:** points, the latest work note, how long a story has sat in its step, and which fields are still empty
- **Do it from the board:** change points, write a note, tick a checklist, or edit a story's fields without opening the form
- **Close out a sprint faster:** go through unfinished stories one by one, and move what's left to the next sprint

It's a small script that runs in your own browser. Nothing is installed in ServiceNow, and only you see the changes to the page.

[Install it](#install-it) · [Is it safe to use?](#is-it-safe-to-use) · [Take the tour](#take-the-tour) · [Close out a sprint](#close-out-a-sprint) · [How do I…?](#how-do-i) · [Something wrong?](#something-wrong)

## Install it

It takes a few minutes, in Chrome.

1. **Add [Tampermonkey](https://www.tampermonkey.net/)** to Chrome. It's a separate extension that runs scripts like this one.
2. **Let it run scripts.** Right-click its icon, choose **Manage extension** and turn on **Allow User Scripts**. (Before Chrome 138, turn on **Developer mode** at the top right of `chrome://extensions` instead.)
3. **Open [the install link](https://raw.githubusercontent.com/cozmomk/snowboard/main/snowboard.user.js)** and click **Install**.
4. **Reload your board.** It worked if there's a **⚙** at the bottom right and the cards look like the picture above.

**Your first five minutes**

- **Prefer your cards the way they were?** Click **⚙** and choose the card style **Original**, then add only what you want.
- **Hover over things.** Most numbers, icons and dots explain themselves.
- **Want plain ServiceNow back?** Click **⚙** and turn off **Script on**. Turn it on again whenever you like.

<details>
<summary>Install without Tampermonkey, as a Chrome extension</summary>

Use one or the other, not both.

1. Download this repository and keep the folder somewhere permanent.
2. Go to `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and pick the folder.
3. Reload your board. You need Chrome 111 or later, and this version doesn't update by itself.

</details>

## Is it safe to use?

It works as you, with your own ServiceNow permissions. It can't see or change anything you couldn't.

| You might ask | Answer |
| --- | --- |
| **What it reads** | The stories on your board and what they link to, such as sprints, projects, notes and checklists |
| **What it changes** | Only what you tell it to. Edits you make on a card or in the story view, and stories you drag on the Sprint Planning page, save right away, like any ServiceNow edit. On the story form, nothing is saved until you click **Save** or **Update** |
| **What it creates** | A copy of a story, when you click **⇥** or submit **Delivered part** while planning, and checklist items you type |
| **What others see** | Your edits, under your name, in the story's normal history. Not your view of the board |
| **Where data goes** | Nowhere but your own ServiceNow site. No tracking, and no AI service |
| **What it keeps** | Your settings and recent steps, in your browser, plus one on/off cookie |

**Worth knowing before you install**

- It's a personal project, not a ServiceNow product, and it's written with an AI coding assistant (Claude Code).
- It updates itself from this page, so you're trusting whoever maintains it, not only today's version.
- Tampermonkey is made by someone else and asks for broad access to the sites you visit.
- Edits made outside the story form skip the checks that only that form runs. ServiceNow's own server rules still apply.
- A ServiceNow upgrade can break parts of it. Turn it off in ⚙ and ServiceNow works as usual.

**To remove it,** delete it in Tampermonkey's dashboard. Your stories aren't affected.

The code is all here to read. For the detail, see [every table it reads and writes](docs/what-it-touches.md) and an [IT and security review](IT-REVIEW.md) with its open risks and how to fix them.

## Take the tour

### Your board

**Without**

<img src="docs/images/board-before.png" alt="A plain sprint board with four columns and a story count on each">

**With**

<img src="docs/images/board-after.png" alt="The same board with points on every card and column, a sprint total beside the title and capacity rings around people">

- **Sprint total,** beside the title: points against the team's capacity
- **Points for each column,** in its header
- **A ring around each person:** their points against their own capacity. Green is done, blue is in progress, grey is still to do

### Your cards

| Without | With |
| --- | --- |
| <img src="docs/images/card-before.png" width="400" alt="A plain board card: title, a label dot, the assignee's initials, a checklist count, the story number and its age"> | <img src="docs/images/card-after.png" width="400" alt="The same card with days in this step, the label's name, the enhancement, the latest work note, the checklist and an 8-point column"> |

| On the card | What it tells you | What you can do |
| --- | --- | --- |
| **ⓘ** | The full title and description, on hover | Click to open the story |
| **Clock, 20d** | Days in its current step. Amber after 14 | |
| **Grey line** | The enhancement it belongs to | |
| **4d and the quote** | The latest work note, its age and who wrote it. Amber after 14 days | Hover to read it all. Click the speech bubble to write one |
| **Green bar, 2/4** | Checklist items done | Click to open the list and tick them |
| **Big number** | Story points, and their share of one person's sprint | Double-click to change them |
| **Folder** | The project's status, phase and dates, on hover | Click to open the project |
| **Red E, T or P** | Enhancement, Theme or Product is empty | Choose which fields to flag in ⚙ |

**Three card styles,** in ⚙: **Metric rail** (shown here, and what you start with), **Quiet** (the same without the points column) and **Original**. Each is a starting point: set anything on the card to off, text, a circle or the column on the right.

### Card style: Original, with circles

ServiceNow's own cards, with nothing added until you pick it. Here most of it is shown as small circles.

<img src="docs/images/circles-after.png" alt="The same board with its own cards, the description and enhancement under each title, and small rings beside the avatar for blocked, missing fields, labels, project, checklist, time in step, days since the last comment, and points">

- **Points:** share of the sprint's capacity
- **Last comment:** days since the last work note
- **Time in step:** days since the story changed state
- **Checklist:** items done
- **Project:** its status colour
- **Labels:** how many, in their colours; hover for the names
- **Missing fields:** red for each empty one
- **Blocked:** only on blocked stories; hover for the reason

### Opening a story

Click a card's number to open it.

<img src="docs/images/story-after.png" width="760" alt="The story view: key facts along the top, tabs for the description and criteria, work notes, field changes and related stories with a status dot, and editable fields in the side column">

- **Edit in place:** click any value in the side column. Sprint, project and people offer a short list first, then search as you type
- **Everything in tabs:** summary, work notes, field changes and related stories. In ServiceNow's view, notes and changes are mixed in one list
- **Dots on tabs:** red needs you, such as empty acceptance criteria or a note that tags you. Yellow means no recent note, green is up to date
- **Progress:** how far along the enhancement, epic and project are
- **Go back any time:** **Board card**, at the top, shows ServiceNow's own view

<details>
<summary>The same story in plain ServiceNow</summary>

<img src="docs/images/story-before.png" width="760" alt="The board's own card view: work notes and field changes mixed in one list">

</details>

## Close out a sprint

When a story isn't finished, a completed copy records the work done this sprint, and the original moves on with the rest. By hand that means finding **Copy Story**, filling in the copy, then going back to change the original's sprint, for every story.

First, turn on **Sprint planning** at the bottom right of the board, or press **Alt+Shift+S**. Then pick one of two ways:

### Go through the whole sprint

Click **▶ Plan the sprint**. It shows your own unfinished stories in the board's sprints, one at a time. To plan the whole team's, turn off ⚙ > **Plan** > **Only my own stories**.

<img src="docs/images/plan-after.png" alt="The planning window beside a list of every story in the sprint, with a progress bar: one is marked to come back to, and the open one shows what was filled in. In the window, Delivered part is picked out of four answers, a line says what Submit will do, and one card for the work completed, with points, an update and a green Complete sign, has an arrow to the dashed place in the next sprint it moves to">

Say what happened to each story:

| Pick | What Submit does |
| --- | --- |
| **Delivered part** | Leaves a completed copy in this sprint with the points you enter, and moves the story to the next one |
| **No progress** | Moves the story to the next sprint |
| **Finished** | Marks it Complete |
| **Cancelled** | Marks it Cancelled |

**Nothing is saved until you click Submit.** The list on the right shows every story: click one to jump to it. **Skip for now** leaves a story as it is and brings it back after the others. If someone else changed it in the meantime, nothing is saved and you see their version first.

### Do one story

Click **⇥** on its card. This makes the copy right away and opens it beside the original.

<img src="docs/images/rollover-after.png" alt="The copy on the left set to Complete and the original on the right moved to the next sprint, with the next steps in a bar along the bottom">

Green is filled in for you. Yellow is yours to check.

1. **Copy, left:** enter the points you completed and add a note.
2. **Original, right:** check the sprint and points, then click **Save**.
3. **Copy, left:** click **Update**.

Clicked ⇥ by mistake? Click **Delete** on the copy. The original keeps its old sprint and points unless you've already saved it.

## How do I…?

| I want to… | Do this |
| --- | --- |
| Change a story's points | Double-click the number on its card |
| Write a work note | Hover over the note on the card and click the speech bubble |
| See who has too much on | Look at the rings around people at the top of the board; hover for the numbers |
| See each person's stories and points in a planned sprint | On the Agile board, open **Sprint Planning**, choose **By person** at the top and open a sprint. Drag a story to another person or sprint to move it, or up and down to reorder. The gear picks the columns |
| Use your card style or Plan the sprint on the Sprint Planning page | On the Agile board, open **Sprint Planning**. Choose **As cards** at the top and open a sprint, or click **▶ Plan the sprint** at the bottom right |
| Open a story in the story view on the Sprint Planning page | Click it, in any view. **Story form** at the top opens ServiceNow's own form |
| Change the sprint, assignee or another field | Click the card's number, then the value |
| Add an enhancement that doesn't exist yet | Search for it in the story's Enhancement field, then choose **+ New enhancement…** |
| Set how many points a person can take | ⚙ > **Totals** > **Per person** (80 to start with) |
| Stop flagging a field, or flag another | ⚙ > **Cards** > **Flag when empty** |
| See ServiceNow's own view of one story | Open it and choose **Board card** at the top |
| Turn everything off for now | ⚙ > **Script on** |

Your settings stay in this browser and don't affect anyone else. [All settings](docs/settings.md)

## Something wrong?

| What you see | What to do |
| --- | --- |
| Nothing appears | Check step 2 of the install, and that you're on a Visual Task Board of stories. Then reload |
| An older version keeps running | Open the install link, click **Update**, then reload |
| An amber dot on ⚙ | Open ⚙ to see what didn't work. **Copy details** gives you text to report |
| Something looks out of place | Turn that part off in ⚙, and report it with a screenshot |
| Tampermonkey asks about a new update address | That's expected once: the script moved here in December 2026. Confirm it and your settings are kept |
| A red warning about another copy | Remove the older copy in Tampermonkey or `chrome://extensions` |

Updates arrive by themselves, usually within a day.

## More detail

- [Every feature](docs/features.md)
- [All settings](docs/settings.md)
- [What it reads, writes and stores, and its safeguards](docs/what-it-touches.md)
- [IT and security review](IT-REVIEW.md)
- [Other board setups, ServiceNow upgrades and known limits](docs/compatibility.md)
- [Development, tests and design standards](docs/development.md)
- [Version history](CHANGELOG.md)

SNOWboard was called **Sprint Plan Mode** until December 2026.

**License:** [MIT](LICENSE). You may use, change and share it, and it comes with no warranty.
