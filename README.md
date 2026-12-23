# SNOWboard for ServiceNow

A browser userscript (also packaged as an unpacked Chrome extension) that helps with **sprint-planning rollover on ServiceNow Visual Task Boards**: closing out a story's completed work as a copy, moving the original to the next sprint, and showing points and missing fields at a glance on the board.

It was called **Sprint Plan Mode** until v3.78.0. It moved here from `cozmomk/playground` in v3.79.0; copies installed from there move over with their next update, which Tampermonkey asks you to confirm once because the update URL changes.

> **IT and security reviewers:** start with [IT-REVIEW.md](IT-REVIEW.md). It's a review written from the point of view of an IT reviewer who is sceptical of userscripts and AI-written code, and it ends with the findings to address. A short summary of what the script touches is under [What it touches](#what-it-touches) below.

Current version: **3.79.0**

---

## With and without the script

The same made-up sprint, first on a plain board and then with the script (Card style **Metric rail**, the default on first load). The pictures come from the test suite's mock board, which copies ServiceNow's page structure and approximates its look; the names, stories and numbers are invented. Your own board's colours and card fields will differ.

### A card

| Without | With |
| --- | --- |
| <img src="docs/images/card-before.png" width="400" alt="A plain board card: title, a label dot, the assignee's initials, a checklist count, the story number and its age"> | <img src="docs/images/card-after.png" width="400" alt="The same card with days in this step, the label's name, the enhancement, the latest work note, the checklist and an 8-point column"> |

The card now shows the points, how long the story has been in its current step (amber after 14 days), the enhancement it belongs to, the latest work note with its age, the label's name and a folder for its project.

### The board

**Without**

<img src="docs/images/board-before.png" alt="A plain sprint board with four columns and a story count on each">

**With**

<img src="docs/images/board-after.png" alt="The same board with points on every card and column, a sprint total beside the title and capacity rings around people">

You can see the sprint's total against the team's capacity, points per column, and a ring around each person showing their points against their own capacity. The red **T** and **P** tags mark stories with no Theme or Product, and the amber **17d** marks a story that has gone 17 days without a work note.

**Card style: Original, with circles** *(everything here is picked in ⚙; without it these are the board's own cards)*

<img src="docs/images/circles-after.png" alt="The same board with its own cards, the description and enhancement under each title, and small rings beside the avatar for missing fields, project, checklist, days since the last comment, and points">

### Opening a story

**Without**

<img src="docs/images/story-before.png" width="760" alt="The board's own card view: work notes and field changes mixed in one list">

**With**

<img src="docs/images/story-after.png" width="760" alt="The story view: key facts along the top, tabs for the description and criteria, work notes, field changes and related stories with a status dot, and editable fields in the side column">

The key facts sit along the top. The description and acceptance criteria, work notes and field changes each have a tab, and a dot on a tab says whether it needs a look. The story form's fields are in the side column, and you click a value to edit it. The switch beside the arrows goes between **All fields** and **Board card**, the board's own layout.

### Moving unfinished work to the next sprint

**Without:** open the story, scroll past the fields and notes to the **Copy Story** link, fill in the copy, then go back to the original and change its sprint.

<img src="docs/images/rollover-before.png" alt="The story form in a popup, with two columns of fields; the Copy Story link is further down, out of view">

**With:** click **⇥** on the card (with Sprint planning on).

<img src="docs/images/rollover-after.png" alt="The copy on the left set to Complete and the original on the right moved to the next sprint, with the next steps in a bar along the bottom">

The copy and the original open side by side. The script has set the copy to Complete and the original to the next sprint (green). You check the points and add notes (yellow), then save both yourself.

### Planning the whole sprint

Click **▶ Plan the sprint** (with Sprint planning on) to go through the unfinished stories one by one.

<img src="docs/images/plan-after.png" width="780" alt="The planning window: Delivered part is picked out of four answers, a line says what Submit will do, and one card for the work completed, with points, an update and a green Complete sign, has an arrow to the dashed place in the next sprint it moves to">

Say what happened to the story (delivered part, no progress, finished or cancelled), fix the points, and **Submit and next** saves it and loads the next one. Nothing is created or changed before that.

---

## Contents

1. [What it does](#what-it-does)
2. [Install](#install)
3. [Using it](#using-it)
4. [Settings](#settings)
5. [What it touches](#what-it-touches)
6. [Safeguards](#safeguards)
7. [Troubleshooting](#troubleshooting)
8. [Development](#development)
9. [Different board setups](#different-board-setups)
10. [When ServiceNow changes](#when-servicenow-changes)
11. [Known limitations](#known-limitations)
12. [Version history](#version-history)

---

## What it does

### The sprint-planning workflow it assists

Every other Monday, for each unfinished story:

1. **Copy** the story, using ServiceNow's own **Copy Story** action.
2. **On the copy:** set the **actual points**, add notes on progress, set **State** to Complete, and save. The copy records the work that was done this sprint.
3. **On the original:** move it to the **next sprint**, and save. The original carries the remaining, planned work.

The script does the repetitive parts and highlights what you still need to check. **It doesn't save a story form for you.** Every form save is your click on ServiceNow's own **Save** or **Update** button. Some features write directly, only on your action: for example editing on a card or in the card view, and **Submit** in the planning queue. They're listed under [What it touches](#what-it-touches).

### On the board (always, mode on or off)

| Feature | What you see |
| --- | --- |
| **Points badge** | A small pill before each card's STRY number (`– pts` when empty). **Double-click** to edit: **Enter** saves to the story, **Esc** cancels. |
| **Story size bar** | A thin bar along the bottom of the pill showing the story's share of the sprint capacity (80 points by default, so 8 pts = 10%). Neutral up to 10%, amber up to 25%, red above. Hover for the exact share. |
| **Missing-field icons** | Red **E**, **T** and **P** when the story's Enhancement, Theme or Product is empty (hover for "Missing …"). Not shown on Complete, Closed or Cancelled stories. |
| **Enhancement subheader** | The story's Enhancement short description under the card title, in the same shade as the STRY number. Hover for its number and description. |
| **Project subheader** | The story's Project name under the Enhancement, only on cards whose story has a Project. |
| **Point totals** | **Σ** pills after each column header's count (all swimlanes), after each swimlane header's count (all columns), and at the top of each column within a swimlane. On boards **without swimlanes** (such as the Agile board's sprint tracking), each column header gets its column's total. Only **visible** cards count: cards or swimlanes hidden by a board filter are left out. |
| **Sprint total** | On single-sprint boards (no swimlanes, such as the Agile board's sprint tracking): `3 stories 10 pts ▬▬ 83% of 12` beside the board's title (with Quiet / Metric rail, also "· 5 in progress with no notes"). It's measured against the **team's pooled capacity**: the sprint record's capacity field (`capacity`, `velocity`… or `CFG.sprintCapacityField`), or, if it has none, an estimate of the ⚙ capacity × the people with stories on the board. When **one person** is selected in the board's people filter, it uses that person's capacity (⚙) instead; with several selected, their capacities added. Cards are always measured against one person's capacity (⚙). Neutral up to 90%, amber up to 100%, red above. Follows the board's filter, and says how many cards it hides. If the title can't be found, it sits on a thin line above the column headers. Not shown on boards with swimlanes, where it would add up several sprints. |
| **Capacity rings** | On single-sprint boards: a ring around each person's avatar in the board's people filter, filled with the points of their stories against their capacity (⚙): **done** green (Complete, Closed), **doing** blue, **to do** grey (Draft, Ready); past 100% the overflow wraps round in red and the chip shows the percentage. Hover for the breakdown. Counts every card on the board, so the rings stay put as you filter. Matched to stories by the person's name. |
| **Card style: Quiet** *(⚙ Card style)* | A **top line** with the short **#2076**, an **info icon** (hover for the full title and the Description, click to open the story; the title itself shows nothing on hover), **how long the story has been in its current step** (a small clock with "41d", tinted amber after 14 days on a story not finished; hover gives the step, since when, and the story's age. It comes from the audit history, or else the record history the form's activity stream shows; if neither can be read, the card shows the story's age instead, "9mo old"), its **state only when the column doesn't already show it**, and the **labels** as tinted chips on the right. The title and the Enhancement in grey. On stories with a Project, a small **blue folder** at the bottom right with the other indicators (in the Metric rail, with its E/T/P tags): hover shows the Project's status (Green / Yellow / Red) as a coloured dot, its name, number and phase, its state, its project manager, how long ago it started and its planned end date; click opens the project in a new tab. The **latest work note as its own line**: `2d "Met with stakeholders, got sign-off" · KK`, in lighter text, with the age in a small chip and the author's **initials right after the quote** (the full name is in the tooltip). Hover shows a speech-bubble icon: **click it to write a work note right on the card** (Save or Ctrl+Enter saves it to the story's Work notes, as you; Cancel or Esc writes nothing). Clicking the rest of the line opens the story; hovering it shows the full note with who wrote it, the date and the number of notes. After 14 days without a note on a story in progress only the **age chip** turns amber and the icon stays visible; a story with no notes reads "No work notes yet". Then the footer: avatar, **points**, the checklist as a progress bar (items on hover), and missing fields as soft letter tags (**E**, **T**, **P**; the names on hover). Quiet's colours are soft tints of ServiceNow's own theme colours (the Next Experience alert and info colours) when the page defines them, so they follow a theme change; otherwise the script's own. **Clicking the checklist bar opens a drawer** at the bottom of the card with the items and their boxes: one click ticks or unticks an item and saves it at once (put back, with a message, if the save is refused); Esc, × or the bar again closes it. Adding, renaming, removing and reordering items stay in the card view's checklist ("Add, rename or reorder in the card view" opens it there; the story form has no checklist). A card with **no checklist** shows a checklist-plus icon on hover that opens the card the board's own way (its default view, where checklists are shown and added; the story form doesn't show them), on its side panel's Checklist tab with the cursor in "Add Item". Hovering shows one tooltip at a time. ⇥ as a small, lighter button near the top-right corner. |
| **Card style: Metric rail** *(the default on first load)* | Everything in Quiet, but the **points get their own column on the right**: a large number over "PTS", with the sprint-share bar under it. Double-click the number to edit it. Missing fields show as small red letter tags (**E**, **T**, **P**) under the bar, with the names on hover, instead of text in the footer. On boards with swimlanes, each column's total in a lane is a matching square box over the cards' points column, and the swimlane's own total a square **Σ** box. **Column totals** become matching boxes at the right of each column header, lined up with the cards' points column (the board's ⋮ menu moves to their left). No points in the footer and no left-edge meter. |
| **Card style: Original** *(⚙ Card style)* | The board's own cards, with **nothing added until you pick it**. Under **Pick what to add** in ⚙, each extra has its own choice of **Off**, **Text** or **Circle**. In a circle the ring says one thing and the middle another, over a faint icon of what it is about. The circles sit on the avatar's line, at the right, always in this order from the right:<br>• **Points**: text is a badge before the story number. In the circle (a weight), the ring is the share of the sprint capacity (amber over 10%, red over 25%). Double-click either to edit<br>• **Last comment**: text is the latest work note with its age. The circle (a speech bubble) has the days since the last note: its ring is full after a note and empties over 14 days, then turns dashed and amber (not in Draft, Ready or finished states); red with **@** when the latest note tags you. Hover reads the note; **clicking the circle writes one on the card**, which fills the ring again<br>• **Checklist**: the circle (a clipboard) has the items done, in place of the board's own count; click opens the drawer<br>• **Project**: text is its name under the title. The circle (a folder) has the project's status as its ring (green, yellow, red; grey when it has none); hover for its details, click to open it<br>• **Missing fields**: text is a red letter for each. The circle (a warning sign) has a slice for each field you chose, green when filled in and red when missing, with the missing letters inside; hover lists them. Only on cards where something is missing<br>• **Enhancement** and **Description**: a line each under the title |

Everything added to the board uses the board's own colours and font, so it follows your theme. Text comes in four sizes everywhere: 11px (labels and chips), 13px (secondary text), 14px (titles and body) and 20px (a card's points, the story view's title).

### When Sprint planning is on

| Feature | What you see |
| --- | --- |
| **One story view** *(⚙ Card view > Story details)* | The card view becomes the one place for a story: the card's #number and its note line open it (the story form stays one click away through the STRY link in its header; ⇥ still uses the form). Its side column shows every field from the card view and the story form, grouped **Status** (state, points, sprint, release, blocked, and the blocked reason when blocked), **People** (assigned to, assignment group, opened by), **Planning** (enhancement, epic, project; the project phase is in the project's hover, as it is read-only on the form), **Classification** (theme, product) and **More fields**, folded (demand, defect, original task), with **Acceptance criteria** under the description on the **Summary** tab (shown as text, red when empty: it's mandatory on the form). With short description, description and work notes, that is every field on the story form's scrum view. **Click a value to edit it**: a choice list for the state, a number box for points, a switch for blocked, search-as-you-type for reference fields (by number or description, on the display fields each table has), a text box for acceptance criteria and the blocked reason; Enter (or Save) writes that one field with one PATCH, Esc cancels. Linked records (sprint, release, enhancement, epic, project, phase, demand, defect, original task) all show their **short description**, and theme and product their name; **hover** for the number, state, person or dates, and description. Empty required fields read in red with their E/T/P tag. **Opening a reference field offers a short list before you type:** Sprint the group's current and next sprints, Assigned to the assignment group's members, the others your recent selections (the form's own) and what the group's latest stories use; typing searches everything. Reference fields also have a 🔍 that opens ServiceNow's own lookup window for the table; a pick there saves the field. Below the fields, the rest of the right panel in the same format: **Checklist** (tick items; type to add one at the end), **Labels** and **Attachments** (open in a new tab; the paperclip opens the board's own file picker); the board's own panel (people, editing labels, uploads, reordering the checklist, starting a checklist) is hidden until you pick it from the links at the bottom. The work-note box sits under the Work notes tab, with Post beside it. The story's **title** sits in the top bar next to its number (click to edit it), and the description has its own heading. **Labels** lists every board label with a switch: it flips the board's own switch in its labels panel (loaded out of sight), so the board saves it as it always does; creating and renaming labels stay in the board's panel (**Create or rename**). A switch in the top bar, beside the board's arrows, goes between **All fields** (this view) and **Board card** (the board's own card view, with none of the restyling) (⚙ Card view > Restyle the card view). The view keeps to four text sizes (11, 13, 14 and 20px) and one 16px margin in the main column. The form's own browser-side rules (UI policies, client scripts) don't run on these edits; the server's business rules and ACLs do. A field the story table doesn't have is left out. |
| **Card view** *(⚙ Card view)* | When you open a card the board's way (its default view): a **key facts strip** under the header with the state and the time in this step (the clock, with its tooltip), points and share of the sprint (double-click the points to edit them, as on the card), assignee, sprint (click it for a list of the team's current and next sprints, or **Search all sprints…**; choosing one saves it), checklist progress (hover for the items, click to go to the Checklist in the side panel; a story without one gets the add-checklist icon, unless ⚙ Checklists is off) and the project (hover for its details, click to open it); and **Summary / Work notes / Field changes / Related** as underlined tabs, Summary first (a click on a card's note line opens Work notes instead; the tab you choose stays chosen from story to story until the page reloads). **A dot on a tab's corner** says whether it needs a look, with the reason on hover: on Summary, **red** while the acceptance criteria are empty; on Work notes, **red** when someone tagged you (@your name) and you haven't added a note since (the notes ServiceNow writes when you change a checklist don't count), otherwise **green** with a note in the last 14 days, and **yellow** without one (no yellow in Draft, Ready or finished states, as on the cards) (**Related**: first the story form's own related lists that have rows: **Scrum tasks**, **Prerequisite stories**, **Dependent stories** and **Tests**, each row with its number, short description, state, assignee and age; then the enhancement (or epic) itself, with a link to it, its short description, state, assignee and age; then up to 10 other stories under it, newest first, each with its number, short description, state, assignee and age; a number opens that record in a new tab, and "View all" lists every story) in the side panel's own style and colour, the notes and changes with their count, and a message on its own line when one is empty. The board's own parts stay where they are: the script only adds its own and hides entries with a stylesheet. |
| **Summary tab** *(⚙ Card view > Story tabs)* | The first tab when you open a story, top to bottom:<br>• **Description** and **Acceptance criteria**, each cut to the lines there is room for (one to eight), with **Show all** to open it<br>• **Add a comment**: the board's own work-note box, as one quiet line until you click it (so @mentions work, and Post saves it as always)<br>• **Latest activity**: the three newest work notes and field changes. Comments stand out as white boxes; changes, and the notes ServiceNow writes for checklists, are one grey line (hover for all of it). When none of the three is a comment, the **latest comment** follows as a fourth, however old<br>• **Progress**: a tile for the **enhancement** and the **epic** (points done of the total, stories done, in progress and to start, the last sprint its open stories are planned in, and how many aren't in a sprint or have no points; cancelled stories don't count), the **project** (percent complete, phase, status, planned end, manager), the **assignee's points in this sprint**, and **this story** (how many sprints it has been planned in, from two up, and its share of the points). A tile shows only when the story has that record; no velocity<br>However long the description and criteria are, the start of the latest comment is in view when a story opens. |
| **+ New enhancement** | Search for an enhancement that doesn't exist yet, in the story view or in the planning queue, and the list ends with **+ New enhancement…**. It opens ServiceNow's own new enhancement form over the page, with what you typed as the short description. **Save** or **Submit** there creates it, closes the form and fills in the field (the story view saves it on the story; the planning queue keeps it for Submit). **Cancel** creates nothing. On the story form, and on both sides of a rollover, the link is under an empty Enhancement, which is then filled in but not saved. |
| **Search in ServiceNow…** | The last line of every linked field's list, and of the planning queue's Sprint lists: ServiceNow's own search window for that table, with all its columns and filters. What you pick there fills the field. If nothing opens, allow pop-ups for the instance. |
| **▶ Plan the sprint** | A button beside the mode button, on a board. It opens a queue of the sprint's **unfinished stories that the board is showing** (filter the board to one person to plan only theirs), one per step. A **bar at the top** shows the points still active in the sprint being closed and fills as stories are completed or moved on (completed points as a share of completed plus active, from the stories the board shows). The sprint is the one ServiceNow calls Current, else the one running by date (in its first two days, the one before it); pick another at the top. Each step asks **what happened to the story**, and one line says what Submit will do, with the points, as you type:<br>• **Delivered part (continue)**: one card asks for the points completed and, if you like, what got done. On Submit it leaves a grey, completed copy of itself in this sprint, and the story moves on to the next one with the points remaining. Those start at the points completed, or at what is left with ⚙ > Plan > **Take completed points off**; either way you can change them. A green **✓ Complete** on the card says what the work done is saved as; it turns solid once it is<br>• **No progress (move)**: the story moves on, and nothing is recorded in this sprint. The default for Draft and Ready stories, and for one whose work was recorded in the last 12 hours.<br>• **Finished**: the story is marked Complete in this sprint. Only the points are shown, since the answer sets the state and sprint.<br>• **Cancelled**: the story is marked Cancelled where it is, and the update box asks why.<br>An optional update is saved as a work note (on both stories when partly done, since ServiceNow's copy doesn't take work notes along). The Sprint list has the group's next 12 sprints. After each save the footer says what was completed, and the end shows the total points recorded. **Submit and next** (Ctrl+Enter, ⌘+Enter) saves and loads the next story (**Submit and finish** on the last one); **Skip** leaves a story as it is; Esc closes, and what you typed is kept until the page reloads. **Nothing is created or changed before Submit.** The copy keeps the story's title (no "Copy of"). **Fields** (also ⚙ > Plan) chooses what each step shows. **Linked fields** (Enhancement, Epic, Project, Theme, Product, Release, Assigned to) open the story view's short list on a click, and typing searches everything; a box left empty gets its value back, and removing the value is the list's last line. **Undo** beside a changed field puts it back, and **Undo changes** puts the whole story back. If a story was changed by someone else meanwhile, nothing is saved and the latest values load. If a save stops halfway, the window says what was saved, and submitting again goes on from there without a second copy. |
| **⇥ Copy to next sprint** | A small button near the top-right corner of each open card, 14px in from the edge so a column's scrollbar can't cover it, and taking clicks a little beyond its edges; shown while you hover over the card (always shown with Card style Quiet or Metric rail). One click opens the story's form and runs Copy Story, landing you in the side-by-side view. Hidden on Complete, Closed and Cancelled stories, on copies (titles starting "Copy of"), and while the mode is off. |
| **Copy Story button** | A yellow **Copy Story** button in the form's top bar (ServiceNow's own action is in a menu). |
| **Side-by-side view** | ServiceNow's popup moves to the **left** with the **COPY** ("Complete — work that was done"). The **ORIGINAL** ("Work planned") opens in a matching popup on the **right**. |
| **Copy (left)** | State is set to Complete (green). Points and **Work notes** (labelled "Notes on progress or actions taken") are highlighted yellow. |
| **Original (right)** | Sprint is moved to the next sprint (green). Points follow the copy's as you type (yellow), and its **Save** button is highlighted. An empty Theme, Product, Enhancement or Project is filled from the copy; existing values are never overwritten. |
| **Condensed form** | Both forms show only the main Scrum fields, with Work notes and Enhancement moved up under Description. **Show all fields** brings the full form back. |
| **Missing fields on forms** | An empty Enhancement, Theme, Product or Project is outlined red. Each can be marked **✕ not needed** for that story. |
| **Status box** | At the bottom-left of the page: the latest action, a plain **Next:** instruction, and an expandable history of this tab's steps. While a story is open it becomes a bar along the bottom, and the stories end above it, so it never covers a field or button. A field that is empty on both the copy and the original is mentioned once, and **not needed** then covers both. |
| **Copy deleted** | If you delete the copy, the original stays open on its own, once the script confirms the copy is gone. |

---

## Install

Use **one** of these. If both are installed, the script runs only once.

### Option A: Tampermonkey userscript (installs from GitHub, can auto-update)

1. Install a userscript manager such as [Tampermonkey](https://www.tampermonkey.net/). In recent Chrome versions you may need to allow userscripts for it; Tampermonkey's setup page explains how.
2. Open the install link and click **Install**:
   <https://raw.githubusercontent.com/cozmomk/snowboard/main/snowboard.user.js>
3. Reload any open ServiceNow tab.

Tampermonkey checks the same link for updates, typically about once a day. To get a new version straight away, open the link again and click **Update**. Organisations that don't want automatic updates from this repository should see the recommendations in [IT-REVIEW.md](IT-REVIEW.md).

### Option B: unpacked Chrome extension

1. Download this folder and keep it somewhere permanent.
2. Go to `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, and select this folder.
3. Reload any open ServiceNow tab. Requires Chrome 111 or later (for `"world": "MAIN"`).

### Check it's running

Press **F12**, open **Console**, and look for `[SNOWboard] v3.79.0 loaded in …`.

---

## Using it

1. Open the Visual Task Board. Points, icons and totals appear on the cards.
2. Turn Sprint planning on with the button at the bottom-right, or with **Alt+Shift+S**. The on/off setting is separate for each ServiceNow instance.
3. Click **⇥** on a card, or open a story and click **Copy Story** in its top bar.
4. Follow the **Next:** instructions in the status box:
   1. **COPY (left):** set Points to the actual points, and add notes on progress in Work notes.
   2. **ORIGINAL (right):** check Sprint (green) and Points (yellow), then click **Save**.
   3. **COPY:** click **Update** to close it. That finishes the story.

If you update the copy without saving the original, the original reopens and gets the sprint change then.

---

## Settings

Click **⚙** next to the Sprint planning button. Settings are saved in this browser, separately for each ServiceNow instance. **Script on**, at the top, turns the whole script off and back on: off means plain ServiceNow everywhere (board, cards, story forms and the Alt+Shift+S shortcut), nothing is read, and only a grey ⚙ stays, to turn it back on. The page reloads when you switch, your other settings are kept, and other open ServiceNow tabs follow when they reload. Below it are five tabs, one line per option; hover **ⓘ** for what an option does. If something on the page didn't work, a banner at the top says so (**Details** lists it, with **Copy details** for reporting).

| Tab | Setting | Default |
| --- | --- | --- |
| **Cards** | Card style: Original (the board's own cards), Quiet, or Metric rail | Metric rail on first load; anyone with saved settings keeps their style (Original if they never chose one) |
| | Original, **Pick what to add**: Points, Last comment, Project and Missing fields (off, text or circle), Checklist (off or circle), Enhancement and Description (off or text) | all off; anyone already using that style before 3.77.0 keeps what they had |
| | Points | on |
| | Story size bar | on |
| | Enhancement line | on |
| | Project (a folder after the title in Quiet) | on |
| | Checklists (the checklist bar, its drawer and the add-checklist icon; off for teams that don't use checklists, and nothing is read from checklists then) | on |
| | ⇥ Copy to next sprint (while Sprint planning is on) | on |
| | Wrap long titles (the whole title, on as many lines as it needs) | off |
| | Wrap the note (the latest work note on up to three lines; Quiet and Metric rail) | off |
| | Highlight overdue ages (the note's age and the time in step turn amber when overdue; off keeps them grey; Quiet and Metric rail) | on |
| | Flag when empty, with the fields as chips: Enhancement (E), Theme (T), Product (P). Click a chip to switch it off, **+ Field** to add your own (field name, letter, label), **×** to remove it | on; E, T, P |
| **Totals** | Column and swimlane totals | on |
| | Sprint total by the title | on |
| | Capacity rings on people | on |
| | Capacity per person (cards, and the totals when one person is selected) | 80 |
| | Team capacity (shown, read-only: from the sprint, or estimated) | — |
| **Card view** | Restyle the card view (all of the below; also the All fields / Board card switch in its top bar) | on |
| | Key facts strip | on |
| | Story details (one story view: every field, editable in place; the #number and note line open it) | on |
| | Story tabs (Summary, Work notes, Field changes, Related, with status dots) | on |
| **Rollover** | Side-by-side copy and original | on |
| | Condensed story form | on |
| **Plan** | Fields in the planning queue: State, Points, Sprint | on |
| | Assigned to (one for the work completed, one for the work remaining); Enhancement, Epic, Project, Theme, Product, Release, Description, Acceptance criteria (one for both) | off |
| | Same update on both stories, when partly done (off: a box for each) | on |
| | Take completed points off: the points remaining start at the story's points minus those completed (off: they repeat the points completed) | on for new users, off for anyone who used the script before v3.66.0 |

Further options are in the `CFG` block at the top of `content.js`, or of the installed userscript (an update overwrites edits there):

| `CFG` key | Default | Purpose |
| --- | --- | --- |
| `table` | `rm_story` | Story table |
| `copyLinkText` | `["copy story"]` | Label of the copy UI action |
| `closedStateLabels` | `["closed", "complete", "closed complete"]` | State to set on the copy (first match wins) |
| `pointsField` / `sprintField` / `notesField` | `story_points` / `sprint` / `work_notes` | Field names |
| `autoClickCopy` | `false` | Click Copy Story automatically after a countdown (at most once per minute) |
| `copyGuardMs` | 12 hours | A story copied within this time isn't copied again without confirmation |
| `requiredFields` | enhancement, theme, product, project | Outlined red on forms when empty |
| `cardMissingFields` | Enhancement (E), Theme (T), Product (P) | Icons on cards when empty |
| `syncToOriginal` | theme, product, enhancement, project | Filled on the original from the copy when empty there |
| `condensedFields` / `moveUnderDescription` | the Scrum view's main fields / work_notes, enhancement | Condensed form |
| `noRolloverStates` | `/complete\|closed\|cancel/i` | States without ⇥ or missing-field icons |
| `sprintTotalAnchor` | `""` | CSS selector of the board title for the sprint total; empty finds a heading that mentions "Sprint" above the columns |
| `sprintCapacityField` | `""` | `rm_sprint` field with the team's capacity in points; empty finds one named like capacity or velocity |
| `freshNoteDays` / `staleNoteDays` | `7` / `30` | Work-note age that shows green / amber |
| `nudgeNoteDays` | `14` | Quiet / Metric rail: the note's age chip and the days in this step turn amber after this many days; in the story view, the Work notes dot turns from green to yellow |
| `relatedLimit` | `10` | Card view, Related tab: how many other stories to list |
| `notesNotExpected` | `/draft\|ready\|complete\|closed\|cancel/i` | States where no work notes yet is fine: no "+ Add first note" slot, no yellow dot on Work notes |
| `doneStates` / `toDoStates` / `skipStates` | `/complete\|closed\|done/i` / `/^(draft\|ready)$/i` / `/cancel/i` | Capacity rings: what counts as done, to do, and not at all (everything else open is doing) |
| `planFireworks` | `1 / 8` | Planning queue: chance of a small firework from the submit button after a save; `0` for never |
| `boardCards` / `boardTotals` / `sideBySide` | `true` | Master switches |

---

## What it touches

Verified against the v3.71.0 code; line numbers refer to `content.js`.

**Where it runs:** pages on `https://*.service-now.com/*` and `https://*.servicenowservices.com/*`, in all frames. It runs inside the page (`@grant none`, `"world": "MAIN"`) so it can use ServiceNow's own `g_form` API. It does nothing outside those addresses.

**Network:** only the ServiceNow instance the page is on, through relative `/api/now/table/…` URLs (and, with Card style Quiet or Metric rail, `/api/now/stats/…`) with the signed-in user's session token (`g_ck`, the same token ServiceNow's own pages use). **No other hosts, no analytics, no AI services.** Every request therefore runs with the user's own permissions (ACLs).

| Table | Read | Written |
| --- | --- | --- |
| `rm_story` | number, points, state, theme, product, enhancement (and its short description), project, sprint, assignee, and the created and updated dates, for the cards and stories on screen. **Quiet / Metric rail:** each card's `work_notes` display value, to show its latest note (re-read only when a newer note appears). **Card view, Story details, when a story is opened:** the story's fields, and for each record it links to (sprint, release, enhancement, epic, project, theme, product, demand, defect, original task) the `short_description` and `description`, with `number`, `state`, `assigned_to`, `project_manager`, `phase`, `start_date` or `end_date` where shown on hover (dot-walked). **Card view, Related tab, when opened:** that story's `enhancement` and `epic`, with their `number`, `short_description`, `state`, `assigned_to`, `sys_created_on` and `sys_class_name` (dot-walked), then up to 10 other stories under either (`number`, `short_description`, `state`, `assigned_to`, `sys_created_on`), newest first, once per story until the page reloads. **On hover only** (Quiet / Metric rail): one story's `description`, for the info icon's tooltip; and, through the story's Project field, that project's phase, state, status, project manager, start dates and planned end date (`project.phase`, `project.state`, `project.status` or `project.overall_health`, `project.project_manager`, `project.work_start`, `project.start_date`, `project.end_date`, `project.sys_created_on`), for the folder's tooltip, read once per project. **Original:** `description` when it is picked (once per story, again when the story changes), and `project.status` and `project.overall_health` with the cards when Project is a circle. What this table says of Quiet and Metric rail about work notes and checklist items also goes for Original with Last comment or Checklist picked. The card query also asks for `project.sys_class_name`, to link to the project | `story_points` (board badge edit, line 2321); `work_notes` (the fallback notes box, line 1707; and, **Quiet / Metric rail**, a note you write on a card and Save, line 2882); **card view, Story details:** the one field you edit and save (state, story_points, sprint, release, blocked, blocked_reason, assigned_to, assignment_group, enhancement, epic, project, project_phase, theme, product, demand, defect or acceptance_criteria), with one PATCH |
| `rm_sprint` | name, start and end dates, assignment group (to find the next sprint, line 1346; the current and next sprints of the story's team when you click Sprint in the key facts strip, line 5939); on single-sprint boards, the board's current sprint record (once per sprint, refreshed every 5 minutes) for its capacity field | — |
| `rm_enhancement` | number, short description; after the new enhancement form closes, whether that record exists | Nothing by the script. **+ New enhancement** shows ServiceNow's own form; its Save or Submit, which you click, creates the record |
| `pm_project` (through the story's `project` field) | number, short description | — |
| `sys_journal_field` (**with Card style Quiet or Metric rail; with other styles, only for a story you open in the story view**) | For the stories on the board (or the one opened): the **number** of work notes and the **date** of the newest, through the Aggregate API (`/api/now/stats/`); if that's refused, `element_id` and `sys_created_on` through the Table API. The refresh never asks for the notes' text (line 2503). **On hover only:** hovering (or focusing) a card's work-note pill reads that one story's **newest** work note (`value`, `sys_created_on`, `sys_created_by`, one row) to show it in a tooltip. It's kept in memory until the page is reloaded and shown as plain text. If that returns nothing (some roles can count journal entries but not read them), it reads the story's own `work_notes` field (display value) and shows its newest entry. If both are refused, the tooltip says so | — |
| `checklist_item` (**only with Card style Quiet or Metric rail and ⚙ Checklists on**, only for cards that show a checklist, and the story open in the card view) | Each item's id, its checklist's id, name, whether it's done, and its order, for the boxes' tooltips and the checklist drawer (line 2715). If refused, the boxes still show, unnamed | `complete` of one item, only when you tick or untick it (card's checklist drawer, or the card view); **a new item** (`checklist`, `name`, `order`, `complete=false`, one POST), only when you type one in the card view's Checklist and press Enter (line 2611) |
| `rm_scrum_task`, `m2m_story_dependencies`, `sn_test_management_m2m_task_test` (**card view, Related tab, when opened**) | That story's scrum tasks (`story`), its prerequisite and dependent stories (`dependent_story` / `prerequisite_story`, with the other story's number, short description, state, assignee and created date, dot-walked) and its tests (`task`, with `test.*`), up to 20 each, once per story until the page reloads | — |
| `sys_user_grmember`, the stories of the assignment group, and the form's own reference field service (`/xmlhttp.do`, processor `Reference`) (**card view, Story details, when a linked field is opened**) | For the short list: the group's active members (id and name, up to 60); which records the group's 100 latest stories use in that field; the user's recent selections for it. Then the names of up to 40 of those records. Kept for five minutes | — |
| The story table's totals (`/api/now/stats/rm_story`), and its open stories (**card view, Summary tab, when a story is opened**) | For the story's enhancement, its epic, and its assignee in its sprint: the **count** of stories and the **sum** of their points by state; for the enhancement and epic, up to 200 open stories' points, sprint name and sprint end date. Kept for five minutes, or until you save something. Also the project's fields listed for its hover, with `percent_complete`, and the story's **sprint** lines in `sys_history_set` / `sys_history_line` (`new` only) to count the sprints it was planned in | — |
| `sys_attachment` (**card view, Story details, when a story is opened**) | That story's attachments: `file_name`, `size_bytes`, `sys_created_on` (up to 20, newest first), to list them; they open through ServiceNow's own `sys_attachment.do` | — |
| The story table's form metadata (`/api/now/ui/meta/rm_story`), and the tables reference fields point to (**card view, Story details, when a card is opened or a field is edited**) | The state's choices, once per page; and (the tables are those of the live story form; `sys_dictionary` is no longer read, since v3.48.0, nor `sys_choice`, since v3.50.1: a refused read left "insufficient access" messages on the next page), while you type in a reference field, up to 8 matches (`sys_id`, `name`, `number`, `short_description`) | — |
| `sys_audit` (**only with Card style Quiet or Metric rail**) | For the stories on the board: when their **state** last changed (`documentkey`, `sys_created_on`; state changes only), for the time in this step | — |
| `sys_history_set`, `sys_history_line` (**only with Card style Quiet or Metric rail, and only if `sys_audit` can't be read**) | The record history the form's activity stream shows: each story's history set (`sys_id`, `id`), then its **state** lines (`set`, `update_time`; state only). A story with no history kept yet shows its age. If neither can be read, every card shows the story's age and ⚙ notes it | — |

**The planning queue** (since v3.54.0) reads each queued story's whole record, and the names of its linked records, when its step loads, and again on Submit to see if anyone changed it; and, from `rm_sprint`, the board's sprints and the group's next 12. Clicking or typing in a linked field reads its short list and matches, the same reads as the story view's. **Only Submit writes** (line 6161). Delivered part writes in this order, and stops at the first step that fails: a `PATCH` to the story with your update and any title or shared field you changed; ServiceNow's own **Copy Story** action, run by posting the story form's action to `rm_story.do` (line 6136); a `PATCH` to the copy with its title, the closed state, points, sprint and your update; a `PATCH` to the story with its sprint, points and state. To know the copy exists, and to find it again after a dropped connection, it reads the last 20 stories you created (number and title) before and after. The other answers send one `PATCH` with only the fields that changed and your update.

**Form changes** (State, Sprint, Points, and the Theme/Product/Enhancement/Project fills) are made with `g_form.setValue` and stay **unsaved** until you click ServiceNow's **Save** or **Update**. The script adds nothing to Work notes; ServiceNow's own history records each change and who saved it. Copy Story and Delete are ServiceNow's own actions, triggered by your click (or by ⇥, which you click).

**Stored in the browser:**
- **Local and session storage:** keys starting with `sn_spm_`. They hold the on/off setting, whether the whole script is turned off (`sn_spm_off`), your settings, which stories were copied in the last 12 hours (story numbers and times), fields marked "not needed", the current step, and this tab's history. The history holds story numbers and actions only, never story text or notes (a work note is recorded by its length). The current step, in session storage, also holds the two stories' short descriptions to label the popups; it's cleared when the tab closes or after 30 minutes.
- **Cookie:** one, `sn_spm_on` (`1` or `0`), which backs up the on/off setting. Like all cookies for the instance, it's sent to the ServiceNow instance with its requests. The `sn_spm_copied` cookie used before v3.8.0 is deleted on load (line 186).

**Code characteristics:** no `eval` or `new Function`, and no `innerHTML` (all text is set with `textContent`). To open a story's form, ⇥ calls the board's own `openClassicFormDialog` function on the number link's Angular scope (line 2366), and only if the link's `ng-click` is exactly `openClassicFormDialog($event)` (line 2343). The attribute itself is never evaluated; since v3.9.1 there's no `$eval` in the code.

**Updates:** the userscript's `@updateURL` points at this public GitHub repository, so anyone who can push to it can change the code users run. See [IT-REVIEW.md](IT-REVIEW.md) for how to remove that dependency.

---

## Safeguards

- **No automatic Copy Story by default** (`autoClickCopy: false`). When enabled, it auto-clicks at most once per minute (line 5514).
- **12-hour copy guard:** a story copied in the last 12 hours asks before being copied again (line 36, `copyGuardMs`).
- **One copy per ⇥ click.** The hand-off between the board and the form expires after 20 seconds (line 5437).
- **Older versions switched off:** if an older copy of the script (v1.0–v2.2, which could loop) is also installed, it's disabled and a red warning asks you to remove it (line 76).
- **Never overwrites** a non-empty field on the original when filling from the copy.
- **Turning the mode off** removes everything it added to forms and popups. Board badges, icons and totals stay; apart from the points edit, they're read-only.
- **Fails soft, and says so:** if the board's or form's markup changes and a part can't be found, that part isn't shown. Each feature also runs on its own, so one that crashes doesn't stop the others. Every problem shows in two places: as an **amber dot with a count on ⚙**, and at the top of the ⚙ panel, with **Copy details** for reporting (version, page path and messages, no instance name). It's also logged in the console as a `[SNOWboard]` warning. A story field that isn't returned (renamed, removed, or not readable for you) is reported by name and treated as unknown, not empty, so it can't flag every card as missing it. Notes about access limits or the board's setup (for example several sprints on one board) are listed too, without the dot.

---

## Troubleshooting

- **Nothing appears:** check the console for `[SNOWboard] … loaded`. If it's missing, check that the userscript manager is allowed to run userscripts and that the address ends in `service-now.com`.
- **Old behaviour after an update:** Tampermonkey may still be running the old version. Open the install link, click **Update**, then reload.
- **A red warning about another copy of SNOWboard:** remove the older copy from `chrome://extensions` or the Tampermonkey dashboard.
- **An amber dot on ⚙:** something on the page didn't work as expected. Open ⚙ to see what, switch that part off if it looks wrong, and send the **Copy details** text when reporting it.
- **Something looks out of place on the board:** switch that part off in ⚙ (or everything, with **Script on**), and report it with a screenshot and any `[SNOWboard]` warnings from the console.
- **The mode turns itself off:** v2.3.1 and later also keep the setting in a cookie, and the console logs every change to it along with what caused it.

---

## Development

- `content.js` is the source; `snowboard.user.js` is the same code with a Tampermonkey header.
- **Never change `@name` or `@namespace`** in the userscript header: userscript managers use them to recognise the script, and a new `@name` can install as a second copy beside the old one. The name people see, SNOWboard, is in `@name:en`. The `sn_spm_…` storage keys keep their names too, since they hold people's settings.
- After changing `content.js`, rebuild the userscript and bump `@version` in it and `version` in `manifest.json`:

  ```bash
  { sed '/^\/\/ Generated from content.js/q' snowboard.user.js; echo; cat content.js; } > tmp.user.js && mv tmp.user.js snowboard.user.js
  ```

- **Tests:** `tests/` holds an automated suite that runs the script in headless Chromium against mock ServiceNow pages. The mocks reproduce the board, popup and form structure captured from a live instance: the frames, the `div.modal` layer, `li.vtb-card`, the number link's handlers, and the footer's styles. No real instance or account is used. Run it before each release:

  ```bash
  cd tests && npm install && npx playwright install chromium && npm test
  ```

  The tests cover: the planning queue, no copy without a click, the side-by-side rollover, reopening a half-finished rollover, deleting a copy, board cards (badges, icons, subheaders, ⇥ on hover), the warnings when the board's layout changes, the `ng-click` check, the settings sections, the sketch card layout, its checklist boxes, its label tabs, the last-work-note tooltip (including the fallback to the story's Work notes), clicks and single tooltips in the footer, the quiet style (top line, Project folder, no duplicates over time), the metric rail, the Card style setting (including carrying over older settings), column totals on boards without swimlanes, the sprint total, the info icon with the Description, the work-note ladder, the quiet note line, wrapping, writing a note on the card, the story view's tabs and status dots, its Summary tab, making a new enhancement from a search, the Original card style with its extras as text or circles, and the fallbacks for when ServiceNow changes. `npm test -- 05` runs only matching files. `SPM_SCRIPT=path/to/old.js npm test` runs the suite against another build. Run against v2.1, it catches the copy loop that version had.
- **Speed:** `node tests/bench/bench.js` measures the script on a 150-card board and a plain page (`SPM_SCRIPT=path/to/old.js` to compare another version). The board is redrawn by `boardPass`, only when it changed: code that changes what a card shows outside a click, a key or a request must call `boardChanged()`. Read sizes and positions before drawing, not in between.
- **Design standards:** anything new the script draws follows these.
  - **Text:** four sizes only. 11px for labels and chips, 13px for secondary text, 14px for titles and body, 20px for a card's points and the story view's title. The font is the board's own.
  - **Bold:** 600 for labels, chips and buttons, 700 for numbers and headings, set with `font-weight` only. Never name a bold font family: ServiceNow's classic pages keep the bold weights in separate families, and `realBold` in `content.js` joins them to `SourceSansPro`, so plain `font-weight` shows the real bold.
  - **Spacing:** 16px margin in the story view's main column, 12px inside side panels, 28px field rows, 8px 12px padding in panels and tooltips, 4px corners on fields.
  - **Editable fields:** at rest, plain text. On **hover**, a light fill (5% of the text colour) and a thin solid border (28%), never dashed. On **keyboard focus**, the same with the border in the accent colour. While **editing**, white with an accent border and a soft ring. The box stays the same size in all of them, and the text doesn't move. Points in a pill keep the pill shape.
  - **Form fields** in panels (rollover, settings, planning window) always show their solid border; hover adds the light fill.
  - **Read-only fields** don't react to hover. A dashed border means an empty slot to fill, such as "+ Add first note".
  - **Complete sign** (planning window): a small pill with a tick and the word, soft green for what will be saved, solid green once it is. Never a dot, which means something else.
  - **Status dot:** one style, `.spm-dot`: 8px, on the tab's top-right corner. Three tones: red (act: something required is missing, or someone is waiting for you), yellow (getting stale), green (up to date). No dot when there is nothing to say; one dot per tab, red first. Color never stands alone: the reason is always in the tooltip and in text for screen readers.
- **README pictures:** after a change to how the script looks, run `npm install` in `tests/`, then retake them with `node tests/showcase/shoot.js` (or `… shoot.js card` for one pair). It uses the same mock with made-up data and writes to `docs/images/`. The "without" pictures are the same pages with the script left out.
- **AI assistance:** this code was written with an AI coding assistant (Claude Code), and each pull request is marked "Generated with Claude Code". See the AI section of [IT-REVIEW.md](IT-REVIEW.md).

---

## Different board setups

The script reads the board's layout and the stories' own data, so it adapts to most setups:

- **Columns by any field** (state, sprint, assignee): column totals add up whatever cards are in each column.
- **Swimlanes by any field:** swimlane and cell totals do the same. The sprint total and capacity rings stay off on boards with swimlanes.
- **Several sprints on one board** (columns by sprint, or a board not filtered to one sprint): detected from the stories' Sprint field, not the layout. The sprint total and capacity rings switch off, and ⚙ says why.
- **The card fields a board shows** don't matter: the badges, icons and card styles read the story record. The Quiet and Metric rail styles hide the board's own field rows; teams that rely on them can use Original.
- **What needs adjusting for other teams:** what counts as done, doing and to do is decided by state names (`doneStates`, `toDoStates` and `notesNotExpected` in `CFG`), A team with differently named states needs these edited. The fields checked for missing are chosen in ⚙ > Cards > **Flag when empty**, so each team can tick the ones it requires and add its own.

---

## When ServiceNow changes

**What to expect.** Agile Development 2.0 is ServiceNow's existing Agile product: stories in `rm_story`, sprints in `rm_sprint`, each sprint belonging to one team. This script is built on those tables and on Visual Task Boards. ServiceNow is retiring Agile 2.0 in favour of **Collaborative Work Management** (CWM): no new customers since April 2026, end of support in 2030 or later ([ServiceNow's overview](https://www.servicenow.com/community/cwm-articles/start-here-agile-2-0-end-of-support-and-collaborative-work/ta-p/3533752)). Checked in December 2026.

| In CWM ([migration guide](https://www.servicenow.com/community/cwm-articles/migration-guide-for-team-level-agile-from-agile-development-2-0/ta-p/3508312)) | For this script |
| --- | --- |
| Stories and scrum tasks stay in the same tables | Reading and saving story fields should keep working |
| Sprints move to a new table, without their history | Next sprint, planning queue, sprint total and capacity need changes |
| Boards are a new page with its own Sprint Planning and Kanban views | Cards, totals, story view and rollover don't show there; they'd have to be rebuilt |
| Theme and Release are hidden by default | Theme may be empty on many stories: it can be switched off in ⚙ > Cards > Flag when empty |

**What the script does when something breaks**

- Each part runs on its own. One that fails five times in a row is switched off until the page reloads, and what it drew on the board or the story view is removed.
- A read that keeps failing waits 5 seconds, then twice as long each time, up to 5 minutes. It picks up by itself when the read works again.
- When none of the board's stories can be read, there are no totals, rather than a wrong 0.
- When a story field is saved, the script checks that ServiceNow's answer includes that field, and says so when it doesn't. (ServiceNow can accept a field it no longer has without saving it.)
- ServiceNow ignores a search condition on a field that doesn't exist and returns other records. Next sprints are only offered when their start date and team can be checked.

**After an upgrade:** open a board, then ⚙ > **Check this page**. It lists what is missing and what that affects. **Copy result** has names and counts only, no story data. Try it on a test instance before production is upgraded. To get plain ServiceNow back at once, turn off **Script on** in ⚙.

---

## Known limitations

- **Depends on ServiceNow's page structure** (class names such as `li.vtb-card`, `div.modal-dialog` and `vtb-card-component_meta_last`) and on internals (`openClassicFormDialog` via the number link's `ng-click`, and jQuery's event data). A ServiceNow upgrade can break parts of it; most parts then simply don't show.
- **Tested against mocks, not a live instance.** The test suite uses mock pages, so it can't catch ServiceNow changing its own markup; several past issues were only found on the live board (see the history below).
- **Audit trail:** changes are recorded by ServiceNow's own history under the user's name. Nothing marks that the script assisted (the Work notes marker added in v3.8.0 was removed in v3.11.0).

---

## Version history

Highlights only; see the repository's pull requests for details.

| Version | Change |
| --- | --- |
| 3.79.0 | SNOWboard has its own repository. Installs from the old link move over with this update, after one confirmation in Tampermonkey; settings are kept |
| 3.78.0 | New name: **SNOWboard**, in the userscript manager, the ⚙ panel and console messages. The mode button now says **Sprint planning: ON / OFF**, since it switches only the planning steps. Settings, the install link and the script's identity in Tampermonkey are unchanged |
| 3.77.0 | Three card styles again: **Original** (was Board + badges) starts as the plain board card, and you pick each extra in ⚙, as text or as a circle: points, last comment, checklist, project, missing fields, enhancement, description. Circles is no longer a style of its own; cards that had it, or badges, keep their look |
| 3.76.0 | Circles: a faint icon behind each number says what the circle is: a weight for points, a speech bubble for the last note, a clipboard for the checklist and a warning sign for missing fields |
| 3.75.0 | New card style **Circles**: a short card with small rings for points, days since the last note, checklist, project status and missing fields, and a choice of what goes under the title |
| 3.74.0 | Quiet / Metric rail: the title and Description tooltip moves from the card's title to a small info icon beside the #number, so moving across the board no longer opens it. Clicking the icon or the title opens the story |
| 3.73.0 | Faster and lighter, with the same look: the cards and totals are redrawn when something changes instead of twice a second, so an open board you aren't touching takes about 20 times less work; cards fill in sooner; a hidden tab is left alone unless its board changes; hidden parts are no longer added to every card |
| 3.72.0 | Ready for ServiceNow changes: **Check this page** in ⚙ lists which page parts and fields the script needs are still there. A part that keeps failing switches itself off and leaves ServiceNow's own page; a refused read waits longer each time instead of being sent twice a second; no totals when no story could be read, instead of a wrong 0; a save ServiceNow didn't confirm is no longer shown as saved; a sprint is only suggested when its dates and team could be checked. See [When ServiceNow changes](#when-servicenow-changes) |
| 3.71.0 | **+ New enhancement**: when a search doesn't find the enhancement, in the story view or the planning queue, it opens ServiceNow's own form over the page with your text as the short description; once saved, the field has it. On the story form (both sides of a rollover) it is under an empty Enhancement. Every linked field's list now ends with **Search in ServiceNow…**, the instance's own search window |
| 3.70.0 | Planning queue: a bar at the top shows the points still active in the closing sprint, and fills as you submit |
| 3.69.0 | Planning queue: linked fields (Enhancement, Project, Product and the others) open their list on a click, in full view, and searching no longer needs the box emptied first. A box left empty gets its value back. **Undo** on each changed field, and **Undo changes** for the whole story. Product searches, here and in the story view, list applications before software inventory entries |
| 3.68.0 | Story view: **Summary** replaces the Description & criteria tab. The description and criteria, shortened to fit with **Show all**, a one-line box to add a comment, the three newest entries (plus the latest comment when none of them is one), and progress tiles for the enhancement, epic, project, the assignee's sprint and the story. The start of the latest comment is in view when a story opens, however long the texts. Tags in formatted notes are now seen by the Work notes dot |
| 3.67.2 | Fix: in a linked field, arrow down and Enter pressed before its list had loaded could clear the field, and a key pressed just as the list opened could be lost. Enter now does nothing until the list is there |
| 3.67.1 | Planning queue: **Progress made (continue)** is now **Delivered part (continue)** |
| 3.67.0 | Planning queue: **Partly done** is now **Progress made (continue)** and **No progress** is **No progress (move)**. The work completed carries a green **✓ Complete** sign that turns solid once saved, the line under the answers says which sprint gets credit for the points, and the footer and the end say what was completed |
| 3.66.0 | Planning queue: **Partly done** is now one card that asks for the points and what got done. On Submit the update is saved on the story, ServiceNow's own Copy Story makes the copy, the copy is completed, and the story moves on, shown as it happens; a save that stops halfway goes on from there. New ⚙ switch **Take completed points off** (on for new users, off for anyone already using the script) |
| 3.65.0 | Story view: opening a linked field offers a short, relevant list before you type (Sprint: the group's current and next, in date order; Assigned to: the group's members; others: your recent selections and what the group's latest stories use). The project phase moves from an editable field to the Project hover. A paperclip on Attachments opens the board's own file picker |
| 3.64.0 | Bold text looks bold: ServiceNow keeps its bold fonts under separate names, so the script's bold headings, points and chips showed a faint imitation |
| 3.63.3 | Fix: a checklist item ticked in the story view could still read as not done, in the key facts strip and beside the item, after the checklist had been read again |
| 3.63.2 | Fixes in the story view: a checklist started in the board's panel shows without a reload; ticking a checklist item no longer clears the red "You were tagged" dot; a long link in the description wraps instead of being cut off; no outline around a tab after a mouse click |
| 3.63.1 | Fix: the condensed story form hid a field that ServiceNow requires before it saves (such as Acceptance criteria on a Complete story); it is now shown |
| 3.63.0 | Planning queue, after a design review: the question is shown above the answers, **Not worked on** is now **No progress**, the line under them has the points and follows as you type, Finished and Cancelled show only the points, the update box keeps its label (Cancelled asks why), **Fields** is a pop-over, and the last story says **Submit and finish**. Fix: planning a story again without reloading the page kept its last update in the box |
| 3.62.0 | Story view: the description and acceptance criteria are a tab, first beside Work notes, Field changes and Related. A dot on a tab says whether it needs a look: red for empty acceptance criteria or a work note that tagged you and that you haven't answered, green for a note in the last 14 days, yellow for none; hover for the reason |
| 3.61.0 | One hover style for every editable field: a light fill and a thin solid border, on story fields, the Description and points; design standards added to the Development section. |
| 3.60.0 | Rollover: a Save or Update that ServiceNow refuses (e.g. a mandatory field is empty) no longer counts as done, and the status box says what is missing; a closed story is labelled **CLOSED**, not ORIGINAL; "not needed" on the original also holds for its copy; a story opened while a copy is unfinished is no longer taken for the copy |
| 3.59.1 | Fix: the last lines of a story form could not be scrolled to while the COPY / ORIGINAL header was shown |
| 3.59.0 | Planning queue: a partly done story shows **Work completed** (shaded grey) with an arrow to **Work remaining**, each saying what to do with the points. A field switched in ⚙ just before opening the window shows at once |
| 3.58.0 | The status box no longer covers the stories: while one is open it is a bar along the bottom and the popups end above it. A field missing from both the copy and the original is one note instead of two |
| 3.57.1 | Fix: a search in a linked field could leave "Your text query contained only common words or ambiguous wildcards" on the next page. Common words, one or two characters and wildcards no longer go to ServiceNow's keyword search |
| 3.57.0 | Planning queue: each step now asks what happened to the story, **Partly done**, **Not worked on**, **Finished** or **Cancelled**, and says in one line what Submit will do, without assuming anyone knows the copy workaround. About a third less tall |
| 3.56.0 | Planning queue: about one save in eight sets off a small, quick firework from the submit button. Not shown when the system asks for reduced motion |
| 3.55.0 | Key facts strip: click the sprint to choose from the team's current and next sprints (or search all); hover the checklist to see its items and click it to go to the Checklist in the side panel; a story with no checklist gets the add-checklist icon (not with ⚙ Checklists off) |
| 3.54.0 | **▶ Plan the sprint**: a queue of the sprint's unfinished stories, with the copy and the original side by side in one small step each. Nothing is created until you submit, and **Only move** makes no copy. ⚙ has a new **Plan** tab for the fields shown and the shared comment |
| 3.53.0 | Story view: every linked field reads the same way. Enhancement shows its short description like Epic and Project (it showed the number); hovering any of them shows the number, state, person or dates, and description; the search takes a number or a description, and finds a number typed short (1001) also where "contains" searches are blocked |
| 3.52.0 | The card view's four text sizes (11, 13, 14, 20px) now apply everywhere: cards, totals, settings, tooltips and rollover panels; fix: the story view's last lines were cut off at the bottom of the window; its note box and title line up with the 16px margin |
| 3.51.0 | ⚙ **Script on**: one switch for the whole script. Off is plain ServiceNow, with only a grey ⚙ to turn it back on. The card style "Board" is now called **Board + badges**, which is what it shows |
| 3.50.1 | Fix: opening a card in the story view left red "insufficient access" messages about `sys_choice` on the next page, and State couldn't be edited there, for users who can't query that table. The choices now come from the form metadata ServiceNow's own pages use |
| 3.50.0 | Card view: the Original view / Story view button is now a switch that names both views, **All fields** and **Board card**, on the right beside the board's arrows |
| 3.49.1 | Fix: quick search in the story view found nothing on instances where a "contains" condition matches nothing for the user (query ACLs); it then uses the keyword search the lookup window's "for text" box uses |
| 3.49.0 | Card view: Original view / Story view button in its top bar (and ⚙ Restyle the card view); Labels as switches that work the board's own labels panel; one type scale (11, 13, 14, 20px) and one 16px margin |
| 3.48.0 | Story view: the title in the top bar next to the number (click to edit), a Description heading, Post beside the note box, an Add or edit link on Labels. Fix: no more `sys_dictionary` read, which left red "insufficient access" messages on the next page for users who can't query it |
| 3.47.0 | Related tab: the story form's related lists (scrum tasks, prerequisite and dependent stories, tests) above the stories under the same enhancement |
| 3.46.0 | Story view: the right panel in one format (details, Checklist with add-an-item, Labels, Attachments; the board's own panel one click away), so nothing is pushed down; the work-note box under the Work notes tab; 🔍 lookup on reference fields; searches fall back to number and short description; acceptance criteria decoded when the instance escapes it twice |
| 3.45.0 | Story view: every field on the story form (blocked and its reason, project phase within the story's project, and demand, defect and original task under More fields); acceptance criteria shown as text and red when empty; product's real table (cmdb_model); searches only use fields the table has |
| 3.44.0 | One story view: the card view gets every field from the card view and the story form in its side column (Status, People, Planning, Classification) and Acceptance criteria, each editable in place with one save per field; the #number and note line open it; the key facts strip adds last note and story age |
| 3.43.1 | The checklist drawer's "Add, rename or reorder" opens the card view on its Checklist tab, not the story form. The add-checklist icon is a 24px target that also takes clicks just beside it, and opens the card view itself (the way a click on the title does) instead of relying on the board taking a click that started on an icon |
| 3.43.0 | Related tab: the enhancement (or epic) on top with a link, short description, state, assignee and age; each story's age. The add-checklist icon opens the card view on its Checklist tab, ready to add an item. Fix: the ⚙ panel's ⓘ tooltips showed behind the panel |
| 3.42.0 | Card view: a Related tab listing up to 10 other stories under the same enhancement or epic, newest first (number, short description, state, assignee) |
| 3.41.0 | Card view: Work notes / Field changes as underlined tabs matching the page (the side panel's colour, lined up with the note box), the empty message on its own line; double-click the points in the key facts strip to edit them |
| 3.40.0 | Metric rail is the card style on first load (nothing saved yet); existing settings are kept, so an update never restyles a board. Fix: with Metric rail, a swimlane column whose first card was hidden by a filter showed its total a column to the left |
| 3.39.0 | Card view (the board's default view of a card): a key facts strip under the header, and Work notes / Field changes above the activity; new ⚙ tab Card view |
| 3.38.1 | The add-checklist icon opens the card's default view (where checklists are), not the story form |
| 3.38.0 | ⚙ > Cards > Checklists: off hides the checklist bar, drawer, add icon and boxes, and stops reading checklists; ⇥ is a 24px button inset from the card's edge (a column's scrollbar no longer covers it) with a larger click area |
| 3.37.0 | Quiet / Metric rail: clicking the checklist bar opens a drawer on the card to tick items (each click saves that item); editing the list stays on the story; cards with no checklist get an add-checklist icon on hover that opens the story |
| 3.36.0 | Metric rail: swimlane totals as square boxes too (each column's total over the cards' points column, the lane's total as a Σ box) |
| 3.35.0 | Quiet: a calmer type scale (number, clock and note age 11px pills of one shape, title 15px, note 12px, state chip in sentence case); ⚙ Highlight overdue ages (off keeps ages grey); Project hover adds a status dot, the state and the planned end date |
| 3.34.1 | Fix: time in step from the record history showed the story's age instead, because the history's story ids came back as link objects |
| 3.34.0 | Quiet: time in this step as a clock ("41d", amber when overdue; hover for the step, since when, and the story's age); read from the audit history or, if that's refused, the record history behind the activity stream; else the story's age ("9mo old") instead of "updated Nd ago" |
| 3.33.0 | The Project folder moves to the bottom right with the indicators (Quiet) and to the Metric rail's E/T/P row |
| 3.32.0 | Quiet: the note's author as initials right after the quote (wrapped notes are cut to about three lines so the initials stay in view); missing fields as soft E/T/P tags instead of red text; colours from ServiceNow's theme where defined |
| 3.31.0 | Quiet, quieter: lighter note text, only the age chip turns amber; the Project as a blue folder after the title (hover: name, number, phase, project manager, age; click opens it); write a work note on the card from the speech bubble |
| 3.30.0 | Settings to wrap long titles and the note; a compact note tooltip; notes whose header has a bracket inside ("(Work notes (Internal Only))") now show the note, not the header |
| 3.29.0 | Quiet: the latest work note as its own line (age chip, quote, author; the line opens the form to add one, soft amber after 14 days), days in the current step on the top line, the state shown only when the column doesn't show it |
| 3.28.0 | Settings redesigned: three tabs (Cards, Totals, Rollover), one line per option with switches and ⓘ tooltips, card style picker, required fields as chips, capacity with the team figure, problems as one banner |
| 3.27.0 | ⚙ Fields every story should have: tick which fields get a missing tag, add your own |
| 3.26.0 | Health: problems shown on ⚙ and in its panel with Copy details; features isolated so one crash doesn't stop the others; missing story fields reported, not treated as empty; sprint total and rings off on boards showing several sprints |
| 3.25.0 | Capacity rings on the people filter (done, doing, to do); the board's own person filter sets the totals' capacity |
| 3.24.0 | Sprint and column totals measured against the team's pooled capacity (from the sprint record, or estimated); one person's capacity when filtered to one person; cards stay on the individual capacity |
| 3.23.0 | Metric rail: column totals as boxes lined up with the cards' points column; the ⋮ menu moves to their left |
| 3.22.1 | Metric rail: missing fields as small letter tags in the points column instead of footer text |
| 3.22.0 | Work-note ladder: green when fresh, amber when stale, "+ Add first note" on stories in progress with none; the sprint total counts them; crowded footers don't overlap |
| 3.21.0 | Quiet / Metric rail: hovering a card's title shows its Description (read on hover) |
| 3.20.0 | Sprint total beside the board title on single-sprint boards: stories, points and share of capacity |
| 3.19.1 | Column totals on boards without swimlanes |
| 3.19.0 | Card style setting: Board default (no theme), Quiet, or Metric rail (points in their own column). Replaces "Sketch card layout" and "Quiet style"; saved settings carry over. Fix: no extra space at the top of labelled cards in the quiet style |
| 3.18.1 | Clicking the checklist or work notes opens the card the board's way; one tooltip at a time (no native tooltip doubling up); #number sits right above the title |
| 3.18.0 | Quiet style on by default, with a top line (#number left, labels right) and the Project on its own blue line with a folder icon; one-line card footer option removed; last-note tooltip falls back to the story's Work notes; ⇥ centred in its corner |
| 3.17.0 | Quiet style prototype for the sketch layout (setting, off by default) |
| 3.16.1 | Fix: the slimmer footer only shrank the avatar image, not the board's avatar container, so the pills stayed tall and photos sat off-centre |
| 3.16.0 | Sketch layout: the last work note in a tooltip on the work-note pill (read on hover only); slimmer footer: smaller avatar, lighter and shorter pills |
| 3.15.1 | Fix: with the sketch layout on, cards lost their white background (v3.14.0 changed the card's `overflow`, which the board uses to size it). Label tabs now hang inside the card's top edge |
| 3.15.0 | Sketch layout: work-note count and age in one pill, amber after 30 days without a work note |
| 3.14.0 | Sketch layout labels: the board's label dots become coloured tabs with the label's name above the card |
| 3.13.0 | Sketch layout checklist: item names on hover, the done items ticked in order, all green when complete |
| 3.12.0 | Sketch card layout (off by default): #number, checklist boxes, left-edge size meter, avatar and points pill, work-note count and age, ⇥ corner; no ⇥ on "Copy of" stories |
| 3.11.0 | Removed the Work notes rollover marker and its setting: ServiceNow's own history already records the copy and the sprint change |
| 3.10.0 | Settings panel grouped into sections by where they apply: board cards, board columns and swimlanes, story form |
| 3.9.1 | Security: ⇥ only acts on an `ng-click` that is exactly `openClassicFormDialog($event)`, calling that function directly instead of evaluating the attribute |
| 3.9.0 | ⇥ moved to the card's top-right corner, shown on hover; Project name under the Enhancement on cards with a Project; Enhancement tooltip without the "Enhancement" prefix |
| 3.8.0 | IT review fixes: automated test suite, Work notes audit marker, no story text in storage or cookies, console warnings when the layout changes |
| 3.7.x | One-line card footer (off by default); sizes relative to the board's text |
| 3.6.x | Enhancement short description under card titles |
| 3.5.0 | Original's empty Theme, Product, Enhancement and Project filled from the copy |
| 3.4.x | Total pills, story size bar, settings panel; ⇥ opens the form through the number link's own handler |
| 3.3.x | Point totals; badges stay with the mode off |
| 3.0–3.2 | Board cards: points badge, ⇥ Copy to next sprint, missing-field icons |
| 2.9.x | Active original popup, condensed form, Work notes moved up, original kept open when the copy is deleted |
| 2.4–2.8 | Copy Story button, status box and history, side-by-side popups |
| 2.3.x | **Fix for a copy loop in v2.1–2.2** (Copy Story was auto-clicked repeatedly); older copies switched off; mode kept on across reloads |
| 2.0–2.2 | Userscript and extension; runs on any ServiceNow instance |
