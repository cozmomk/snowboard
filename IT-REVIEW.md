# IT and security review: SNOWboard for ServiceNow

[← README](README.md)

| | |
| --- | --- |
| **Version reviewed** | 3.85.0, on 23 December 2026 |
| **Who it's for** | A small group of qualified power users. See [Scope](#scope) |
| **Recommendation** | Reasonable to pilot with that group, once three things are in place: [the store version or a pinned copy, a second reader and a try on the test instance](#before-the-pilot) |
| **What this is not** | An approval. Nobody in IT has signed off on this script |

**Who wrote this:** it was prepared for the project with the same AI assistant that helped write the code, looking at it as a ServiceNow and security reviewer would. That makes it a head start for a real reviewer, not a substitute for one.

[In short](#in-short) · [Scope](#scope) · [What it does today](#what-it-does-today) · [Risks and what to do about them](#risks-and-what-to-do-about-them) · [What's already solved](#whats-already-solved) · [Pilot plan](#pilot-plan) · [For the code reviewer](#for-the-code-reviewer)

---

## In short

**What's good**

- It talks only to the ServiceNow site you're on. No other servers, no tracking, and no AI service when it runs.
- It has no more access than the person using it.
- Records change only after a click or keystroke, and a save counts only when ServiceNow's answer shows it.
- It can be switched off in seconds, and nothing is installed in ServiceNow.

**What still needs attention**

- Updates install by themselves: from the Chrome Web Store after Google's review, or with Tampermonkey straight from a public GitHub repository.
- Nobody independent has read the code.
- Edits made outside the story form skip the checks that only run in the form.

Each has a practical fix below, and most are small.

---

## Scope

This review assumes SNOWboard goes to **named people who know Agile boards and ServiceNow well**, choose to install it, and understand that it changes only their own view. It isn't a review for a general rollout.

| Matters less for this group | Matters whoever uses it |
| --- | --- |
| Confusion about a screen that looks different | What it saves to real stories |
| Service desk calls: the first check is ⚙ > **Script on**, off | How updates reach people's browsers |
| Training: they know what a sprint or a work note is | What it can read with that person's access |

Power users often have **more access** than others, so a bad update or a bug could reach further. That's why the update fix comes first. If the script is later offered more widely, the support side needs a fresh look.

---

## What it does today

| Question | Answer |
| --- | --- |
| **Where does it send data?** | Only to the ServiceNow site the page is on. Every request uses a relative address |
| **Whose access does it use?** | The signed-in user's. It uses the page's own session token and never stores it |
| **What can it change?** | Story fields, work notes (on projects too, since 3.127.0) and checklist items, when the user edits them. It can also make a copy of a story, with ServiceNow's own **Copy Story**. Labels, attachments and new enhancements go through ServiceNow's own controls |
| **What does it save on its own?** | Nothing. A new enhancement it fills in on the story form stays unsaved until the user clicks **Save** or **Update** |
| **What's the most sensitive thing it reads?** | Work-note text for stories on the board, and when each story changed state (`sys_audit`, or the record history if that's refused). On the project page (since 3.121.0), project costs, work notes and, on hover, the text of the last status report. It shows only what the signed-in user can already open |
| **What does it keep?** | Settings and recent steps, in the browser. No story text. One on/off cookie |
| **Does it run code from the page?** | No. It uses no `eval`, and never inserts text as HTML |
| **How much load does it add?** | One batched read of the board's stories about every 20 seconds, plus smaller reads for the parts that are switched on. The project page: seven reads for up to 100 projects when it opens or its filter changes, plus one per hover. None while **Script on** is off |
| **Where does it run?** | On any `service-now.com` or `servicenowservices.com` site. It acts only where it finds a board or a story |

The full list, table by table: [What it touches](docs/what-it-touches.md).

---

## Risks and what to do about them

Most important first.

| # | Risk | Level | Fix | Who |
| --- | --- | --- | --- | --- |
| 1 | [Updates install by themselves](#1-updates-install-by-themselves) | **Medium** from the store, **High** with Tampermonkey | Use the store version, or share a pinned copy | Maintainer, IT |
| 2 | [Nobody independent has read the code](#2-nobody-independent-has-read-the-code) | **Medium–High** | One focused read of the parts that save | IT or a ServiceNow developer |
| 3 | [Edits can skip the form's own checks](#3-edits-can-skip-the-forms-own-checks) | **Medium** | Put the rules that matter on the server | ServiceNow admin |
| 4 | [Bugs can show up only on a real board](#4-bugs-can-show-up-only-on-a-real-board) | **Medium** | Try each version on the test instance first | Maintainer, pilot group |
| 5 | [It relies on ServiceNow's page structure](#5-it-relies-on-servicenows-page-structure) | **Medium** | A two-minute check after each upgrade | Pilot group |
| 6 | [The script manager has broad access](#6-the-script-manager-has-broad-access) | **None** with the store version, **Medium** with Tampermonkey | Use the store version | Pilot group |
| 7 | [It runs on every ServiceNow site](#7-it-runs-on-every-servicenow-site) | **Low–Medium** | Name your own sites in the pinned copy | Maintainer |
| 8 | [Test-board data was shared with an AI tool](#8-test-board-data-was-shared-with-an-ai-tool) | **Depends on policy** | Check it once, then use made-up data | Maintainer, IT |
| 9 | [History doesn't show the script was used](#9-history-doesnt-show-the-script-was-used) | **Low** | Keep a list of who has it | Maintainer |

### 1. Updates install by themselves

**From the [Chrome Web Store](https://chromewebstore.google.com/detail/eahhmonldpdfcajhepihhkaklcakjdbn),** a new version arrives only when the maintainer uploads it and Google has reviewed it. A change on GitHub doesn't reach anyone by itself. Google's review looks for policy problems and isn't a code review for your organisation, so the maintainer's Google account and judgement still matter.

**With Tampermonkey,** the risk is higher. It installs new versions from the `main` branch by itself. If the GitHub account were compromised, or a bad change were merged, it would run in every user's ServiceNow session.

- **Do now:** have the pilot group use the store version.
- **Do now, in GitHub:** turn on two-factor sign-in, and protect `main` so changes go through a pull request. On the day of this review `main` had no protection. Whether two-factor sign-in is on can't be seen from the repository.
- **If you need to approve every version yourself:** put a reviewed copy of the userscript somewhere your organisation controls, and point `@updateURL` and `@downloadURL` in its header there. People then get a new version only when someone puts it there. If that place needs a sign-in, take both lines out and hand out each version yourself.

### 2. Nobody independent has read the code

The repository shows no review by anyone but the maintainer and the AI assistant. The code is about 7,600 lines and was written with AI, which can read well and still be wrong.

- **Start with what can do harm:** everything the script itself saves goes through [a handful of functions](#for-the-code-reviewer). That's a much smaller job than reading it all.
- **Then review only the changes** between one pinned version and the next.

### 3. Edits can skip the form's own checks

Edits on a card, in the story view and in the planning window are saved directly. ServiceNow's permissions and business rules still apply. UI policies and client scripts don't, because they run only in the form. So a value the form would refuse could be saved.

- **Best fix:** list the form rules your process depends on, and enforce those on the server with a data policy or business rule. That also covers imports and other tools.
- **Until then:** turn off ⚙ > **Card view** > **Restyle the card view**, and leave **Sprint planning** off. Fields are then edited on the form. Points, work notes and checklist ticks can still be changed from a card.

### 4. Bugs can show up only on a real board

All 760 automated checks passed for this version, but they run on a mock board. Earlier bugs were found on a real one, and changes come quickly: more than 60 in the project's first three days.

- **Try each pinned version on the test instance** with the [pilot checklist](#pilot-plan) before anyone uses it on real stories.
- **Slow down during the pilot:** one version every week or two, with urgent fixes as the exception.

### 5. It relies on ServiceNow's page structure

Some parts use class names and page functions that ServiceNow doesn't document, so an upgrade can break them. The script is built for that: a part that keeps failing switches itself off and says so.

- **After each upgrade,** open a board on the test instance and use ⚙ > **Check this page**. It lists what's missing and what that affects.
- **Longer term,** ServiceNow is replacing Agile Development 2.0. [What that means for the script](docs/compatibility.md#when-servicenow-changes)

### 6. The script manager has broad access

This applies only to the Tampermonkey version. It can read and change any site you let it run on, which is a bigger permission than this script needs.

- **Use the [store version](https://chromewebstore.google.com/detail/eahhmonldpdfcajhepihhkaklcakjdbn)** instead. Chrome limits it to ServiceNow sites, and IT can allow it by its ID, `eahhmonldpdfcajhepihhkaklcakjdbn`.
- **If you keep Tampermonkey, limit it to ServiceNow** in Chrome's own settings: the extension's details, then **Site access**. This hasn't been tried with the script, so check that it still loads and updates.
- **For a pinned copy,** the repository can also be loaded as an extension in Chrome's developer mode. It then doesn't update by itself.

### 7. It runs on every ServiceNow site

That includes other organisations' sites, if someone visits them.

- **In the pinned copy,** change the `@match` lines (or `matches` in `manifest.json`) to your own addresses. Keep those out of the public repository.

### 8. Test-board data was shared with an AI tool

While the script was being built, screenshots of a test board and copies of its page structure were shared with the AI assistant. The screenshots showed story titles and people's names. A test site can hold data copied from production.

- **Check once** whether the test site held real data, and whether your AI policy allows sharing it.
- **From now on,** use made-up stories. The project's tests and README pictures already do.

### 9. History doesn't show the script was used

ServiceNow records who changed what and when, as usual. It doesn't say whether they used the script.

- **For a small group,** a list of who has it and which version is enough.
- **If you need it in the record,** move the end-of-sprint step to a [ServiceNow button](#if-the-pilot-goes-well).

---

## What's already solved

These came up in earlier versions and are fixed in 3.85.0.

| Problem | What stops it now |
| --- | --- |
| An early version copied the same story in a loop, in production | It copies only when you submit a planned story, warns about a story split in the last 12 hours, and switches off old versions. An automated test covers it |
| "Saved" could show when ServiceNow hadn't saved | A save counts only when ServiceNow's answer, or a second read, shows the new value |
| A teammate's newer change could be overwritten | The story is read again just before saving. If it changed, you see the newer value before anything is replaced |
| A retry after a dropped connection could save twice | It looks for the copy, note or checklist item before trying again |
| Text from the page could have been run as code | It accepts one exact, known value and calls that function by name |
| Story text was kept in the script's step history and a cookie | Only story numbers and actions are kept there |
| Tests weren't available to reviewers | They're in `tests/`, and anyone can run them |

---

## Pilot plan

### Before the pilot

1. **Choose how people get it.** The store version is the simplest (risks 1 and 6). If you need to approve each version, or limit it to your own ServiceNow addresses, use a pinned copy instead (risk 7).
2. **Have a second person read** the parts that save (risk 2).
3. **Try it on the test instance,** with someone who has ordinary access as well as a power user (risk 4):
   - Edit points, a work note and a field, then check the story's history
   - Plan one story with **⇥**, with each answer: delivered part, no progress, finished and cancelled
   - Save a value the form would refuse, to see whether the server stops it (risk 3)
   - Turn **Script on** off, and check that the board is plain ServiceNow again

### During the pilot

- **Name the group,** and one person who handles questions. The service desk needs only one line: turn off **Script on**, then try again.
- **Run it for two or three sprints.** Note any wrong save, any clean-up needed, and roughly how much time it saves.
- **To stop at once,** each person turns off **Script on** or removes the script. Withdrawing the pinned copy stops new installs and updates, but doesn't remove it from anyone's browser.

### If the pilot goes well

The end-of-sprint step (copy, close the copy, move the original) could become a **button in ServiceNow itself**, with your normal change control and audit trail. The pilot would show whether it's worth building. The board extras are harder to build natively, so keeping them in the script may still make sense.

---

## For the code reviewer

`content.js` is the source. `snowboard.user.js` is the same code with a header, checked for this version. Function names are given instead of line numbers, because lines move with every release.

**Everything that saves**

| Function | What it sends | Started by |
| --- | --- | --- |
| `apiPatch` | Changes to one story. Used by the points badge, notes, story view and planning window | The user saving an edit |
| `setCheckItem` | One checklist item, done or not done | Ticking it |
| `addCheckItem` | One new checklist item | Typing it and pressing Enter |
| `ensureChecklist` | A checklist for a story that has none | Typing its first item and pressing Enter |
| `planMakeCopy` | ServiceNow's own Copy Story action | **Submit** in the planning window |
| `planSubmit` | The order of saves for one planned story, through the two functions it calls | **Submit** |

`recentPicks` also sends a `POST`, but only to read the user's recent choices for a field.

**Also worth a look**

- **`openRecordLink`** opens a story through the board's own click handler. It's the closest the script comes to running something from the page.
- **`htmlToText` and `entryText`** read formatted notes. They parse HTML in a separate document and use only the text.
- **`suppressOldVersions`** switches off old copies that could loop.
- **The `CFG` block** at the top holds the defaults.

**Changed since:** SNOWboard is in the Chrome Web Store since 29 December 2026, and risks 1 and 6 were updated for that. 3.101.0 removed the side-by-side copy on the story form, which clicked ServiceNow's Copy Story for the user. **⇥** now opens the planning window, so `planMakeCopy` is the only way the script copies a story.

**What was checked for this version**

- The whole of `content.js`, searched for network requests, saves, use of HTML and what it stores. It was not read line by line
- The full test suite: 760 checks passed, on the mock board
- The repository's settings, as far as they're public

**What wasn't**

- Version 3.85.0 on a live ServiceNow site. Earlier versions have been used on both a test and a production board.
- Your own form rules, data policies and access rules
- Tampermonkey itself

**Licence:** [MIT](LICENSE). Anyone may use, change and share the code if they keep the notice. It comes with no warranty.
