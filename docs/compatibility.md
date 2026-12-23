# Board setups, ServiceNow changes and limits

[← README](../README.md)

## Different board setups

The script reads the board's layout and the stories' own data, so it adapts to most setups:

- **Columns by any field** (state, sprint, assignee): column totals add up whatever cards are in each column.
- **Swimlanes by any field:** swimlane and cell totals do the same. The sprint total and capacity rings stay off on boards with swimlanes.
- **Several sprints on one board** (columns by sprint, or a board not filtered to one sprint): detected from the stories' Sprint field, not the layout. The sprint total and capacity rings switch off, and ⚙ says why.
- **The card fields a board shows** don't matter: the badges, icons and card styles read the story record. The Quiet and Metric rail styles hide the board's own field rows; teams that rely on them can use Original.
- **What needs adjusting for other teams:** what counts as done, doing and to do is decided by state names (`doneStates`, `toDoStates` and `notesNotExpected` in `CFG`), A team with differently named states needs these edited. The fields checked for missing are chosen in ⚙ > Cards > **Flag when empty**, so each team can tick the ones it requires and add its own.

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

## Known limitations

- **Depends on ServiceNow's page structure** (class names such as `li.vtb-card`, `div.modal-dialog` and `vtb-card-component_meta_last`) and on internals (`openClassicFormDialog` via the number link's `ng-click`, and jQuery's event data). A ServiceNow upgrade can break parts of it; most parts then simply don't show.
- **Tested against mocks, not a live instance.** The test suite uses mock pages, so it can't catch ServiceNow changing its own markup; several past issues were only found on the live board (see the [version history](../CHANGELOG.md)).
- **Audit trail:** changes are recorded by ServiceNow's own history under the user's name. Nothing marks that the script assisted (the Work notes marker added in v3.8.0 was removed in v3.11.0).
