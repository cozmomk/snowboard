# Version history

[← README](README.md)

Highlights only; see the repository's pull requests for details.

| Version | Change |
| --- | --- |
| 3.84.0 | **Plan the sprint** also shows on a board opened from a bookmark or link |
| 3.83.0 | Smaller fixes from the review: another team's sprint is never suggested, a story a teammate closed or moved while you plan says so, ⇥ in two tabs makes one copy, and a double click on Update posts the note once. Notes you can't read are asked for once, points you can't read aren't saved as blank, and a slowed-down tab keeps the side-by-side original open |
| 3.82.0 | **Labels** (the board's tags) is an extra for **Original** too: their names as text, or a circle with a slice in each label's colour. In ⚙, the Text options moved under On every card |
| 3.81.0 | Safer saving: "saved", "moved" and "done" are only said once ServiceNow's answer shows it. Points that aren't a number are never saved as empty, only the copy is ever closed as the copy, formatting and teammates' newer changes aren't overwritten unasked, and trying again after a dropped connection doesn't post twice |
| 3.80.0 | Two more extras for **Original**, off until picked, as text or a circle: **Time in step** (days since the story last changed state, amber after 14) and **Blocked** (only on blocked stories, with the reason) |
| 3.79.0 | SNOWboard has its own repository. Installs from the old link move over with this update, after one confirmation in Tampermonkey; settings are kept |
| 3.78.0 | New name: **SNOWboard**, in the userscript manager, the ⚙ panel and console messages. The mode button now says **Sprint planning: ON / OFF**, since it switches only the planning steps. Settings, the install link and the script's identity in Tampermonkey are unchanged |
| 3.77.0 | Three card styles again: **Original** (was Board + badges) starts as the plain board card, and you pick each extra in ⚙, as text or as a circle: points, last comment, checklist, project, missing fields, enhancement, description. Circles is no longer a style of its own; cards that had it, or badges, keep their look |
| 3.76.0 | Circles: a faint icon behind each number says what the circle is: a weight for points, a speech bubble for the last note, a clipboard for the checklist and a warning sign for missing fields |
| 3.75.0 | New card style **Circles**: a short card with small rings for points, days since the last note, checklist, project status and missing fields, and a choice of what goes under the title |
| 3.74.0 | Quiet / Metric rail: the title and Description tooltip moves from the card's title to a small info icon beside the #number, so moving across the board no longer opens it. Clicking the icon or the title opens the story |
| 3.73.0 | Faster and lighter, with the same look: the cards and totals are redrawn when something changes instead of twice a second, so an open board you aren't touching takes about 20 times less work; cards fill in sooner; a hidden tab is left alone unless its board changes; hidden parts are no longer added to every card |
| 3.72.0 | Ready for ServiceNow changes: **Check this page** in ⚙ lists which page parts and fields the script needs are still there. A part that keeps failing switches itself off and leaves ServiceNow's own page; a refused read waits longer each time instead of being sent twice a second; no totals when no story could be read, instead of a wrong 0; a save ServiceNow didn't confirm is no longer shown as saved; a sprint is only suggested when its dates and team could be checked. See [When ServiceNow changes](docs/compatibility.md#when-servicenow-changes) |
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
