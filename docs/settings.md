# Settings

[← README](../README.md)

Click **⚙** at the bottom right of the board. Hover **ⓘ** beside an option for what it does.

- **Script on**, at the top, turns everything off and back on. Off is plain ServiceNow: nothing is read, the Alt+Shift+S shortcut does nothing, and only a grey ⚙ stays. The page reloads, your other settings are kept, and other open ServiceNow tabs follow when you reload them.
- **Settings are saved in this browser**, separately for each ServiceNow instance.
- **If something on the page didn't work**, a banner at the top says so. **Details** lists it, and **Copy details** gives you text to report. A problem from a page you've since left is listed as from an earlier page.

| Tab | Setting | Default |
| --- | --- | --- |
| **Cards** | Card style: Original (the board's own cards), Quiet, or Metric rail | Metric rail on first load; anyone with saved settings keeps their style (Original if they never chose one) |
| | **Pick what to add**, for each style: Points, Last comment, Time in step, Checklist, Labels, Blocked and Missing fields (off, text, circle or rail), Project (also as an icon), Enhancement and Description (off or text). Checklist off: nothing is read from checklists for the cards. **Reset** puts a style's choices back | the style's own; what you had switched off before 3.89.0 stays off |
| | Missing fields, as chips: Enhancement (E), Theme (T), Product (P). Click a chip to switch it off, **+ Field** to add your own (field name, letter, label), **×** to remove it | E, T, P |
| | Story size bar | on |
| | ⇥ Plan this story (while Sprint planning is on) | on |
| | Wrap long titles (the whole title, on as many lines as it needs) | off |
| | Wrap the note (the latest work note on up to three lines) | off |
| | Highlight overdue ages (the note's age and the time in step turn amber when overdue; off keeps them grey) | on |
| **Totals** | Column and swimlane totals | on |
| | Sprint total by the title | on |
| | Capacity rings on people | on |
| | As cards and By person, on the Sprint Planning page | on |
| | Points by state in the bars, By person (off: one plain bar with how full it is, in percent) | on |
| | Story view, on the Sprint Planning page (off: a story opens in ServiceNow's form) | on |
| | Capacity per person (cards, By person, and the totals when one person is selected) | 80 |
| | Team capacity (shown, read-only: from the sprint, or estimated) | — |
| **Card view** | Restyle the card view (all of the below; also the All fields / Board card switch in its top bar) | on |
| | Key facts strip | on |
| | Story details (one story view: every field, editable in place; the #number and note line open it) | on |
| | Section order: the right column's sections, as you arranged them there, with **Reset** | standard |
| | Story tabs (Summary, Work notes, Field changes, Related, with status dots) | on |
| **Story form** | Condensed story form | on |
| **Plan** | Only my own stories: the planning queue and its bars cover all the stories assigned to you in the board's sprints, shown on it or not (off: everyone's that the board shows) | on |
| | Fields in the planning queue: State, Points, Sprint | on |
| | Assigned to (one for the work completed, one for the work remaining); Enhancement, Epic, Project, Theme, Product, Release, Description, Acceptance criteria (one for both) | off |
| | Same update on both stories, when partly done (off: a box for each) | on |
| | Take completed points off: the points remaining start at the story's points minus those completed (off: they repeat the points completed) | on for new users, off for anyone who used the script before v3.66.0 |
| **Projects** | Status, phase and state bar, on the project page (My Projects Space) | on |
| | Compact cards, on the project page | on |

## Advanced: the `CFG` block

Further options are in the `CFG` block at the top of `content.js`, or of the installed userscript (an update overwrites edits there):

| `CFG` key | Default | Purpose |
| --- | --- | --- |
| `table` | `rm_story` | Story table |
| `closedStateLabels` | `["closed", "complete", "closed complete"]` | State to set on the copy (first match wins) |
| `pointsField` / `sprintField` / `notesField` | `story_points` / `sprint` / `work_notes` | Field names |
| `copyGuardMs` | 12 hours | A story copied within this time isn't split again by default, and planning it says so |
| `requiredFields` | enhancement, theme, product, project | Outlined red on forms when empty |
| `cardMissingFields` | Enhancement (E), Theme (T), Product (P) | Icons on cards when empty |
| `condensedFields` / `moveUnderDescription` | the Scrum view's main fields / work_notes, enhancement | Condensed form |
| `noRolloverStates` | `/complete\|closed\|cancel/i` | States without ⇥ or missing-field icons |
| `sprintTotalAnchor` | `""` | CSS selector of the board title for the sprint total; empty finds a heading that mentions "Sprint" above the columns |
| `sprintCapacityField` | `""` | `rm_sprint` field with the team's capacity in points; empty finds one named like capacity or velocity |
| `freshNoteDays` / `staleNoteDays` | `7` / `30` | Work-note age that shows green / amber |
| `nudgeNoteDays` | `14` | Quiet / Metric rail: the note's age chip and the days in this step turn amber after this many days; in the story view, the Work notes dot turns from green to yellow |
| `relatedLimit` | `10` | Card view, Related tab: how many other stories to list |
| `notesNotExpected` | `/draft\|ready\|complete\|closed\|cancel/i` | States where no work notes yet is fine: no "+ Add first note" slot, no yellow dot on Work notes |
| `draftStates` | `/^draft$/i` | Planning queue's batteries: which unfinished states count as draft; the rest are committed |
| `doneStates` / `toDoStates` / `skipStates` | `/complete\|closed\|done/i` / `/^(draft\|ready)$/i` / `/cancel/i` | Capacity rings: what counts as done, to do, and not at all (everything else open is doing) |
| `planFireworks` | `1 / 8` | Planning queue: chance of a small firework from the submit button after a save with a comment (a thumbs up instead when the story is cancelled), never on **No progress**; `0` for never |
| `planFireworksParent` | `1 / 2` | The same, for a finished story whose comment also went on its enhancement or epic |
| `boardCards` / `boardTotals` | `true` | Master switches |
