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

// The look of a live board and ServiceNow's own typeface
const { BOARD_CSS, FONTS, LATO, icon } = require("../lib/look");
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
const open = (withScript, viewport, settings, seed = data()) => start({ seed, settings: withScript ? settings || { cardStyle: "metric", capacity: 20 } : undefined, script: withScript, scale: 2, viewport });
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
    const db = data();
    for (const s of Object.values(db)) s.assignee = "U1";   // the window shows only your own stories
    const h = await open(on, { width: 1312, height: 800 }, undefined, db);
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
      const f = await (await h.page.$("iframe")).boundingBox();
      await h.page.screenshot({ path: file, clip: { x: 0, y: f.y, width: 1312, height: Math.min(f.height, 640) } });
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
