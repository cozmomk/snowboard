# IT review: SNOWboard for ServiceNow (formerly Sprint Plan Mode)

**What this is:** a review written from the perspective of an IT staff member (ServiceNow platform and security) who is asked to approve this tool for a team. It's a preparation exercise, **not an approval**. Facts about the code were first checked against **v3.7.2** (`content.js`, line numbers given). **Update for v3.8.0–v3.77.0:** three code findings (F3, F7, F10) have been addressed, plus one from the infosec pass in [section 5a](#5a-infosec-summary) (F11, v3.9.1). F5 was done in v3.8.0 and reversed in v3.11.0 at the requester's decision (see F5). Section 2's line numbers refer to v3.51.0; v3.12.0 and v3.13.0 add two optional reads (S9); the [findings table](#5-findings-to-address) shows the status of each, and sections 2 and 4 are updated where they changed. The process findings (F1, F2, F4, F6, F8, F9) still need decisions. Anything not verified against the code is marked **[unverified]** or **[inferred]**.

**Reviewer persona:** "I look after our ServiceNow instances and browser standards. My default answer to 'can my team install a script from GitHub that runs inside ServiceNow?' is **no**. Convince me."

---

## Contents

1. [First reaction: why I don't like userscripts](#1-first-reaction-why-i-dont-like-userscripts)
2. [What I checked in the code](#2-what-i-checked-in-the-code)
3. [AI-written code: my concerns](#3-ai-written-code-my-concerns)
4. [Risk register](#4-risk-register)
5. [Findings to address](#5-findings-to-address)
   - [5a. Infosec summary](#5a-infosec-summary)
6. [The alternative I'd rather see](#6-the-alternative-id-rather-see)
7. [Verdict](#7-verdict)
8. [Questions I'll ask the requester](#8-questions-ill-ask-the-requester)

---

## 1. First reaction: why I don't like userscripts

Before reading a line of code, these are my objections to the *category*:

1. **It runs as the user, inside ServiceNow.** A userscript on our ServiceNow pages can do anything the user can: read records, change them, delete them. It uses the same session, so our ACLs don't distinguish it from the person. If the user is an admin, so is the script.
2. **The code can change after I approve it.** Userscript managers auto-update from a URL. Whoever controls that URL can change what runs in our users' ServiceNow sessions, with no review from us. That's a supply-chain risk.
3. **The userscript manager is itself a third-party extension** with broad permissions (it can inject code into any site). Recent Chrome versions also require users to switch on developer-style permissions to run userscripts at all. **[unverified]** Tampermonkey is freeware, and I'm not certain its source is open; an open-source manager such as Violentmonkey may be easier to vet.
4. **It sits outside change control.** It isn't an update set, isn't in our instance, doesn't go through our dev, test and prod promotion, and isn't covered by ServiceNow support.
5. **It reshapes ServiceNow's UI.** Users may see things that aren't standard ServiceNow, which confuses support ("my board looks different") and can hide or reorder fields.
6. **It breaks on upgrades.** It depends on ServiceNow's page markup, which changes between releases without notice.
7. **Audit trail:** every change is attributed to the user. I can't tell afterwards whether a person or the script set a field.
8. **Shadow IT:** if one team does it, others copy it, and we end up with unmanaged scripts across the estate.

None of these is specific to this script. The question is whether this script, and the way it's distributed, deals with them well enough.

---

## 2. What I checked in the code

**Verified:**

| Question | Finding | Evidence |
| --- | --- | --- |
| Does it talk to anything outside ServiceNow? | **No.** All requests are relative `/api/now/table/…` calls to the instance the page is on. No other hosts, no analytics, no AI or LLM calls, no `sendBeacon` or WebSocket. | `fetch` only at lines 1325, 1913, 2676, 2684 and 3661; no absolute URLs in the code |
| What can it write? | **Since v3.54.0, a new story (the finished part of a story) and changes to that story, when the user clicks Submit in the planning queue (S18). Since v3.44.0, any of the story fields listed in S15, one at a time, when the user edits it in the card view (Story details)**; before that, **three fields directly**, each with a `PATCH` (line 1938, and for checklist items line 2710): `story_points` from the board badge (line 2321), and `work_notes`: from a fallback notes box that only appears if a form has no Work notes field (line 1953), and, since v3.31.0 with Card style Quiet or Metric rail, from a note the user types on a card and saves (line 2882); and, since v3.37.0, a checklist item's `complete`, when the user ticks or unticks it in a card's checklist drawer (line 2710). | `method: "PATCH"` in two places (apiPatch, setCheckItem) |
| What else changes data? | Form fields (State, Sprint, Points, and empty Theme/Product/Enhancement/Project) via `g_form.setValue`. These stay **unsaved** until the user clicks Save or Update. Copy Story and Delete are ServiceNow's own actions, started by a user click (⇥ is a user click). | `setValue` calls; `link.click()` / `triggerHandler` |
| Does it auto-click anything that creates records? | **Not by default.** The planning queue runs Copy Story once per Submit click, for a partly done story (S18). `autoClickCopy` is `false` (line 34). ⇥ triggers one Copy Story per click, with a 20-second hand-off (line 5614). A 12-hour guard asks before copying a story again (line 36). | |
| Dynamic code? | No `eval`, `new Function` or Angular `$eval`. Up to v3.9.0, one `scope.$eval` ran the number link's `ng-click` attribute as written in the page. Since v3.9.1 the script checks that the attribute is exactly `openClassicFormDialog($event)` (line 2343) and calls that one function directly (line 2161); anything else isn't run, and a console warning is shown. | `tests/08-ng-click-allowlist.test.js` |
| HTML injection? | No `innerHTML`, `outerHTML` or `insertAdjacentHTML`. Text is set with `textContent`. | |
| Credentials? | None stored or transmitted. It reads the page's `g_ck` session token and sends it only back to the same instance as `X-UserToken`, as ServiceNow's own pages do (lines 1327, 1916, 2678, 2686, 3758). | |
| Where does it run? | `https://*.service-now.com/*` and `https://*.servicenowservices.com/*`, **every instance on those domains**, not just ours; in all frames; inside the page (`@grant none`, `"world": "MAIN"`). | userscript header; `manifest.json` |
| What does it store? | `sn_spm_*` keys in local and session storage (settings, copy guard, "not needed" marks, current step, and this tab's history). Since v3.8.0 the history holds story numbers and actions only; the current step briefly holds two short descriptions for the popup labels and clears with the tab. One cookie (`sn_spm_on`, `1` or `0`); the old `sn_spm_copied` cookie is deleted on load. | lines 185–187; storage keys |
| Load on the instance? | None while ⚙ **Script on** is off (since v3.51.0). Otherwise, every frame checks the page every 500 ms (since v3.73.0: every 2 seconds in frames with no board or story form), and the board's cards are gone over only when something changed, plus every 5 seconds; while its tab is hidden, only a change on the board leads to a read. On the board, one Table API query for the visible cards every 20 to 25 seconds, in batches of 150 (line 2410). | |
| Secrets or instance names in the repo? | None found in this folder. | text search of the folder |
| Who can change it? | Anyone with push access to the public GitHub repository `cozmomk/snowboard`. The userscript auto-updates from its `main` branch. | `@updateURL` / `@downloadURL` |

**Not verified by me:**

- **Behaviour on our instances:** all of the above is from reading the code; I haven't run it on our instances. **[unverified]**
- **The mock-based tests:** at v3.7.2 these weren't in the repository. Since v3.8.0 they are, in `tests/` (Playwright, headless Chromium, mock pages, no real instance). I haven't run them myself yet. **[unverified by me]**

---

## 3. AI-written code: my concerns

The README and pull requests say this code was written with an AI coding assistant (Claude Code). Each pull request is marked "Generated with Claude Code". The squash commits on `main` don't carry an AI marker. That's my biggest concern after supply chain. Specifically:

1. **Plausible but wrong code.** AI-written code reads well even when it's wrong. **Evidence from this project's own history:**
   - **v2.1–2.2 created story copies in a loop in production.** It auto-clicked Copy Story whenever the original reappeared. That was fixed in v2.3, which also switches off older copies.
   - **v3.0.0 kept adding point badges** to each card every half second until the mode was turned off. Fixed in v3.0.1.
   - **⇥ opened the wrong view twice** (v3.0.0–3.4.0) before the cause was found.
   - **The one-line footer broke the card layout twice**: stacked in v3.7.0, overlapping in v3.7.1. It's now off by default.

   These were found by the requester on the live board, not by tests. That tells me the testing (mock pages built from captured markup) doesn't catch real-world behaviour reliably.

2. **No independent human review.** **[inferred]** There's no record of anyone other than the requester and the AI assistant reviewing the ~1,900 lines before merge. Pull requests were created and merged by the assistant on the requester's instruction. Nobody who knows ServiceNow security has read it line by line.

3. **Fast iteration means a lot of change.** 25 merged changes to this folder in about three days. Each one changes code that runs in users' sessions, and with auto-update each one reaches every installed copy.

4. **Reliance on internals.** The AI had the script use undocumented internals: ServiceNow's `openClassicFormDialog` through the link's `ng-click`, jQuery's private `_data` event store, and specific CSS class names. These work today but aren't supported APIs. **[inferred]** They're the parts most likely to break on an upgrade.

5. **Data shared with the AI during development.** To debug, the requester shared **screenshots of a test board** (story titles, people's names and initials, avatars) and **page-structure snapshots** with the AI assistant. A test site can hold data copied from production, so I need to check what these showed, and that sharing it was allowed under our policy for AI tools and our data classification. This is a process question, not a code one.

6. **At runtime there's no AI.** The script makes no calls to AI services and sends no data anywhere except the ServiceNow instance (verified, section 2). So the AI risk is in **how the code was made**, not in what it does when it runs.

**What would reassure me:** an independent review by someone on our side, committed tests that I can run, a pinned version I've reviewed, and the auto-update link removed (findings below).

---

## 4. Risk register

| # | Risk | Likelihood | Impact | Rating | Current mitigation |
| --- | --- | --- | --- | --- | --- |
| R1 | Malicious or broken update via auto-update from a public repository | Low–Medium | High | **High** | None: auto-update is on by default |
| R2 | Bug creates or changes records unintentionally (as in the v2.1 copy loop) | Medium | Medium | **High** | No auto-click by default, copy guard, one copy per click, older versions switched off, changes unsaved until the user saves |
| R3 | Runs on every `*.service-now.com` instance, not only ours | Medium | Low–Medium | **Medium** | Does nothing unless it finds a story form or a board; no external calls |
| R4 | No independent code review; tests not reproducible | High | Medium | **Medium–High** | The README and `docs/` document behaviour; pull requests describe each change. **Since v3.8.0:** a re-runnable test suite in `tests/` (F3); independent review still missing |
| R5 | Breaks on a ServiceNow upgrade | Medium–High | Low | **Medium** | Fails soft; each feature can be switched off in ⚙. **Since v3.8.0:** a console warning names what's missing (F10). **Since v3.72.0:** a part that keeps failing switches itself off, refused reads back off, unconfirmed saves are reported, and ⚙ > Check this page lists what an upgrade broke |
| R6 | Audit trail can't distinguish script-assisted changes | High | Low | **Medium** | ServiceNow's own history (who changed what, when). The Work notes marker added in v3.8.0 was removed in v3.11.0 (F5) |
| R7 | Story text kept in browser storage and cookies | Low | Low | **Low** | **Since v3.8.0:** no story text in the history or cookies; two short descriptions in session storage during a rollover only (F7) |
| R8 | Data shared with an AI tool during development | Already happened | Depends on policy | **Check with policy** | None |
| R9 | Userscript manager extension trust | Low | Medium | **Medium** | None (user's choice of manager) |
| R10 | Extra load from polling and API calls | Low | Low | **Low** | One batched query per 20 to 25 s per open board, none in a hidden tab while the board doesn't change (v3.73.0) |

---

## 5. Findings to address

In priority order. "Code" means it can be fixed in the script; "Process" needs a decision or action by people.

| # | Finding | Type | Proposed fix | Status |
| --- | --- | --- | --- | --- |
| **F1** | **Auto-update from a public repository** (R1) | Code + Process | Distribute a **pinned** copy from a location IT controls (an internal repository or file share), with `@updateURL`/`@downloadURL` removed or pointed there. Alternatively, publish releases as tagged versions and point updates at a tag, not `main`. | Open |
| **F2** | **No independent review** (R4) | Process | A reviewer from the ServiceNow or security team reads the pinned version. [What it touches](docs/what-it-touches.md) and section 2 above give the checklist. | Open |
| **F3** | **Tests not in the repository** (R4) | Code | Commit the mock-board test scripts (Playwright), with instructions to run them, so behaviour can be re-checked on every change. | **Done in v3.8.0**: `tests/`, 58 checks |
| **F4** | **Runs on every ServiceNow instance** (R3) | Code | Restrict `@match` and `matches` to our instances in the internally distributed copy. Keep instance names out of the public repository; this needs a build step or a private copy. | Open |
| **F5** | **Audit trail** (R6) | Code | Optionally add a short work note on the copy, for example "Rolled over with Sprint Plan Mode", or a consistent marker, so script-assisted changes are visible server-side. | **Removed in v3.11.0.** The requester's position: ServiceNow already records the copy and the sprint change in the story's history, so the marker added noise. Reviewer's note: that history shows *who* made a change, not that the script assisted, so R6 stays at its original rating; accept it or revisit with the native UI action (section 6). |
| **F6** | **Change rate** (R2, R4) | Process | Freeze features for a pilot period; changes go to a test instance first, then are re-pinned after review. | Open |
| **F7** | **Story text in browser storage and cookies** (R7) | Code | Store only story numbers in the history (not short descriptions or work-note excerpts), and drop the `sn_spm_copied` cookie in favour of local storage only. | **Done in v3.8.0** |
| **F8** | **Userscript manager choice** (R9) | Process | Decide which manager is allowed (for example an open-source one) and allow-list it through browser policy, or use the unpacked extension under managed policy. | Open |
| **F9** | **AI data-sharing during development** (R8) | Process | Confirm that sharing the test-board screenshots and the page snapshots with the AI assistant was allowed under policy, including any data the test site holds that was copied from production. If not, stop doing it and redact future material. | Open |
| **F10** | **Reliance on internals** (R5) | Code | Keep each feature behind its ⚙ switch (already done), and log a clear console warning when an expected element isn't found, so breakage after an upgrade is easy to diagnose. | **Done in v3.8.0** Extended in v3.26.0: problems also show on ⚙ (amber dot) and in its panel with Copy details, each feature is isolated so one crash doesn't stop the others, and story fields that aren't returned are reported by name. |
| **F11** | **Page markup run as code** (R2) | Code | ⇥ ran the number link's `ng-click` attribute through Angular's `$eval`. ServiceNow writes that attribute, but it was the one place the script ran an instruction taken from the page. Act only on the exact expected value and call the function directly. | **Done in v3.9.1** |

---

## 5a. Infosec summary

A focused security pass over v3.10.0, separate from the general findings above. Code facts were checked against the source; **[unverified]** marks what I couldn't check from the repository.

| # | Concern | Rating | Status | Should it be addressed? |
| --- | --- | --- | --- | --- |
| S1 | **Supply chain:** auto-update from `main` of a public repository. Code pushed there, through a compromised GitHub account or a merged malicious pull request, runs as every user inside ServiceNow, with their access. | **High** | Open (F1) | **Yes, before any wider rollout.** Distribute a pinned, reviewed copy from a location IT controls. Meanwhile require two-factor sign-in on the GitHub account and protect `main` so it only changes through reviewed pull requests. **[unverified]** whether either is on today. |
| S2 | **Runs with the user's full session** (page context, `g_ck` sent as `X-UserToken`). A bug or malicious change has the user's reach. | Medium | By design | **Accept, with independent review (F2).** Requests go only to the instance's own relative `/api/now/table/…` paths; the token is never stored or logged; two direct writes; everything else stays unsaved until the user saves. |
| S3 | **Runs on every `*.service-now.com` and `*.servicenowservices.com` instance**, including other organisations' instances and ServiceNow's own sites. It only acts when it finds a story form or a board. | Medium | Open (F4) | **Yes, in the internal copy:** restrict `@match` to our instances, keeping the names out of the public repository. |
| S4 | **Userscript manager trust:** the manager can read and change every page, and Tampermonkey isn't open source. | Medium | Open (F8) | **Yes, by policy:** approve a manager and allow it through browser policy, or use the unpacked extension under managed policy. |
| S5 | **Injection.** Story numbers taken from the page must match `^STRY\d{5,}$` (line 2198) and are URL-encoded (line 1998) before going into a query, so page text can't add query conditions. All text is shown with `textContent`; no `innerHTML`, `eval`, `new Function` or `postMessage` listeners. | Low | Done | **Fixed (F11, v3.9.1):** the one place that ran page markup as code, the `ng-click` `$eval`, now acts only on the exact expected value and calls that function directly. A test covers both the expected and a tampered attribute; run against v3.9.0, it shows the old code evaluating `evil()`. |
| S6 | **Data in browser storage.** During a rollover, two short descriptions sit in session storage, cleared when the tab closes or after 30 minutes. Anything else running in the page could read them, but could read the page too. | Low | Done (F7) | **No; accept.** |
| S7 | **Audit trail:** script-assisted changes can't be told apart server-side. | Low | Accepted (F5 removed in v3.11.0) | **Accept, or use the native UI action.** ServiceNow's history records each change and the user who saved it, which the requester considers enough. It can't show that the script was involved; if IT needs that, the native UI action (section 6) is the way to get it. |
| S8 | **Board data shared with the AI tool during development:** screenshots of a test board (with story titles and names) and page-structure snapshots. | Depends on policy | Open (F9) | **Yes, as a policy question:** confirm it was allowed; if not, redact future material. |

| S9 | **New reads in v3.12.0–v3.16.0: work-note counts, checklist item names and, on hover, the last work note.** With Card style Quiet or Metric rail (both off unless chosen; before v3.19.0 the "sketch card layout" setting, off by default), the script reads `sys_journal_field` for the stories on the board: a count and the newest date per story through the Aggregate API, or `element_id` and `sys_created_on` through the Table API if that's refused. With other card styles, the same count and date are read for a story opened in the story view (v3.62.0); whether a note tags the user is worked out from the notes the board already shows there, with no extra read. The regular refresh never asks for the `value` field (the note text); a test checks the requested fields. **Since v3.16.0, on hover only:** hovering a card's work-note pill reads that story's newest work note (`value`, author, date; one row) for a tooltip, kept in memory until the page reloads and shown as plain text (tested). If the journal row can't be read, it falls back to the story's own `work_notes` field (display value), which the user can already read on the form. **Since v3.21.0, on hover only:** hovering a card's info icon (its title before v3.74.0) reads that story's `description` for a tooltip, kept in memory until the page reloads and shown as plain text. Since v3.13.0 it also reads `checklist_item` (name, done, order) for cards that show a checklist, so the boxes can show each item's name on hover. | Low | By design, opt-in | **Accept.** It runs with the user's ACLs, so a user who can't read the journal table simply doesn't get the count. Worth noting for F2's reviewer: these are the only reads of tables outside the Agile and Project tables. **[unverified]** the exact table names on our instance (`sys_journal_field`, `checklist_item`); if either differs, that part just doesn't show. |

| S10 | **New read in v3.24.0: the current sprint record.** On single-sprint boards, the script reads the sprint record that most visible stories belong to (all its fields, once per sprint, refreshed every 5 minutes) to find its capacity, and adds `assigned_to` to the card query to tell when one person is selected. | Low | By design | **Accept.** Same table the rollover already reads; nothing is written. |

| S11 | **New reads in v3.29.0 (Quiet / Metric rail): the latest work note on every card, and when each story's state last changed.** The note comes from each story's own `work_notes` display value (what the user sees on the form), re-read only when a newer note appears, and is shown as plain text. The state-change dates come from `sys_audit` (state changes only: `documentkey`, `sys_created_on`); **since v3.34.0**, if that table can't be read, from the record history behind the form's activity stream (`sys_history_set`: `sys_id`, `id`; `sys_history_line`: `set`, `update_time`, state lines only); if neither can be read, the card shows the story's age and ⚙ notes it. Nothing is written. | Low–Medium | By design, opt-in | **Accept, and tell users:** with these styles the note text of every card on screen is read into the browser (it was on hover only before). `sys_audit` is usually restricted; reading it with the user's ACLs is fine, but it's the most sensitive table the script touches. |
| S12 | **New write path in v3.31.0 (Quiet / Metric rail): a work note typed on the card.** The speech bubble on a card's note line opens a text box; only **Save** (or Ctrl+Enter) sends one `PATCH` with `work_notes` set to exactly what the user typed, to that story, as the user (the same field and the same write method as the existing notes box). An empty box sends nothing; Cancel or Esc sends nothing; a failed save keeps the text and says so. Nothing is added to the text (no tool marker), and the save is logged in the session's activity list. **Also in v3.31.0, read only, on hover:** the Project folder's tooltip reads that story's project phase, state, status, project manager, start dates and planned end date through the story's own Project field (dot-walked, so no project table is assumed), once per project; clicking the folder opens the project's form in a new tab. | Low | By design, user-initiated | **Accept.** The same write the user makes on the form, with the user's ACLs; tested (one `PATCH`, exact body, nothing on Cancel, Esc or an empty box). |
| S13 | **New write path in v3.37.0 (Quiet / Metric rail): ticking a checklist item on the card.** Clicking a card's checklist bar opens a drawer listing the items; ticking or unticking one sends a single `PATCH` to that `checklist_item` with only `complete` set, as the user (the same change as ticking it on the story form). Nothing else in the checklist can be changed there: adding, renaming, removing and reordering stay in the board's own card view (its Checklist tab). A refused save puts the box back and says so; each change is logged in the session's activity list. ServiceNow itself may add its usual "Checklist item checked off" entry to the story's history. | Low | By design, user-initiated | **Accept.** Same field and ACLs as on the form; tested (one `PATCH`, exact body, a refused save reverted). **[unverified]** that the Table API allows this write for every user who can tick items on the form. |
| S14 | **New read in v3.42.0 (card view, Related tab): other stories under the same enhancement or epic.** Only when the user opens the Related tab in a card's view: that story's `enhancement` and `epic` with their number, short description, state, assignee, created date and table (one row, dot-walked; since v3.43.0), then up to 10 other `rm_story` rows under either, newest first, with `number`, `short_description`, `state`, `assigned_to` and `sys_created_on` (display values). **Since v3.47.0**, also the story form's related lists, linked the same way the form links them: `rm_scrum_task` (`story`), `m2m_story_dependencies` (`dependent_story` / `prerequisite_story`, the other story dot-walked) and `sn_test_management_m2m_task_test` (`task`, the test dot-walked), up to 20 rows each, number, short description, state, assignee and created date only. Kept in memory until the page reloads; nothing is written. | Low | By design, user-initiated | **Accept.** The same records the story form's related lists show, with the user's ACLs; the same story table the board already reads, with the user's ACLs; the list shows only what the user could open from the enhancement or epic. |
| S15 | **New write path in v3.44.0 (card view, Story details): editing a story's fields in place.** With ⚙ Card view > Story details on (the default), the card view lists the story's fields; clicking one opens an editor, and Save (Enter) sends one `PATCH` with only that field: `short_description` (the title, since v3.48.0), `state`, `story_points`, `sprint`, `release`, `blocked`, `blocked_reason`, `assigned_to`, `assignment_group`, `enhancement`, `epic`, `project`, `theme`, `product`, `demand`, `defect` or `acceptance_criteria` (since v3.45.0, every editable field on the story form's scrum view), as the user. Reads to support it: the story's fields (display values), since v3.53.0 also the number, description, state, person and dates of the records they link to (dot-walked from the story, in the same request), the state's choices from the table's form metadata (`/api/now/ui/meta/rm_story`; from `sys_choice` in v3.44.0–v3.50.0), the reference tables as on the live form (`sys_dictionary` was read for them in v3.44.0–v3.47.0, and is no longer: a refused read made ServiceNow show "insufficient access" messages on the user's next page), and up to 8 search matches per keystroke pause in the referenced table. Since v3.65.0, opening a linked field also reads a short list: the group's sprints, its members (`sys_user_grmember`), the values its latest stories use, and the user's recent selections from the form's own reference service (a read-only `POST` to `/xmlhttp.do`). `project_phase` is no longer editable here. Each change is logged in the session's activity list; a refused save says so and keeps the editor open. | Medium | By design, user-initiated | **Accept, with a note for F2's reviewer:** this is the widest write path the script has. It uses the user's own ACLs and the server's business rules run, but the **form's client-side rules (UI policies, client scripts, reference qualifiers) don't**, so a value the form would refuse or restrict can be saved here. The classic form stays one click away; turning Story details off restores the form for editing. The reference tables match the live form (captured in v3.45.0); searches first read one row to learn which display fields a table has, so a condition on a missing field can't widen a search. |
| S16 | **New in v3.46.0 (card view, Story details): adding a checklist item, reading attachments, and ServiceNow's lookup window.** Typing an item in the card view's Checklist and pressing Enter sends one `POST` to `checklist_item` (`checklist`, `name`, `order`, `complete=false`) on the story's existing checklist, as the user; starting a checklist still goes through the board's own panel (the script never creates a checklist). The card view lists the story's attachments from `sys_attachment` (name, size, date; up to 20); they open through ServiceNow's own `sys_attachment.do`. Since v3.65.0 a paperclip opens the board's own file input; the board does the upload, the script sends no file. A reference field's 🔍 opens ServiceNow's own lookup list (`<table>_list.do` in a popup); its pick is caught through the page's `reflistPick` hand-off for the script's own target only, and saved like any other field edit (S15). | Low | By design, user-initiated | **Accept.** Same ACLs as the board's panel; the hook passes any other target through to ServiceNow's handler. **[unverified]** that the lookup window calls `reflistPick` on the board's page on every instance; if not, the pick doesn't come back and nothing is saved. |
| S17 | **v3.49.0 (card view): labels through the board's own controls.** The Labels group lists the board's labels with switches; a switch clicks the board's own switch in its labels panel (which the script opens out of sight, once per card), so the board saves the change with its own code; the script sends no request of its own for labels. Side effect: the board may remember Labels as the side panel's last view (its own user preference). | Low | By design, user-initiated | **Accept.** No new write path: the board's own. |
| S18 | **New write path in v3.54.0 (planning queue), reworked in v3.66.0: completing a copy and moving the story.** Opening the queue and typing in it write nothing. For a partly done story, **Submit** sends, in order: a `PATCH` to the story (the update, title and shared fields, if changed); a form `POST` to `rm_story.do` that runs ServiceNow's own **Copy Story** UI action (`sysverb_copy_story`, line 6136); a `PATCH` to the copy (title, closed state, points, sprint, assignee if changed, the update); a `PATCH` to the story (sprint, points, state, assignee, if changed). The other answers (No progress (move), Finished, Cancelled) send one `PATCH`; Finished and Cancelled set the state. It uses the user's session, token and ACLs. What the copy contains is up to the instance's Copy Story action; on the test instance it doesn't carry work notes. The form's browser-side rules (UI policies, client scripts) don't run; the server's business rules do. | Medium | By design | **Accept, with a try on the test instance first.** Guards against R2: one story per Submit, no unattended loop, buttons disabled while saving, the story re-read before each save (nothing is saved if someone changed it), and a story copied in the last 12 hours defaults to no copy. The answer to the form `POST` isn't trusted: the copy counts only when a new "Copy of" record of the user's own is found, by reading their last 20 stories before and after. The same look finds a copy after a dropped connection. A save that stops halfway says what was saved, and a retry goes on from that step without a second copy. If the page is reloaded halfway, that memory is lost and a draft copy may be left to finish by hand. Tests: `tests/37-plan-queue.test.js`. |
| S19 | **New reads in v3.68.0 (card view, Summary tab): progress of the enhancement, epic and the assignee's sprint.** When a story is opened: counts and point sums by state through the Aggregate API, up to 200 open stories' points and sprint, the project's percent complete, and the story's own sprint history lines. No text of other stories is read, and nothing is written; comments go through the board's own box. | Low | By design | **Accept:** totals the user can already see in lists, under their own ACLs. |
| S20 | **New in v3.71.0: creating an enhancement from a search.** "+ New enhancement" shows the instance's own `rm_enhancement.do` form in a frame over the page. The script sets the short description to what the user searched for and sends no create request itself: the record is made by the form's Save or Submit, clicked by the user, with the form's mandatory fields, client scripts, UI policies and ACLs applied. Afterwards the script reads that one record to see if it was saved, then fills in the field. | Low | By design | **Accept:** the same form and rights as creating it by hand. Users without the right to create one see ServiceNow's own refusal. |
| S21 | **New reads in v3.75.0 (since v3.77.0 the extras of Card style Original, all off until picked).** Last comment and Checklist, when picked there, also read what S9 and S11 describe. `description` of the stories on the board, only when it is shown under the title, once per story and again when the story changes; shown as plain text, up to 300 characters, and kept in memory for the page only. `project.status` and `project.overall_health` come with the card query that already ran. **Since v3.80.0:** `blocked` and `blocked_reason` come with that same query, only when Blocked is picked, shown as plain text; and the state-change dates S11 describes are also read when Time in step is picked. No new writes: a note, points or a checklist item from a circle go through the same paths as S12, S13 and the points badge. | Low | By design | **Accept:** the same story fields the user can already read, with their own rights. |

**Bottom line:** S1 is the only blocker. S3 and S4 should be settled with the internal copy. S5 is fixed; S2, S6 and S7 are acceptable once the code has been independently reviewed (F2).

---

## 6. The alternative I'd rather see

The core workflow (copy the story, close the copy with the actual points, move the original to the next sprint) could be a **server-side UI action** in our instance: a "Roll over to next sprint" button on the story form. It would run in one transaction, under our change control (update sets, dev → test → prod), with a proper audit trail and no browser extension. **[unverified]** I haven't checked whether ServiceNow's Agile Development application already offers something similar in our version.

The board extras (points badges, totals, missing-field icons) are harder to do natively in the Visual Task Board. A userscript is a reasonable way to **prototype** them and prove their value, which could then justify platform work.

---

## 7. Verdict

**Not approved as it stands.** The main blockers are auto-update from a public repository (F1) and the lack of independent review (F2). Reproducible tests (F3) were added in v3.8.0.

**Approvable as a time-boxed pilot** for one team if:

1. a **pinned, reviewed copy** is distributed from a location IT controls, with auto-update off (F1, F2);
2. `@match` is **restricted to our instances** (F4);
3. it's **validated on the test instance** first, and any new change goes there first (F6);
4. the **userscript manager is agreed** and allowed by policy (F8);
5. the **AI data-sharing question** is answered (F9).

At the end of the pilot, we decide between: keep it under these controls, build the rollover as a **native UI action** (section 6), or stop.

**In its favour:** the code is small enough to review, it's public, and it makes no external calls or AI calls at runtime. It works through ServiceNow's own form API and the user's own permissions, and leaves saving to the user except for two clearly scoped writes. It has sensible safeguards that were added after a real incident, and it documents its own limitations honestly.

---

## 8. Questions I'll ask the requester

1. **Who besides you has read the code?** Answer honestly: so far, nobody independent. Offer the pinned version for review (F2).
2. **What happens if your GitHub account is compromised?** Today, the next update reaches every installed copy. That's why F1 matters; offer internal hosting.
3. **What went wrong in v2.1, and how do I know it won't happen again?** Explain the copy loop, then the fix: no auto-click by default, the copy guard, older versions switched off. Admit it was found on the live board, and point to the committed tests (F3, v3.8.0), which catch that loop when run against v2.1.
4. **Did any real data go to the AI tool?** Screenshots of a test board, showing story titles and names, and page-structure snapshots. Ask whether the test site's data was copied from production, and what the policy is (F9).
5. **Does it send anything outside our instance?** No. Point to section 2 and [What it touches](docs/what-it-touches.md).
6. **Can it be turned off quickly?** Yes: the mode toggle, each ⚙ switch, disabling it in the userscript manager, or (once distributed internally) withdrawing the pinned copy.
7. **Why not a native ServiceNow solution?** Be open to it: the rollover part could be a UI action (section 6), and the pilot can show which board features are worth building properly.
