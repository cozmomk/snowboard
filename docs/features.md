# Every feature

[← README](../README.md)

[On every board](#on-every-board) · [The Sprint Planning page](#the-sprint-planning-page) · [Card styles](#card-styles) · [The story view](#the-story-view) · [Sprint planning](#sprint-planning) · [Form edits and rules](#form-edits-and-rules)

Most parts can be switched off in ⚙: see [All settings](settings.md).

## On every board

These show whether Sprint planning is on or off.

| Feature | What it does |
| --- | --- |
| **Points** | Shown on each card. Double-click to edit: **Enter** saves, **Esc** cancels |
| **Story size bar** | The story's share of one person's sprint capacity (80 points unless you change it). Amber over 10%, red over 25% |
| **Missing fields** | Red **E**, **T** and **P** when Enhancement, Theme or Product is empty. Not on Complete, Closed or Cancelled stories. **Click a letter to fill it in**: recent and team picks, and search. Choose the fields in ⚙ |
| **Enhancement and Project** | The enhancement's description under the title, and the project as a line or a folder |
| **Point totals** | For each column, swimlane, and column within a swimlane. Only visible cards count |
| **Sprint total** | Stories, points and share of the team's capacity, beside the board's title. Amber over 90%, red over 100% |
| **Capacity rings** | Around each person in the people filter: done (green), doing (blue), to do (grey). Over 100% wraps round in red. Counts every card, even when you filter |

The sprint total and rings need a board with one sprint and no swimlanes.

**Where team capacity comes from:** the sprint record's own capacity field. If it has none, the capacity per person in ⚙ times the people with stories on the board. With people selected in the filter, only their capacity counts.

## The Sprint Planning page

On the Agile board's **Sprint Planning** tab, **As a list / As cards / By person** at the top changes how each open sprint shows its stories. Your choice is remembered. The backlog stays a list.

**▶ Plan the sprint** is on this page too, in every view, while Sprint planning is on. It goes through the unfinished stories of the sprints listed there, whatever the page's search shows. See [Sprint planning](#sprint-planning).

### Stories open in the story view

Click a story, in any view or in the backlog, and it opens in [the story view](#the-story-view): the same key facts, tabs, fields and update box as on the board. The arrows at the top go through the stories around it. What you save shows in the page's lists at once.

- **Story form**, at the top, opens ServiceNow's own form, for anything the story view doesn't have. So does the story number
- **Only on the board:** labels
- Prefer the form? Turn off ⚙ > **Totals** > **Story view**

### As cards

- **Your card style:** the same Original, Quiet or Metric rail as on the board, with everything you picked in ⚙. Labels are the one exception: they belong to a board
- **Edit on the card:** points, a work note and checklist items, as on the board
- **Click a card** to open the story view, or its number for ServiceNow's own form, as on the board
- **⇥** opens [Plan the sprint](#-plan-one-story) at that story, while Sprint planning is on
- **Drag a card** beside another to change the order, or onto another sprint to move it there. It saves right away, with **Undo**
- **Cancelled stories** are left out, and **the page's search** applies

### By person

- **One row per person:** stories, points against the capacity per person in ⚙, and what's over it. Most points first, Unassigned last
- **Points by state:** each bar is split into a colour per state, from Complete to Draft, with the points in each. Point at a piece for the colours' names. The sprint's own row has one for everyone together, while the sprint is open; on a narrow window it shrinks, and then goes. A red line marks the capacity once it's passed
- **Click a piece** to show only its stories in that sprint. Click it again for all of them
- **One plain bar instead,** with how full it is in percent: switch off **Points by state in the bars** in ⚙ > Totals
- **Stories without points** are counted beside the name, since they make a total look too low
- **Click a person** for their stories, or **Open all**. A story's number opens it in ServiceNow's own window
- **Cancelled stories** are left out, as in the sprint's own total
- **The page's search** applies here too
- **Drag a story** onto a person to assign it to them, or onto a sprint's header to move it there with the same person. Onto a person in another sprint does both. It saves right away, and **Undo** at the bottom puts it back. If someone else changed its sprint or person meanwhile, nothing is saved
- **Change points, state, priority, title or assigned to:** double-click it. Picking a choice or a person saves; for text and numbers, **Enter** or a click elsewhere does. **Esc** cancels, and **Undo** puts them back. It works in ServiceNow's own lists too (**As a list** and the backlog), when they show the column. If someone else changed it meanwhile, nothing is saved.
- **Add a work note:** with the Work notes column showing, double-click it. **Post** or **Ctrl/⌘+Enter** adds the note, **Esc** or **Cancel** closes the box. A posted note can't be taken back, so there is no Undo, and a click elsewhere never posts it. Text you've typed stays until you post or cancel. Tick **Also post this on the enhancement** (or **epic**) to add the same note there; both start unticked. The column can be added with the list's gear
- **Someone with no stories in the sprint** has no row to drop on: click the story's number and change Assigned to
- **Your own columns:** the stories show the columns you have in ServiceNow's list, in your order. The gear at the left of the headings opens ServiceNow's own window to change them. The story number always shows, since it opens the story
- **Reorder:** drag a story above or below another of the same person's stories. It takes that place in the sprint's whole order, and everyone else's stories keep theirs. **Undo** puts it back
- **Sort by column:** click a heading. Click again to turn it around, and a third time for ServiceNow's order. Each person's stories are sorted in every sprint, only on your screen, and the choice is remembered. While they're sorted, they can't be dragged into another order
- **To drag stories to and from the backlog,** switch to **As a list**

**Sorting ServiceNow's own lists:** in **As a list**, and in the backlog, click a heading the same way. Each list sorts by itself, across all its pages, only on your screen and until you leave the page. From a sorted list you can still drag a story to another list; that list goes back to ServiceNow's order as you start, so the story lands where you drop it. Text added over time, such as Work notes, can't be sorted by.

## The project page

**Status, phase and state bar:** above the cards on My Projects Space, the share of projects in each status, with how many. **Show by** switches it to phase or state. Projects without one are a share of their own.

- **Show only some:** click a name, or its piece of the bar. Click it again to undo it.
- **Combine:** pick Yellow, then choose **Phase**, and the bar shows which phases the yellow projects are in. One pick each for status, phase and state. Each shows as a tag, such as **Status: Yellow**; click it to remove it, or **Show all** to remove them all.
- **Sort by**, on the right: click for the first order below, again to turn it around, and a third time for the page's own order. Projects without a value come last. It works together with your picks and, like them, lasts until you leave the page.
  - **Percent complete:** the most complete first.
  - **Age:** the earliest start date first, the actual one or else the planned one, as the page has it. While sorted, each card shows it in place of the due date, such as **Age 1 yr 4 mo** or **Starts in 3 mo**; point at it for the dates.
  - **Budget:** the largest first. Where no budget is entered, the planned cost counts instead. Only with **Compact cards** on, which read the costs.
  - **Project manager:** A to Z, by the name as ServiceNow shows it. While sorted, the name takes the due date's place.
- **What it counts:** the projects the page shows, so it follows the page's filter, which it never changes. Your picks last until you leave the page. It reads nothing more from ServiceNow.

**Compact cards:** each project's card is about 40% shorter and shows what needs attention. A click still opens the project.

- **Top:** the name, a **Critical** or **High** priority, and the project manager. Then its status, phase, due date and percent complete.
- **Last report:** how long ago the last status report was. Amber after 14 days, red after 28. **None yet** is amber only while the project is Work in Progress, and closed projects aren't marked. Point at it for the summary, the report's ratings and the next milestone.
- **Cost:** what's spent of the budget, in red when it's over. With no budget or nothing spent, it shows what there is, such as the planned cost, with the last report's cost rating. Point at it for every amount.
- **Last line:** late tasks, issues, risks, actions and active stories, each only when there are any. Point at one for its own list: risks with their rating and state (every risk, closed ones too, as ServiceNow counts them), open issues and actions with their priority and due date, or stories with their state.
- **Latest work note:** its age, its text on one line and the writer's initials, as on the board's cards. Point at it to read more. Projects without a work note have no such line.
- **Write a work note:** click the speech bubble, at the end of the note or of the last line. **Save** or **Ctrl/⌘+Enter** adds it to the project's Work notes, **Cancel** or **Esc** closes the box. A saved note can't be taken back.
- **Tasks:** point at late tasks, or at percent complete, for the late tasks, the next ones due, when they were last updated, and a missed milestone.

Turn either off in ⚙ > Projects.

## Card styles

A card style is a preset. It fills in **Pick what to add** in ⚙, and you can change any of those choices: off, text, circle or rail. Your changes stay with that style, and **Reset** puts it back.

### Where things go

Every mix uses the same places, so a circle or a number sits in the same spot on each card:

| Place | What's there |
| --- | --- |
| Above the title (Quiet, Metric rail) | Short number, state, time in step, labels |
| Under the title | Blocked, description, enhancement, project, labels (Original), then the last comment |
| Footer | Avatar, then points, checklist, time in step (Original), project folder, missing fields |
| Footer, right | Circles, on their own line when they don't fit beside the text |
| Last line (Original) | The board's own number and time |
| Column on the right | The rail, on every card as soon as one card has something for it |

### Metric rail

The default for new users. It's Quiet, with the points in their own column at the right and missing fields as red letters under them. Column totals line up with the points.

### Quiet

- **Top line:** short number, info icon, days in the current step (amber after 14), and labels. The state shows only when the column doesn't already say it
- **Info icon:** hover for the full title and description, click to open the story
- **Latest work note:** its age, text and author's initials. Hover for the whole note, or click the speech bubble to write one on the card. The age turns amber after 14 days on a story in progress
- **Checklist bar:** click to open the items and tick them on the card. With no checklist, an icon on hover starts one
- **Project folder:** hover for status, phase, manager and dates; click to open the project

Days in the current step come from the story's history. When that can't be read, the card shows the story's age instead.

### Original

The board's own cards, with nothing added until you pick it.

### What you can add

With any style. In the rail, each one is a small icon with the same number as its circle.

| Extra | As text | As a circle: a ring, and something in the middle |
| --- | --- | --- |
| **Points** | The number, after the avatar | Ring: share of the sprint capacity. Double-click to edit |
| **Last comment** | The latest work note and its age | Days since the last note. The ring empties over 14 days, then turns amber; red **@** when the note tags you. Click to write a note |
| **Time in step** | A chip with the days | Days since the story last changed state. The ring fills over 14 days, then turns amber (not on finished stories). Left off when the state history can't be read; the text shows the story's age instead |
| **Checklist** | The board's own "1 of 5" on Original, a bar on the others. Click to open the items | Items done. Click to open them |
| **Labels** | Their names. On Original, Off leaves the board's own dots | How many, with a slice in each one's colour; hover for the names |
| **Project** | Its name under the title, or just a folder icon | Ring: the project's status. Click to open it |
| **Missing fields** | A red letter for each | A slice for each field, red when empty. Click to fill them in. Only shown when something is missing |
| **Blocked** | A red line under the title, with the reason | A no-entry sign; hover for the reason. Only on blocked stories that aren't finished |
| **Enhancement**, **Description** | A line under the title | — |

## The story view

Click a card's number or its note line to open it. The switch at the top goes between **All fields** (this view) and **Board card** (ServiceNow's own). The STRY link in the header still opens the story form.

**Key facts, along the top:** state and days in this step, points, assignee, sprint, checklist and project. Double-click the points or click the sprint to change them.

### Tabs

| Tab | What's in it | Dot |
| --- | --- | --- |
| **Summary** | Description, acceptance criteria, a comment box, the latest activity and progress | Red: acceptance criteria are empty |
| **Work notes** | The notes, with a box to add one | Red: someone tagged you and you haven't replied. Yellow: no note for 14 days. Green: up to date |
| **Field changes** | Every change to the story | |
| **Related** | Scrum tasks, prerequisite and dependent stories, tests, and other stories under the same enhancement or epic | |

**Latest activity**, on Summary, is a timeline: a flag for a comment, a small grey dot for a field change. The outlined flag at the top is for your next comment.

**Progress**, on Summary, has a tile for the enhancement, the epic, the project, the assignee's points in this sprint, and this story. A tile shows only when the story has that record.

### Editing fields

- **Side column:** Status, People, Planning, Classification and More fields, then the checklist, labels and attachments. Type a checklist's first item to start one
- **Arrange the side column:** hover a section, hold the dots at its top left corner and drag. All sections shrink to their titles until you let go; Esc cancels. Without a mouse, Tab to the dots and press ↑ or ↓. The order applies to every story
- **Click a value to edit it.** Enter or **Save** saves that one field, Esc cancels
- **Linked fields** (sprint, project, assignee and so on) offer a short list first: the team's current and next sprints, its members, and what the group used lately. Type to search everything, by number or description
- **Search in ServiceNow…**, last in each list, opens ServiceNow's own search window. If nothing opens, allow pop-ups for the site
- **+ New enhancement…**, after a search, opens ServiceNow's new enhancement form with your text filled in. Saving there also fills in the field
- **The paperclip** on Attachments opens ServiceNow's own Attachments window: add, rename, download or remove files
- **The board's own panel**, linked at the bottom, is where you create labels and reorder a checklist

## Sprint planning

Turn it on at the bottom right of the board, or with **Alt+Shift+S**. The steps it helps with, for each unfinished story:

1. **Copy** the story, with ServiceNow's own Copy Story.
2. **The copy** records the work done this sprint: actual points, notes, and State set to Complete.
3. **The original** moves to the next sprint with the work that's left.

### ▶ Plan the sprint

Goes through your own unfinished stories, one at a time, in the sprints that have a card on the board. They're read from ServiceNow, so the ones the board doesn't show (its filter hides them, or it's over ServiceNow's limit of 1,000 cards) are included. To plan everyone's, turn off ⚙ > **Plan** > **Only my own stories**: that goes through the cards the board is showing, so filter it to one person to plan only theirs. It starts with the current sprint; you can pick another at the top.

| Answer | On Submit |
| --- | --- |
| **Delivered part** | A completed copy with the points you enter stays in this sprint. The story moves on with the points remaining |
| **No progress** | The story moves on, and nothing is recorded in this sprint |
| **Finished** | The story is marked Complete in this sprint |
| **Cancelled** | The story is marked Cancelled where it is |

- **Nothing is created or changed before Submit.** Ctrl+Enter (⌘+Enter on a Mac) submits, Esc closes
- **The list on the right** has every story in the queue. Click one to jump to it, or use ↑ and ↓ once you're in the list. Search it by title, number or person, or show only **To do**, **Come back** or **Done**
- **Skip for now** leaves a story alone and marks it **Come back to this**. After the other stories, the skipped ones come up once more
- **What you fill in stays** when you go to another story. Its card says **Not submitted** and shows your answer
- **The strip of marks** on the list's left edge has one per story: green is done, amber is skipped, blue is not submitted. Point at one for its title, or drag along it to run through the list. The arrow at the top shrinks the list to just this strip
- **Two batteries** at the top count points. The sprint you're closing drains as its stories are finished, moved on or cancelled. The next sprint fills towards the capacity per person in ⚙ > Totals, starting from the points already in it; past it, a red line marks the capacity. Pick a later sprint for a story and it shows that one, until the next story. Both tell committed points (blue: every state past Draft) from those still in Draft (grey). The list's own bar counts stories, not points
- **An update** you write is saved as a work note, on both stories when partly done. Tick **Also post this on the enhancement** (or **epic**) to post the same text there too. The enhancement's starts ticked when you pick **Finished**; otherwise both start unticked
- **Hover the story number,** or the enhancement or epic beside its checkbox, for its details. Click to open it in a new tab
- **Fields** chooses what each step shows. **Undo** puts one field back, **Undo changes** the whole story
- **Points remaining** start at the points completed, or at what's left with ⚙ > Plan > **Take completed points off**
- **If someone else changed the story,** nothing is saved and the latest values load
- **If a save stops halfway,** it says what was saved. Submitting again carries on without making a second copy

### ⇥ Plan one story

The button is at the top right of each open card that's in a sprint. On the Sprint Planning page, By person and As a list have it too: point at a story's row and it shows beside the number. It opens the planning window at that story, with the other stories in its sprint in the list beside it.

- **Someone else's story** can be planned this way too. It joins the list for that visit, and its points aren't counted with yours

### The story form

While Sprint planning is on, a story's form gets a few helpers:

- **Short form:** only the main fields show. **Show all fields** brings back the rest
- **Missing fields** are outlined red. **✕ not needed** clears one for that story
- **Bar along the bottom:** the last step done and what to do next
- **Copy Story** is ServiceNow's own, and works as it always does

## Form edits and rules

- **On story forms, you save.** Nothing is stored until you click ServiceNow's **Save** or **Update**
- **On cards, in the story view and in the planning window,** your edit is saved when you confirm it
- **Edits outside the form skip its browser-side rules** (UI policies and client scripts). The server's rules and your permissions still apply

What it reads and writes, table by table: [What it touches](what-it-touches.md).
