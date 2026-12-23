#!/usr/bin/env node
// Takes the README's before / after pictures from the mock board, with made-up data.
// "Before" is the same page with the script left out, so the script is the only difference.
//   node tests/showcase/shoot.js            writes docs/images/*.png
//   node tests/showcase/shoot.js card       only pictures whose name contains "card"
const fs = require("fs");
const path = require("path");
const { start } = require("../lib/harness");
const mock = require("../lib/mock");

const OUT = path.join(__dirname, "..", "..", "docs", "images");
const only = process.argv[2] || "";

// ---- made-up data -------------------------------------------------------------------
Object.assign(mock.SPRINTS.S1, { short_description: "Sprint 25", start_date: "2026-12-14 08:00:00" });
Object.assign(mock.SPRINTS.S2, { short_description: "Sprint 26", start_date: "2026-12-28 08:00:00" });
Object.assign(mock.ENHANCEMENTS, {
  E1: { number: "ENHC0001001", short_description: "Self-service room booking" },
  E2: { number: "ENHC0001002", short_description: "Faster onboarding" }
});
Object.assign(mock.THEMES, { T1: "Workplace", T2: "Operations" });
Object.assign(mock.PRODUCTS, { P1: "Booking app" });
Object.assign(mock.PROJECTS.PR1, { short_description: "Office move", manager: "Sam Rivera" });
Object.assign(mock.USERS, { U1: "Kim Kay", U2: "Ann Lee", U3: "Sam Rivera" });
mock.STATES.splice(0, mock.STATES.length, ["1", "Ready"], ["2", "Work in progress"], ["4", "Testing"], ["3", "Complete"]);

const LABELS = { urgent: ["Urgent", "rgb(39, 142, 252)", "rgb(31, 113, 201)"], ops: ["Ops review", "rgb(76, 175, 80)", "rgb(60, 140, 64)"] };
const story = (o) => ({ sprint: "S1", theme: "T1", product: "P1", project: "", enhancement: "E1", ...o });

// ServiceNow's own typeface, so text sits as it does on a live board (npm install fetches it)
const fontDir = path.join(path.dirname(require.resolve("@fontsource/source-sans-pro/package.json")), "files");
const FONTS = ["SourceSansPro", "Source Sans Pro"].flatMap((family) => [300, 400, 600, 700].map((w) =>
  `@font-face{font-family:"${family}";font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(fontDir, `source-sans-pro-latin-${w}-normal.woff2`)).toString("base64")})}`)).join("\n");
const LATO = [400, 700].map((w) => `@font-face{font-family:"Lato";font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(path.dirname(require.resolve("@fontsource/lato/package.json")), "files", `lato-latin-${w}-normal.woff2`)).toString("base64")})}`).join("\n");   // the story form's
const icon = (d) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20' fill='none' stroke='#2e2e2e' stroke-width='1.6'>${d}</svg>`)}")`;

// The plain card view follows the look of a live board: number and arrows in the header, a light
// title, the activity on grey, and a Details panel with only the assignee, labels and due date.
const BOARD_CSS = `
  ${FONTS}
  body, li.vtb-card, .board-title, button, textarea { font-family:SourceSansPro, Arial !important; }
  body, .sn-vtb { background:#b5d1c5 !important; } .sn-vtb { display:flex; flex-direction:column; }
  .board-header { order:-1; position:relative; box-sizing:border-box; height:56px; padding:8px 16px 0 70px !important; border-bottom:1px solid #cbcfcc;
    background:#ebedea ${icon("<path d='M3 3h5.5v5.5H3zM11.5 3H17v5.5h-5.5zM3 11.5h5.5V17H3zM11.5 11.5H17V17h-5.5z'/>")} 6px 14px/28px no-repeat !important; }
  .board-title { font-size:18px !important; line-height:22px; } .board-header .sub { color:#555 !important; }
  .tools { position:absolute; right:0; top:0; height:55px; display:flex; align-items:center; gap:10px; font-size:13px; color:#666; }
  .tools .find { width:138px; padding:6px 12px 6px 28px; border:1px solid #aaa; border-radius:16px; background:#fff ${icon("<path d='M3 4h14l-5.5 6.5V16l-3-1.5v-4z'/>")} 8px center/15px no-repeat; }
  .tools .due { width:90px; padding:6px 10px; border:1px solid #bbb; border-radius:3px; background:#fff; color:#2e2e2e; }
  .tools i { width:44px; height:24px; background:center/22px no-repeat; }
  .vtb-quick-panel-content { background:#ebedea; padding:1px 4px; border-bottom:1px solid #cbcfcc; font-size:13px; }
  .vtb-quick-panel-content::before { content:"Labels   ❯"; white-space:pre; display:inline-block; margin:4px; padding:7px 10px; border:1px solid #cbcbcb; border-radius:16px; background:#fff; line-height:16px; }
  .v-lane-headers ul, .vtb-lanes-sortable { padding:0 12px !important; gap:10px !important; }
  .v-lane-headers ul { margin:10px 0 0 !important; }
  .v-lane-header-item, li.vtb-lane { width:316px !important; }
  .vtb-lane-header { background:#74a391 !important; color:#000 !important; font-size:15px; border-radius:5px 5px 0 0; min-height:24px; align-items:center; }
  .lane-count { font-weight:bold; margin-left:4px; }
  li.vtb-lane { background:none !important; padding:6px 0; } li.vtb-card { margin:0 0 6px !important; }
  li.vtb-card { border-radius:3px; box-shadow:0 1px 2px rgba(20,40,60,.25); }
  li.vtb-card .sn-card-component_summary { margin-top:4px; font-size:13px; color:#4b5a66; }
  .checklist-progress-indicator-row { margin:8px 0 2px; font-size:12px; color:#5b6b78; }
  .checklist-title { margin-right:6px; }
  .progress { height:4px; background:#dfe5e9; border-radius:2px; margin-top:4px; }
  .progress-bar { height:4px; background:#4a8f5c; border-radius:2px; }
  li.vtb-card .sn-widget-list { margin-top:8px !important; font-size:12px; color:#5b6b78; }
  li.vtb-card .vtb-card-component-meta-wrapper { margin-top:8px; }
  /* the board's one-line footer: avatar left, number and time right */
  .vtb-card-component-meta-wrapper { display:flex; align-items:center; } .vtb-compact-sla-checklist { display:none; } .vtb-card-component_meta_last { margin-left:auto; }
  .sn-controls { overflow:hidden; padding:6px 0; } #activity-stream-textarea { box-sizing:border-box; border:1px solid #c5ced6; border-radius:3px; }
  .vtb-card-details-stream .sn-widget-list li { list-style:none; } .vtb-card-details-stream .sn-widget-list-table-cell:first-child { display:inline-block; width:130px; color:#5b6b78; }
  li.vtb-card .avatar, .vtb-quick-panel-content .avatar { background:#e6e8ea !important; color:#2e2e2e !important; }
  /* the plain card as on a live board: title, label dots, then one line with the avatar, the checklist
     count, and the number over the time; no description, progress bar or field rows */
  li.vtb-card:not(.spm-sketch) { padding:10px !important; }
  li.vtb-card:not(.spm-sketch) :is(.sn-card-component_summary, .sn-card-component_checklist, .sn-card-component_records) { display:none; }
  li.vtb-card:not(.spm-sketch) .sn-card-component_headline { font-size:15px; line-height:17px; font-weight:600 !important; color:#2e2e2e; }
  li.vtb-card:not(.spm-sketch) .sn-card-component_labels { margin-top:4px; }
  li.vtb-card:not(.spm-sketch) .vtb-card-component-meta-wrapper { margin-top:14px; font-size:12px; line-height:12px; color:#666; }
  li.vtb-card:not(.spm-sketch) .avatar-container { padding:0; width:24px; height:24px; }
  li.vtb-card:not(.spm-sketch) .vtb-compact-sla-checklist { display:block; margin:8px 0 0 12px; font-weight:600; }
  li.vtb-card:not(.spm-sketch) .vtb-checklist-compact { display:flex; align-items:center; gap:4px; }
  li.vtb-card:not(.spm-sketch) .vtb-checklist-compact .icon-checkbox-checked { width:14px; height:14px; background:${icon("<path d='M15.5 10v5.5h-11v-11h8M7 9l3 3 6.5-7'/>")} center/16px no-repeat; }
  li.vtb-card:not(.spm-sketch) .open-record-button { color:#4a4a4a !important; text-decoration:none; }
  .modal-content { border-radius:4px; box-shadow:0 8px 30px rgba(10,30,50,.35); overflow:hidden; }
  .vtb-card-details-modal, .vtb-classic-form-modal { background:rgba(30,45,58,.55); }
  .aside-info h3 { margin:0; padding:12px 10px; font-size:24px; font-weight:400; color:#555; background:#fafafa; }
  .aside-info h4 { margin:0; padding:11px 10px; font-size:12px; font-weight:400; color:#555; background:#fafafa; border:solid #e5e5e5; border-width:1px 0; text-transform:uppercase; }
  .aside-info h4 + h4 { border-top:0; } .aside-info p { margin:0; padding:9px 10px; }
  .aside-info .who, .stream-who { display:inline-flex; width:32px; height:32px; border-radius:50%; background:#e6e8ea; align-items:center; justify-content:center; font-size:14px; }
  .stream-who { width:24px; height:24px; font-size:11px; margin-right:6px; font-weight:400; }
  .aside-info h4:first-of-type::after { content:"❯"; float:right; color:#999; }
  .aside-info .dot { display:inline-block; width:32px; height:32px; border-radius:50%; }
  .aside-info .date { display:flex; height:30px; border:1px solid #b5b5b5; border-radius:3px; } .aside-info .date::after { content:""; margin-left:auto; width:30px; border-left:1px solid #b5b5b5; background:${icon("<path d='M4 5h12v11H4zM4 8.5h12M7 3v3M13 3v3'/>")} center/16px no-repeat; }
  .vtb-card-details-stream .h-card { list-style:none; position:relative; border:1px solid #cbcbcb; border-left:5px solid #cbcbcb; border-radius:3px; background:#fff; padding:12px 14px; margin:0 0 14px; font-size:13px; }
  .vtb-card-details-stream .h-card > [role=group] { display:flex; flex-wrap:wrap; align-items:center; }
  .vtb-card-details-stream .h-card > [role=group] > :nth-child(2) { margin-left:auto; } .vtb-card-details-stream .h-card > [role=group] > :nth-child(3) { flex:0 0 100%; padding-top:10px; }
  .vtb-card-details-stream .h-card:not(:has(.sn-card-component_records)) { border-left-color:#ffd83d; }
  .vtb-card-details-stream .sn-card-component_summary { background:${icon("<path d='M7 6V3h9v11h-3M4 6h9v11H4z'/>")} right 4px bottom/16px no-repeat; }
  .vtb-card-details-stream ul { padding:0; margin:0; } .sn-card-component-createdby { display:inline-flex; align-items:center; }
  .date-calendar { display:inline; } .date-calendar::before { content:"•"; margin:0 6px; } .sn-card-component-time { color:#555; font-size:12px; }
  .vtb-card-details-stream .sn-widget-list li { list-style:none; padding:1px 0; } .vtb-card-details-stream .sn-widget-list-table-cell:first-child { display:inline-block; width:130px; margin-right:20px; text-align:right; color:#555; }
  .btn { background:#fff; border:1px solid #bdc0c4; border-radius:3px; padding:6px 9px; color:#2e2e2e; }
  .modal-header { padding:7px 14px !important; min-height:32px; } .modal-title { margin:0; font-size:17px; line-height:31px; font-weight:400; color:#2e2e2e; }
  .vtb-card-details-swap-btn-group { display:flex; } .modal-header .close { border:0; font-size:26px; line-height:1; margin-left:10px; color:#777; }
  .btn.icon-chevron-up, .btn.icon-chevron-down { width:32px; height:32px; background:#fff ${icon("<path d='M5 12.5l5-5 5 5' stroke-width='2'/>")} center/18px no-repeat; }
  .btn.icon-chevron-down { background-image:${icon("<path d='M5 7.5l5 5 5-5' stroke-width='2'/>")}; }
  .vtb-card-details .modal-body { min-height:552px; }
  .sn-stream-wrapper { padding:0 !important; display:flex; flex-direction:column; } .vtb-card-details-stream { flex:1; background:#f4f6f7; border-top:1px solid #e5e5e5; }
  .record-inputs { margin-top:20px; padding:0 16px 12px; } .h-card-wrapper { padding:0 16px 6px !important; }
  .vtb-card-details-title { padding:14px 14px 0; } .vtb-card-details-title label { font-size:24px; font-weight:300; }
  .vtb-card-details-description { padding:10px 14px 14px; font-size:15px; }
  #activity-stream-textarea { height:52px; padding:6px 14px; font-size:14px; box-shadow:inset 5px 0 0 #fff, inset 10px 0 0 #ffd400; border-color:#bdc0c4 !important; }
  .sn-navhub { display:flex; border-bottom:1px solid #cbcbcb; } .sn-navhub .btn { flex:1; height:55px; border:0; border-radius:0; font-size:0; background:center/22px no-repeat; }
  .sn-navhub .state-active { color:#1f8476 !important; border-color:#1f8476; box-shadow:inset 0 -3px 0 #1f8476; }
  #info-view { background-image:${icon("<circle cx='10' cy='10' r='7.5'/><path d='M10 9v5M10 6v1.4'/>")}; } #assignees-view { background-image:${icon("<circle cx='10' cy='7' r='3.5'/><path d='M3.5 16.5c0-3.5 3-4.5 6.5-4.5s6.5 1 6.5 4.5z'/>")}; }
  #labels-view { background-image:${icon("<path d='M10.5 3.5H16v5.5l-7.5 7.5L3 11z'/><circle cx='13.2' cy='6.3' r='.9'/>")}; } #attachments-view { background-image:${icon("<path d='M15.5 9l-6 6a3.2 3.2 0 01-4.5-4.5l6.5-6.5a2.2 2.2 0 013.1 3.1l-6.2 6.2'/>")}; }
  #checklist-view { background-image:${icon("<path d='M15.5 10v5.5h-11v-11h8M7 9l3 3 6.5-7'/>")}; }
`;
// The story form as a live one: two columns of fields, Lato, search buttons on reference fields.
// Copy Story is among the related links, below the form's fields and tabs (you scroll to it).
const FORM_CSS = `
  ${LATO}
  body, input, select, textarea, button { font-family:Lato, Arial !important; }
  body { color:#172b31; font-size:14px !important; }
  .form-header { position:sticky; top:0; z-index:3; background:#e4edf0 !important; padding:4px 40px 4px 80px !important; min-height:34px; align-items:center; font-size:14px;
    background-image:${icon("<path d='M12 5l-5 5 5 5' stroke='#17607a'/>")}, ${icon("<path d='M4 6h12M4 10h12M4 14h12' stroke='#17607a'/>")}, ${icon("<path d='M5 5l10 10M15 5L5 15' stroke='#17607a'/>")} !important; background-position:14px center, 50px center, right 14px center !important; background-size:18px !important; background-repeat:no-repeat !important; }
  .form-title { min-width:0; } .form-title > span { display:block; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; } .form-header > span { flex:none; margin-left:8px; } .form-title b, .form-title span { line-height:16px; } .form-title > b { display:block; }
  .form-header button, .form-group button { background:#fff; border:1px solid #b1c3c9; border-radius:4px; padding:6px 11px; font-size:14px; font-weight:700; color:#17607a; }
  #sec1 { display:grid; grid-template-columns:1fr; gap:4px 0; padding:12px 8px !important; }
  .form-group { display:flex; gap:8px; align-items:flex-start; min-width:0; }
  .form-group > label { flex:0 0 110px; text-align:right; padding-top:7px; }
  .form-group input, .form-group select, .form-group textarea { flex:1; min-width:0; box-sizing:border-box; height:32px; border:1px solid #b1c3c9; border-bottom-color:#69838c; border-radius:4px; padding:4px; font-size:14px; background:#fff; color:#172b31; }
  .form-group textarea { height:64px; }
  .form-group:has(input[type=hidden]) input:not([type=hidden]) { padding-right:38px; background:#fff linear-gradient(#b1c3c9,#b1c3c9) right 32px center/1px 100% no-repeat; background-image:${icon("<circle cx='9' cy='9' r='5'/><path d='M13 13l4 4' stroke='#17607a'/>")}, linear-gradient(#b1c3c9,#b1c3c9); background-position:right 7px center, right 32px center; background-size:18px, 1px 100%; background-repeat:no-repeat; }
  .form-group input[readonly] { background:#dde7eb; border-color:transparent; } .form-group input[type=checkbox] { flex:0 0 16px; height:16px; margin:8px 0 0; }
  .form-group > div { flex:1; display:flex; gap:8px; align-items:flex-start; }
  [id="rm_story.story_points"] { text-align:right; }
  [id="element.rm_story.acceptance_criteria"] { height:auto !important; }
  [id="element.rm_story.acceptance_criteria"]::after { content:"Every floor has a plan. A free desk can be booked in two clicks."; flex:1; border:1px solid #b1c3c9; border-top:36px solid #f1f6f7; border-radius:4px; padding:10px 14px; min-height:120px; }
  ${["number", "theme", "epic", "state", "story_points", "sprint", "product", "release", "assignment_group", "assigned_to", "project", "project_phase", "blocked", "short_description", "description"].map((f, i) => `[id="element.rm_story.${f}"] { order:${i}; }`).join(" ")}
  [id="element.rm_story.acceptance_criteria"] { order:20; }
  #sec1 > :has([id="rm_story.work_notes"]) { order:15; } #sec1 [id="element.rm_story.enhancement"], #sec1 > :has([id="rm_story.enhancement"]) { order:16; }
  @media (min-width:760px) {
    .form-header > span::before { content:"Follow"; display:inline-block; margin-right:4px; background:#fff; border:1px solid #b1c3c9; border-radius:4px; padding:6px 20px; line-height:17px; font-weight:700; color:#17607a; }
    #sec1 { grid-template-columns:1fr 1fr; grid-auto-flow:column; grid-template-rows:repeat(7, auto) repeat(3, auto); padding-right:80px !important; }
    ${["number", "theme", "epic", "state", "story_points", "sprint"].map((f, i) => `[id="element.rm_story.${f}"] { grid-area:${i + 1} / 1; }`).join(" ")}
    ${["product", "release", "assignment_group", "assigned_to", "project", "project_phase", "blocked"].map((f, i) => `[id="element.rm_story.${f}"] { grid-area:${i + 1} / 2; }`).join(" ")}
    ${["short_description", "description", "acceptance_criteria"].map((f, i) => `[id="element.rm_story.${f}"] { grid-area:${i + 8} / 1 / auto / 3; }`).join(" ")}
  }
  .tabs { padding:10px 14px; background:#f1f6f7; } .related_links { padding:8px 14px; }
`;
const field = (f, label, value, ref) => `<div id="element.rm_story.${f}" class="form-group"><label>${label}</label>${ref ? '<input type="hidden">' : ""}<input value="${value}"></div>`;
const FORM_FIELDS = field("epic", "Epic", "", true) + field("release", "Release", "", true) + field("assignment_group", "Assignment group", "Workplace apps", true) +
  field("assigned_to", "Assigned to", "Kim Kay", true) + `<div id="element.rm_story.project_phase" class="form-group"><label>Project phase</label><input readonly></div>` +
  `<div id="element.rm_story.blocked" class="form-group"><label>Blocked</label><input type="checkbox"></div>`;
const TOOLS = `<div class="tools"><span class="find">Filter by title or number</span><span class="due">Due By  ▾</span>${[
  "<circle cx='10' cy='10' r='7.5'/><path d='M10 9v5M10 6v1.4'/>", "<circle cx='10' cy='7' r='3.5'/><path d='M3.5 16.5c0-3.5 3-4.5 6.5-4.5s6.5 1 6.5 4.5z'/>",
  "<path d='M10.5 3.5H16v5.5l-7.5 7.5L3 11z'/><circle cx='13.2' cy='6.3' r='.9'/>", "<path d='M2 11h4l2.5-6 3.5 10 2-4h4'/>", "<path d='M3 5h14M3 10h14M3 15h14M7 3v4M13 8v4M8 13v4'/>"
  ].map((d) => `<i style='background-image:${icon(d).replace(/'/g, "%27")}'></i>`).join("")}</div>`;

const DESC = "Pick a free desk on a map of the floor.";
const activity = () => [
  ["note", "Kim Kay", "4d ago", "Floor plans for levels 1 to 3 are in"],
  ["change", "Kim Kay", "7d ago", [["Sprint", "Sprint 25"], ["Points", "8"]]],
  ["note", "Ann Lee", "15d ago", "Waiting for the level 3 drawing"],
  ["change", "Kim Kay", "20d ago", [["State", "Work in progress"]]],
  ["change", "Kim Kay", "41d ago", [["Assigned to", "Kim Kay"], ["State", "Ready"]]]];

function data() {
  const db = {
    STRY0002041: story({ sd: "Room photos in search", state: "1", pts: "5", lane: "A", assignee: "U2", createdDays: 24, stepDays: 6, enhancement: "E1",
      desc: "Add a photo of each room to the search results." }),
    STRY0002044: story({ sd: "Remind me about a booking", state: "1", pts: "3", lane: "A", assignee: "U3", createdDays: 12, stepDays: 4, theme: "", product: "",
      desc: "Send an email the day before." }),
    STRY0002038: story({ sd: "Book a desk from the floor plan", state: "2", pts: "8", lane: "B", assignee: "U1", createdDays: 41, stepDays: 20, project: "PR1", desc: DESC,
      checklist: [2, 4], items: [["Import the floor plans", true], ["Pick a desk on the map", true], ["Block double bookings", false], ["Accessibility check", false]],
      journal: { count: 6, daysAgo: 4, text: "Floor plans for levels 1 to 3 are in" }, labels: [LABELS.urgent],
      ac: "<p>Every floor has a plan</p><ul><li>A free desk can be booked in two clicks</li><li>A booked desk shows who has it</li></ul>",
      files: [["floor-plan-level-1.png", 248000], ["booking-flow.pdf", 91000]],
      tasks: [["STSK0003011", "Draw the desk markers", "Complete", "Kim Kay"]] }),
    STRY0002040: story({ sd: "New starter checklist", blocked: "Waiting for HR's final list", state: "2", pts: "5", lane: "B", assignee: "U2", createdDays: 30, stepDays: 9, enhancement: "E2", theme: "T2", product: "", desc: "What to do in the first week.",
      journal: { count: 3, daysAgo: 17, text: "Waiting for the final list from HR" } }),
    STRY0002035: story({ sd: "Cancel from the calendar", state: "4", pts: "3", lane: "C", assignee: "U3", createdDays: 38, stepDays: 3, desc: "Delete the event, free the room.",
      checklist: [3, 3], items: [["Build", true], ["Unit tests", true], ["Try it on a phone", true]],
      journal: { count: 5, daysAgo: 1, text: "Works on desktop, checking phones today" }, labels: [LABELS.ops] }),
    STRY0002033: story({ sd: "Filter rooms by size", state: "3", pts: "2", lane: "D", assignee: "U1", createdDays: 45, stepDays: 2, desc: "Show rooms with enough seats.",
      checklist: [2, 2], items: [["Build", true], ["Test", true]], journal: { count: 4, daysAgo: 2, text: "Released and announced" } })
  };
  const extra = { progress: { "enhancement=E1": [["Complete", 9, 34], ["Work in progress", 2, 13], ["Draft", 3, 11]], "assigned_to=U1^sprint=S1": [["Complete", 1, 2], ["Work in progress", 1, 8]] },
    openStories: { "enhancement=E1": [["S1", "8"], ["S1", "5"], ["S2", "5"], ["", "3"], ["", ""]] }, activity: activity(), storyDesc: DESC, noSwimlanes: true, boardTitle: "Workplace apps: Current Sprint", sprintCapacity: 40, group: "Workplace apps",
    columns: [["A", "Ready"], ["B", "Work in progress"], ["C", "Testing"], ["D", "Complete"]],
    peopleChips: [["Ann Lee", "AL"], ["Kim Kay", "KK"], ["Sam Rivera", "SR"]],
    boardCss: BOARD_CSS, boardTools: TOOLS, formCss: FORM_CSS, formFields: FORM_FIELDS, asideInfo: `<h3>Details</h3><h4>Assigned to</h4><p><span class="who">KK</span></p><h4>Labels</h4><p><span class="dot" style="background:rgb(39, 142, 252)"></span></p><h4>Due date</h4><p><span class="date"></span></p>` };
  for (const [k, value] of Object.entries(extra)) Object.defineProperty(db, k, { value, enumerable: false });
  return db;
}

// ---- pictures -----------------------------------------------------------------------
const CARD = "[id='STRY0002038_id']";
const open = (withScript, viewport, settings) => start({ seed: data(), settings: withScript ? settings || { cardStyle: "metric", capacity: 20 } : undefined, script: withScript, scale: 2, viewport });
const ready = async (h, on) => {
  if (on) await h.until(() => h.board().evaluate((c) => /20d/.test(document.querySelector(`${c} .spm-sk-step`)?.textContent || "") &&
    /2\/4/.test(document.querySelector(`${c} .spm-sk-prog`)?.textContent || "") && /Floor plans/.test(document.querySelector(c).textContent) &&
    !!document.querySelector(".spm-ring")?.style.background, CARD), 15000, "cards enhanced");
  await h.wait(on ? 1500 : 300);
  await h.page.mouse.move(2, 2);
  await h.wait(200);
};

const pictures = {
  async board(on, file) {
    const h = await open(on, { width: 1312, height: 640 });
    try {
      await ready(h, on);
      await h.page.evaluate(() => document.querySelectorAll("#sn-spm-gear, #sn-spm-toggle-v2").forEach((e) => { e.style.visibility = "hidden"; }));
      const bottom = await h.board().evaluate(() => Math.max(...[...document.querySelectorAll("li.vtb-lane")].map((e) => e.getBoundingClientRect().bottom)));
      const f = await (await h.page.$("#gsft_main")).boundingBox();
      await h.page.screenshot({ path: file, clip: { x: 0, y: f.y, width: 1312, height: Math.min(f.height, Math.ceil(bottom) + 12) } });
    } finally { await h.close(); }
  },
  async card(on, file) {
    const h = await open(on, { width: 1312, height: 640 });
    try {
      await ready(h, on);
      await (await h.board().$(CARD)).screenshot({ path: file });
    } finally { await h.close(); }
  },
  async story(on, file) {
    const h = await open(on, { width: 1100, height: 1500 });
    try {
      await ready(h, on);
      await h.board().evaluate(() => { window.cardDetailsOn = true; });
      await h.board().click(`${CARD} .sn-card-component_headline`);
      await h.board().evaluate(() => {   // as on a live board: initials before each name, a hint in the note box
        document.querySelector("#activity-stream-textarea").placeholder = "Work notes (Internal Only)";
        document.querySelectorAll(".vtb-card-details-modal .sn-card-component-createdby").forEach((e) => { const i = document.createElement("span"); i.className = "stream-who";
          i.textContent = e.textContent.split(" ").map((w) => w[0]).join(""); e.before(i); });
        document.querySelectorAll(".vtb-card-details-modal .sn-card-component-time > span").forEach((e) => { e.textContent = e.textContent === "Work notes" ? "Work notes (Internal Only)" : "Field Changes"; });
      });
      if (on) await h.until(() => h.board().evaluate(() => document.querySelectorAll(".spm-uv-side .spm-uv-f").length > 6 && /booking-flow/.test(document.querySelector(".spm-uv-panels")?.textContent || "")), 8000, "story view");
      await h.wait(1200);
      await h.page.mouse.move(2, 2);
      await h.page.evaluate(() => document.querySelectorAll("#sn-spm-gear, #sn-spm-toggle-v2").forEach((e) => { e.style.visibility = "hidden"; }));
      await (await h.board().$(".vtb-card-details-modal .modal-content")).screenshot({ path: file });
    } finally { await h.close(); }
  },
  async rollover(on, file) {
    const h = await open(on, { width: 1312, height: on ? 1020 : 940 });
    try {
      if (on) {
        await h.board().addStyleTag({ content: "#classic_iframe { height:810px !important; }" });   // a taller screen: the whole form in view
        await h.turnOn();
        await h.clickRollover("STRY0002038");
        await h.until(() => h.log.copies.length === 1 && h.ref(), 12000, "side by side");
        await h.until(() => h.ref().evaluate(() => g_form.getValue("sprint") === "S2"), 8000, "next sprint");
        await h.until(() => h.main().evaluate(() => !!document.getElementById("rm_story.work_notes")), 5000, "notes");
        await h.main().fill("[id='rm_story.story_points']", "5");
        await h.main().fill("[id='rm_story.work_notes']", "Map and desk picker done. Double bookings move to the next sprint.");
        await h.wait(1500);
      } else {
        await h.board().click(`${CARD} a.open-record-button`);
        await h.until(() => h.main(), 5000, "form");
        await h.wait(1200);
      }
      await h.page.addStyleTag({ content: FONTS });   // the status box is in the top page
      await h.page.evaluate(() => document.fonts.ready);
      await h.wait(500);
      await h.page.screenshot({ path: file, clip: { x: 0, y: 78, width: 1312, height: on ? 942 : 610 } });
    } finally { await h.close(); }
  },
  // the other card style: only an "after"
  async circles(on, file) {
    if (!on) return false;
    const h = await open(on, { width: 1312, height: 640 }, { cardStyle: "none", ...Object.fromEntries(["points", "note", "step", "check", "labels", "project", "alert", "blocked"].map((k) => [`og_${k}`, "circle"])), og_desc: "text", og_enh: "text", capacity: 20 });
    try {
      await h.until(() => h.board().evaluate((c) => !!document.querySelector(`${c} .spm-desc-sub`) &&
        /4d/.test(document.querySelector(`${c} .spm-cx[data-k='note']`)?.textContent || "") && !!document.querySelector(".spm-ring")?.style.background, CARD), 15000, "circles");
      await h.wait(1500);
      await h.page.evaluate(() => document.querySelectorAll("#sn-spm-gear, #sn-spm-toggle-v2").forEach((e) => { e.style.visibility = "hidden"; }));
      const bottom = await h.board().evaluate(() => Math.max(...[...document.querySelectorAll("li.vtb-lane")].map((e) => e.getBoundingClientRect().bottom)));
      const f = await (await h.page.$("#gsft_main")).boundingBox();
      await h.page.screenshot({ path: file, clip: { x: 0, y: f.y, width: 1312, height: Math.min(f.height, Math.ceil(bottom) + 12) } });
    } finally { await h.close(); }
  },
  // the planning queue has no "before": only the script has it
  async plan(on, file) {
    if (!on) return false;
    const h = await open(on, { width: 1312, height: 800 });
    try {
      await ready(h, on);
      await h.turnOn();
      await h.page.click("#sn-spm-plan-btn");
      const step = async (t) => h.until(() => h.board().evaluate((x) => document.querySelector(".spm-pl-title")?.value === x, t), 8000, t);
      await step("Room photos in search");
      await h.board().click("#sn-spm-plan .spm-pl-foot button:has-text('Skip')");
      while (!/Book a desk/.test(await h.board().evaluate(() => document.querySelector(".spm-pl-title")?.value || ""))) {
        await h.board().click("#sn-spm-plan .spm-pl-foot button:has-text('Skip')");
        await h.wait(400);
      }
      await h.board().fill("[aria-label='Points, work completed']", "5");
      await h.board().fill("[aria-label='Points, this story']", "3");
      await h.board().fill("#sn-spm-plan textarea", "Map and desk picker done. Double bookings move to the next sprint.");
      await h.wait(400);
      await h.page.mouse.move(2, 2);
      await h.board().evaluate(() => document.activeElement.blur());
      await (await h.board().$(".spm-pl-box")).screenshot({ path: file });
    } finally { await h.close(); }
  }
};

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  for (const [name, take] of Object.entries(pictures)) {
    if (!name.includes(only)) continue;
    for (const on of [false, true]) {
      const file = path.join(OUT, `${name}-${on ? "after" : "before"}.png`);
      if (await take(on, file) === false) continue;
      console.log(path.relative(process.cwd(), file));
    }
  }
})().catch((e) => { console.error(e); process.exit(1); });
