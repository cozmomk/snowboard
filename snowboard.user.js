// ==UserScript==
// @name         ServiceNow Sprint Plan Mode
// @name:en      SNOWboard
// @namespace    https://github.com/cozmomk/playground
// @version      3.127.0
// @description  Plan the sprint, and see and edit more on the cards and in the story view, on ServiceNow Visual Task Boards
// @match        https://*.service-now.com/*
// @match        https://*.servicenowservices.com/*
// @run-at       document-idle
// @grant        none
// @sandbox      raw
// @inject-into  page
// @updateURL    https://raw.githubusercontent.com/cozmomk/snowboard/main/snowboard.user.js
// @downloadURL  https://raw.githubusercontent.com/cozmomk/snowboard/main/snowboard.user.js
// @homepageURL  https://github.com/cozmomk/snowboard
// @license      MIT
// ==/UserScript==
// Generated from content.js: edit content.js, then rebuild this file (see README).

/*
 * SNOWboard for ServiceNow (called Sprint Plan Mode before v3.78)  v2
 * Runs in the page's MAIN world (manifest "world": "MAIN") so it can use
 * ServiceNow's own g_form API and g_ck session token. The v1 script ran in
 * the extension's isolated world, where g_form does not exist, so it could
 * only type text into the Sprint box (which ServiceNow ignores on save).
 *
 * While Sprint planning is ON, "Plan the sprint" goes through the sprint's unfinished stories one by
 * one; ⇥ on a card opens the same window at that story. Nothing is saved before Submit.
 *
 * Toggle: floating button (bottom-right), or Alt+Shift+S in any ServiceNow frame.
 */
(() => {
  // Page window: plain `window` in the extension; `unsafeWindow` if a
  // userscript manager sandboxes the script.
  const W = typeof unsafeWindow !== "undefined" ? unsafeWindow : window;
  const VERSION = "3.127.0";
  const prior = W.__snSprintPlanLoaded;  // set by any v2.x copy that ran first in this frame
  if (prior === VERSION) return;          // same version twice (extension + userscript): run once
  // Two different versions would draw over each other without end, so only one runs in a frame. From v3.109 the newest
  // does: it stops an older one, and an older one doesn't start. v3.0 to v3.108 can't be stopped: beside one of
  // those this copy steps back, and says which to remove
  const vNum = (v) => String(v).split(".").reduce((n, x) => n * 1000 + (Number(x) || 0), 0);
  const noStop = (v) => typeof v === "string" && /^3\./.test(v) && vNum(v) < vNum("3.109.0");
  if (typeof prior === "string" && vNum(prior) > vNum(VERSION)) { W.__snSprintPlanOther = VERSION; return; }
  let stopped = noStop(prior);
  if (!stopped) {
    if (typeof W.__snSprintPlanStop === "function") try { W.__snSprintPlanStop(); } catch {}
    W.__snSprintPlanLoaded = VERSION;     // makes older v2.x copies that load after us exit
  }

  // ---- Settings you may need to tweak --------------------------------------
  const CFG = {
    table: "rm_story",
    copyAction: "sysverb_copy_story",             // the same UI action's name: the planning queue runs it without opening the form
    closedStateLabels: ["closed", "complete", "closed complete"], // first match wins
    pointsField: "story_points",
    sprintField: "sprint",
    saveWaitMs: 30 * 1000,                        // a save without an answer for this long counts as lost, and is checked
    copyGuardMs: 12 * 60 * 60 * 1000,             // never copy the same story twice within 12 h
    requiredFields: ["enhancement", "theme", "product", "project"], // outlined red when empty (never blocks)
    notesField: "work_notes",                     // where your updates and comments go
    // Condensed view: only these fields stay visible on the story forms ("Show all fields" undoes it)
    condensedFields: ["number", "theme", "epic", "state", "story_points", "sprint", "product", "release",
      "assignment_group", "assigned_to", "project", "project_phase", "short_description", "description",
      "work_notes", "enhancement"],
    moveUnderDescription: ["work_notes", "enhancement"],   // brought up right under Description
    enhancementTable: "rm_enhancement",           // its short description is shown under Enhancement
    boardCards: true,                             // points badge + "Plan this story" on board cards
    boardTotals: true,                            // point totals per column, swimlane and cell (visible cards)
    noRolloverStates: /complete|closed|cancel/i,  // no ⇥ on stories in these states
    copyTitle: /^\s*copy of\b/i,                  // titles of stories made by Copy Story: no ⇥ on these
    sprintTotalAnchor: "",
    sprintCapacityField: "",
    doneStates: /complete|closed|done/i,          // capacity rings: green ("done")
    draftStates: /^\s*draft\s*$/i,                // planning queue: points not committed yet; anything else unfinished is committed
    toDoStates: /^\s*(draft|ready)\s*$/i,         // ...grey ("to do"); anything else open is blue ("doing")
    skipStates: /cancel/i,                        // ...not counted                      // rm_sprint field with the sprint's capacity in points; empty = find one (capacity, velocity…)                        // CSS selector of the board title for the sprint total; empty = find it
    planFireworks: 1 / 8,                         // planning queue: chance of a small firework (a thumbs up when cancelled) after a save with a comment (never on "No progress"; 0 = never)
    planFireworksParent: 1 / 2,                   // the same, for a finished story whose comment also went on its enhancement or epic
    journalTable: "sys_journal_field",            // work-note counts and dates (sketch card layout only)
    staleNoteDays: 30,                            // sketch layout: the work-note age turns amber after this many days
    nudgeNoteDays: 14,                            // Quiet / Metric rail: the note line turns soft amber after this many days
    freshNoteDays: 7,                             // ...and green up to this many days ("recently updated")
    notesNotExpected: /draft|ready|complete|closed|cancel/i,   // states where no work notes yet is fine (no nudge)
    relatedLimit: 10,
    cardViewRequired: ["acceptance_criteria"],    // card view: also shown in red when empty (mandatory on the story form)                             // card view, Related tab: how many other stories to list
    checklistTable: "checklist",
    checklistItemTable: "checklist_item",         // checklist item names, for the boxes' tooltips (sketch only)
    // Tiny icons on board cards when these are empty (hover: "Missing …"); same states hidden as above
    cardMissingFields: [
      { field: "enhancement", label: "Enhancement", icon: "E" },
      { field: "theme", label: "Theme", icon: "T" },
      { field: "product", label: "Product", icon: "P" }
    ]
  };

  const KEY_MODE = "sn_spm_on";
  // On/off flags of older versions (v1.0 Claude-chat extension; v2.0-2.2). Older versions
  // auto-clicked Copy Story and could loop; we keep their flags OFF so they stay idle.
  const OLD_MODE_KEYS = ["sn_vtb_sprint_plan_mode", "sn_spm_mode"];
  const OLD_BUTTON_IDS = ["sn-sprint-plan-toggle", "sn-spm-toggle"];
  const KEY_COPIED = "sn_spm_copied";        // { STRY…: timestamp } stories copied recently, all tabs
  const TAG = "[SNOWboard]";
  const log = (...a) => console.info(TAG, ...a);
  // One clear console warning per kind of problem, e.g. when ServiceNow's page structure changed
  const warned = new Set();
  // Health: every warning (and notes such as "this board shows several sprints") also goes to one
  // list shared by all frames of the tab, which the ⚙ button and panel show, so a break is
  // visible without opening the console
  const healthList = () => {
    try { return (window.top.__spmHealth = window.top.__spmHealth || []); } catch { return (window.__spmHealth = window.__spmHealth || []); }
  };
  // Each frame marks its own when its page is left (left: true): the list outlives it, and what went
  // wrong there isn't a problem on the page that comes next
  const ownReports = [];
  const report = (key, msg, level) => {
    const list = healthList(), at = list.findIndex((x) => x.key === key);
    if (at >= 0 && !list[at].left) return;
    if (at >= 0) list.splice(at, 1);
    const x = { key, msg, level, at: Date.now(), where: location.pathname, left: false };
    ownReports.push(x); list.push(x);
  };
  window.addEventListener("pagehide", (e) => { if (!e.persisted) for (const x of ownReports) x.left = true; });
  // It works again: the warning goes, and a next failure is reported anew
  const worksAgain = (key) => {
    warned.delete(key);
    const list = healthList(), at = list.findIndex((x) => x.key === key);
    if (at >= 0) list.splice(at, 1);
  };
  const problemsNow = () => healthList().filter((x) => x.level === "problem" && !x.left);
  const warnOnce = (key, msg) => {
    if (warned.has(key)) return;
    warned.add(key);
    report(key, msg, "problem");
    console.warn(TAG, `${msg} (v${VERSION}; switch the affected part off in ⚙ if it looks wrong)`);
  };
  const noteOnce = (key, msg) => {
    if (warned.has(key)) return;
    warned.add(key);
    report(key, msg, "note");
    console.info(TAG, msg);
  };
  // One feature failing must not stop the others: each runs on its own, and a failure is reported once
  const FEATURE_NAMES = { boardCards: "Board cards (badges, icons, card styles)", boardTotals: "Point totals, sprint total and capacity rings",
    plan: "The planning queue", cardView: "The story view", processForm: "Story form helpers", storyWindow: "The story form's window and the status box", toggle: "The Sprint planning button", byPerson: "As cards and By person on the Sprint Planning page", agStory: "The story view on the Sprint Planning page", pmHealth: "The bar on the project page", pmCards: "The compact cards on the project page" };
  // A part that keeps failing (5 passes in a row) is switched off until the page reloads, and what it
  // drew is taken away, so that ServiceNow's own page shows instead of a half-drawn one
  const failures = {}, partsOff = new Set(), CLEANUPS = {};   // CLEANUPS: part -> how to remove what it drew
  const safely = (name, fn) => {
    if (stopped || partsOff.has(name)) return;
    try { fn(); failures[name] = 0; } catch (err) {
      failures[name] = (failures[name] || 0) + 1;
      warnOnce(`crash-${name}`, `${FEATURE_NAMES[name] || name} stopped working: ${err && err.message}. The rest keeps running`);
      if (failures[name] < 5) return;
      partsOff.add(name);
      try { if (CLEANUPS[name]) CLEANUPS[name](); } catch {}
      warnOnce(`off-${name}`, `${FEATURE_NAMES[name] || name} kept failing, so this part is off until the page is reloaded; ServiceNow's own page is unchanged`);
    }
  };

  log(`v${VERSION} loaded in`, window === window.top ? "TOP frame" : "iframe", location.pathname);

  // ---- Older copies: switch them off and warn -------------------------------
  let oldFound = prior && prior !== VERSION ? `older v2 script (${prior === true ? "v2.0-2.2" : prior})` : "";
  const suppressOldVersions = () => {
    for (const k of OLD_MODE_KEYS) if (localStorage.getItem(k) !== "false") localStorage.setItem(k, "false");
    for (const id of OLD_BUTTON_IDS) {
      const b = document.getElementById(id);
      if (b && b.style.display !== "none") {
        b.style.setProperty("display", "none", "important");
        oldFound = oldFound || (id === "sn-sprint-plan-toggle" ? "original v1.0 extension" : "older v2 script");
      }
    }
    if (W.__snSprintPlanOther) oldFound = oldFound || `v${W.__snSprintPlanOther}`;
    if (!oldFound || !document.body || document.getElementById("sn-spm-warn")) return;
    console.warn(TAG, "Found and switched off:", oldFound);
    warnCopy(`⚠ Another copy of SNOWboard (it used to be called Sprint Plan Mode) is installed (${oldFound}). It has been switched off, ` +
      "but please remove it: chrome://extensions and the Tampermonkey dashboard should list only v" + VERSION + ".");
  };
  const warnCopy = (text) => {
    const w = document.createElement("div");
    w.id = "sn-spm-warn";
    w.style.cssText =
      "position:fixed;bottom:70px;right:24px;z-index:2147483647;max-width:360px;background:#b00020;" +
      "color:#fff;padding:10px 14px;border-radius:6px;font:600 13px Arial,sans-serif;" +
      "box-shadow:0 4px 12px rgba(0,0,0,.3)";
    w.textContent = text;
    document.body.appendChild(w);
  };
  // An older copy that can't be stopped has this frame: this one draws nothing here and says so
  const stepBack = (v) => {
    const say = () => {
      if (!document.body) { setTimeout(say, 200); return; }
      document.getElementById("sn-spm-warn")?.remove();
      warnCopy(`⚠ Two copies of SNOWboard are installed. The older one (v${v}) is running, so v${VERSION} stepped back. ` +
        "Remove the older one in chrome://extensions or the Tampermonkey dashboard, then reload the page.");
    };
    console.warn(TAG, `v${v} is running here and can't be stopped, so v${VERSION} stepped back`);
    say();
  };
  if (stopped) { stepBack(prior); return; }
  suppressOldVersions();

  // ---- State ---------------------------------------------------------------
  // The on/off setting is kept in localStorage and mirrored in a cookie, so it survives
  // if the page wipes localStorage (reported: opening a story turned the mode off).
  const COOKIE = "sn_spm_on";
  const readCookie = () => (document.cookie.match(/(?:^|;\s*)sn_spm_on=([01])/) || [])[1];
  const writeCookie = (v) => {
    document.cookie = `${COOKIE}=${v ? 1 : 0}; path=/; max-age=${60 * 60 * 24 * 30}; SameSite=Lax; Secure`;
  };
  const isOn = () => {
    const v = localStorage.getItem(KEY_MODE);
    if (v !== null) return v === "true";
    const c = readCookie();
    if (c === "1") {
      console.warn(TAG, "On/off setting was missing from localStorage (wiped by the page?); restored ON from cookie.");
      localStorage.setItem(KEY_MODE, "true");
      return true;
    }
    return false;
  };
  const setOn = (v) => { localStorage.setItem(KEY_MODE, String(v)); writeCookie(v); };

  // Diagnostics: log any change to the setting made by another page or frame
  window.addEventListener("storage", (e) => {
    if (e.key === KEY_MODE) log(`setting changed ${e.oldValue} -> ${e.newValue} by`, e.url);
    else if (e.key === null) console.warn(TAG, "localStorage was cleared by", e.url);
  });

  // Stories already copied (guards against duplicate copies, even across reloads and tabs).
  // Kept in localStorage only. Before v3.8 it was mirrored in a cookie with the story numbers,
  // which was sent to the instance with every request; that cookie is deleted here.
  if (/(?:^|;\s*)sn_spm_copied=/.test(document.cookie)) {
    document.cookie = "sn_spm_copied=; path=/; max-age=0; SameSite=Lax; Secure";
  }
  const getCopied = () => {
    try { return JSON.parse(localStorage.getItem(KEY_COPIED)) || {}; } catch { return {}; }
  };
  const markCopied = (num) => {
    const c = getCopied();
    const now = Date.now();
    for (const k of Object.keys(c)) if (now - c[k] > CFG.copyGuardMs) delete c[k];
    c[num] = now;
    localStorage.setItem(KEY_COPIED, JSON.stringify(c));
  };
  const copiedAt = (num) => {
    const t = getCopied()[num];
    return t && Date.now() - t < CFG.copyGuardMs ? t : 0;
  };

  // ---- Settings (gear next to the Sprint planning button) --------------------------
  // Saved in this browser for this ServiceNow instance (localStorage), shared by all frames.
  const KEY_SETTINGS = "sn_spm_settings";
  // Grouped by where each one shows up; the ⚙ panel shows a heading per section, in this order
  /** @type {{ section: string, key: string, label: string, def: any, hint?: string, type?: string, options?: string[][] }[]} */
  const SETTINGS = [
    { section: "cards", key: "cardStyle", type: "choice", label: "Card style", def: "none",
      hint: "Each one fills in the choices below, and you can change any of them",
      options: [["none", "The board's own cards, plus what you pick below"], ["quiet", "Quiet: a compact card, everything as text"], ["metric", "Metric rail: Quiet, with the points in a column on the right"]] },
    { section: "cards", key: "sizeBar", label: "Story size bar", hint: "The story's share of the sprint capacity, with its points", def: true },
    { section: "cards", key: "wrapTitle", label: "Wrap long titles", hint: "Show the whole card title on as many lines as it needs, instead of cutting it short with …", def: false },
    { section: "cards", key: "ageColors", label: "Highlight overdue ages", hint: "The last comment's age and the time in step turn amber when overdue; off keeps them grey", def: true },
    { section: "cards", key: "wrapNote", label: "Wrap the note", hint: "Show the latest work note on up to three lines, instead of one", def: false },
    { section: "view", key: "cvOn", label: "Restyle the card view", hint: "Off: the board's own card view, as ServiceNow shows it (also from the All fields / Board card switch in the card view's top bar)", def: true },
    { section: "view", key: "cvFacts", label: "Key facts strip", hint: "Under the card view's header: state and time in this step, points and share of the sprint, assignee, sprint (click to change it), checklist (click to go to it) and project", def: true },
    { section: "view", key: "cvDetails", label: "Story details in the card view", hint: "Every field from the card view and the story form in one place: Status, People, Planning, Classification and Acceptance criteria, each editable in place (one save per field)", def: true },
    { section: "view", key: "cvSplit", label: "Story tabs", hint: "Summary, Work notes, Field changes and Related, one at a time, with a dot on a tab that needs a look. Off: the description above one mixed activity list", def: true },
    { section: "cards", key: "rollover", label: "Plan this story (⇥)", hint: "In the card's top-right corner on hover, while Sprint planning is on: opens Plan the sprint at that story", def: true },
    { section: "lanes", key: "totals", label: "Point totals", hint: "Columns, swimlanes, and each column in a swimlane", def: true },
    { section: "lanes", key: "capacityRings", label: "Capacity rings on people", hint: "On single-sprint boards: a ring around each person's avatar in the filter bar, filled with their points (done, doing, to do) against their capacity", def: true },
    { section: "lanes", key: "sprintTotal", label: "Sprint total", hint: "On single-sprint boards (no swimlanes): stories, points and the share of the sprint capacity, beside the board's title", def: true },
    { section: "agile", key: "spPeople", label: "As cards and By person", hint: "On the Agile board's Sprint Planning page: a switch that shows each sprint's stories as cards, in your card style, or grouped by who they're assigned to, with their points against the capacity per person", def: true },
    { section: "agile", key: "spStates", label: "Points by state in the bars", hint: "By person, on the Agile board's Sprint Planning page: each capacity bar is split by state, and a click on a state shows only its stories. Off: one plain bar with how full it is, in percent", def: true },
    { section: "agile", key: "spStory", label: "Story view", hint: "On the Agile board's Sprint Planning page: a story opens in the story view, as on a board, with the same choices as Card view. Off: ServiceNow's story form", def: true },
    { section: "projects", key: "pmHealth", label: "Status, phase and state bar", hint: "Above the cards on the project page (My Projects Space): the share of the projects shown there in each status, phase or state, following the page's filter. Click one to show only its projects; picks in all three combine. Also sorts the cards by percent complete, age, budget or project manager", def: true },
    { section: "projects", key: "pmCards", label: "Compact cards", hint: "On the project page (My Projects Space): shorter cards that also show the last status report (amber after 14 days, red after 28), the cost, a Critical or High priority, active stories, and the latest work note. Point at a line for more. Off: ServiceNow's cards", def: true },
    { section: "form", key: "condensed", label: "Condensed story form", hint: "Main fields only (Show all fields still works)", def: true }
  ];
  // The planning queue's fields: [field, label, shown side by side ("each") or once for both, on by default]
  /** @type {[field: string, label: string, where: string, on?: boolean][]} */
  const PLAN_FIELDS = [["state", "State", "each", true], ["story_points", "Points", "each", true], ["sprint", "Sprint", "each", true],
    ["assigned_to", "Assigned to", "each"], ["enhancement", "Enhancement", "both"], ["epic", "Epic", "both"], ["project", "Project", "both"],
    ["theme", "Theme", "both"], ["product", "Product", "both"], ["release", "Release", "both"], ["description", "Description", "both"], ["acceptance_criteria", "Acceptance criteria", "both"]];
  SETTINGS.push(...PLAN_FIELDS.map(([f, label, , on]) => ({ section: "plan", key: `plan_${f}`, label, def: !!on })),
    { section: "plan", key: "planMine", label: "Only my own stories", hint: "Plan the sprint goes through all the stories assigned to you in the sprints on the board, also the ones it doesn't show, and its bars count only those. Off: everyone's stories on the board", def: true },
    { section: "plan", key: "planOneNote", label: "Same update on both stories", hint: "When a story is partly done, your update goes on both the completed copy and this story. Off: a box for each", def: true },
    { section: "plan", key: "planSubtract", label: "Take completed points off", hint: "When a story is partly done, the points remaining start at the story's points minus the points completed. Off: they repeat the points completed. Either way you can change them", def: true });
  const planKeysList = () => [...PLAN_FIELDS.map(([f]) => `plan_${f}`), "planOneNote", "planSubtract"];
  // What a card can show, and how: each one off, as text, as a circle or in the rail (a narrow column at
  // the card's right). Every card style has all of them: a style is a preset that fills them in
  const HOW = ["off", "text", "circle", "rail"];
  const CARD_PICKS = [
    { k: "points", label: "Points", options: HOW, hint: "Double-click to edit. Circle: the ring is the share of the sprint capacity" },
    { k: "note", label: "Last comment", options: HOW, hint: "Text: the latest work note, with its age. Circle: days since it; the ring is full after a note and empties over 14 days. Rail: the days. You can write one from each" },
    { k: "step", label: "Time in step", options: HOW, hint: "Days since the story last changed state. The ring fills over 14 days, then turns amber (not on finished stories)" },
    { k: "check", label: "Checklist", options: HOW, hint: "Items done. Text on an Original card is the board's own count. Click it to tick items" },
    { k: "labels", label: "Labels", options: HOW, hint: "The board's labels (tags). Text: their names. Circle: how many, with a slice in each one's colour. Rail: how many. Hover for the names. On an Original card, Off leaves the board's own dots" },
    { k: "project", label: "Project", options: ["off", "icon", "text", "circle", "rail"], hint: "Icon and Rail: a folder; hover for the details. Text: its name. Circle: the ring is its status colour" },
    { k: "enh", label: "Enhancement", options: ["off", "text"], hint: "Its short description, under the title" },
    { k: "desc", label: "Description", options: ["off", "text"], hint: "The start of the story's description, on one line under the title" },
    { k: "blocked", label: "Blocked", options: HOW, hint: "Only on stories marked Blocked that aren't finished. Text: the reason, under the title. Circle and Rail: a red no-entry sign; hover for the reason" },
    { k: "alert", label: "Missing fields", options: HOW, hint: "Only on cards where one of the fields below is empty. Text and Rail: its red letter. Circle: a green or red slice for each field" }
  ];
  // Each style's own choices, and the name its changes are saved under. "pills" is the layout from before
  // v3.19.0, no longer offered: it knows text and off only
  const QUIET = { points: "text", note: "text", step: "text", check: "text", labels: "text", project: "icon", enh: "text", desc: "off", blocked: "off", alert: "text" };
  const PRESETS = {
    none: { save: "og_", picks: { points: "off", note: "off", step: "off", check: "text", labels: "off", project: "off", enh: "off", desc: "off", blocked: "off", alert: "off" } },
    quiet: { save: "qt_", picks: QUIET },
    metric: { save: "mr_", picks: { ...QUIET, points: "rail", alert: "rail", project: "rail" } },
    pills: { save: "pl_", picks: { ...QUIET, step: "off", project: "text" } }
  };
  const PICKS_VERSION = 2;
  // The choices for a style: its own, then what the switches of before v3.89.0 said, then the saved ones
  const picksOf = (style, saved) => {
    const { save, picks } = PRESETS[style], out = { ...picks };
    if (style !== "none") {
      for (const [k, was] of [["points", "points"], ["enh", "enhTitle"], ["project", "projectOnCards"], ["check", "checklists"], ["alert", "missing"]]) if (saved[was] === false) out[k] = "off";
      if (style === "metric" && saved.points === false) Object.assign(out, { alert: out.alert === "off" ? "off" : "text", project: out.project === "off" ? "off" : "icon" });   // there was no rail then
    }
    for (const { k, options } of CARD_PICKS) if (options.includes(saved[save + k])) out[k] = saved[save + k];
    return out;
  };
  let settingsCache = null, settingsAt = 0;
  const settings = () => {
    if (!settingsCache || Date.now() - settingsAt > 400) {
      let /** @type {Record<string, any>} */ saved = {}, stored = null;
      try { stored = localStorage.getItem(KEY_SETTINGS); saved = JSON.parse(stored) || {}; } catch {}
      // First load (nothing saved yet): Metric rail. Anyone with saved settings keeps what they had,
      // so an update never restyles an existing board.
      if (stored === null) saved = { cardStyle: "metric" };
      // Same for the planning queue's points (v3.66.0): they repeat, as before, for anyone already using the script
      else if (saved.planSubtract === undefined) saved.planSubtract = false;
      // Card style replaced two switches in v3.19.0: "Sketch card layout" and "Quiet style". Saved
      // settings from before keep their look; "pills" (the sketch layout without the quiet style)
      // isn't offered any more but still works for anyone who had it.
      if (saved.cardStyle === undefined && saved.sketchCards !== undefined) {
        saved.cardStyle = !saved.sketchCards ? "none" : saved.quietCards === false ? "pills" : "quiet";
      }
      // Original's extras (v3.78.0) start off. Anyone who was already on that style keeps what they saw;
      // the short-lived Circles style (v3.75.0) became Original with circles.
      const circles = saved.cardStyle === "circles", on = (k, as = "text") => (saved[k] === false ? "off" : as);
      if (circles || ((saved.cardStyle || "none") === "none" && saved.og_points === undefined && !saved.picksVersion)) {
        const as = circles ? "circle" : "text", sub = saved.cxSubtitle || "enh";
        saved = { ...saved, cardStyle: "none", og_points: on("points", as), og_project: on("projectOnCards", as), og_alert: on("missing", as),
          og_note: circles ? on("cxNote", as) : "off", og_check: circles ? on("checklists", as) : "off",
          og_enh: circles && sub === "desc" ? "off" : circles ? "text" : on("enhTitle"), og_desc: circles && sub !== "enh" ? "text" : "off" };
      }
      delete saved.cxSubtitle; delete saved.cxNote;
      // Until v3.89.0 Original's checklist was "off" or "circle", and off left the board's own count there:
      // that is "text" now, and off takes it away
      if (saved.picksVersion !== PICKS_VERSION) {
        if (saved.og_check !== "circle") saved.og_check = saved.checklists === false ? "off" : "text";
        saved.picksVersion = PICKS_VERSION;
      }
      settingsCache = { capacity: 80, ...Object.fromEntries(SETTINGS.map((d) => [d.key, d.def])), ...saved };
      if (!PRESETS[settingsCache.cardStyle]) settingsCache.cardStyle = "none";
      const style = settingsCache.cardStyle;
      settingsCache.picks = picksOf(style, saved);
      settingsCache.sketchCards = style === "quiet" || style === "metric" || style === "pills";
      settingsCache.quietCards = style === "quiet" || style === "metric";
      settingsAt = Date.now();
    }
    return settingsCache;
  };
  const setSetting = (key, value) => {
    settingsCache = null;   // another frame may have saved since: never write its change back
    const { sketchCards, quietCards, picks, ...kept } = settings();   // derived from cardStyle
    const next = { ...kept, ...(typeof key === "object" ? key : { [key]: value }) };
    localStorage.setItem(KEY_SETTINGS, JSON.stringify(next));
    settingsCache = null;   // re-derive the card style flags
  };
  // How a card shows one thing: "off", "text", "icon", "circle" or "rail"
  const shown = (k) => settings().picks[k];
  const inCell = (k) => shown(k) === "circle" || shown(k) === "rail";
  // The story view leaves out what's off on the cards; Original's cards start with nothing, so there only
  // the checklist counts
  const inStory = (k) => (settings().cardStyle === "none" && k !== "check") || shown(k) !== "off";
  // The whole script off (⚙ > Script on): checked once, when a page loads, so switching reloads the
  // page and nothing of ours is left behind. Off: only a grey ⚙ to turn it back on; nothing is read.
  const KEY_OFF = "sn_spm_off";
  const OFF = (() => { try { return localStorage.getItem(KEY_OFF) === "true"; } catch { return false; } })();
  const setOff = (off) => {
    if (off) localStorage.setItem(KEY_OFF, "true"); else localStorage.removeItem(KEY_OFF);
    window.top.location.reload();
  };
  const capacity = () => Math.max(1, Number(settings().capacity) || 80);
  // Fields every story should have (red letter tags on cards where empty). Chosen in ⚙; the
  // default is CFG.cardMissingFields. Only plain field names (letters, digits, underscores).
  const FIELD_RE = /^[a-z][a-z0-9_]{0,79}$/i;
  const allCardFields = () => {
    const saved = settings().cardFields;
    const list = Array.isArray(saved) ? saved : CFG.cardMissingFields.map((m) => ({ ...m, on: true, builtIn: true }));
    return list.filter((m) => m && FIELD_RE.test(m.field || "") && String(m.icon || "").trim());
  };
  const cardFields = () => allCardFields().filter((m) => m.on !== false);

  // ---- UI helpers ----------------------------------------------------------
  // Styling follows ServiceNow's own look: Source Sans Pro, white cards, thin grey borders,
  // a coloured left edge, small pill tags and outlined buttons.
  const FONT = '"Source Sans Pro", SourceSansPro, Lato, "Helvetica Neue", Arial, sans-serif';
  const C = {
    navy: "#032d42", text: "#1d2a35", muted: "#5d6b77", border: "#c9d1d8", line: "#e6eaee",
    copy: "#2e7d32",       // green: complete, work that was done
    original: "#1565c0",   // blue: work planned
    red: "#c62828"
  };
  // ServiceNow's classic pages load Source Sans Pro's bold weights as families of their own
  // (SourceSansProSemibold, SourceSansProBold), so bold text in "SourceSansPro" gets a faint imitation.
  // This gives the family its real weights, from the same font files.
  const realBold = (doc) => {
    if (doc.getElementById("sn-spm-bold") || !doc.fonts || !doc.head) return;
    const WEIGHTS = { SourceSansProSemibold: 600, SourceSansProBold: 700 }, faces = [...doc.fonts], name = (f) => f.replace(/["']/g, "");
    if (!faces.some((f) => name(f.family) in WEIGHTS) || faces.some((f) => name(f.family) === "SourceSansPro" && /bold|[6-9]00/.test(f.weight))) return;
    const out = [];
    const walk = (sheet) => {
      let rules; try { rules = sheet.cssRules; } catch { return; }   // another site's stylesheet
      for (const r of rules || []) {
        if (r.styleSheet) walk(r.styleSheet);
        const w = r.type === 5 && WEIGHTS[name(r.style.getPropertyValue("font-family"))];   // 5: @font-face
        if (!w) continue;
        const src = r.style.getPropertyValue("src").replace(/url\((["']?)(.*?)\1\)/g, (_, q, u) => `url("${new URL(u, sheet.href || doc.baseURI).href}")`);
        out.push(`@font-face{font-family:SourceSansPro;font-weight:${w};src:${src}}`);
      }
    };
    [...doc.styleSheets].forEach(walk);
    if (!out.length) return;
    const css = doc.createElement("style");
    css.id = "sn-spm-bold";
    css.textContent = out.join("\n");
    doc.head.appendChild(css);
  };
  // ServiceNow's own colours on the Sprint Planning page, from its theme, with the ones it has now to fall back on
  const themed = (name, rgb) => `rgb(var(--now-${name},${rgb}))`;
  const SP = { text: themed("color_text--primary", "23,43,49"), bg: themed("color_background--primary", "255,255,255"), soft: themed("color_background--secondary", "243,248,249"),
    hover: themed("color_background--tertiary", "229,237,240"), line: themed("color_border--tertiary", "215,225,229"), line2: "rgb(177,195,201)", soft2: themed("color_text--secondary", "78,98,105"), link: "rgb(0,104,132)" };
  const ensureStyles = (doc = document) => {
    realBold(doc);   // first: the page's fonts may load after our stylesheet
    if (doc.getElementById("sn-spm-style")) return;
    const css = doc.createElement("style");
    css.id = "sn-spm-style";
    css.textContent = `
      .spm-ui.spm-by-switch{display:inline-flex;align-items:center;gap:12px;margin-left:16px;font-family:inherit;color:${SP.text}}
      .spm-pm-health{padding:12px 16px 16px;font-family:inherit;font-size:14px;color:${SP.text}}.spm-pm-health b{font-weight:700}
      .spm-pm-health .spm-pm-b.spm-pm-b{display:inline-flex;align-items:center;gap:6px;min-height:0;margin:0;padding:2px 4px;border:0;border-radius:4px;background:none;color:inherit;font:inherit;line-height:20px;white-space:nowrap;cursor:pointer}   /* the page has its own for buttons */
      .spm-pm-health .spm-pm-b.spm-pm-b:hover{background:${SP.hover}}.spm-pm-health .spm-pm-b.spm-pm-b:focus-visible{outline:2px solid ${SP.link};outline-offset:1px}
      .spm-pm-top{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-height:30px;margin-bottom:8px}.spm-pm-count{margin:0 4px 0 16px}.spm-pm-sort{display:flex;align-items:center;gap:8px;margin-left:auto}
      .spm-pm-by{display:inline-flex;border:1px solid ${SP.line2};border-radius:6px;overflow:hidden}
      .spm-pm-health .spm-pm-by .spm-pm-b.spm-pm-b{padding:4px 12px;border-radius:0;font-weight:600;color:${SP.link}}.spm-pm-health .spm-pm-by .spm-pm-b.spm-pm-b:focus-visible{outline-offset:-3px}
      .spm-pm-health .spm-pm-by .spm-pm-b[aria-pressed=true]{background:${SP.link};color:${SP.bg}}.spm-pm-health .spm-pm-by .spm-pm-b[aria-pressed=true]:focus-visible{outline-color:${SP.bg}}
      .spm-pm-health .spm-pm-tag.spm-pm-b{padding:2px 8px;border-radius:12px;background:${SP.hover};font-size:13px}.spm-pm-health .spm-pm-tag.spm-pm-b:hover{background:${SP.line}}
      .spm-pm-health .spm-pm-all.spm-pm-b{color:${SP.link}}
      .spm-pm-keys{display:flex;flex-wrap:wrap;align-items:center;gap:4px 16px;margin:0 0 8px -4px}.spm-pm-keys > .spm-by-dim{opacity:.65}.spm-pm-hidden{display:none !important}
      #sn-pm-home .home-cards .card.spm-pm-on{height:auto;min-height:100%;box-sizing:border-box}#sn-pm-home .home-cards .card.spm-pm-on > :not(.spm-pm-card){display:none !important}.pm-home-card-wrpr .sn-tile.spm-pm-tile{height:calc(100% - 20px);min-height:0}
      #sn-pm-home .home-cards .card.spm-pm-on.spm-pm-nost{border-top:4px solid #a9b7c1}
      .spm-pm-card{box-sizing:border-box;width:100%;padding:12px 16px;display:flex;flex-direction:column;gap:8px;font-family:inherit;font-size:13px;line-height:20px;color:${SP.text};text-align:left}
      #sn-pm-home .spm-pm-card *{line-height:20px}#sn-pm-home .spm-pm-card .spm-pm-meta *,#sn-pm-home .spm-pm-card .spm-pm-done *{line-height:18px}   /* the page has its own per tag */
      .spm-pm-card b{font-weight:600}.spm-pm-card .spm-pm-soft{color:${SP.soft2}}
      .spm-pm-head{display:flex;align-items:flex-start;gap:8px;min-height:28px}.spm-pm-name{flex:1;min-width:0;margin:0;padding-top:4px;font-size:14px;font-weight:700;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere}
      .spm-pm-head .spm-pm-pill{margin-top:4px}
      .spm-pm-who{flex:none;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;overflow:hidden;background:${SP.hover};font-size:11px;font-weight:700}
      .spm-pm-who img{width:100%;height:100%;object-fit:cover}.spm-pm-who.spm-pm-nobody{box-sizing:border-box;border:1px dashed ${SP.line2};background:none}
      .spm-pm-meta{display:flex;flex-wrap:wrap;justify-content:space-between;gap:0 8px;line-height:18px;color:${SP.soft2}}.spm-pm-meta b{color:${SP.text}}
      .spm-pm-done{display:flex;align-items:center;gap:8px;line-height:18px}.spm-pm-done > span{flex:1;height:6px;border-radius:3px;overflow:hidden;background:${SP.hover}}.spm-pm-done i{display:block;height:100%;background:${SP.link}}.spm-pm-done b{font-weight:700;min-width:32px;text-align:right}
      .spm-pm-line{display:flex;gap:8px;margin:-2px -8px;padding:0 8px;border-radius:4px}.spm-pm-line > .spm-pm-soft:first-child{flex:none;width:76px}.spm-pm-line:hover,.spm-pm-line:focus-visible{background:${SP.soft}}
      .spm-pm-line > span:last-child:not(.spm-pm-write),.spm-pm-counts > span:not(.spm-pm-write){display:flex;flex-wrap:wrap;gap:4px 6px;min-width:0}.spm-pm-notes:empty{display:none}.spm-pm-noteline{display:flex;align-items:center;gap:8px}.spm-pm-line.spm-pm-note{flex:0 1 auto;min-width:0;margin:0 0 0 -8px}
      .spm-pm-write{flex:none;display:inline-flex;align-items:center;margin-left:auto;padding:2px 3px;border-radius:4px;color:${SP.soft2};opacity:.6;cursor:pointer}.spm-pm-write:hover,.spm-pm-write:focus-visible,.spm-sk-writing .spm-pm-write{opacity:1;color:${SP.link};background:${SP.hover}}
      #sn-pm-home .spm-pm-card .spm-sk-composer{margin:8px 0 0;gap:8px;cursor:auto}#sn-pm-home .spm-pm-card .spm-sk-composer textarea{box-sizing:border-box;min-height:64px;padding:4px 8px;border-radius:4px;color:${SP.text}}
      #sn-pm-home .spm-pm-card button.spm-sk-compbtn{min-height:0;margin:0;padding:2px 12px;border:1px solid ${SP.line2};border-radius:4px;background:none;color:${SP.text};font-size:13px;font-weight:600}#sn-pm-home .spm-pm-card button.spm-sk-compsave{border-color:${SP.link};background:${SP.link};color:${SP.bg}}
      .spm-pm-note > .spm-pm-soft{flex:none}.spm-pm-line.spm-pm-note > .spm-pm-quote{display:block;flex:0 1 auto;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.spm-pm-line.spm-pm-counts{margin:0 -8px}.spm-pm-line.spm-pm-counts:hover{background:none}.spm-pm-counts .spm-pm-pill:hover{filter:brightness(.95)}
      .spm-pm-pill{flex:none;padding:0 8px;border-radius:10px;font-size:13px;line-height:20px;font-weight:600;white-space:nowrap;background:${SP.hover};color:${SP.text}}
      .spm-pm-pill.spm-pm-amber{background:#fff1cc;color:#6b4700}.spm-pm-pill.spm-pm-red{background:#fde3e3;color:#a11212}.spm-pm-pill.spm-pm-top1{background:${SP.text};color:${SP.bg}}
      .spm-pm-row{display:flex;justify-content:space-between;gap:16px}.spm-pm-row > :last-child{flex:none}.spm-pm-more{margin-top:4px}
      .spm-pm-keys i{width:10px;height:10px;border-radius:2px;flex:none}
      .spm-pm-bar{display:flex;gap:2px;height:18px;border-radius:3px;overflow:hidden}.spm-pm-bar > span{min-width:3px;cursor:pointer}.spm-pm-bar > span:hover{filter:brightness(1.08)}
      .spm-by-switch > div{display:inline-flex;border:1px solid ${SP.line2};border-radius:6px;overflow:hidden}
      .spm-by-switch button{font-family:inherit;font-size:14px;font-weight:700;color:${SP.link};background:${SP.bg};border:0;height:30px;padding:0 12px;cursor:pointer;white-space:nowrap}
      .spm-by-switch button[aria-pressed=true]{background:${SP.link};color:${SP.bg}}
      .spm-by-switch .spm-by-all{padding:0;background:none;font-weight:400}.spm-by-switch .spm-by-all:hover{text-decoration:underline}
      .spm-by-switch button:focus-visible,.spm-by-who:focus-visible{outline:2px solid ${SP.link};outline-offset:-2px}
      .spm-by-on .sn-ag-table{display:none !important}
      .spm-ui.spm-by{font-family:inherit;font-size:14px;color:${SP.text};background:${SP.bg};overflow-x:auto}
      .spm-by-who,.spm-by-story,.spm-by-note,.spm-by-head{min-width:var(--spm-by-min,800px)}
      .spm-by-who,.spm-by-story,.spm-by-note{border:0;border-top:1px solid ${SP.line};font-size:14px;text-align:left}
      .spm-by-who{display:grid;grid-template-columns:12px 28px minmax(130px,1.2fr) 80px minmax(140px,2fr) 90px minmax(170px,1.2fr);align-items:center;gap:12px;width:100%;min-height:44px;padding:4px 16px;
        font-family:inherit;color:inherit;background:${SP.soft};cursor:pointer}
      .spm-by-who:hover{background:${SP.hover}}
      .spm-by-face{width:28px;height:28px;border-radius:50%;color:#fff;font-size:11px;font-weight:600;display:flex;align-items:center;justify-content:center}
      .spm-by-name{font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      button.spm-by-who.spm-by-who{padding:4px 16px;margin:0}   /* the page has its own for buttons */
      /* a piece per state; its points sit on a second, hidden line when it's too narrow for them */
      .spm-by-bar{position:relative;display:flex;gap:2px;height:18px;border-radius:3px;background:${SP.line}}.spm-by-bar.spm-none{background:none}
      .spm-by-piece{flex:0 1 auto;min-width:3px;height:100%;overflow:hidden;display:flex;flex-wrap:wrap;justify-content:center;font-size:11px;font-weight:700;line-height:18px;cursor:pointer}.spm-by-piece::before{content:"";width:0;height:100%}
      .spm-by-piece > span{padding:0 3px;white-space:nowrap}.spm-by-piece:hover{filter:brightness(1.12)}
      .spm-by-piece:first-child{border-radius:3px 0 0 3px}.spm-by-piece.spm-end{border-radius:0 3px 3px 0}.spm-by-piece.spm-end:first-child{border-radius:3px}
      .spm-by-fill{height:100%;border-radius:3px;background:rgb(var(--now-color--primary-1,0,128,163));color:#fff;text-align:center}.spm-by-fill.spm-over{background:${C.red}}.spm-by-pct{padding:0 4px;font-size:11px;font-weight:700;line-height:18px}
      .spm-by-cap{position:absolute;top:-4px;bottom:-4px;width:2px;margin-left:-1px;background:${C.red};box-shadow:0 0 0 1px ${SP.bg};pointer-events:none}
      /* the sprint's own bar, in ServiceNow's header row. As a size container it asks for no width itself, so it only takes what's free there; 1000, as the dates beside it grow too */
      .spm-by-top{container-type:inline-size;flex:1000 1 0;min-width:0;align-self:center;font-family:inherit;font-size:14px;color:${SP.text}}
      .spm-by-top > div{display:flex;align-items:center;gap:12px;padding:0 24px;white-space:nowrap}.spm-by-top .spm-by-bar{flex:1 1 0;min-width:0;background:${SP.bg}}.spm-by-top b{font-weight:700}
      .spm-by-top .spm-by-piece:focus-visible{outline:2px solid ${SP.link};outline-offset:1px}
      @container (max-width:470px){.spm-by-top .spm-by-stories{display:none}}
      @container (max-width:310px){.spm-by-top .spm-by-of{display:none}}
      @container (max-width:140px){.spm-by-top > div{display:none}}
      .spm-by-keyrow{display:flex;align-items:center;gap:6px}.spm-by-keyrow i{width:10px;height:10px;border-radius:2px;flex:none}.spm-by-keyrow span:last-child{margin-left:auto;padding-left:16px}.spm-by-keyrow.spm-now{font-weight:700}
      button.spm-by-clear.spm-by-clear{border:0;min-height:0;margin:0 0 0 12px;padding:0;background:none;color:${SP.link};font:inherit;font-size:13px;cursor:pointer}button.spm-by-clear:hover{text-decoration:underline}
      .spm-by-dim{opacity:.3}
      .spm-by-sum{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.spm-by-sum b{font-size:20px;font-weight:700}
      .spm-by-flag{font-size:13px;font-weight:600;color:#7a4300}.spm-by-flag.spm-over{color:${C.red}}
      .spm-by-story{display:grid;grid-template-columns:var(--spm-by-cols);align-items:center;gap:12px;padding:7px 16px 7px 56px;background:${SP.bg}}
      .spm-by-head{display:grid;grid-template-columns:var(--spm-by-cols);align-items:center;gap:12px;padding:4px 16px 4px 56px;border-top:1px solid ${SP.line}}
      .spm-by-head > span{font-size:13px;font-weight:700}
      .spm-by-head button{justify-self:start;max-width:100%;border:0;padding:2px 0;background:none;color:inherit;font:inherit;font-size:13px;font-weight:700;white-space:nowrap;cursor:pointer}
      .spm-by-head button:hover{text-decoration:underline}.spm-by-head button:focus-visible{outline:2px solid ${SP.link};outline-offset:2px}
      .spm-by-head .spm-by-cog{max-width:none;margin-left:-4px;font-size:20px;line-height:1;font-weight:400;color:${SP.link}}.spm-by-head .spm-by-cog:hover{text-decoration:none;color:${SP.text}}
      .spm-by-untitled{font-style:italic}
      .spm-by-story[draggable=true]{cursor:grab}.spm-by-story[draggable=true]:hover{background:${SP.soft}}
      .spm-by-held,.spm-by-saving{opacity:.45}
      .spm-by-group.spm-by-drop{box-shadow:inset 0 0 0 2px ${SP.link}}.spm-by-group.spm-by-drop > *{background:color-mix(in srgb,${SP.link} 10%,${SP.bg})}
      .spm-by-story.spm-by-above{box-shadow:inset 0 2px 0 ${SP.link}}.spm-by-story.spm-by-below{box-shadow:inset 0 -2px 0 ${SP.link}}
      .sn-ag-table th[aria-sort]{cursor:pointer}.sn-ag-table th[aria-sort]:hover span{text-decoration:underline}.sn-ag-table th[aria-sort]:focus-visible{outline:2px solid ${SP.link};outline-offset:-2px}
      .sn-ag-table th[aria-sort=ascending]::after{content:" ▲"}.sn-ag-table th[aria-sort=descending]::after{content:" ▼"}
      .spm-ag-box{font-size:14px;color:${SP.text};background:${SP.soft}}
      .spm-ag-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(280px,100%),1fr));gap:8px;margin:0;padding:12px 16px;list-style:none}
      :where(.spm-ag-cards) .vtb-card{position:relative;box-sizing:border-box;min-width:0;margin:0;padding:8px 12px;overflow:hidden;list-style:none;background:${SP.bg};border:1px solid ${SP.line};border-radius:4px;font-size:14px;line-height:1.35;cursor:pointer}
      :where(.spm-ag-cards) .vtb-card:hover{border-color:${SP.line2}}
      :where(.spm-ag-cards) .sn-card-component_headline{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      :where(.spm-ag-cards) .vtb-card-component-meta-wrapper{display:flex;align-items:center;gap:8px;margin-top:8px;font-size:13px}
      :where(.spm-ag-cards) .avatar{display:flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:50%;color:#fff;font-size:14px;font-weight:600;overflow:hidden}
      .spm-ag-cards .avatar-container .avatar .sub-avatar{display:flex;align-items:center;justify-content:center;width:100%;height:100%;background:inherit;font-size:11px;line-height:1}
      .spm-ag-cards .vtb-card .avatar-container{width:24px;height:24px;min-width:0;padding:0;border:0}
      :where(.spm-ag-cards) .vtb-checklist-compact:not([hidden]){display:flex;align-items:center;gap:4px}
      :where(.spm-ag-cards) .vtb-card-component_meta_last{margin-left:auto;text-align:right}
      :where(.spm-ag-cards) .open-record-button{display:block;color:${SP.link}}
      li.vtb-card.spm-ag-card.spm-ag-card :is(.spm-sk-addck[data-on],.spm-sk-addck,.spm-sk-ckfoot){display:none !important}
      .spm-ag-card.spm-by-above{box-shadow:-4px 0 0 ${SP.link}}.spm-ag-card.spm-by-below{box-shadow:4px 0 0 ${SP.link}}
      .panel.spm-by-drop > *{box-shadow:0 0 0 2px ${SP.link}}
      #sn-spm-by-toasts{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:2147483600;display:flex;flex-direction:column;align-items:center;gap:8px;width:max-content;max-width:min(640px,90vw)}
      body:has(#sn-spm-plan) #sn-spm-by-toasts{z-index:2147482999}
      .spm-by-toast{display:flex;align-items:center;gap:16px;
        padding:8px 12px;border-radius:4px;background:${C.navy};color:#fff;font-size:14px;box-shadow:0 4px 14px rgba(3,45,66,.3)}
      #sn-spm-by-toasts .spm-bad{background:${C.red}}
      #sn-spm-by-toasts button{border:0;background:none;padding:4px;color:#fff;font:inherit;font-weight:600;cursor:pointer}#sn-spm-by-toasts button:hover{text-decoration:underline}
      /* This page styles buttons more strongly than a class does */
      #sn-spm-by-note{position:fixed;z-index:2147483500;width:min(440px,calc(100vw - 16px));box-sizing:border-box;padding:12px;border:1px solid ${C.border};border-radius:4px;background:#fff;color:${C.text};font-family:${FONT};box-shadow:0 4px 14px rgba(3,45,66,.3)}
      #sn-spm-by-note .spm-sk-composer{margin:0;gap:8px}#sn-spm-by-note b{font-weight:600}#sn-spm-by-note textarea{min-height:76px;box-sizing:border-box}
      #sn-spm-by-note .spm-sk-compbtn{min-width:0;min-height:0;height:28px;margin:0;padding:0 12px;border:1px solid color-mix(in srgb,currentColor 25%,transparent);border-radius:4px;background:none;color:inherit;font:inherit;font-size:13px}
      #sn-spm-by-note .spm-sk-compsave{background:${C.original};border-color:${C.original};color:#fff}
      #sn-spm-by-note .spm-by-also{display:flex;align-items:center;gap:6px;margin:0;font-size:13px;font-weight:400;cursor:pointer}#sn-spm-by-note .spm-by-also input{flex:none;width:auto;height:auto;margin:0}
      #sn-spm-by-note .spm-by-also > span{display:flex;min-width:0;white-space:pre}#sn-spm-by-note .spm-by-also span span{flex:none}#sn-spm-by-note .spm-by-also a{min-width:0;overflow:clip;text-overflow:ellipsis;color:${C.original}}
      .spm-by-story a{color:${SP.link}}
      .spm-by-text,.spm-by-head > *{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .spm-by-pts,.spm-by-none{justify-self:start;min-width:26px;text-align:center;border-radius:10px;padding:0 8px;font-size:13px;font-weight:700;line-height:18px;background:${SP.link};color:#fff}
      .spm-by-number{position:relative}
      button.spm-by-go.spm-by-go{position:absolute;top:50%;left:min(100px,calc(100% - 24px));transform:translateY(-50%);width:24px;height:22px;padding:0;display:inline-flex;align-items:center;justify-content:center;
        border:1px solid ${SP.link};border-radius:6px;background:${SP.bg};color:${SP.link};font:600 13px/1 ${FONT};cursor:pointer;opacity:0;transition:opacity .12s}
      .sn-ag-table button.spm-by-go.spm-by-go{left:min(110px,calc(100% - 24px))}
      :is(.spm-by-story,.sn-ag-table tr):is(:hover,:focus-within) .spm-by-go.spm-by-go.spm-by-go,.sn-ag-table tr:focus .spm-by-go.spm-by-go.spm-by-go{opacity:1}
      button.spm-by-go.spm-by-go:hover{background:${SP.link};color:${SP.bg}}.spm-by-go:focus-visible{outline:2px solid ${SP.link};outline-offset:2px}
      .spm-by-num{justify-self:start;border-radius:10px;cursor:pointer}.spm-by-num > span{display:block;width:max-content}
      .spm-by-num:hover .spm-by-pts{box-shadow:0 0 0 2px color-mix(in srgb,${SP.link} 28%,transparent)}.spm-by-num:hover .spm-by-none{text-decoration:underline}
      .spm-by-can{min-width:0;border-radius:4px}span.spm-by-can{min-height:20px}span.spm-by-can > .spm-by-text{display:block;min-height:20px}
      .spm-by-can:hover:not(.spm-by-editing){background:color-mix(in srgb,currentColor 5%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,currentColor 28%,transparent)}
      .spm-by-can.spm-by-editing{overflow:visible !important}
      .spm-by-pick{--spm-cv-accent:${SP.link};position:relative;z-index:6;display:block;width:max(100%,170px);margin:-3px 0;font-size:13px;white-space:normal;color:${SP.text}}.spm-by-pick .spm-uv-editor{margin:0}
      /* ServiceNow's lists lay out every div and span in a cell their own way */
      .spm-by-pick{max-width:none !important;overflow:visible !important}.spm-by-pick div:not([hidden],:empty){display:block !important;max-width:none !important}
      .spm-by-pick .spm-uv-opts{position:fixed;left:auto;right:auto;top:auto;width:240px;z-index:1000}.spm-by-pick .spm-uv-opts{translate:var(--spm-by-x,0) 0}.spm-by-pick.spm-by-up .spm-uv-opts{transform:translateY(calc(-100% - 28px))}
      .spm-by-pick button.spm-uv-look{width:auto;min-width:0;height:20px;min-height:0;border:0;background:none}
      .spm-by-num:focus-visible{outline:2px solid ${SP.link};outline-offset:2px}.spm-by-num.spm-by-editing{outline:0}
      .spm-by-editing > :not(.spm-by-edit){display:none !important}
      input.spm-by-edit{box-sizing:border-box;display:block;width:100%;min-width:56px;height:22px;margin:-2px 0;padding:0 4px;border:1px solid ${SP.link};border-radius:4px;box-shadow:0 0 0 2px color-mix(in srgb,${SP.link} 25%,transparent);background:#fff;color:${SP.text};font:inherit;font-size:13px;font-weight:700}
      .spm-by-none{padding:0;border-radius:0;background:none;font-weight:600;color:#7a4300;white-space:nowrap}
      .spm-by-note{padding:8px 16px;font-size:13px}
      .sn-spm-missing{outline:2px solid ${C.red} !important;outline-offset:1px;background-color:#fdecea !important}
      .spm-ui{font-family:${FONT};font-size:13px;color:${C.text};line-height:1.35;box-sizing:border-box}
      .spm-ui *{box-sizing:border-box}
      .spm-ui.spm-card-tools,.spm-ui.spm-total,.spm-ui.spm-card-sub{font-size:inherit;font-family:inherit;line-height:inherit;color:inherit}
      li.vtb-card.spm-pos{position:relative}li.vtb-card > .spm-roll{opacity:0;transition:opacity .12s}
      li.vtb-card:hover > .spm-roll,li.vtb-card:focus-within > .spm-roll{opacity:.9}
      li.vtb-card.spm-sketch .sn-card-component_summary,li.vtb-card.spm-sketch .sn-card-component_records,
      li.vtb-card.spm-sketch .sn-card-component_checklist,li.vtb-card.spm-sketch .vtb-compact-sla-checklist,
      li.vtb-card.spm-sketch .vtb-card-component_meta_last,li.vtb-card.spm-sketch .sn-card-component_labels{display:none !important}
      li.vtb-card.spm-sketch.spm-sk-tabbed:not(.spm-quiet){padding-top:1.45em !important}
      li.vtb-card.spm-sketch .vtb-card-header-wrapper{display:flex !important;align-items:baseline;gap:.4em;padding-right:1.7em}
      li.vtb-card.spm-sketch .vtb-card-header-wrapper > .sn-card-component_headline{flex:1 1 auto;min-width:0}
      li.vtb-card.spm-sketch .vtb-card-component-meta-wrapper{display:flex !important;flex-direction:row !important;
        flex-wrap:nowrap !important;align-items:stretch !important;gap:.5em;min-width:0}
      li.vtb-card.spm-sketch .vtb-card-assignees-meta{display:flex !important;align-items:center;flex:0 0 auto;float:none !important;margin:0 !important}
      li.vtb-card.spm-sketch.spm-sk-avatar .vtb-card-assignees-meta{border:1px solid color-mix(in srgb,currentColor 25%,transparent);
        border-right:0;border-radius:1em 0 0 1em;padding:0 1px 0 0;margin-right:-.4em !important}
      li.vtb-card.spm-sketch .vtb-card-assignees-meta .avatar-container{width:auto !important;height:auto !important;min-width:0 !important;
        min-height:0 !important;padding:0 !important;margin:0 !important;display:flex !important;align-items:center;justify-content:center;line-height:1}
      li.vtb-card.spm-sketch .vtb-card-assignees-meta .avatar{margin:0 !important;padding:0 !important;display:flex !important;align-items:center;justify-content:center;width:1.55em !important;height:1.55em !important;min-width:0 !important;
        line-height:1.55em !important;background-size:cover !important}
      li.vtb-card.spm-sketch .vtb-card-assignees-meta .avatar > *{width:100% !important;height:100% !important;margin:0 !important;
        background-size:cover !important;background-position:center !important;display:flex;align-items:center;justify-content:center}
      li.vtb-card.spm-sketch .vtb-card-assignees-meta .avatar img{width:100% !important;height:100% !important;object-fit:cover;border-radius:50%}
      li.vtb-card.spm-sketch .vtb-card-assignees-meta .sub-avatar span{font-size:11px !important;line-height:1}
      li.vtb-card.spm-sketch.spm-sk-avatar .spm-sk-pts{border-left:0 !important;border-radius:0 1em 1em 0 !important}
      li.vtb-card.spm-sketch > .spm-roll{opacity:1 !important;top:6px !important;right:14px !important;width:24px;height:24px;
        display:flex !important;align-items:center;justify-content:center;box-sizing:border-box !important;font-size:13px !important;
        padding:0 !important;border:0 !important;border-radius:6px !important;text-align:center;
        background:color-mix(in srgb,currentColor 12%,transparent) !important;line-height:1}
      /* ⇥: 14px in from the card's right edge (clear of a column's hover scrollbar), and a click area
         6px larger than the button on every side but the scrollbar's */
      li.vtb-card > .spm-roll::after{content:"";position:absolute;top:-6px;bottom:-6px;left:-6px;right:-2px}
      /* Quiet style (prototype): type and spacing instead of pills; colour only for exceptions */
      li.vtb-card.spm-quiet .vtb-card-component-meta-wrapper{align-items:center !important;gap:.65em}
      li.vtb-card.spm-quiet .spm-sk-foot{gap:.65em;font-size:13px;color:color-mix(in srgb,currentColor 78%,transparent)}
      li.vtb-card.spm-quiet.spm-sk-avatar .vtb-card-assignees-meta{border:0 !important;margin-right:0 !important;padding:0 !important}
      li.vtb-card.spm-quiet .spm-sk-pts{border:0 !important;border-radius:0 !important;padding:0 !important;min-width:0 !important;align-self:center !important}
      li.vtb-card.spm-quiet .spm-sk-pts .spm-n{font-weight:700}
      li.vtb-card.spm-quiet .spm-sk-prog[data-on="1"]{border:0 !important;border-left:1px solid color-mix(in srgb,currentColor 22%,transparent) !important;
        border-radius:0 !important;padding:0 0 0 .65em !important;align-self:center !important;background:none !important;gap:.25em}
      li.vtb-card.spm-quiet .spm-sk-prog[data-on="1"]{display:inline-flex !important}
      .spm-sk-noterow{display:flex;align-items:center;gap:.45em;margin:.35em -.4em 0;padding:.15em .4em;border-radius:.3em;cursor:pointer;min-width:0;font-size:13px}
      .spm-sk-noterow:hover,.spm-sk-noterow:focus-visible{background:color-mix(in srgb, currentColor 8%, transparent);outline:none}
      .spm-sk-noterow .spm-sk-notetext{flex:1;min-width:0;display:flex;align-items:baseline;white-space:nowrap;color:color-mix(in srgb, currentColor 62%, transparent)}
      .spm-sk-noterow .spm-sk-noteq{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis}
      .spm-sk-noterow .spm-sk-notewho{flex:0 0 auto;white-space:nowrap;margin-left:.3em;font-size:inherit;color:color-mix(in srgb, currentColor 75%, transparent)}.spm-sk-noterow .spm-sk-notewho:empty{display:none}
      .spm-sk-noterow .spm-sk-chip{flex:0 0 auto;font-size:11px;font-weight:600;border-radius:.7em;padding:0 .45em;line-height:1.45;
        background:color-mix(in srgb, currentColor 9%, transparent);opacity:.85;font-variant-numeric:tabular-nums}
      .spm-sk-noterow .spm-sk-noteicon{flex:0 0 auto;display:inline-flex;color:color-mix(in srgb, currentColor 45%, transparent);visibility:hidden;
        border-radius:.25em;padding:1px;margin:-1px;cursor:pointer;outline:none}
      .spm-sk-noterow:hover .spm-sk-noteicon,.spm-sk-noterow:focus-within .spm-sk-noteicon,.spm-sk-noterow.spm-sk-due .spm-sk-noteicon,
        .spm-sk-notebox.spm-sk-writing .spm-sk-noteicon{visibility:visible}
      .spm-sk-noterow .spm-sk-noteicon:hover,.spm-sk-noterow .spm-sk-noteicon:focus-visible,.spm-sk-notebox.spm-sk-writing .spm-sk-noteicon{color:${C.original};background:color-mix(in srgb, ${C.original} 12%, transparent)}
      .spm-sk-noterow.spm-sk-due .spm-sk-chip{background:color-mix(in srgb, rgb(var(--spm-warn)) 26%, transparent);color:color-mix(in srgb, rgb(var(--spm-warn)) 45%, currentColor);opacity:1}
      .spm-sk-noterow.spm-sk-empty .spm-sk-notetext{color:color-mix(in srgb, currentColor 50%, transparent)}
      /* Original with something in its footer: the avatar, the short text, then the circles at the right on every
         card, and the board's number and time beside them or on one line below */
      li.vtb-card.spm-orig.spm-own-check .vtb-card-component-meta-wrapper{margin-top:8px !important;display:flex !important;flex-direction:row !important;flex-wrap:wrap !important;align-items:center !important;gap:4px 8px}
      li.vtb-card.spm-orig.spm-own-check .vtb-card-component-meta-wrapper > *{margin-top:0 !important}
      li.vtb-card.spm-orig.spm-own-check .vtb-compact-sla-checklist{flex:0 1 auto;width:auto !important;min-width:0;padding-left:4px !important}
      li.vtb-card.spm-orig.spm-own-check .vtb-compact-sla-checklist:not(:has(> :not(.vtb-checklist-compact,.ng-hide))){display:none !important}
      li.vtb-card.spm-orig.spm-own-check .vtb-card-component_meta_last{order:2;flex:0 0 auto;width:auto !important;margin-left:auto !important;float:none !important}
      li.vtb-card.spm-orig.spm-num-below .vtb-card-component_meta_last{flex-direction:row !important;align-items:center;flex:1 0 100%;display:flex !important;justify-content:flex-end;gap:8px}
      li.vtb-card.spm-orig.spm-num-below .vtb-card-component_meta_last > *{width:auto !important;flex:0 0 auto}
      li.vtb-card.spm-note-cell .spm-sk-noterow{display:none}
      li.vtb-card.spm-own-check :is(.vtb-checklist-compact,.sn-card-component_checklist){display:none !important}
      li.vtb-card.spm-orig .spm-card-tools{flex:0 1 auto;min-width:0;flex-wrap:wrap;gap:4px 8px;font-size:13px;line-height:19px}
      /* more text than one line holds: it goes on beside the avatar, which stays level with the first line */
      li.vtb-card.spm-facts-wrap .spm-card-tools{flex:1 1 0}li.vtb-card.spm-num-below:not(.spm-facts-wrap) .spm-card-tools{max-width:calc(100% - 40px)}
      li.vtb-card.spm-orig.spm-facts-wrap .vtb-card-component-meta-wrapper{align-items:flex-start !important}li.vtb-card.spm-facts-wrap .spm-card-tools{padding-top:2px}
      .spm-ck-text{display:inline-flex;align-items:center;gap:4px;font-weight:600;white-space:nowrap;cursor:pointer;border-radius:3px;outline:none}.spm-ck-text:empty{display:none}
      .spm-ck-text:hover{text-decoration:underline}.spm-ck-text:focus-visible{outline:2px solid #278efc;outline-offset:1px}
      /* the circles share the text's line, and wrap to one of their own only on a card where they don't fit */
      li.vtb-card.spm-cx-on .vtb-card-component-meta-wrapper{flex-wrap:wrap !important}
      li.vtb-card.spm-cx-below .spm-cx-row:not([hidden]){flex:1 0 100%}
      li.vtb-card.spm-cx-on .spm-sk-foot > .spm-sk-addck{order:1}
      li.vtb-card.spm-cx-on .spm-sk-foot > :is(.spm-sk-misstext,.spm-sk-projicon){margin-left:0 !important}
      li.vtb-card.spm-orig .spm-sk-notebox{clear:both;margin-top:8px}
      li.vtb-card.spm-note-cell .spm-sk-notebox:not(.spm-sk-writing){margin:0}
      .spm-cx-row[hidden]{display:none}.spm-cx-row:not([hidden]){display:flex;flex-wrap:wrap;justify-content:flex-end;gap:6px;margin-left:auto;order:1}.spm-cx-row:not([hidden]):has(> :nth-child(8)):not(:has(> [hidden])){gap:6px 3px}
      .spm-cx{--spm-ok:var(--now-color_alert--positive-2, 46, 125, 50);position:relative;flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:50%;
        cursor:pointer;outline:none;font-size:11px;font-weight:600;line-height:1;font-variant-numeric:tabular-nums}.spm-cx[hidden]{display:none}
      .spm-cx[data-k="points"]{cursor:text;font-size:13px}.spm-cx .spm-u{display:none}.spm-cx .spm-n{font-weight:700}
      .spm-cx:not([data-k="points"]):hover{background:color-mix(in srgb, currentColor 8%, transparent)}.spm-cx:focus-visible{outline:2px solid #278efc;outline-offset:1px}
      .spm-cx-ring{position:absolute;inset:0;width:100%;height:100%;transform:rotate(-90deg);pointer-events:none}
      .spm-cx-ring circle{fill:none;stroke-width:3;stroke:color-mix(in srgb, currentColor 16%, transparent);transition:stroke-dasharray .6s ease-out}
      .spm-cx-ring circle[data-tone="ok"]{stroke:rgb(var(--spm-ok))}.spm-cx-ring circle[data-tone="warn"]{stroke:rgb(var(--spm-warn))}
      .spm-cx-ring circle[data-tone="crit"]{stroke:rgb(var(--spm-crit))}.spm-cx-ring circle[data-tone="plain"]{stroke:color-mix(in srgb, currentColor 60%, transparent)}
      .spm-cx[data-tone="warn"] .spm-cx-ring circle:first-child{stroke:rgb(var(--spm-warn))}
      .spm-cx-icon{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;fill:currentColor;stroke:currentColor;stroke-width:2;stroke-linejoin:round;opacity:.14}
      .spm-cx[data-tone="crit"] .spm-cx-icon{color:rgb(var(--spm-crit))}.spm-cx[data-tone="warn"] .spm-cx-icon{color:rgb(var(--spm-warn));opacity:.24}
      .spm-cx-mid{position:relative;display:inline-flex}.spm-cx[data-k="points"] .spm-cx-mid{min-width:24px;min-height:24px;align-items:center;justify-content:center}
      .spm-cx[data-tone="crit"] .spm-cx-mid{color:color-mix(in srgb, rgb(var(--spm-crit)) 80%, currentColor);font-weight:700}
      .spm-cx[data-tone="warn"] .spm-cx-mid{color:color-mix(in srgb, rgb(var(--spm-warn)) 30%, currentColor)}.spm-cx[data-tone="ok"] .spm-cx-mid{color:rgb(var(--spm-ok))}
      .spm-cx[data-k="project"] .spm-cx-mid{color:color-mix(in srgb, currentColor 70%, transparent)}
      .spm-card-tools .spm-miss:empty{display:none !important}
      li.vtb-card.spm-orig .spm-card-tools .spm-sk-step{color:inherit}
      li.vtb-card.spm-orig:not(.spm-flat-ages) .spm-card-tools .spm-sk-step.spm-sk-due{color:color-mix(in srgb, rgb(var(--spm-warn)) 20%, currentColor)}
      .spm-cx[data-k="blocked"] .spm-cx-mid{color:rgb(var(--spm-crit))}
      .spm-cx input{position:absolute;right:0;z-index:1}
      .spm-rail-cells{display:flex;flex-direction:column;align-items:stretch;gap:3px;max-width:100%}.spm-rail-cells[hidden]{display:none}
      .spm-rc{width:auto;min-width:0;height:17px;border-radius:3px;padding:0 1px;gap:2px;justify-content:flex-start}.spm-rc[data-k="blocked"]{justify-content:center}
      .spm-rc .spm-cx-icon{position:static;width:13px;height:13px;opacity:.5;flex:0 0 auto}.spm-rc[data-tone="crit"] .spm-cx-icon,.spm-rc[data-tone="warn"] .spm-cx-icon{opacity:.8}
      .spm-rc[data-k="blocked"] .spm-cx-mid{width:16px;height:16px;border-radius:50%;align-items:center;justify-content:center;background:rgb(var(--spm-crit));color:#fff}
      .spm-rc[data-k="blocked"] svg{width:10px;height:8px}
      .spm-rail.spm-rail-low{padding-top:22px;box-sizing:border-box}
      .spm-rail.spm-rail-under{padding-top:32px;box-sizing:border-box}
      @media (prefers-reduced-motion:reduce){.spm-cx-ring circle{transition:none}}
      .spm-sk-composer{margin:.3em 0 0;display:flex;flex-direction:column;gap:.3em;font-size:13px}
      .spm-sk-composer textarea{width:100%;min-height:3.4em;resize:vertical;font:inherit;color:inherit;background:#fff;border:1px solid color-mix(in srgb, currentColor 25%, transparent);
        border-radius:.3em;padding:.3em .4em;line-height:1.35;outline:none}
      .spm-sk-composer textarea:focus{border-color:${C.original};box-shadow:0 0 0 2px color-mix(in srgb, ${C.original} 20%, transparent)}
      .spm-sk-compbar{display:flex;align-items:center;gap:.4em}
      .spm-sk-compmsg{flex:1;min-width:0;font-size:11px;color:color-mix(in srgb, currentColor 55%, transparent);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .spm-sk-compmsg.spm-sk-comperr{color:#b3261e;white-space:normal}
      .spm-sk-compbtn{font:inherit;font-size:13px;line-height:1.5;padding:0 .7em;border-radius:.3em;cursor:pointer;border:1px solid color-mix(in srgb, currentColor 25%, transparent);background:transparent;color:inherit}
      .spm-sk-compbtn.spm-sk-compsave{background:${C.original};border-color:${C.original};color:#fff}
      .spm-sk-compbtn:disabled{opacity:.5;cursor:default}
      .spm-sk-compbtn:focus-visible{outline:2px solid #278efc;outline-offset:1px}
      li.vtb-card:is(.spm-sketch,.spm-orig),.spm-cv-facts,.spm-cv-tabs,.spm-cv-relpanel,.spm-cv-sum{--spm-crit:var(--now-color_alert--critical-2, 198, 40, 40);--spm-warn:var(--now-color_alert--warning-2, 224, 168, 0);
        --spm-info:var(--now-color_alert--info-2, 21, 101, 192)}
      .spm-sk-step{white-space:nowrap;display:inline-flex;align-items:center;gap:.25em;border-radius:.3em;padding:0 .35em;line-height:1.5;cursor:default;
        color:color-mix(in srgb, currentColor 80%, transparent)}.spm-sk-step:empty{display:none}
      .spm-sk-step.spm-sk-due{background:color-mix(in srgb, rgb(var(--spm-warn)) 22%, transparent);color:color-mix(in srgb, rgb(var(--spm-warn)) 45%, currentColor);font-weight:600}
      .spm-sk-step[data-kind="age"]{padding:0;color:color-mix(in srgb, currentColor 65%, transparent)}
      .spm-sk-status{font-size:11px;font-weight:700;letter-spacing:.03em;text-transform:uppercase;border-radius:.25em;padding:0 .4em;line-height:1.5;
        background:color-mix(in srgb, rgb(var(--spm-info)) 12%, transparent);color:rgb(var(--spm-info));white-space:nowrap}
      li.vtb-card.spm-quiet .spm-sk-misstext[data-on="1"]{display:inline-flex !important}
      .spm-sk-misstext{gap:.2em;align-items:center}
      .spm-sk-misstag{display:inline-flex;align-items:center;justify-content:center;min-width:1.35em;height:1.35em;padding:0 .2em;border-radius:.3em;
        background:color-mix(in srgb, rgb(var(--spm-crit)) 12%, transparent);color:color-mix(in srgb, rgb(var(--spm-crit)) 80%, currentColor);font-size:11px;font-weight:700;line-height:1}
      li.vtb-card.spm-quiet .spm-sk-num{font-size:11px;opacity:.65 !important;flex:0 0 auto}
      li.vtb-card.spm-quiet .spm-sk-tabs{position:static !important;margin-left:auto;justify-content:flex-end;min-width:0;flex:1 1 var(--spm-tabs-w)}
      /* labels: they shorten first, then go on a line of their own; never over the time in step */
      li.vtb-card.spm-quiet .spm-sk-stepbox{flex:0 0 auto}
      li.vtb-card.spm-quiet .spm-sk-top{flex-wrap:wrap;row-gap:2px !important}
      li.vtb-card.spm-quiet .spm-sk-tab{margin-top:0 !important}
      li.vtb-card.spm-quiet .vtb-card-header-wrapper{padding-right:0}
      .spm-sk-foot > .spm-sk-projicon{margin-left:auto}.spm-sk-foot > .spm-sk-projicon ~ .spm-sk-misstext{margin-left:.35em !important}
      .spm-rail-miss > .spm-sk-projicon{align-self:center}
      .spm-sk-projicon{flex:0 0 auto;display:inline-flex;align-self:center;color:rgb(var(--spm-info));opacity:.8;cursor:pointer;border-radius:.2em;outline:none}
      .spm-sk-projicon:hover,.spm-sk-projicon:focus-visible{opacity:1}.spm-sk-projicon:focus-visible{outline:2px solid #278efc;outline-offset:1px}
      li.vtb-card.spm-own-labels .sn-card-component_labels{display:none !important}
      .spm-lab-line{display:flex;flex-wrap:wrap;gap:3px 4px;margin-top:4px;font-size:11px}
      .spm-lab-line .spm-sk-tab{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:17px;margin-top:0 !important}
      li.vtb-card:is(.spm-quiet,.spm-orig) .spm-sk-tab{background:color-mix(in srgb,var(--spm-lc) 16%,#fff) !important;color:color-mix(in srgb,var(--spm-lc) 55%,#000) !important;
        border:0 !important;border-radius:3px !important;margin-top:.3em;padding:0 4px !important}
      li.vtb-card.spm-quiet > .spm-roll{background:color-mix(in srgb,currentColor 8%,transparent) !important;opacity:.7 !important}
      li.vtb-card.spm-quiet:hover > .spm-roll,li.vtb-card.spm-quiet:focus-within > .spm-roll{opacity:1 !important;background:color-mix(in srgb,currentColor 18%,transparent) !important}
      li.vtb-card > .spm-roll[hidden]{display:none !important}
      li.vtb-card.spm-wrap-title .sn-card-component_headline{white-space:normal !important;overflow:visible !important;text-overflow:clip !important;
        -webkit-line-clamp:unset !important;max-height:none !important;height:auto !important;overflow-wrap:anywhere}
      li.vtb-card.spm-wrap-note .spm-sk-noterow{align-items:flex-start}
      li.vtb-card.spm-wrap-note .spm-sk-noterow .spm-sk-notetext{white-space:normal;display:block;overflow-wrap:anywhere}
      li.vtb-card.spm-wrap-note .spm-sk-noterow .spm-sk-noteq{overflow:visible}
      li.vtb-card.spm-quiet .spm-sk-top{font-size:11px;line-height:18px;margin-bottom:3px !important}
      li.vtb-card.spm-quiet .spm-sk-num{font-size:11px;font-weight:500;opacity:.6 !important;letter-spacing:.01em}
      .spm-ui.spm-sk-info{flex:0 0 auto;position:relative;display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;width:14px;height:14px;border-radius:50%;
        border:1px solid currentColor;font:600 11px/1 ${FONT};color:color-mix(in srgb, currentColor 55%, transparent);cursor:pointer;outline:none}
      .spm-sk-info::after{content:"";position:absolute;inset:-5px -3px}
      .spm-ui.spm-sk-info:hover,.spm-ui.spm-sk-info:focus-visible{color:rgb(var(--spm-info))}.spm-sk-info:focus-visible{outline:2px solid #278efc;outline-offset:1px}
      li.vtb-card.spm-quiet .spm-sk-status{font-size:11px;font-weight:600;line-height:17px;padding:0 6px;border-radius:9px;letter-spacing:0;text-transform:none}
      li.vtb-card:is(.spm-quiet,.spm-orig) .spm-sk-step,li.vtb-card.spm-quiet .spm-sk-noterow .spm-sk-chip{font-size:11px;font-weight:600;line-height:17px;height:17px;padding:0 6px;border-radius:9px;
        background:color-mix(in srgb, currentColor 8%, transparent);color:color-mix(in srgb, currentColor 72%, transparent);opacity:1;font-variant-numeric:tabular-nums}
      li.vtb-card:is(.spm-quiet,.spm-orig) .spm-sk-step[data-kind="age"]{background:none;padding:0;font-weight:500}
      li.vtb-card:is(.spm-quiet,.spm-orig) .spm-sk-step svg{width:10px;height:10px}
      li.vtb-card:is(.spm-quiet,.spm-orig) .spm-sk-step.spm-sk-due,li.vtb-card.spm-quiet .spm-sk-noterow.spm-sk-due .spm-sk-chip{background:color-mix(in srgb, rgb(var(--spm-warn)) 22%, transparent);
        color:color-mix(in srgb, rgb(var(--spm-warn)) 42%, currentColor)}
      li.vtb-card:is(.spm-quiet,.spm-orig).spm-flat-ages .spm-sk-step.spm-sk-due,li.vtb-card.spm-quiet.spm-flat-ages .spm-sk-noterow.spm-sk-due .spm-sk-chip{
        background:color-mix(in srgb, currentColor 8%, transparent);color:color-mix(in srgb, currentColor 72%, transparent)}
      li.vtb-card.spm-quiet .sn-card-component_headline{font-size:14px !important;font-weight:600 !important;line-height:1.3 !important;letter-spacing:-.005em}
      li.vtb-card.spm-quiet :is(.spm-enh-sub,.spm-desc-sub,.spm-proj-sub,.spm-blocked-sub){font-size:13px !important;line-height:1.35 !important;margin-top:2px !important}
      li.vtb-card.spm-quiet :is(.spm-enh-sub,.spm-desc-sub,.spm-proj-sub){color:color-mix(in srgb, currentColor 62%, transparent) !important}
      li.vtb-card.spm-quiet .spm-sk-noterow{font-size:13px;margin-top:7px;line-height:17px;gap:6px}
      li.vtb-card.spm-quiet .spm-sk-composer{font-size:13px}
      li.vtb-card.spm-quiet .vtb-card-component-meta-wrapper{margin-top:7px !important}
      li.vtb-card.spm-quiet .spm-sk-addck[data-on="1"]{display:inline-flex !important;visibility:hidden;color:color-mix(in srgb, currentColor 50%, transparent);
        position:relative;align-items:center;justify-content:center;min-width:24px;height:24px;margin:-4px 0;padding:0 4px;border-radius:5px;outline:none}
      li.vtb-card.spm-quiet .spm-sk-addck[data-on="1"]::before{content:"";position:absolute;left:-4px;top:50%;height:16px;margin-top:-8px;border-left:1px solid color-mix(in srgb,currentColor 22%,transparent)}
      li.vtb-card.spm-quiet .spm-sk-addck[data-on="1"]::after{content:"";position:absolute;inset:-6px}
      .spm-sk-addck svg{pointer-events:none}
      li.vtb-card.spm-quiet .spm-sk-addck[data-on="1"]:hover{background:color-mix(in srgb, rgb(var(--spm-info)) 12%, transparent)}
      li.vtb-card.spm-quiet:hover .spm-sk-addck[data-on="1"],li.vtb-card.spm-quiet:focus-within .spm-sk-addck[data-on="1"]{visibility:visible}
      .spm-sk-addck:hover,.spm-sk-addck:focus-visible{color:rgb(var(--spm-info)) !important}
      li.vtb-card.spm-quiet .spm-sk-prog[aria-expanded="true"] .spm-sk-progbar{box-shadow:0 0 0 2px color-mix(in srgb, rgb(var(--spm-info)) 25%, transparent)}
      .spm-sk-ckdrawer{margin-top:8px;padding-top:6px;border-top:1px solid color-mix(in srgb, currentColor 14%, transparent);font-size:13px;line-height:1.35;cursor:default}
      .spm-sk-ckhead{display:flex;align-items:baseline;gap:6px;font-size:11px;font-weight:600;color:color-mix(in srgb, currentColor 65%, transparent);margin-bottom:4px}
      .spm-sk-ckhead .spm-sk-ckclose{margin-left:auto;cursor:pointer;border:0;background:none;color:inherit;font:inherit;font-size:13px;line-height:1;padding:0 2px;border-radius:3px}
      .spm-sk-ckhead .spm-sk-ckclose:focus-visible{outline:2px solid #278efc}
      .spm-sk-cklist{max-height:220px;overflow:auto;margin:0 -4px;padding:0 4px}
      .spm-sk-ckrow{display:flex;align-items:flex-start;gap:8px;padding:3px 0;cursor:pointer}
      .spm-sk-ckrow input{flex:0 0 auto;width:14px;height:14px;margin:1px 0 0;accent-color:${C.copy};cursor:pointer}
      .spm-sk-ckrow.spm-sk-ckdone span{color:color-mix(in srgb, currentColor 55%, transparent);text-decoration:line-through;text-decoration-color:color-mix(in srgb, currentColor 35%, transparent)}
      .spm-sk-ckrow.spm-sk-ckbusy{opacity:.6}
      .spm-sk-ckfoot{display:flex;align-items:center;gap:8px;margin-top:5px;font-size:11px}
      .spm-sk-ckfoot a{color:rgb(var(--spm-info));text-decoration:none;cursor:pointer}.spm-sk-ckfoot a:hover{text-decoration:underline}
      .spm-sk-ckerr{color:#b3261e;font-size:11px;margin-top:3px}
      .spm-cv-facts{display:flex;flex-wrap:nowrap;align-items:stretch;border-bottom:1px solid color-mix(in srgb, currentColor 12%, transparent);font-size:13px;color:inherit}
      .spm-cv-fact{padding:8px 14px;border-right:1px solid color-mix(in srgb, currentColor 10%, transparent);min-width:0;flex:0 0 auto;overflow:hidden}
      .spm-cv-fact:last-child{flex:0 1 auto;border-right:0}
      .spm-cv-fl{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:color-mix(in srgb, currentColor 58%, transparent);margin-bottom:2px;white-space:nowrap}
      .spm-cv-fv{font-weight:600;display:flex;align-items:center;gap:6px;white-space:nowrap;min-width:0}
      .spm-cv-fv > *{min-width:0;overflow:hidden;text-overflow:ellipsis}
      .spm-cv-fv small{font-weight:400;color:color-mix(in srgb, currentColor 60%, transparent);font-size:11px}
      .spm-cv-fv .spm-sk-step{font-size:11px;font-weight:600;line-height:18px;padding:0 7px;border-radius:9px;background:color-mix(in srgb, currentColor 8%, transparent)}
      .spm-cv-fv .spm-sk-step.spm-sk-due{background:color-mix(in srgb, rgb(var(--spm-warn)) 22%, transparent);color:color-mix(in srgb, rgb(var(--spm-warn)) 42%, currentColor)}
      .spm-cv-fv .spm-sk-status{font-size:11px;line-height:18px;padding:0 7px;border-radius:9px;text-transform:none;letter-spacing:0;font-weight:600}
      .spm-cv-fact:has(.spm-uv-editor){overflow:visible}.spm-cv-fv > .spm-uv-cell{overflow:visible}
      .spm-cv-facts .spm-cv-fv .spm-uv-val{width:auto;min-height:24px;margin:-2px -6px}.spm-cv-fv .spm-uv-editor{width:240px;margin:-4px 0}
      .spm-cv-ck,.spm-cv-addck{border:0;background:none;font:inherit;color:inherit;text-align:left;cursor:pointer;border-radius:4px;padding:2px 6px;margin:-2px -6px}
      .spm-cv-fv > .spm-cv-ck,.spm-cv-fv > .spm-cv-addck{overflow:visible}
      .spm-cv-addck{display:inline-flex;align-items:center;min-width:28px;min-height:24px;color:color-mix(in srgb, currentColor 60%, transparent)}
      .spm-cv-ck:hover,.spm-cv-addck:hover{background:color-mix(in srgb, currentColor 6%, transparent)}.spm-cv-addck:hover,.spm-cv-addck:focus-visible{color:rgb(var(--spm-info))}
      .spm-cv-ck:focus-visible,.spm-cv-addck:focus-visible{outline:2px solid #278efc}
      .spm-uv-grp:focus{outline:none}.spm-uv-grp.spm-uv-here{border-color:var(--spm-cv-accent, rgb(var(--spm-info)));box-shadow:0 0 0 3px color-mix(in srgb, var(--spm-cv-accent, rgb(var(--spm-info))) 18%, transparent)}
      .spm-cv-bar{height:4px;border-radius:2px;background:color-mix(in srgb, currentColor 12%, transparent);overflow:hidden;margin-top:5px;width:72px}
      .spm-cv-bar > i{display:block;height:100%;background:${C.copy}}
      .spm-cv-proj{cursor:pointer;color:rgb(var(--spm-info))}.spm-cv-proj:hover{text-decoration:underline}
      .spm-cv-tabs{display:flex;flex-wrap:wrap;align-items:flex-end;gap:0 20px;margin:14px 0 10px;font-size:13px;
        border-bottom:1px solid color-mix(in srgb, currentColor 14%, transparent)}
      .spm-cv-tab{display:inline-flex;align-items:baseline;gap:6px;border:0;border-bottom:2px solid transparent;margin-bottom:-1px;background:none;
        color:color-mix(in srgb, currentColor 62%, transparent);font:inherit;font-weight:400;padding:6px 1px 7px;cursor:pointer;white-space:nowrap;border-radius:0}
      .spm-cv-tab:hover{color:inherit}
      .spm-cv-tab[aria-pressed="true"]{color:inherit;font-weight:600;border-bottom-color:var(--spm-cv-accent, rgb(var(--spm-info)))}
      .spm-cv-tab .spm-cv-count{font-size:11px;font-weight:400;color:color-mix(in srgb, currentColor 55%, transparent);font-variant-numeric:tabular-nums}
      .spm-cv-tab:focus-visible{outline:2px solid #278efc;outline-offset:2px}
      .spm-cv-on .spm-cv-tab:focus:not(:focus-visible){outline:0 !important;box-shadow:none !important}
      .spm-cv-on :is(.vtb-card-details-description .sn-focus-textarea-value,.spm-uv-crit .spm-uv-val){overflow-wrap:anywhere}
      .spm-cv-tab{position:relative}.spm-cv-tab[hidden],.spm-cv-tab .spm-cv-count:empty{display:none}
      /* Status dot: the one marker for "this tab needs a look" or "all good", on the tab's top-right
         corner. Three tones only (crit, warn, ok), always with the reason in words (tooltip, screen readers) */
      .spm-dot{--spm-dot:var(--spm-crit);position:absolute;top:3px;right:-8px;width:8px;height:8px;border-radius:50%;background:rgb(var(--spm-dot));
        box-shadow:inset 0 0 0 1px color-mix(in srgb, rgb(var(--spm-dot)) 70%, #000)}
      .spm-dot[data-tone="warn"]{--spm-dot:var(--spm-warn)}.spm-dot[data-tone="ok"]{--spm-dot:var(--now-color_alert--positive-2, 46, 125, 50)}
      .spm-cv-empty{font-size:13px;color:color-mix(in srgb, currentColor 55%, transparent);padding:4px 0}
      .vtb-card-details-modal.spm-cv-tabbed:not(.spm-cv-story) :is(.vtb-card-details-description,.spm-uv-crit),
        .vtb-card-details-modal.spm-cv-tabbed.spm-cv-story .sn-stream :is(li.h-card,.spm-cv-empty){display:none !important}
      /* Summary: the long texts cut to the lines there is room for, the board's own note box as one
         quiet line until it's used, the latest activity, then the progress tiles */
      .spm-cv-clamp{display:-webkit-box !important;-webkit-box-orient:vertical;overflow:hidden !important;padding-bottom:0 !important}
      .spm-cv-on .vtb-card-details-description{position:relative}
      .spm-cv-more{border:0;background:none;padding:0;margin-left:auto;font:400 13px ${FONT};letter-spacing:0;text-transform:none;color:var(--spm-cv-accent, rgb(var(--spm-info)));cursor:pointer;border-radius:4px}
      .spm-cv-more:hover{text-decoration:underline}.spm-cv-more:focus-visible{outline:2px solid #278efc;outline-offset:2px}.spm-cv-more[hidden]{display:none}
      .vtb-card-details-description > .spm-cv-more{display:block}.vtb-card-details-description > .spm-cv-more[hidden]{display:none}
      .spm-uv-on .vtb-card-details-description > .spm-cv-more{position:absolute;top:14px;right:var(--spm-gut)}
      .spm-uv-crit .spm-uv-gh{display:flex;align-items:baseline}
      .spm-cv-story .vtb-card-details-description :is(.sn-focus-textarea-toggle,a.btn-link){display:none !important}
      div.spm-uv-crit .spm-uv-val.spm-uv-text > span{white-space:pre-wrap;overflow:visible;text-overflow:clip}
      .spm-cv-story .record-inputs:has(textarea:placeholder-shown:not(:focus)) textarea{box-sizing:border-box;height:32px !important;min-height:0 !important;padding-top:5px !important;padding-bottom:5px !important}
      .spm-cv-story .record-inputs:has(textarea:placeholder-shown:not(:focus)) :is(.sn-controls,.sn-stream-input-decorator){display:none !important}
      .spm-cv-sum{font-size:13px;margin:0 var(--spm-gut, 16px) 16px}
      .spm-cv-act{padding:4px 0;color:color-mix(in srgb, currentColor 68%, transparent);display:flex;gap:12px;align-items:baseline}
      .spm-cv-actwhat{flex:1 1 auto;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .spm-cv-actwho{flex:0 0 auto;max-width:45%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .spm-cv-act.spm-cv-cmt{display:block;color:inherit;background:#fff;border:1px solid color-mix(in srgb, currentColor 14%, transparent);border-radius:4px;padding:8px 12px;margin:4px 0}
      .spm-cv-cmthead{display:flex;gap:12px;align-items:baseline}.spm-cv-cmthead b{font-weight:600}
      .spm-cv-cmthead > :last-child{margin-left:auto;color:color-mix(in srgb, currentColor 62%, transparent)}
      .spm-cv-cmttext{font-size:14px;line-height:20px;white-space:pre-wrap;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:4;overflow:hidden}
      /* The activity as a timeline: one line down the left, a flag for each comment and a dot for each change.
         Beside the board's own note box stands the next flag, an outline until something is typed. */
      .spm-cv-story{--spm-ac:var(--spm-cv-accent, #1f8476);--spm-tl:color-mix(in srgb, var(--spm-ac) 38%, #d5dcdf);--spm-flag:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M4 2v12.5' stroke='%23000' stroke-width='1.8' stroke-linecap='round'/%3E%3Cpath d='M4.6 2.6h8l-2.2 2.9 2.2 2.9h-8z'/%3E%3C/svg%3E") center/12px no-repeat}
      .spm-cv-acts{position:relative;padding-left:32px}.spm-cv-acts:empty{padding:0}
      .spm-cv-acts:not(:empty)::before{content:"";position:absolute;left:10px;top:-4px;bottom:0;width:2px;background:linear-gradient(var(--spm-tl) calc(100% - 26px), transparent)}
      .spm-cv-act{position:relative}
      .spm-cv-act::before{content:"";position:absolute;left:-25px;top:10px;width:8px;height:8px;border-radius:50%;background:#9aa7ae;outline:2px solid #f4f6f7}
      .spm-cv-act.spm-cv-cmt::before{left:-33px;top:7px;width:22px;height:22px;background:var(--spm-ac)}
      .spm-cv-act.spm-cv-cmt::after{content:"";position:absolute;left:-33px;top:7px;width:22px;height:22px;background:#fff;-webkit-mask:var(--spm-flag);mask:var(--spm-flag)}
      .spm-cv-on.spm-cv-story .sn-stream > .record-inputs{position:relative;padding-left:calc(var(--spm-gut, 16px) + 32px) !important}
      .spm-cv-story .sn-stream:has(.spm-cv-act) > .record-inputs{background:linear-gradient(var(--spm-tl) 0 0) calc(var(--spm-gut, 16px) + 10px) 27px / 2px 100% no-repeat}
      .spm-cv-story .sn-stream > .record-inputs::before,.spm-cv-story .sn-stream > .record-inputs::after{content:"";display:block;position:absolute;left:var(--spm-gut, 16px);top:5px;box-sizing:border-box;width:22px;height:22px;pointer-events:none}
      .spm-cv-story .sn-stream > .record-inputs::before{border:1.5px dashed var(--spm-ac);border-radius:50%;background:#f4f6f7}
      .spm-cv-story .sn-stream > .record-inputs::after{background:var(--spm-ac);-webkit-mask:var(--spm-flag);mask:var(--spm-flag)}
      .spm-cv-story .sn-stream > .record-inputs:has(textarea:not(:placeholder-shown))::before{border-style:solid;background:var(--spm-ac)}
      .spm-cv-story .sn-stream > .record-inputs:has(textarea:not(:placeholder-shown))::after{background:#fff}
      @media (prefers-reduced-motion:no-preference){.spm-cv-story .sn-stream > .record-inputs:has(textarea:placeholder-shown:not(:focus))::after{animation:spm-cv-wait 3s ease-in-out infinite}}
      @keyframes spm-cv-wait{50%{opacity:.4}}
      .spm-cv-on.spm-cv-story .record-inputs:has(textarea:placeholder-shown:not(:focus)) textarea#activity-stream-textarea{border:1px dashed color-mix(in srgb, var(--spm-ac) 65%, transparent) !important;border-radius:4px;box-shadow:none;resize:none}
      .spm-cv-sumhead{font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.06em;color:color-mix(in srgb, currentColor 62%, transparent);margin:12px 0 4px}
      .spm-cv-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-top:16px}
      .spm-cv-stat{background:#fff;border:1px solid color-mix(in srgb, currentColor 14%, transparent);border-radius:4px;padding:8px 12px;min-width:0}
      .spm-cv-stat .spm-cv-sumhead{margin:0 0 4px}
      .spm-cv-statname{display:block;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--spm-cv-accent, rgb(var(--spm-info)));text-decoration:none}
      a.spm-cv-statname:hover{text-decoration:underline}
      .spm-cv-statmain{font-size:14px;margin-top:4px;display:flex;gap:8px;align-items:baseline;font-variant-numeric:tabular-nums}.spm-cv-statmain b{font-weight:700}
      .spm-cv-statmain > :nth-child(2){margin-left:auto;color:color-mix(in srgb, currentColor 62%, transparent)}
      .spm-cv-statbar{display:flex;gap:1px;height:6px;border-radius:3px;overflow:hidden;margin:6px 0;background:color-mix(in srgb, currentColor 14%, transparent)}
      .spm-cv-statbar > i{background:rgb(var(--now-color_alert--positive-2, 46, 125, 50))}.spm-cv-statbar > i.spm-cv-doing{background:rgb(var(--spm-info))}
      .spm-cv-statsub{color:color-mix(in srgb, currentColor 68%, transparent)}
      .sn-stream.spm-cv-rel li.h-card{display:none !important}
      .sn-stream:is(.spm-cv-changes,.spm-cv-rel) > :is(.record-inputs,.record-inputs-pad){display:none !important}
      .spm-cv-relpanel{font-size:13px;margin-bottom:12px}
      .spm-cv-relhead{display:flex;align-items:baseline;gap:10px;font-size:13px;color:color-mix(in srgb, currentColor 58%, transparent);margin:2px 0 8px}
      .spm-cv-relhead > span:first-child{flex:1}
      .spm-cv-relhead a,.spm-cv-relnum{color:var(--spm-cv-accent, rgb(var(--spm-info)));text-decoration:none;cursor:pointer}
      .spm-cv-relhead a:hover,.spm-cv-relnum:hover{text-decoration:underline}
      .spm-cv-rellist{background:#fff;border:1px solid color-mix(in srgb, currentColor 14%, transparent);border-radius:4px;overflow:hidden}
      .spm-cv-relrow{display:grid;grid-template-columns:auto minmax(0,1fr) auto minmax(0,9em) 3.2em;align-items:center;gap:10px;padding:7px 12px;
        border-top:1px solid color-mix(in srgb, currentColor 9%, transparent)}
      .spm-cv-relrow:first-child{border-top:0}
      .spm-cv-relnum{font-size:13px;font-variant-numeric:tabular-nums;white-space:nowrap}
      .spm-cv-relsd{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .spm-cv-relstate{font-size:11px;font-weight:600;line-height:18px;padding:0 7px;border-radius:9px;white-space:nowrap;
        background:color-mix(in srgb, rgb(var(--spm-info)) 12%, transparent);color:rgb(var(--spm-info))}
      .spm-cv-relstate.spm-cv-reldone{background:color-mix(in srgb, currentColor 8%, transparent);color:color-mix(in srgb, currentColor 60%, transparent)}
      .spm-cv-relwho{font-size:13px;color:color-mix(in srgb, currentColor 70%, transparent);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .spm-cv-relnone{font-style:italic;color:color-mix(in srgb, currentColor 45%, transparent)}
      .spm-cv-relage{font-size:11px;color:color-mix(in srgb, currentColor 55%, transparent);text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
      .spm-cv-parent{background:#fff;border:1px solid color-mix(in srgb, currentColor 14%, transparent);border-left:4px solid var(--spm-cv-accent, rgb(var(--spm-info)));
        border-radius:4px;padding:8px 12px;margin:0 0 12px}
      .spm-cv-parenttop{display:flex;align-items:center;gap:8px}
      .spm-cv-parenttop .spm-cv-relage{margin-left:auto}
      .spm-cv-parentkind{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:color-mix(in srgb, currentColor 58%, transparent)}
      .spm-cv-parentsd{font-size:14px;font-weight:600;margin-top:3px}
      .spm-cv-parentwho{font-size:13px;color:color-mix(in srgb, currentColor 65%, transparent);margin-top:2px}
      .spm-cv-relsec{margin-bottom:12px}
      .spm-cv-relmsg{font-size:13px;color:color-mix(in srgb, currentColor 55%, transparent);padding:6px 0 10px}
      .spm-cv-due{color:color-mix(in srgb, rgb(var(--spm-warn)) 45%, currentColor)}
      .spm-uv-side,.spm-uv-crit{--spm-crit:var(--now-color_alert--critical-2, 198, 40, 40);--spm-warn:var(--now-color_alert--warning-2, 224, 168, 0);--spm-info:var(--now-color_alert--info-2, 21, 101, 192);font-size:13px}
      .spm-uv-panels{font-size:13px;--spm-info:var(--now-color_alert--info-2, 21, 101, 192);--spm-crit:var(--now-color_alert--critical-2, 198, 40, 40)}
      .vtb-card-details-modal.spm-uv-on .sn-aside-wrapper{overflow-y:auto}
      .vtb-card-details-modal.spm-uv-on:not(.spm-uv-native) .sn-aside-wrapper > :not(.spm-uv-side):not(.spm-uv-panels){display:none !important}
      .vtb-card-details-modal.spm-uv-on.spm-uv-native .sn-aside-wrapper > .spm-uv-side{display:none !important}
      .spm-uv-native .spm-uv-panels{padding:8px 12px}.spm-uv-native .spm-uv-panels > .spm-uv-grp,.spm-ck-new #checklist-view{display:none}   /* or the board's panel gets no height */
      /* the sections sit in one column, whichever of the two boxes they are in, in the person's own order */
      .vtb-card-details-modal.spm-uv-on:not(.spm-uv-native) .sn-aside-wrapper{display:flex;flex-direction:column}
      .vtb-card-details-modal.spm-uv-on:not(.spm-uv-native) .sn-aside-wrapper::before{content:"";display:block;flex:0 0 var(--spm-pad, 12px);order:-1}
      .vtb-card-details-modal.spm-uv-on:not(.spm-uv-native) .sn-aside-wrapper::after{content:none}
      .spm-uv-on:not(.spm-uv-native) :is(.spm-uv-side,.spm-uv-panels){display:contents}
      .spm-uv-on:not(.spm-uv-native) :is(.spm-uv-side,.spm-uv-panels) > *{flex:0 0 auto;margin-left:12px;margin-right:12px}
      .spm-uv-on:not(.spm-uv-native) .spm-uv-native-bar{order:99;margin-bottom:12px}
      .spm-uv-grip{position:absolute;left:-12px;top:7px;width:24px;height:24px;padding:0;border:0;background:none;color:inherit;cursor:grab;opacity:0;touch-action:none;transition:opacity .12s}
      .spm-uv-grip::before{content:"";position:absolute;left:14px;top:7px;width:6px;height:10px;background:radial-gradient(circle, currentColor 1px, transparent 1.4px) 0 0/3px 3.33px}
      .spm-uv-grp:hover > .spm-uv-grip{opacity:.45}.spm-uv-grp > .spm-uv-grip:is(:hover,:focus-visible){opacity:1}
      .spm-uv-grip:focus-visible{outline:2px solid #278efc;border-radius:4px}.spm-uv-native .spm-uv-grip{display:none}
      @media (hover:none){.spm-uv-grip{opacity:.45}}
      /* while one is held: titles only */
      .sn-aside-wrapper.spm-uv-arr,.spm-uv-arr .spm-uv-grip{cursor:grabbing}.spm-uv-arr{user-select:none}.sn-aside-wrapper.spm-uv-arr .spm-uv-grip{top:3px}
      .sn-aside-wrapper.spm-uv-arr .spm-uv-grp{height:32px;padding:0;margin-bottom:6px;overflow:hidden;box-sizing:border-box}
      .sn-aside-wrapper.spm-uv-arr .spm-uv-grp > :not(.spm-uv-gh):not(.spm-uv-grip),.sn-aside-wrapper.spm-uv-arr .spm-uv-gh > :not(:first-child),.sn-aside-wrapper.spm-uv-arr .spm-uv-native-bar{display:none !important}
      .sn-aside-wrapper.spm-uv-arr .spm-uv-grp > .spm-uv-gh{height:100%;display:flex;align-items:center;padding:0 12px !important}
      .sn-aside-wrapper.spm-uv-arr .spm-uv-grp.spm-uv-held{z-index:2;border-color:var(--spm-cv-accent, rgb(var(--spm-info)));box-shadow:0 4px 12px rgba(3,45,66,.22)}
      .spm-uv-gh .spm-uv-count{margin-left:6px;text-transform:none;letter-spacing:0;font-weight:400}
      .spm-uv-cklist{padding:2px 12px 0}.spm-uv-cklist .spm-sk-ckrow{font-size:13px}
      .spm-uv-ckadd{padding:2px 12px 6px}.spm-uv-ckadd input{width:calc(100% + 12px);font:inherit;border:1px solid transparent;border-radius:4px;padding:3px 6px;margin-left:-6px;background:none;color:inherit}
      .spm-uv-ckadd input::placeholder{color:var(--spm-cv-accent, rgb(var(--spm-info)))}
      .spm-uv-labels{display:flex;flex-direction:column;padding:0 12px 4px}
      .spm-uv-label{display:flex;align-items:center;gap:8px;min-height:28px;border:0;background:none;font:inherit;color:inherit;text-align:left;padding:0 6px;margin:0 -6px;border-radius:4px;cursor:pointer}
      .spm-uv-label:hover{background:color-mix(in srgb, currentColor 5%, transparent)}.spm-uv-label:focus-visible{outline:2px solid #278efc}
      .spm-uv-label > span:nth-child(2){flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .spm-uv-label .spm-uv-switch.spm-uv-on{background:var(--spm-cv-accent, rgb(var(--spm-info)))}
      .spm-uv-ldot{flex:0 0 auto;width:10px;height:10px;border-radius:50%}
      .spm-cv-on .spm-uv-label{font-size:var(--spm-m) !important}
      .spm-uv-chips{display:flex;flex-wrap:wrap;gap:5px;padding:4px 12px 6px}
      .spm-uv-chip{font-size:11px;line-height:19px;padding:0 8px;border-radius:3px;background:color-mix(in srgb,var(--spm-lc) 18%,#fff);color:color-mix(in srgb,var(--spm-lc) 55%,#000)}
      .spm-uv-files{display:flex;flex-direction:column;padding:2px 12px 6px}
      .spm-uv-file{display:flex;align-items:baseline;gap:8px;padding:3px 0;color:var(--spm-cv-accent, rgb(var(--spm-info)));text-decoration:none;font-size:13px;overflow:hidden}
      .spm-uv-file:hover{text-decoration:underline}.spm-uv-size{margin-left:auto;color:color-mix(in srgb, currentColor 50%, transparent);flex:0 0 auto}
      .spm-uv-none{font-size:13px;color:color-mix(in srgb, currentColor 50%, transparent)}
      .spm-uv-native-bar{display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px;font-size:13px;color:color-mix(in srgb, currentColor 58%, transparent);padding:4px 2px}
      .spm-uv-link{border:0;background:none;padding:0;font:inherit;color:var(--spm-cv-accent, rgb(var(--spm-info)));cursor:pointer}.spm-uv-link:hover{text-decoration:underline}
      .spm-uv-look{position:absolute;right:4px;top:2px;border:0;background:none;cursor:pointer;font-size:13px;line-height:20px;padding:0 4px;border-radius:3px}
      .spm-uv-look:hover{background:color-mix(in srgb, currentColor 8%, transparent)}
      .spm-uv-editor{position:relative;margin:0 -6px}.spm-uv-editor input[type=search]{padding-right:28px}
      .spm-uv-grp{position:relative;background:#fff;border:1px solid color-mix(in srgb, currentColor 12%, transparent);border-radius:6px;margin-bottom:10px;padding:4px 0 6px}
      .spm-uv-gh{font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.07em;color:color-mix(in srgb, currentColor 58%, transparent);padding:6px 12px 3px}
      .spm-uv-f{--spm-k:104px;display:grid;grid-template-columns:var(--spm-k) minmax(0,1fr);gap:8px;align-items:start;padding:3px 12px}
      .spm-uv-k{color:color-mix(in srgb, currentColor 60%, transparent);font-size:13px;padding-top:3px}
      .spm-uv-cell{position:relative;min-width:0}
      .spm-uv-val{display:flex;align-items:center;gap:6px;width:calc(100% + 12px);min-height:24px;text-align:left;border:0;background:none;font:inherit;color:inherit;
        padding:2px 6px;margin:0 -6px;border-radius:4px;cursor:pointer;overflow:hidden}
      .spm-uv-val > span:not(.spm-uv-pen):not(.spm-sk-misstag){min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .spm-uv-val.spm-uv-ro{cursor:default;color:color-mix(in srgb, currentColor 65%, transparent)}
      .spm-uv-pen{margin-left:auto;font-size:11px;color:color-mix(in srgb, currentColor 40%, transparent);visibility:hidden;flex:0 0 auto}
      .spm-uv-val:hover .spm-uv-pen,.spm-uv-val:focus-visible .spm-uv-pen{visibility:visible}
      .spm-uv-empty{color:var(--spm-cv-accent, rgb(var(--spm-info)))}.spm-uv-empty::before{content:"+ "}
      .spm-uv-empty.spm-uv-req{color:rgb(var(--spm-crit))}
      .spm-uv-val .spm-sk-status{text-transform:none;letter-spacing:0;font-size:11px;font-weight:600;line-height:18px;padding:0 7px;border-radius:9px}
      .vtb-card-details-modal.spm-uv-titled .vtb-card-details-title{display:none !important}
      .vtb-card-details-modal.spm-uv-on .modal-header .modal-title{display:flex;align-items:baseline;gap:12px;min-width:0;flex:1 1 auto}
      .vtb-card-details-modal.spm-uv-on .modal-header .modal-title > a{flex:0 0 auto}
      .spm-uv-ttl{position:relative;min-width:0;flex:1 1 auto;font-size:20px;font-weight:400}
      .spm-uv-ttl .spm-uv-val{font-size:inherit;min-height:30px}.spm-uv-ttl .spm-uv-val > span:first-child{white-space:nowrap}
      .spm-uv-ttl .spm-uv-editor input,.spm-cv-on .spm-uv-ttl .spm-uv-editor input{font-size:20px !important}
      .spm-uv-ttlval{display:block !important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .vtb-card-details-modal.spm-uv-on .vtb-card-details-description::before{content:"Description";display:block;font-size:11px;font-weight:600;text-transform:uppercase;
        letter-spacing:.07em;color:color-mix(in srgb, currentColor 58%, transparent);margin:2px 0 4px}
      .vtb-card-details-modal.spm-uv-on .record-inputs .comment-box{display:flex;align-items:flex-end;gap:8px}
      .vtb-card-details-modal.spm-uv-on .record-inputs .comment-box > .form-group{flex:1 1 auto;min-width:0;margin-bottom:0}
      .vtb-card-details-modal.spm-uv-on .record-inputs .comment-box > .sn-controls{flex:0 0 auto;margin:0;padding:0}
      .vtb-card-details-modal.spm-uv-on .record-inputs .comment-box > .sn-controls .pull-right{float:none}
      .vtb-card-details-modal.spm-uv-on .record-inputs .activity-submit{background:var(--spm-cv-accent, #1f8476);border-color:var(--spm-cv-accent, #1f8476);color:#fff;font-weight:600;border-radius:4px;padding:6px 14px}
      .vtb-card-details-modal.spm-uv-on .record-inputs-pad{display:none}
      .spm-uv-gh .spm-uv-link{margin-left:auto;text-transform:none;letter-spacing:0;font-weight:400;font-size:11px}
      .spm-uv-grp > .spm-uv-gh{display:flex;align-items:baseline}
      .spm-uv-clip{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;margin:-6px -5px -6px auto !important;align-self:center;border-radius:4px}
      .spm-uv-clip:hover{background:color-mix(in srgb, currentColor 8%, transparent)}
      .spm-uv-fold{display:flex;align-items:center;gap:6px;width:100%;border:0;background:none;font:inherit;font-size:11px;font-weight:600;cursor:pointer;text-align:left;padding:6px 12px 3px}
      .spm-uv-fold .spm-uv-count{text-transform:none;letter-spacing:0;font-weight:400}.spm-uv-fold .spm-uv-caret{margin-left:auto}
      .spm-uv-switch{position:relative;flex:0 0 auto;width:26px;height:15px;border-radius:8px;background:#c9d1d8;transition:background .12s}
      .spm-uv-switch::after{content:"";position:absolute;top:2px;left:2px;width:11px;height:11px;border-radius:50%;background:#fff;transition:left .12s}
      .spm-uv-switch.spm-uv-on{background:rgb(var(--spm-crit))}.spm-uv-switch.spm-uv-on::after{left:13px}
      .spm-uv-tag{font-size:11px !important;min-width:1.4em;height:1.4em}
      .spm-uv-editing > .spm-uv-val{display:none}
      .spm-uv-editor input,.spm-uv-editor select,.spm-uv-editor textarea{width:100%;font:inherit;color:inherit;background:#fff;border:1px solid var(--spm-cv-accent, rgb(var(--spm-info)));
        border-radius:4px;padding:3px 6px;outline:none;box-shadow:0 0 0 3px color-mix(in srgb, var(--spm-cv-accent, rgb(var(--spm-info))) 18%, transparent)}
      .spm-uv-editor textarea{resize:vertical;line-height:1.45}
      /* Editable fields, one look (README, Design standards): hover = light fill and a thin solid border;
         keyboard focus = the border in the accent colour; editing = white, accent border and ring */
      :is(.spm-uv-val:not(.spm-uv-ro),:is(.spm-cv-pts,.spm-pts):not(:has(input)),.spm-uv-ckadd input:not(:focus),.spm-cv-on .sn-focus-textarea-value):is(:hover,:focus-visible){
        background:color-mix(in srgb, var(--spm-ink, currentColor) 5%, transparent) !important;outline:1px solid color-mix(in srgb, var(--spm-ink, currentColor) 28%, transparent);outline-offset:-1px}
      :is(.spm-uv-val:not(.spm-uv-ro),.spm-cv-pts):focus-visible{outline-color:var(--spm-cv-accent, rgb(var(--spm-info)))}
      .spm-uv-text.spm-uv-empty{--spm-ink:#2e3d49}
      .spm-rail-pts{border-radius:4px;padding:3px 5px;margin:-3px -5px}
      .spm-cv-on .sn-focus-textarea-value{border-color:transparent !important;border-radius:4px !important;cursor:pointer}
      .spm-uv-ckadd input:focus,.spm-cv-on .vtb-card-details-description textarea:focus{outline:none;border-color:var(--spm-cv-accent, rgb(var(--spm-info))) !important;background:#fff;
        box-shadow:0 0 0 3px color-mix(in srgb, var(--spm-cv-accent, rgb(var(--spm-info))) 18%, transparent) !important}
      .spm-uv-busy{opacity:.6}
      .spm-uv-bar{display:flex;align-items:center;gap:6px;justify-content:flex-end;margin-top:6px;font-size:11px;color:color-mix(in srgb, currentColor 55%, transparent)}
      .spm-uv-bar > span{margin-right:auto}
      .spm-miss-letter{cursor:pointer}.spm-miss-letter:hover{filter:brightness(.88)}.spm-miss-letter:focus-visible{outline:2px solid ${C.original};outline-offset:1px}
      .spm-quick{--spm-cv-accent:${C.original};position:fixed;z-index:2147483000;box-sizing:border-box;width:280px;padding:8px 12px;background:#fff;color:${C.text};border:1px solid ${C.border};border-radius:4px;
        box-shadow:0 6px 18px rgba(3,45,66,.25);font:13px/1.4 ${FONT}}
      .spm-quick-head{display:flex;align-items:center;gap:6px;margin-bottom:6px}.spm-quick-head b{font-weight:700}.spm-quick-head span{margin-right:auto;font-size:11px;color:${C.muted}}
      .spm-quick-head button{min-width:20px;height:20px;padding:0 4px;border:1px solid ${C.border};border-radius:4px;background:#fff;color:${C.red};font:700 11px ${FONT};cursor:pointer}
      .spm-quick-head button[aria-pressed="true"]{background:${C.red};border-color:${C.red};color:#fff}
      .spm-quick .spm-uv-editor{margin:0}.spm-quick .spm-uv-editor :is(input,textarea){box-sizing:border-box}
      .spm-quick .spm-uv-opts{position:relative;margin:4px -12px -8px;border:0;border-top:1px solid ${C.line};border-radius:0;box-shadow:none}
      .spm-quick .spm-uv-opt{padding:5px 12px;white-space:normal;overflow-wrap:anywhere}.spm-quick .spm-uv-opthead{padding:7px 12px 2px}
      .spm-uv-opts{position:absolute;left:0;right:0;top:100%;z-index:5;background:#fff;border:1px solid color-mix(in srgb, currentColor 18%, transparent);border-radius:5px;
        box-shadow:0 6px 18px rgba(3,45,66,.18);max-height:220px;overflow:auto}.spm-uv-opts:empty{display:none}
      .spm-uv-opt{padding:5px 9px;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:13px}
      .spm-uv-opt.spm-uv-on,.spm-uv-opt:hover{background:color-mix(in srgb, var(--spm-cv-accent, rgb(var(--spm-info))) 12%, transparent)}
      .spm-uv-side .spm-uv-opts{left:calc(-8px - var(--spm-k))}   /* as wide as the section, label included: the column cuts off anything beyond it */
      .spm-uv-side .spm-uv-opt{white-space:normal;overflow-wrap:anywhere}
      .spm-uv-opthead{padding:7px 9px 2px;font-size:11px;font-weight:600;color:color-mix(in srgb, currentColor 58%, transparent);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .spm-uv-opt.spm-uv-none{color:color-mix(in srgb, currentColor 55%, transparent);cursor:default}
      .spm-uv-opt.spm-act,.spm-pl-opts div.spm-act{color:${C.original};font-weight:600}
      :not(.spm-act) + .spm-act{border-top:1px solid ${C.line}}
      .spm-uv-msg{color:#b3261e;font-size:11px;margin-top:4px}
      .spm-uv-crit{margin:10px 16px 4px}.spm-uv-crit .spm-uv-gh{padding:0 0 4px}
      .spm-uv-text{white-space:pre-wrap !important;align-items:flex-start;line-height:1.45}.spm-uv-text.spm-uv-empty{white-space:normal}
      .spm-cv-pts{cursor:text;display:inline-flex;align-items:baseline;gap:4px;border-radius:4px;padding:0 4px;margin:0 -4px}
      .spm-cv-pts .spm-n{font-size:14px;font-weight:700;line-height:1}.spm-cv-pts .spm-u{font-size:11px;font-weight:400;color:color-mix(in srgb, currentColor 60%, transparent)}
      .sn-stream.spm-cv-notes li.h-card:has(.sn-card-component_records){display:none !important}
      .sn-stream.spm-cv-changes li.h-card:not(:has(.sn-card-component_records)){display:none !important}
      .sn-stream.spm-cv-changes li.h-card{margin-bottom:4px !important}
      .sn-stream.spm-cv-changes li.h-card .sn-widget-list-table-cell{padding-top:1px !important;padding-bottom:1px !important;font-size:13px}
      /* Card view (restyled): four text sizes (11 labels and chips, 13 secondary, 14 body, 20 title),
         one 16px gutter in the main column, 12px inside side groups, 28px field rows */
      .vtb-card-details-modal.spm-cv-on{--spm-xs:11px;--spm-s:13px;--spm-m:14px;--spm-l:20px;--spm-gut:16px}
      .spm-cv-mode{float:right;display:flex;margin:0 12px 0 16px;border:1px solid color-mix(in srgb, currentColor 25%, transparent);border-radius:4px;overflow:hidden}
      .spm-cv-mode button{font:inherit;font-size:13px;line-height:28px;padding:0 10px;margin:0;border:0;background:none;color:color-mix(in srgb, currentColor 70%, transparent);cursor:pointer;white-space:nowrap}
      .spm-cv-mode button[aria-pressed="true"]{background:color-mix(in srgb, var(--spm-cv-accent, #278efc) 12%, transparent);color:var(--spm-cv-accent, inherit)}.spm-cv-mode button:focus-visible{outline:2px solid #278efc;outline-offset:-2px}
      .spm-cv-on .spm-cv-fact{padding:8px var(--spm-gut)}
      .spm-cv-on .spm-cv-fl,.spm-cv-on .spm-uv-gh,.spm-cv-on .spm-uv-fold,.spm-cv-on .vtb-card-details-description::before,.spm-cv-on .spm-cv-parentkind{font-size:var(--spm-xs) !important;letter-spacing:.06em}
      .spm-cv-on .spm-cv-fv,.spm-cv-on .spm-cv-pts .spm-n{font-size:var(--spm-m) !important;line-height:20px}
      .spm-cv-on .spm-cv-fv small,.spm-cv-on .spm-cv-pts .spm-u,.spm-cv-on .spm-uv-k,.spm-cv-on .spm-cv-relhead,.spm-cv-on .spm-cv-tab .spm-cv-count,.spm-cv-on .spm-cv-relage,
        .spm-cv-on .spm-cv-relwho,.spm-cv-on .spm-cv-relnum,.spm-cv-on .spm-uv-gh .spm-uv-count,.spm-cv-on .spm-uv-gh .spm-uv-link,.spm-cv-on .spm-cv-parentwho,.spm-cv-on .spm-uv-native-bar,
        .spm-cv-on .spm-uv-size,.spm-cv-on .spm-uv-none,.spm-cv-on .spm-cv-relmsg,.spm-cv-on .spm-cv-empty,.spm-cv-on .spm-uv-msg,.spm-cv-on .spm-uv-bar{font-size:var(--spm-s) !important}
      .spm-cv-on .spm-sk-status,.spm-cv-on .spm-sk-step,.spm-cv-on .spm-cv-relstate,.spm-cv-on .spm-uv-chip,.spm-cv-on .spm-uv-tag{font-size:var(--spm-xs) !important;line-height:20px !important;height:20px}
      .spm-cv-on .spm-uv-tag{height:16px;line-height:16px !important}
      .spm-cv-on .spm-uv-val,.spm-cv-on .spm-cv-tab,.spm-cv-on .spm-cv-relsd,.spm-cv-on .spm-cv-parentsd,.spm-cv-on .spm-uv-crit .spm-uv-val,.spm-cv-on .spm-sk-ckrow,
        .spm-cv-on .spm-uv-file,.spm-cv-on .spm-uv-ckadd input,.spm-cv-on .spm-uv-editor :is(input,select,textarea),.spm-cv-on .vtb-card-details-description,
        .spm-cv-on .vtb-card-details-description :is(textarea,.sn-focus-textarea-value),.spm-cv-on .activity-submit{font-size:var(--spm-m) !important}
      .spm-cv-on .spm-cv-parentsd{font-weight:600}
      .spm-cv-on .spm-uv-ttl,.spm-cv-on .spm-uv-ttl .spm-uv-val{font-size:var(--spm-l) !important}
      .spm-cv-on .spm-uv-f{--spm-k:124px}
      .spm-cv-on .spm-uv-k{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding-top:0}
      /* one gutter for the main column */
      .spm-cv-on .vtb-card-details-description{padding:16px var(--spm-gut) 0 !important;margin:0 !important}
      .spm-cv-on .vtb-card-details-description :is(ng-form,.sn-focus-textarea-toggle){padding-left:0 !important;padding-right:0 !important;margin-left:0 !important;margin-right:0 !important}
      .spm-cv-on .vtb-card-details-description :is(textarea,.sn-focus-textarea-value){width:calc(100% + 12px) !important;max-width:none;box-sizing:border-box;padding-left:5px !important;padding-right:5px !important;margin-left:-6px !important;margin-right:-6px !important}
      .spm-cv-on .vtb-card-details-description::before{margin:0 0 6px !important}
      .spm-cv-on .spm-uv-crit{margin:16px var(--spm-gut) 4px !important}.spm-cv-on .spm-uv-crit .spm-uv-gh{padding:0 0 6px !important}
      .spm-cv-on .spm-cv-tabs{margin:12px var(--spm-gut) 0 !important}
      .spm-cv-on.spm-cv-tabbed .sn-stream{padding-top:16px}
      .spm-cv-on.spm-cv-tabbed .sn-stream > .record-inputs{margin-top:0 !important}
      .spm-cv-on .sn-stream > .spm-cv-relpanel{margin:0 var(--spm-gut) 16px !important}
      .spm-cv-on .sn-stream > .record-inputs{padding:0 var(--spm-gut) 12px !important}
      .spm-cv-on .sn-stream > .record-inputs .comment-box{padding:0 !important;margin:0 !important}
      .spm-cv-on .sn-stream ul.h-card-wrapper{padding:0 var(--spm-gut) !important;margin:0 !important}
      .spm-cv-on .spm-cv-empty{padding:0 var(--spm-gut) 12px !important}
      /* the board's clearfix would count as flex items and add the row's gap at both ends */
      .spm-cv-on .record-inputs .comment-box::before,.spm-cv-on .record-inputs .comment-box::after{display:none !important}
      .spm-cv-on .modal-header{padding-left:var(--spm-gut) !important;padding-right:var(--spm-gut) !important}
      /* the board gives the dialog a fixed height that has no room for the facts strip */
      .spm-cv-on .modal-dialog > .modal-content{display:flex !important;flex-direction:column;max-height:100%}
      .spm-cv-on .modal-content > *{flex:0 0 auto}
      .spm-cv-on .modal-content > .modal-body{flex:1 1 auto;min-height:0;height:auto !important}
      /* side column: 12px inside groups, 28px rows */
      .spm-cv-on .spm-uv-grp{padding:4px 0 8px;margin-bottom:12px}
      .spm-cv-on .spm-uv-grp > .spm-uv-gh,.spm-cv-on .spm-uv-fold{padding:8px 12px 4px !important}
      .spm-cv-on .spm-uv-f{padding:0 12px;min-height:28px;align-items:center}
      .spm-cv-on .spm-uv-val{min-height:28px}
      .spm-cv-on .spm-uv-cklist,.spm-cv-on .spm-uv-ckadd,.spm-cv-on .spm-uv-chips,.spm-cv-on .spm-uv-files{padding-left:12px;padding-right:12px}
      .spm-cv-on .spm-uv-cklist .spm-sk-ckrow{min-height:28px;padding:0;align-items:center}
      .spm-cv-on .spm-uv-file{min-height:28px;align-items:center;padding:0}
      .spm-cv-on .spm-cv-relrow{min-height:36px;padding:0 12px}
      /* the story view on the Sprint Planning page: the script's own window, to the board's measures */
      .spm-ag-story{--spm-cv-accent:#1f8476;display:block !important;position:fixed;inset:0;z-index:1050;overflow:auto;opacity:1;background:rgba(0,0,0,.5);color:#2e2e2e;font:13px/18.57px ${FONT}}
      .spm-ag-story *{box-sizing:border-box}
      .spm-ag-story .modal-dialog{position:relative;width:900px;max-width:calc(100vw - 24px);height:calc(100vh - 100px);min-height:360px;margin:50px auto;transform:none}
      .spm-ag-story .modal-content{height:100%;background:#fff;border:1px solid #cbcbcb;border-radius:3px;box-shadow:0 5px 15px rgba(0,0,0,.5);overflow:hidden;outline:0}
      .spm-ag-story .modal-header{display:flex;align-items:center;gap:12px;min-height:52px;padding:8px 16px;border-bottom:1px solid #e5e5e5}
      .spm-ag-story .modal-title{display:flex;align-items:center;flex:1 1 auto;min-width:0;margin:0;font-size:17px;line-height:24px;font-weight:500}
      .spm-ag-story .modal-title > a{flex:0 0 auto;color:#4a4a4a;text-decoration:none}.spm-ag-story .modal-title > a:hover{text-decoration:underline}
      .spm-ag-story .spm-cv-mode{float:none;flex:0 0 auto;margin:0}
      .spm-ag-near{display:flex;flex:0 0 auto}.spm-ag-near button,.spm-ag-close{display:flex;align-items:center;justify-content:center;width:32px;height:32px;padding:0;color:#4a4a4a;background:#fff;border:1px solid #cbcbcb;cursor:pointer}
      .spm-ag-near button:first-child{border-radius:3px 0 0 3px}.spm-ag-near button:last-child{border-left:0;border-radius:0 3px 3px 0}
      .spm-ag-near button:disabled{color:#b0b0b0;background:#e6e9eb;cursor:default}
      .spm-ag-close{flex:0 0 auto;border:0;border-radius:3px;font-size:20px}.spm-ag-near button:not(:disabled):hover,.spm-ag-close:hover{background:#eef1f3}
      .spm-ag-near button:focus-visible,.spm-ag-close:focus-visible,.spm-ag-story .modal-title > a:focus-visible,.spm-ag-story .activity-submit:focus-visible{outline:2px solid #278efc;outline-offset:1px}
      .spm-ag-story .modal-body{display:flex;padding:0;overflow:hidden}
      .spm-ag-story .sn-stream-wrapper{display:flex;flex-direction:column;flex:1 1 auto;min-width:0;overflow:hidden auto}
      .spm-ag-story .vtb-card-details-description{flex:0 0 auto;font-size:14px;line-height:1.2}
      .spm-ag-story .sn-focus-textarea-value{display:block;min-height:28px;padding-top:3px;padding-bottom:3px;border:1px solid transparent;white-space:pre-wrap;overflow-wrap:anywhere}
      .spm-ag-story .spm-uv-editing > .sn-focus-textarea-value{display:none !important}
      .spm-ag-story .vtb-card-details-stream{flex:1 0 auto;background:#f4f6f7;border-top:1px solid #e5e5e5}
      .spm-ag-story .sn-aside-wrapper{flex:0 0 320px;border-left:1px solid #e5e5e5}
      .spm-ag-story .comment-box{display:flex;align-items:flex-end;gap:12px}
      .spm-ag-story .comment-box textarea{flex:1 1 auto;min-width:0;height:53px;min-height:53px;margin:0;padding:6px 6px 6px 14px;font:15px/20px ${FONT};color:inherit;background:#fff;border:1px solid #cbcbcb;border-radius:3px;resize:none}
      .spm-ag-story.spm-cv-tabbed:not(.spm-cv-story) .comment-box textarea{box-shadow:inset 5px 0 0 #fff,inset 10px 0 0 #ffd700}
      .spm-ag-story .sn-controls{flex:0 0 auto}.spm-ag-story .activity-submit{height:34px;padding:0 14px;border:1px solid;border-radius:4px;cursor:pointer}.spm-ag-story .activity-submit:disabled{opacity:.6;cursor:default}
      .spm-ag-story .spm-ag-said{margin-top:6px;color:#b3261e;overflow-wrap:anywhere}.spm-ag-story .spm-ag-said:empty{display:none}
      .spm-ag-story li.h-card{position:relative;list-style:none;margin:0 0 10px;padding:14px 18px;background:#fff;border:1px solid #cbcbcb;border-radius:3px;overflow:hidden}
      .spm-ag-story li.h-card:not(:has(.sn-card-component_records)){box-shadow:inset 5px 0 0 #ffd700}
      .spm-ag-story .spm-ag-by{display:flex;gap:12px;color:#455464}.spm-ag-story .sn-card-component-time{margin-left:auto;color:#666;text-align:right}
      .spm-ag-story .date-calendar{display:none}
      .spm-ag-story .sn-card-component_summary{margin-top:8px;white-space:pre-wrap;overflow-wrap:anywhere}
      .spm-ag-story .sn-widget-list{margin:8px 0 0;padding:0;list-style:none}
      .spm-ag-story .sn-widget-list li{display:grid;grid-template-columns:130px minmax(0,1fr);gap:20px}
      .spm-ag-story .sn-widget-list-table-cell{overflow-wrap:anywhere}.spm-ag-story .sn-widget-list-table-cell:first-child{text-align:right;color:#666}
      .spm-ag-story .sn-widget-list-table-cell .spm-ag-was{color:#666}
      .spm-visually-hidden{position:absolute !important;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);border:0;padding:0;opacity:0}
      input.spm-switch{appearance:none;-webkit-appearance:none;flex:0 0 auto;width:28px;height:16px;margin:0;border-radius:8px;background:#c9d1d8;position:relative;cursor:pointer;transition:background .12s}
      input.spm-switch::after{content:"";position:absolute;top:2px;left:2px;width:12px;height:12px;border-radius:50%;background:#fff;transition:left .12s}
      input.spm-switch:checked{background:${C.original}}input.spm-switch:checked::after{left:14px}
      input.spm-switch:focus-visible,.spm-style-opt:focus-within,.spm-chip:focus-within{outline:2px solid #278efc;outline-offset:1px}
      .spm-tab{color:${C.muted}}.spm-tab.spm-tab-on{color:${C.navy};border-bottom-color:${C.original} !important}
      .spm-style-opt + .spm-style-opt{border-left:1px solid ${C.border}}.spm-style-opt.spm-on{background:#e8f1fc;color:#0b4f9c;font-weight:600}
      .spm-chip.spm-chip-off{opacity:.5}
      .spm-ring-chip .user-pill,.spm-ring-chip .avatar-container{position:relative}
      .spm-ring-chip .user-pill > :not(.spm-ring),.spm-ring-chip .avatar-container > :not(.spm-ring){position:relative;z-index:1}
      .spm-sk-activity.spm-sk-fresh{color:${C.copy} !important}
      .spm-sk-activity.spm-sk-fresh::before{content:"";width:.45em;height:.45em;border-radius:50%;background:currentColor;flex:0 0 auto}
      /* crowded footers: the points and pills keep their size; the missing-fields text gives way */
      li.vtb-card.spm-sketch .spm-sk-foot > :not(.spm-sk-misstext){flex-shrink:0 !important}
      li.vtb-card.spm-sketch .spm-sk-misstext{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis}
      /* Metric rail: points column on the right */
      li.vtb-card.spm-rail-on{padding-right:3.9em !important;min-height:var(--spm-rail-h)}
      li.vtb-card.spm-rail-on .spm-sk-top{margin-right:0 !important}
      :is(header, li):has(> .spm-total-colbox){padding-right:var(--spm-colbox-room, 4.2em) !important}
      li.vtb-card.spm-rail-on > .spm-roll{z-index:3 !important}
      .spm-rail .spm-rail-pts > span{display:flex;flex-direction:column;align-items:center;gap:.15em}
      .spm-rail .spm-rail-pts .spm-n{font-size:20px;font-weight:700;line-height:1}
      .spm-rail .spm-rail-pts .spm-u{font-size:11px;text-transform:uppercase;letter-spacing:.07em;opacity:.6}
      li.vtb-card.spm-sketch > .spm-roll:hover{background:color-mix(in srgb,currentColor 30%,transparent) !important}
      .spm-ui.spm-sk-num,.spm-ui.spm-sk-check,.spm-ui.spm-sk-foot{font-family:inherit;font-size:inherit;line-height:inherit;color:inherit}
      .spm-card{background:#fff;border:1px solid ${C.border};border-left:6px solid var(--spm-c);border-radius:4px;
        box-shadow:0 1px 3px rgba(3,45,66,.12)}
      .spm-head{display:flex;align-items:center;gap:10px;padding:8px 12px}
      .spm-sub{color:${C.muted};overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;min-width:0}
      .spm-hint{color:${C.muted};font-size:13px}
      .spm-input{width:100%;border:1px solid #b6bec5;border-radius:4px;padding:5px 8px;font:13px ${FONT};color:${C.text};background:#fff}
      .spm-input:hover:not(:disabled):not(:focus){background:#f4f6f8}
      .spm-input:focus{outline:2px solid #278efc;outline-offset:0;border-color:#278efc}
      textarea.spm-input{min-height:64px;resize:vertical}
      .spm-btn{border:1px solid #b6bec5;background:#fff;color:${C.text};border-radius:3px;padding:3px 10px;
        font:600 13px ${FONT};cursor:pointer;white-space:nowrap}
      .spm-btn:hover{background:#eef2f5}
      .spm-box{background:#fff;border:1px solid ${C.border};border-left:4px solid ${C.navy};border-radius:4px;
        padding:8px 12px;box-shadow:0 4px 14px rgba(3,45,66,.18)}
      .spm-box.spm-warn{border-left-color:${C.red};background:#fff6f6;color:#7f1d1d}
      .spm-last{color:${C.muted};margin-bottom:6px}
      .spm-last b{color:${C.copy}}
      .spm-next b{color:${C.navy}}
      .spm-row{display:flex;align-items:flex-start;gap:8px}
      .spm-link{color:#0b6ea8;cursor:pointer;margin-top:6px;user-select:none;font-size:13px}
      .spm-history{margin-top:4px;max-height:180px;overflow:auto;font-size:13px;color:${C.muted}}
      .spm-history div{padding:2px 0;border-top:1px solid ${C.line}}
      #sn-spm-dock{position:fixed;bottom:12px;left:12px;z-index:2147483647;width:460px;max-width:calc(100vw - 24px);display:flex;flex-direction:column;gap:6px}
      #sn-spm-dock.spm-bar{width:auto;max-width:none;flex-direction:row;align-items:stretch;gap:8px}
      .spm-bar #sn-spm-banner{flex:1 1 0;min-width:0;position:relative}
      .spm-bar #sn-spm-missing{flex:0 1 auto;max-width:38%}
      .spm-bar .spm-last{margin-bottom:2px;padding-right:140px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .spm-bar .spm-link:not(:only-child){position:absolute;top:8px;right:12px;margin:0}
      .spm-bar .spm-history{max-height:96px}
    `;
    (doc.head || doc.documentElement).appendChild(css);
  };

  // The status box lives at the bottom-left of the whole page (the top window), not in a popup.
  // While a story is open it is a bar along the bottom edge instead (clearOfPopup).
  const H = () => {
    try { const d = window.top.document; if (d && d.documentElement) return d; } catch {}
    return document;
  };
  const mk = (doc, tag, text, css) => {
    const e = doc.createElement(tag);
    if (text) e.textContent = text;
    if (css) e.style.cssText = css;
    return e;
  };
  const dock = () => {
    const doc = H();
    ensureStyles(doc);
    let d = doc.getElementById("sn-spm-dock");
    if (!d) {
      d = mk(doc, "div");
      d.id = "sn-spm-dock";
      d.className = "spm-ui";
      doc.documentElement.appendChild(d);
    }
    return d;
  };
  const dockBox = (id, warn) => {
    const doc = H();
    let b = doc.getElementById(id);
    if (!b) {
      b = mk(doc, "div");
      b.id = id;
      b.className = "spm-box" + (warn ? " spm-warn" : "");
      dock().appendChild(b);
    }
    return b;
  };
  const smallButton = (label, onClick, doc = document) => {
    const a = doc.createElement("button");
    a.type = "button";
    a.className = "spm-btn";
    a.textContent = label;
    a.onclick = onClick;
    return a;
  };

  // ---- Activity log + status box ------------------------------------------
  // Every change the script makes (or sees you make) is logged for this tab, and the status
  // box shows the latest one, the next thing to do, and an expandable history.
  const KEY_LOG = "sn_spm_log";
  const KEY_LOG_OPEN = "sn_spm_log_open";
  const KEY_DOCK_MIN = "sn_spm_dock_min";   // "1" = status box collapsed
  const getLog = () => {
    try { return JSON.parse(sessionStorage.getItem(KEY_LOG)) || []; } catch { return []; }
  };
  const logEvent = (msg, onceKey, warn) => {
    const l = getLog();
    if (onceKey && l.some((e) => e.k === onceKey)) return;   // don't repeat on page reloads
    l.push({ t: Date.now(), msg, k: onceKey || null, ...(warn && { w: 1 }) });
    sessionStorage.setItem(KEY_LOG, JSON.stringify(l.slice(-40)));
    log(msg);
    renderBanner();
  };
  const el = (tag, text, css) => {
    const e = document.createElement(tag);
    if (text) e.textContent = text;
    if (css) e.style.cssText = css;
    return e;
  };
  const hhmm = (t) => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

  let current = "";   // the current "Next:" instruction
  let renderedLogLen = -1;
  const renderBanner = () => {
    if (!current || !isOn() || !document.body) return;
    renderedLogLen = getLog().length;
    const doc = H();
    const b = dockBox("sn-spm-banner");
    b.replaceChildren();
    if (sessionStorage.getItem(KEY_DOCK_MIN) === "1") {   // collapsed with ✕
      const t = mk(doc, "div", "▸ Sprint planning: show status"); t.className = "spm-link"; t.style.marginTop = "0";
      t.onclick = () => { sessionStorage.setItem(KEY_DOCK_MIN, "0"); renderBanner(); };
      b.appendChild(t);
      const dk = dock();
      dk.dataset.owner = onStoryForm() ? "story" : "top";
      dk.dataset.beat = String(Date.now());
      safely("statusBar", clearOfPopup);
      return;
    }
    const l = getLog();
    const last = l[l.length - 1];
    if (last) {
      const d = mk(doc, "div"); d.className = "spm-last";
      d.append(mk(doc, "b", last.w ? "⚠ " : "✔ ", last.w ? `color:${C.red}` : ""), mk(doc, "span", last.msg));
      b.appendChild(d);
    }
    const row = mk(doc, "div"); row.className = "spm-row";
    const next = mk(doc, "div", "", "flex:1"); next.className = "spm-next";
    next.append(mk(doc, "b", "Next: "), mk(doc, "span", current));
    row.appendChild(next);
    const x = smallButton("✕", () => { sessionStorage.setItem(KEY_DOCK_MIN, "1"); renderBanner(); }, doc);
    x.title = "Collapse"; row.appendChild(x);
    b.appendChild(row);
    if (l.length) {
      const open = sessionStorage.getItem(KEY_LOG_OPEN) === "1";
      const t = mk(doc, "div", `${open ? "▾ Hide history" : "▸ Show history"} (${l.length})`); t.className = "spm-link";
      t.onclick = () => { sessionStorage.setItem(KEY_LOG_OPEN, open ? "0" : "1"); renderBanner(); };
      b.appendChild(t);
      if (open) {
        const list = mk(doc, "div"); list.className = "spm-history";
        for (const e of l.slice().reverse()) list.appendChild(mk(doc, "div", `${hhmm(e.t)}  ·  ${e.msg}`));
        b.appendChild(list);
      }
    }
    const dk = dock();
    dk.dataset.owner = onStoryForm() ? "story" : "top";
    dk.dataset.beat = String(Date.now());
    safely("statusBar", clearOfPopup);
  };
  const banner = (text) => { current = text; renderBanner(); };

  // Story frames keep the status box "alive"; when no story is open (popup closed), the top
  // window takes it over and shows the latest action with a hint for what to do next.
  const beatDock = () => {
    if (!current || !onStoryForm()) return;
    if (getLog().length !== renderedLogLen) renderBanner();
    const d = H().getElementById("sn-spm-dock");
    if (d) { d.dataset.owner = "story"; d.dataset.beat = String(Date.now()); }
    safely("statusBar", clearOfPopup);
  };
  const idleDock = () => {
    if (window !== window.top || !isOn() || !document.body || onStoryForm()) return;
    const d = document.getElementById("sn-spm-dock");
    const storyAlive = d && d.dataset.owner === "story" && Date.now() - Number(d.dataset.beat || 0) < 3000;
    if (storyAlive) return;
    d?.querySelectorAll(".spm-warn").forEach((n) => n.remove());   // notes from closed stories
    if (d?.classList.contains("spm-bar")) { d.classList.remove("spm-bar"); d.style.right = ""; }   // back to the corner
    if (d && d.dataset.owner === "top" && getLog().length === renderedLogLen) return;
    current = settings().rollover && CFG.boardCards
      ? "click ⇥ on a card to finish that story or move it to the next sprint, or ▶ Plan the sprint to go through them all. Double-click a card's points to edit them."
      : "click ▶ Plan the sprint to go through your unfinished stories.";
    renderBanner();
  };

  // Turning the mode off removes everything the script added to the page
  const cleanupUi = () => {
    document.querySelectorAll(".sn-spm-missing").forEach((n) => n.classList.remove("sn-spm-missing"));
    // board badges and icons stay (they work with the mode off); only ⇥ is switched off
    H().getElementById("sn-spm-dock")?.remove();
    document.getElementById("sn-spm-card")?.remove();
    restoreFormScroll();
    try { if (window.frameElement) { unfit(window.frameElement); unroundCorners(window.frameElement.ownerDocument); } } catch {}
    document.getElementById("sn-spm-enh-info")?.remove();
    restoreCondensed();
    current = "";
    formShown = "";
  };

  // Floating toggle: top frame only
  // ⚙ shows an amber dot while anything on this tab has been reported as a problem
  const healthBadge = () => {
    if (window !== window.top) return;
    const gear = document.getElementById("sn-spm-gear");
    if (!gear) return;
    const problems = problemsNow().length;
    let dot = gear.querySelector(".spm-health-dot");
    if (!problems) { dot?.remove(); gear.title = "SNOWboard settings: choose what's shown"; return; }
    if (!dot) {
      dot = mk(document, "span", "", "position:absolute;top:-2px;right:-2px;min-width:14px;height:14px;padding:0 3px;border-radius:7px;" +
        "background:#e0a800;color:#1d2a35;font:700 11px/14px " + FONT + ";border:2px solid #fff;pointer-events:none");
      dot.className = "spm-health-dot";
      gear.style.position = "relative";
      gear.appendChild(dot);
    }
    dot.textContent = String(problems);
    gear.title = `SNOWboard: ${problems} problem${problems === 1 ? "" : "s"} on this page. Open ⚙ for details`;
  };
  // ---- ⚙ Settings panel ---------------------------------------------------------
  // Tabs by where things show up, one line per option with a switch, explanations in
  // ⓘ tooltips, dependent options inline, and problems as one banner.
  const SHORT = { sizeBar: "Story size bar", cvOn: "Restyle the card view", cvFacts: "Key facts strip", cvDetails: "Story details", cvSplit: "Story tabs",
    rollover: "⇥ Plan this story", wrapTitle: "Wrap long titles", wrapNote: "Wrap the note", ageColors: "Highlight overdue ages", totals: "Column and swimlane totals",
    sprintTotal: "Sprint total by the title", spPeople: "By person switch", spStates: "Points by state", spStory: "Story view", capacityRings: "Capacity rings on people",
    condensed: "Condensed story form", pmHealth: "Status, phase and state bar", pmCards: "Compact cards" };
  /** @type {{ id: string, title: string, groups: [title: string, keys: string[]][] }[]} */
  const TABS = [
    { id: "cards", title: "Cards", groups: [["Card style", ["cardStyle"]], ["Pick what to add", ["@picks"]], ["On every card", ["sizeBar", "rollover", "wrapTitle", "wrapNote", "ageColors"]]] },
    { id: "totals", title: "Totals", groups: [["On the board", ["totals", "sprintTotal", "capacityRings"]], ["On the Sprint Planning page", ["spPeople", "spStates", "spStory"]], ["Capacity", ["@capacity"]]] },
    { id: "view", title: "Card view", groups: [["", ["cvOn"]], ["When you open a card", ["cvFacts", "cvDetails", "@order", "cvSplit"]]] },
    { id: "form", title: "Story form", groups: [["When you open a story's form", ["condensed"]]] },
    { id: "plan", title: "Plan", groups: [["Stories in the planning queue", ["planMine"]], ["Fields in the planning queue", PLAN_FIELDS.map(([f]) => `plan_${f}`)], ["Partly done", ["planOneNote", "planSubtract"]]] },
    { id: "projects", title: "Projects", groups: [["On the project page", ["pmHealth", "pmCards"]]] }
  ];
  // The options that do something on the cards as they are set now
  const inPanel = (k) => k === "sizeBar" ? shown("points") !== "off" : k === "wrapNote" ? shown("note") === "text" : k === "ageColors" ? shown("note") !== "off" || shown("step") !== "off" : true;
  const STYLE_PREVIEW = { none: [[5, 4], [11, 4]], quiet: [[4, 20], [9, 4], [15, 12]], metric: [[5, 15], [11, 15]] };
  const KEY_TAB = "sn_spm_settings_tab";
  const infoDot = (text, title) => {
    const i = el("span", "i", `flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;width:15px;height:15px;border-radius:50%;` +
      `border:1px solid ${C.border};color:${C.muted};font:600 11px ${FONT};cursor:help`);
    i.className = "spm-info";
    i.setAttribute("aria-label", text);
    hoverTip(i, () => showListTip(i, title, [text]));
    return i;
  };
  const switchRow = (d) => {
    const row = el("label", "", `display:flex;align-items:center;gap:8px;padding:${d.section === "cards" ? 2 : 5}px 0;border-top:1px solid #f0f3f5;cursor:pointer`);   // the Cards tab is the longest
    row.dataset.key = d.key;
    const cb = el("input"); cb.type = "checkbox"; cb.className = "spm-switch"; cb.checked = !!settings()[d.key];
    cb.addEventListener("change", () => setSetting(d.key, cb.checked));
    row.append(cb, el("span", SHORT[d.key] || d.label, "flex:1"));
    if (d.hint) row.append(infoDot(d.hint, SHORT[d.key] || d.label));
    return row;
  };
  const redrawTab = (focus) => {
    document.querySelector("#sn-spm-settings .spm-tab-on")?.click();
    document.querySelector(`#sn-spm-settings ${focus}`)?.focus();
  };
  // How each thing is shown, one row each, the choices under each other in columns
  const PICKS = { off: "Off", icon: "Icon", text: "Text", circle: "Circle", rail: "Rail" };
  const preset = () => PRESETS[settings().cardStyle];
  const pickRow = ({ k, label, options, hint }) => {
    const row = el("div", "", "display:flex;align-items:center;gap:6px;padding:1px 0;border-top:1px solid #f0f3f5");
    row.dataset.key = `pick_${k}`;
    row.setAttribute("role", "radiogroup"); row.setAttribute("aria-label", label);
    const can = settings().cardStyle === "pills" ? options.filter((v) => v === "off" || v === "text") : options;
    const seg = el("span", "", `display:inline-flex;border:1px solid ${C.border};border-radius:6px;overflow:hidden;margin-right:${44 * HOW.filter((v) => !can.includes(v)).length}px`);
    for (const value of can) {
      const opt = el("label", "", "width:44px;box-sizing:border-box;text-align:center;line-height:19px;cursor:pointer;font-size:13px"), rb = el("input");
      opt.className = "spm-style-opt";
      rb.type = "radio"; rb.name = `spm-pick-${k}`; rb.value = value; rb.className = "spm-visually-hidden"; rb.checked = shown(k) === value;
      opt.classList.toggle("spm-on", rb.checked);
      rb.addEventListener("change", () => { if (rb.checked) { setSetting(preset().save + k, value); redrawTab(`input[name="spm-pick-${k}"]:checked`); } });
      opt.append(rb, el("span", PICKS[value]));
      seg.append(opt);
    }
    row.append(el("span", label, "flex:1;white-space:nowrap"), seg, infoDot(hint, label));
    return row;
  };
  const STYLE_NAMES = { none: "Original", quiet: "Quiet", metric: "Metric rail" };
  // Beside the heading once a choice differs from the style's own: puts them all back
  const presetReset = () => {
    const { save, picks } = preset(), style = settings().cardStyle;
    if (CARD_PICKS.every(({ k }) => shown(k) === picks[k])) return null;
    const b = el("button", `Reset to ${STYLE_NAMES[style] || "standard"}`, `border:0;background:none;padding:0;color:${C.original};font:600 11px ${FONT};cursor:pointer;text-decoration:underline`);
    b.type = "button"; b.className = "spm-preset-reset";
    b.addEventListener("click", () => { setSetting(Object.fromEntries(CARD_PICKS.map(({ k }) => [save + k, picks[k]]))); redrawTab("[data-key='cardStyle'] input:checked"); });
    return b;
  };
  const styleRow = (d) => {
    const box = el("div", "", `display:flex;border:1px solid ${C.border};border-radius:6px;overflow:hidden`);
    box.dataset.key = d.key;
    box.setAttribute("role", "radiogroup");
    for (const [value, text] of d.options) {
      const opt = el("label", "", "flex:1 1 auto;display:flex;flex-direction:column;align-items:center;gap:3px;padding:4px 0;cursor:pointer;font-size:13px;white-space:nowrap");
      opt.className = "spm-style-opt";
      opt.title = text;
      const rb = el("input"); rb.type = "radio"; rb.name = `spm-${d.key}`; rb.value = value; rb.className = "spm-visually-hidden";
      rb.checked = settings()[d.key] === value;
      rb.addEventListener("change", () => { 
        if (!rb.checked) return;
        setSetting(d.key, value);
        redrawTab(`input[name="spm-${d.key}"]:checked`);   // the options below depend on it
      });
      opt.classList.toggle("spm-on", rb.checked);
      const thumb = el("span", "", `position:relative;display:block;width:46px;height:22px;border:1px solid ${C.border};border-radius:3px;background:#fff`);
      for (const [top, right] of STYLE_PREVIEW[value] || []) thumb.append(el("span", "", `position:absolute;left:4px;right:${right}px;top:${top}px;height:2px;background:#9fb3c2`));
      if (value === "metric") thumb.append(el("span", "", `position:absolute;right:0;top:0;bottom:0;width:11px;border-left:1px solid ${C.border};background:#f4f6f8`));
      opt.append(rb, thumb, el("span", STYLE_NAMES[value] || text));
      box.append(opt);
    }
    const wrap = el("div");
    wrap.append(box);
    return wrap;
  };
  // Flag when empty: the master switch, then the fields as chips (click: on/off; ×: remove your own)
  const requiredFieldsBox = () => {
    const box = el("div", "", "padding:0 0 2px");
    box.className = "spm-required-fields";
    const save = (list) => {
      setSetting("cardFields", list.map(({ field, label, icon, on, builtIn }) => ({ field, label, icon, on, builtIn: !!builtIn })));
      for (const k of Object.keys(cardInfo)) delete cardInfo[k];
      absentFields.clear();
      box.replaceWith(requiredFieldsBox());
    };
    box.append(pickRow(CARD_PICKS.find((d) => d.k === "alert")));
    const list = allCardFields();
    const chips = el("div", "", "display:flex;flex-wrap:wrap;gap:5px;padding:4px 0 2px 36px");
    list.forEach((m, i) => {
      const chip = el("label", "", `display:inline-flex;align-items:center;gap:4px;border:1px solid ${C.border};border-radius:12px;padding:1px 8px 1px 2px;font-size:13px;cursor:pointer`);
      chip.className = "spm-chip" + (m.on === false ? " spm-chip-off" : "");
      chip.dataset.field = m.field;
      chip.title = `${m.label || m.field} (field ${m.field}): ${m.on === false ? "not flagged" : "flagged when empty"}. Click to switch.`;
      const cb = el("input"); cb.type = "checkbox"; cb.className = "spm-visually-hidden"; cb.checked = m.on !== false;
      cb.addEventListener("change", () => { list[i] = { ...m, on: cb.checked }; save(list); });
      chip.append(cb, el("span", m.icon, `display:inline-flex;align-items:center;justify-content:center;min-width:17px;height:17px;padding:0 3px;border-radius:9px;` +
        `background:${m.on === false ? C.muted : C.red};color:#fff;font:700 11px ${FONT}`), el("span", m.label || m.field));
      if (!m.builtIn) {
        const x = smallButton("×", (e) => { e.preventDefault(); list.splice(i, 1); save(list); });
        x.title = `Remove ${m.label || m.field}`;
        x.style.cssText = "border:0;background:none;padding:0 0 0 2px;color:inherit;cursor:pointer;font-size:13px;line-height:1";
        chip.append(x);
      }
      chips.append(chip);
    });
    const form = el("div", "", "display:none;gap:4px;align-items:center;padding:4px 0 0 36px");
    form.className = "spm-add-field";
    const plus = smallButton("+ Field", () => { form.style.display = "flex"; plus.style.display = "none"; inField.focus(); });
    plus.style.cssText = `border:1px dashed ${C.border};border-radius:12px;background:none;padding:1px 8px;font-size:13px;color:${C.original};cursor:pointer`;
    chips.append(plus);
    const inField = el("input", "", "width:6.5em;padding:2px 5px;font-size:13px"); inField.placeholder = "field name"; inField.className = "spm-input";
    const inIcon = el("input", "", "width:3em;padding:2px 5px;font-size:13px"); inIcon.placeholder = "Ep"; inIcon.maxLength = 2; inIcon.className = "spm-input";
    const inLabel = el("input", "", "width:6em;padding:2px 5px;font-size:13px"); inLabel.placeholder = "label"; inLabel.className = "spm-input";
    const msg = el("div", "", `color:${C.red};font-size:11px;padding-left:36px`);
    const addBtn = smallButton("Add", () => {
      const field = inField.value.trim(), icon = inIcon.value.trim(), label = inLabel.value.trim() || field;
      if (!FIELD_RE.test(field)) { msg.textContent = "Field: letters, digits and underscores only, starting with a letter."; return; }
      if (!icon) { msg.textContent = "Give it a letter or two for the tag."; return; }
      if (list.some((m) => m.field === field)) { msg.textContent = `"${field}" is already in the list.`; return; }
      list.push({ field, label, icon, on: true });
      save(list);
    });
    form.append(inField, inIcon, inLabel, addBtn);
    box.append(chips, form, msg);
    return box;
  };
  const capacityGroup = () => {
    const box = el("div");
    const row = el("label", "", "display:flex;align-items:center;gap:8px;padding:5px 0;border-top:1px solid #f0f3f5");
    row.dataset.key = "capacity";
    const cap = el("input", "", "width:4em;padding:2px 6px;font-size:13px;text-align:right"); cap.type = "number"; cap.min = "1"; cap.step = "1";
    cap.className = "spm-input"; cap.value = String(capacity());
    cap.addEventListener("change", () => { const v = Number(cap.value); if (v > 0) setSetting("capacity", v); else cap.value = String(capacity()); });
    row.append(el("span", "Per person", "flex:1"), cap, el("span", "pts", `color:${C.muted}`),
      infoDot("One person's capacity for a sprint. Cards and their size bars are measured against it, and so are the totals when one person is selected.", "Per person"));
    let team = null;
    try { team = window.top.__spmTeamCap || null; } catch {}
    const trow = el("div", "", "display:flex;align-items:center;gap:8px;padding:5px 0;border-top:1px solid #f0f3f5");
    trow.dataset.key = "teamCapacity";
    const what = !team ? "shown on a single-sprint board" : team.why === "sprint" ? `from the sprint · ${team.cap} pts`
      : team.why === "estimate" ? `estimated · ${team.people} × ${capacity()} = ${team.cap} pts` : team.why === "selected" ? `${team.people} selected · ${team.cap} pts` : `one person · ${team.cap} pts`;
    trow.append(el("span", "Team", "flex:1"), el("span", what, `color:${C.muted};font-size:13px`),
      infoDot("The sprint total and column totals are measured against the team's pooled capacity: the sprint record's capacity field, or an estimate of people × per-person capacity. With people selected in the board's filter, their capacities instead.", "Team"));
    box.append(row, trow);
    return box;
  };
  // The order of the story view's right column: set there, put back here
  const orderRow = () => {
    const row = el("div", "", "display:flex;align-items:center;gap:8px;padding:5px 0;border-top:1px solid #f0f3f5"), own = !!settings().cvOrder;
    row.dataset.key = "cvOrder";
    const reset = smallButton("Reset", () => { setSetting("cvOrder", undefined); row.replaceWith(orderRow()); });
    reset.disabled = !own; reset.setAttribute("aria-label", "Reset the section order");
    row.append(el("span", "Section order", "flex:1"), el("span", own ? "yours" : "standard", `color:${C.muted};font-size:13px`), reset,
      infoDot("The sections at the right of an open card. To move one, hold the dots at its top left corner and drag, or press the up and down arrow keys on them. The order is the same for every story.", "Section order"));
    return row;
  };
  // Problems: one banner when there are any; Details opens the list with Copy details
  const healthSection = () => {
    const list = healthList(), problems = problemsNow(), notes = list.filter((x) => x.level !== "problem" && !x.left).length;
    const earlier = list.filter((x) => x.level === "problem" && x.left).length, count = (n, what) => `${n} ${what}${n === 1 ? "" : "s"}`;
    if (!list.length) return null;
    const box = el("div", "", problems.length
      ? "margin:0 12px 8px;background:#fff4d6;border:1px solid #f0d58a;color:#6b4700;border-radius:5px;padding:8px 12px;font-size:13px"
      : `margin:0 12px 8px;background:#f4f6f8;border:1px solid ${C.line};color:${C.muted};border-radius:5px;padding:8px 12px;font-size:13px`);
    box.className = "spm-health";
    const head = el("div", "", "display:flex;gap:6px;align-items:center");
    head.append(el("span", problems.length ? `⚠ ${count(problems.length, "problem")} on this page` : notes ? `ℹ ${count(notes, "note")} on this page` : `ℹ ${count(earlier || list.length, earlier ? "problem" : "note")} on an earlier page`, "flex:1"));
    const details = el("div", "", "display:none;margin-top:5px");
    const toggle = smallButton("Details", () => { const open = details.style.display === "none"; details.style.display = open ? "block" : "none"; toggle.textContent = open ? "Hide" : "Details"; });
    toggle.style.cssText = "border:0;background:none;padding:0;color:inherit;text-decoration:underline;cursor:pointer;font-size:13px";
    head.append(toggle);
    for (const x of list) {
      const row = el("div", "", "display:flex;gap:6px;padding:2px 0;line-height:1.35");
      row.append(el("span", x.level === "problem" ? "⚠" : "ℹ", "flex:0 0 auto"), el("span", x.left ? `Earlier page (${x.where}, ${hhmm(x.at)}): ${x.msg}` : x.msg));
      details.append(row);
    }
    const copy = smallButton("Copy details", () => {
      const text = [`SNOWboard v${VERSION}`, `Page: ${location.pathname}`, ...list.map((x) =>
        `${x.level === "problem" ? "Problem" : "Note"} (${x.left ? "earlier page " : ""}${x.where}, ${new Date(x.at).toLocaleTimeString()}): ${x.msg}`)].join("\n");
      (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => { copy.textContent = "Copied"; }, () => { window.prompt("Copy these details:", text); });
    });
    copy.style.marginTop = "4px";
    details.append(copy, Object.assign(el("div", "Also in the browser console (F12) as [SNOWboard] warnings."), { className: "spm-hint" }));
    box.append(head, details);
    return box;
  };
  // ---- ⚙ > Check this page ---------------------------------------------------------
  // For after a ServiceNow upgrade: which of the page parts and fields the script needs are still
  // there. Runs only when clicked. Every frame answers for itself; the result has names and counts
  // only, no story data, so it can be sent to whoever fixes the script.
  const CHECK_EVENT = "sn-spm-check";
  const pageParts = () => {
    const n = (sel) => document.querySelectorAll(sel).length, out = [];
    const part = (name, count, use) => out.push({ name, ok: !!count, count: Number(count), use });
    if (isBoardFrame()) {
      const cards = n("li.vtb-card");
      part("Cards (li.vtb-card)", cards, "everything on the board");
      if (cards || findCards().length) {
        part("Story numbers on the cards", findCards().length, "badges, totals, planning");
        part("Number links (a.open-record-button)", n("li.vtb-card :is(a.sn-card-component-detail, a.open-record-button)"), "totals, opening a story");
        part("Card titles", n("li.vtb-card .vtb-card-header-wrapper"), "card styles");
        part("Card footers", n("li.vtb-card .vtb-card-component-meta-wrapper"), "card styles");
      }
      part("Column headers", n("li.v-lane-header-item"), "column totals");
      const modal = openCardView();
      if (modal) for (const [name, sel, use] of [["Story view: number", ".modal-header .modal-title a", "all of the story view"], ["Story view: description", ".vtb-card-details-description", "Summary tab"],
        ["Story view: activity", ".sn-stream", "tabs and dots"], ["Story view: side panel", ".sn-aside-wrapper", "story details"]]) part(name, modal.querySelectorAll(sel).length, use);
    }
    if (planningRoot()) {
      const links = n(".ag_sprint_planning .edit-sprint-link");
      part("Sprint Planning: sprints", links, "As cards, By person, Plan the sprint");
      part("Sprint Planning: toolbar", n(".ag_sprint_planning .filters-left"), "As cards, By person");
    }
    if (onStoryForm()) {
      part("Story form: number", storyNumber() ? 1 : 0, "the story form's header and checks");
    }
    return out;
  };
  const answerCheck = (e) => { try { const parts = pageParts(); if (parts.length) e.detail.push(...parts); } catch (err) { e.detail.push({ name: `Check in ${location.pathname}: ${err.message}`, ok: false, count: 0, use: "" }); } };
  try {
    const top = window.top;
    top.addEventListener(CHECK_EVENT, answerCheck);
    window.addEventListener("pagehide", () => { try { top.removeEventListener(CHECK_EVENT, answerCheck); } catch {} });
  } catch {}
  const checkFields = async (table, fields, use) => {
    try {
      const row = ((await api(`/api/now/table/${table}?sysparm_limit=1&sysparm_exclude_reference_link=true`)) || [])[0];
      if (!row) return { name: `Table ${table}: no record to look at`, ok: false, count: 0, use };
      const gone = fields.filter((f) => !(f in row));
      return { name: gone.length ? `Table ${table}: missing ${gone.join(", ")}` : `Table ${table}`, ok: !gone.length, count: fields.length - gone.length, use };
    } catch (err) { return { name: `Table ${table}: ${(/HTTP \d+/.exec(err.message) || ["couldn't be read"])[0]}`, ok: false, count: 0, use }; }
  };
  const checkPage = async (panel) => {
    panel.querySelector(".spm-check")?.remove();
    const box = el("div", "", `margin:8px 12px;border:1px solid ${C.line};border-radius:4px;padding:8px 12px;font-size:13px;line-height:1.35`);
    box.className = "spm-check"; box.setAttribute("role", "status");
    box.textContent = "Checking…";
    panel.querySelector("[role=tablist]").before(box);
    panel.scrollTop = 0;
    const page = [];
    window.dispatchEvent(new CustomEvent(CHECK_EVENT, { detail: page }));
    const list = [...page, ...await Promise.all([
      checkFields(CFG.table, ["number", "short_description", "state", CFG.pointsField, CFG.sprintField, "assigned_to", "assignment_group", CFG.notesField, ...CFG.requiredFields], "all of the script"),
      checkFields("rm_sprint", ["short_description", "start_date", "end_date", "state", "assignment_group"], "next sprint, planning")])];
    const bad = list.filter((x) => !x.ok).length;
    box.replaceChildren(el("b", bad ? `⚠ ${bad} of ${list.length} not found` : `✓ All ${list.length} found`));
    if (!page.length) box.append(el("div", "No board or story the script knows is open here. Open one and check again. If one is open, it's a page the script doesn't know, such as a board in the newer Collaborative Work Management.", "margin-top:4px"));
    for (const x of [...list].sort((a, b) => a.ok - b.ok)) box.append(el("div", `${x.ok ? "✓" : "⚠"} ${x.name}${x.ok || !x.use ? "" : `. Used for: ${x.use}`}`, `margin-top:4px;color:${x.ok ? C.muted : C.text}`));
    const copy = smallButton("Copy result", () => {
      const text = [`SNOWboard v${VERSION}, page check`, ...list.map((x) => `${x.ok ? "OK" : "MISSING"} ${x.name} (${x.count})`), ...(page.length ? [] : ["No known board or story on this page"]),
        ...healthList().map((x) => `${x.level === "problem" ? "Problem" : "Note"}${x.left ? ` (earlier page ${x.where})` : ""}: ${x.msg}`)].join("\n");
      (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => { copy.textContent = "Copied"; }, () => { window.prompt("Copy this result:", text); });
    });
    copy.style.marginTop = "8px";
    box.append(copy);
  };
  // In the header of ⚙: the whole script on or off
  const scriptSwitch = (note) => {
    const row = el("label", "", "display:flex;align-items:center;gap:6px;cursor:pointer;font-size:13px;font-weight:600");
    row.dataset.key = "scriptOn";
    row.title = OFF ? "Turn the script back on. Reloads the page." : "Off: plain ServiceNow everywhere, until you turn it back on here. Reloads the page.";
    const cb = el("input"); cb.type = "checkbox"; cb.className = "spm-switch"; cb.checked = !OFF;
    // still here after this: the browser asked about unsaved changes, or the reload is on its way
    cb.addEventListener("change", () => { note.hidden = false; note.textContent = `Turning ${cb.checked ? "on" : "off"}: finishes when the page reloads.`; setOff(!cb.checked); });
    row.append(cb, el("span", "Script on"));
    return row;
  };
  const openSettings = () => {
    const open = document.getElementById("sn-spm-settings");
    if (open) { open.remove(); return; }
    ensureStyles();
    const panel = el("div", "", "position:fixed;bottom:66px;right:22px;z-index:2147483647;width:340px;max-height:calc(100vh - 90px);overflow-y:auto;" +
      "padding:0;border-radius:8px");
    panel.id = "sn-spm-settings";
    panel.className = "spm-ui spm-box";
    const head = el("div", "", "display:flex;align-items:center;gap:8px;padding:10px 12px 8px");
    const close = smallButton("✕", () => panel.remove());
    close.setAttribute("aria-label", "Close settings");
    const note = el("div", OFF ? "Everything is off: this is plain ServiceNow. Your settings are kept." : "", "padding:0 12px 10px");
    note.className = "spm-hint";
    note.hidden = !OFF;
    head.append(el("b", "SNOWboard", "font-size:14px"), el("span", `v${VERSION}`, `flex:1;font-size:11px;color:${C.muted}`), scriptSwitch(note), close);
    panel.append(head, note);
    if (OFF) { document.body.appendChild(panel); return; }
    const health = healthSection();
    if (health) panel.appendChild(health);
    const tabs = el("div", "", `display:flex;gap:16px;padding:0 12px;border-bottom:1px solid ${C.line}`);
    tabs.setAttribute("role", "tablist");
    const body = el("div", "", "padding:6px 12px 4px;min-height:250px");
    let current = sessionStorage.getItem(KEY_TAB) || "cards";
    if (!TABS.some((t) => t.id === current)) current = "cards";
    const show = (id) => {
      current = id;
      sessionStorage.setItem(KEY_TAB, id);
      for (const t of tabs.children) { const on = t.dataset.tab === id; t.classList.toggle("spm-tab-on", on); t.setAttribute("aria-selected", String(on)); }
      body.replaceChildren();
      const tab = TABS.find((t) => t.id === id);
      body.dataset.tab = id;
      for (const [title, all] of tab.groups) {
        const keys = all.filter(inPanel);
        if (!keys.length) continue;
        const reset = keys.includes("@picks") && presetReset();
        if (title) {
          const h = el("div", "", "display:flex;align-items:baseline;justify-content:space-between;margin:7px 0 4px");
          h.append(el("span", title, `font-size:11px;font-weight:700;color:${C.muted};text-transform:uppercase;letter-spacing:.05em`), ...(reset ? [reset] : []));
          body.append(h);
        }
        for (const k of keys) {
          if (k === "@capacity") { body.append(capacityGroup()); continue; }
          if (k === "@order") { body.append(orderRow()); continue; }
          if (k === "@picks") { body.append(...CARD_PICKS.map((d) => (d.k === "alert" ? requiredFieldsBox() : pickRow(d)))); continue; }
          const d = SETTINGS.find((x) => x.key === k);
          if (d) body.append(d.type === "choice" ? styleRow(d) : switchRow(d));
        }
      }
    };
    for (const t of TABS) {
      const b = el("button", t.title, `border:0;background:none;padding:6px 0;font:600 13px ${FONT};cursor:pointer;border-bottom:2px solid transparent`);
      b.type = "button";
      b.className = "spm-tab";
      b.dataset.tab = t.id;
      b.setAttribute("role", "tab");
      b.addEventListener("click", () => show(t.id));
      tabs.append(b);
    }
    panel.append(tabs, body);
    const foot = el("div", "", `display:flex;padding:6px 12px 10px;font-size:11px;color:${C.muted}`);
    const help = el("a", "Help", `margin-left:auto;color:${C.original}`);
    help.href = "https://github.com/cozmomk/snowboard#readme";
    help.target = "_blank";
    help.rel = "noopener noreferrer";
    const check = smallButton("Check this page", () => checkPage(panel));
    check.className = "spm-check-btn";
    check.title = "After a ServiceNow upgrade: checks that the parts and fields this script needs are still there";
    check.style.cssText = `margin-left:auto;border:0;background:none;padding:0;color:${C.original};font-size:11px;cursor:pointer;text-decoration:underline`;
    help.style.marginLeft = "12px";
    foot.append(el("span", "Saved in this browser"), check, help);
    panel.append(foot);
    document.body.appendChild(panel);
    show(current);
  };

  const ensureToggle = () => {
    if (window !== window.top || !document.body) return;
    if (!document.getElementById("sn-spm-controls")) {
      ensureStyles();
      document.getElementById("sn-spm-toggle-v2")?.remove();   // pre-3.4 standalone button
      const wrap = el("div", "", "position:fixed;bottom:18px;right:22px;z-index:2147483647;display:flex;gap:6px;align-items:center");
      wrap.id = "sn-spm-controls";
      const gear = document.createElement("button");
      gear.id = "sn-spm-gear";
      gear.type = "button";
      gear.textContent = "⚙";
      gear.title = "SNOWboard settings: choose what's shown";
      gear.style.cssText = `width:34px;height:34px;border-radius:50%;border:0;color:#fff;background:${C.navy};` +
        `font:20px/1 ${FONT};cursor:pointer;box-shadow:0 4px 14px rgba(3,45,66,.3)`;
      gear.addEventListener("click", (e) => { if (e.isTrusted) openSettings(); });
      const btn = document.createElement("button");
      btn.id = "sn-spm-toggle-v2";
      btn.type = "button";
      btn.style.cssText = `padding:8px 16px;border-radius:18px;border:0;color:#fff;font:600 13px ${FONT};` +
        "cursor:pointer;box-shadow:0 4px 14px rgba(3,45,66,.3)";
      btn.addEventListener("click", (e) => {
        if (!e.isTrusted) return log("ignored a scripted click on the toggle button");
        toggle("button");
      });
      wrap.append(gear, ...(OFF ? [] : [btn]));
      if (OFF) { gear.title = "SNOWboard is turned off. Click to turn it back on"; gear.style.background = "#7b8794"; }
      document.body.appendChild(wrap);
    }
    if (OFF) return;
    const btn = document.getElementById("sn-spm-toggle-v2");
    const text = isOn() ? "● Sprint planning: ON" : "○ Sprint planning: OFF";
    if (btn.textContent === text) return;
    btn.textContent = text;
    btn.style.backgroundColor = isOn() ? C.copy : C.navy;
  };

  function toggle(source) {
    setOn(!isOn());
    formShown = "";
    log("mode", isOn() ? "ON" : "OFF", "via", source);
    ensureToggle();
    if (!isOn()) cleanupUi();
  }

  document.addEventListener("keydown", (e) => {
    if (!OFF && e.isTrusted && e.altKey && e.shiftKey && e.code === "KeyS") { e.preventDefault(); toggle("Alt+Shift+S"); }
  }, true);

  // ---- ServiceNow helpers --------------------------------------------------
  const gf = () => W.g_form;

  const onStoryForm = () => {
    const g = gf();
    try { return g && g.getTableName && g.getTableName() === CFG.table; } catch { return false; }
  };

  const recordId = () => {
    try { return (gf().getUniqueValue && gf().getUniqueValue()) || ""; } catch { return ""; }
  };
  const storyNumber = () => (gf().getValue("number") || "").trim();

  // Some pages (the Agile board's) put their own animate and scrollTo on every element: these are the browser's
  const animate = (n, frames, options) => Element.prototype.animate.call(n, frames, options);
  const scrollBox = (n, to) => Element.prototype.scrollTo.call(n, to);

  // Table API call using the session token ServiceNow exposes as g_ck
  // A read that keeps failing isn't sent again right away: after the second failure the same address
  // waits 5 seconds, then twice as long each time, up to 5 minutes. Without this, a table that is
  // gone or closed after an upgrade would be asked for again on every pass
  const failedReads = {};   // address -> { n, until, error }
  // The user asked for it (a click on Submit or Retry): what failed before is tried again at once
  const tryAgain = (...parts) => { for (const path of Object.keys(failedReads)) if (parts.some((x) => path.includes(x))) delete failedReads[path]; };
  // 401, or a page where data was asked for: the session is over. (Callers tell a refusal by the "HTTP" it starts with)
  const SIGNED_OUT = "you're signed out. Sign in, then reload this page";
  const httpError = (status) => new Error(status === 401 ? `HTTP 401: ${SIGNED_OUT}` : `HTTP ${status}`);
  // A save, and the reads it waits for, aren't waited for forever: without an answer it counts as lost, and is checked
  const inTime = (ms) => ({ signal: AbortSignal.timeout(ms) });
  const tooSlow = (err, ms) => (err && err.name === "TimeoutError" ? Object.assign(new Error(`no answer in ${Math.round(ms / 1000)} seconds`), { slow: true }) : err);
  const cutOff = (err) => (err.slow ? "ServiceNow didn't answer in time" : "The connection dropped");
  // own: the caller says itself when its answer changes the board (the stories, read again every 20 s); wait: give up after this long
  const api = async (path, own = false, wait = 0) => {
    const was = failedReads[path];
    if (was && Date.now() < was.until) throw new Error(was.error);
    try {
      const r = await fetch(path, {
        credentials: "same-origin",
        headers: { Accept: "application/json", "X-UserToken": W.g_ck || "" },
        ...(wait ? inTime(wait) : {})
      });
      if (!r.ok) throw r.status === 401 ? httpError(401) : new Error(`HTTP ${r.status} for ${path}`);
      const result = (await r.json().catch((err) => { throw err instanceof SyntaxError ? new Error(`HTTP ${r.status}, but a page instead of data: ${SIGNED_OUT}`) : err; })).result;
      delete failedReads[path];
      return result;
    } catch (e) {
      const err = tooSlow(e, wait);
      const n = (was ? was.n : 0) + 1;
      failedReads[path] = { n, error: err.message, until: n < 2 ? 0 : Date.now() + Math.min(5000 * 2 ** (n - 2), 3e5) };
      // Leaving the page cuts its reads off, and says so just before the page goes: the same error as a
      // dropped connection. A page that is left never gets past this wait, so nobody is told
      if (err.name === "TypeError" || err.name === "AbortError") await new Promise((go) => setTimeout(go, 500));
      throw err;
    } finally { if (!own) boardChanged(true); }
  };
  // ServiceNow ignores a search condition on a field that doesn't exist and answers with other records
  // (checked on a live instance), so sprints found by date and team are checked before one is used
  const sprintsAfter = (rows, start, group) => {
    const list = rows || [];
    if (list.some((r) => !("start_date" in r) || (group && !("assignment_group" in r)))) {
      warnOnce("sprint-fields", "The sprint table (rm_sprint) no longer has the start date or assignment group the script goes by, so it doesn't suggest a next sprint; pick the sprint yourself");
      return [];
    }
    return list.filter((r) => String(uvVal(r.start_date)) > start && (!group || uvVal(r.assignment_group) === group));
  };

  // Reads for many stories: in batches, two at a time (or one, when the first answer decides the rest)
  const inBatches = (list, size, read, atOnce = 2) => {
    const chunks = [];
    for (let k = 0; k < list.length; k += size) chunks.push(list.slice(k, k + size));
    const next = () => (chunks.length ? read(chunks.shift()).then(next) : null);
    return Promise.all(Array.from({ length: atOnce }, () => Promise.resolve().then(next)));
  };

  // ---- Required fields (outlined red when empty; never blocks) --------------
  // A field can be dismissed per story ("not needed"), e.g. stories without a project.
  const KEY_DISMISS = "sn_spm_dismissed";
  const INSTANCE = Math.random().toString(36).slice(2);   // this page's script run
  let dismissedRaw = null, dismissedMap = {};   // parsed again only when what's saved changed
  const getDismissed = () => {
    let raw = null; try { raw = localStorage.getItem(KEY_DISMISS); } catch {}
    if (raw !== dismissedRaw) { dismissedRaw = raw; try { dismissedMap = JSON.parse(raw) || {}; } catch { dismissedMap = {}; } }
    return dismissedMap;
  };
  const isDismissed = (num, f) => !!getDismissed()[`${num}:${f}`];
  const dismissField = (num, field) => {
    const d = { ...getDismissed() };
    d[`${num}:${field}`] = Date.now();
    const keys = Object.keys(d).sort((a, b) => d[b] - d[a]).slice(0, 300);   // keep the newest 300
    localStorage.setItem(KEY_DISMISS, JSON.stringify(Object.fromEntries(keys.map((k) => [k, d[k]]))));
    checkRequired();
  };
  const apiValues = {};   // sys_id -> values of required fields that aren't on this form view
  const showMissing = (num, missing) => {
    const doc = H(), note = doc.getElementById("sn-spm-missing");
    if (!missing.length) { note?.remove(); return; }
    const text = JSON.stringify([num, missing]);
    if (note && note.dataset.text === text && note.dataset.inst === INSTANCE) return;
    const n = dockBox("sn-spm-missing", true), line = mk(doc, "div");
    n.dataset.text = text;
    n.dataset.inst = INSTANCE;
    line.appendChild(mk(doc, "span", `⚠ ${num} is missing `));
    for (const m of missing) {
      const chip = mk(doc, "span", "", "display:inline-flex;align-items:center;gap:4px;margin:2px 6px 2px 0;" +
        "padding:1px 4px 1px 8px;border:1px solid #e3b4b4;border-radius:10px;background:#fff");
      chip.appendChild(mk(doc, "b", m.label));
      const x = smallButton("✕ not needed", () => dismissField(num, m.f), doc);
      x.style.cssText = "border:0;background:none;padding:0 4px;color:#7f1d1d;font-size:11px;cursor:pointer";
      x.title = `${m.label} isn't needed on ${num}: stop flagging it`;
      chip.appendChild(x);
      line.appendChild(chip);
    }
    n.replaceChildren(line, mk(doc, "div", "Fill in before saving, or mark as not needed. This never blocks saving.", "font-size:13px;margin-top:2px"));
  };
  const checkRequired = () => {
    ensureStyles();   // red outlines need the stylesheet in this form's own document
    const g = gf();
    const num = storyNumber();
    const missing = [];   // { f, label }
    const offForm = [];
    for (const f of CFG.requiredFields) {
      let ctl = null, label = f;
      try { ctl = g.getDisplayBox(f) || g.getControl(f); } catch {}
      try { label = (g.getLabelOf(f) || f).trim(); } catch {}
      if (ctl) {
        const empty = !String(g.getValue(f) || "").trim() && !isDismissed(num, f);
        ctl.classList.toggle("sn-spm-missing", empty);
        if (empty) missing.push({ f, label });
      } else {
        offForm.push(f);
      }
    }
    // Fields not on this form view: read the saved record once
    const id = recordId();
    if (offForm.length && id && id !== "-1") {
      if (!apiValues[id]) {
        apiValues[id] = "loading";
        api(`/api/now/table/${CFG.table}/${id}?sysparm_fields=${offForm.join(",")}&sysparm_exclude_reference_link=true`)
          .then((r) => { apiValues[id] = r || {}; })
          .catch((e) => { apiValues[id] = { _error: e.message }; });
      } else if (typeof apiValues[id] === "object" && !apiValues[id]._error) {
        for (const f of offForm) {
          if (!String(apiValues[id][f] || "").trim() && !isDismissed(num, f)) {
            missing.push({ f, label: `${f[0].toUpperCase()}${f.slice(1)} (not on this form view)` });
          }
        }
      }
    }
    showMissing(num, missing);
  };

  // ServiceNow's story popup: the dialog (or first positioned box) holding this frame
  const popupNode = () => {
    try {
      const fe = window.frameElement;
      if (!fe) return null;
      const pw = fe.ownerDocument.defaultView;
      for (let n = fe.parentElement; n && n !== fe.ownerDocument.body; n = n.parentElement) {
        if (n.matches(".modal-dialog, [role=dialog]")) return n;
        const pos = pw.getComputedStyle(n).position;
        if (pos === "fixed" || pos === "absolute") return n;
      }
    } catch {}
    return null;
  };

  // ---- Keep the status box off the stories -------------------------------------------
  // While a story popup is open the status box is a bar along the bottom of the page, and the
  // popup ends above it (and above the corner buttons): the form scrolls inside its frame, so
  // every field and button stays reachable. Without this the box covered the form's fields.
  const BAR_GAP = 8, MIN_FORM = 200;
  const unfit = (frame) => {
    if (frame.dataset.snSpmFit === undefined) return;
    frame.style.cssText = frame.dataset.snSpmFit;
    for (const k of ["snSpmFit", "snSpmFitBase", "snSpmFitSet"]) delete frame.dataset[k];
  };
  const clearOfPopup = () => {
    if (!isOn() || !onStoryForm()) return;
    const pop = popupNode();
    if (!pop || !pop.matches(".modal-dialog, [role=dialog]")) return;
    const doc = H(), d = doc.getElementById("sn-spm-dock"), frame = window.frameElement;
    if (!d) return;
    d.classList.add("spm-bar");
    const corner = doc.getElementById("sn-spm-controls")?.getBoundingClientRect();
    const shown = corner && corner.width;
    d.style.right = `${shown ? Math.round(doc.defaultView.innerWidth - corner.left + BAR_GAP) : 12}px`;

    // The bar's top edge, in the coordinates of the document that holds the popup
    const pw = pop.ownerDocument.defaultView;
    let limit = Math.min(d.getBoundingClientRect().top, shown ? corner.top : Infinity) - BAR_GAP;
    for (let /** @type {any} */ w = pw; w !== w.top && w.frameElement; w = w.parent) limit -= w.frameElement.getBoundingClientRect().top;
    // ServiceNow's popup is as tall as the form's frame, so the frame is what gets shorter.
    // Measured again when the window or ServiceNow changes the frame's size.
    const ours = frame.dataset.snSpmFit !== undefined;
    if (ours && frame.dataset.snSpmFitSet !== `${frame.style.height}@${pw.innerHeight}`) {
      const px = frame.style.getPropertyPriority("height") ? "" : frame.style.height;   // set by ServiceNow meanwhile
      unfit(frame);
      if (px) frame.style.height = px;
    }
    if (frame.dataset.snSpmFit === undefined) {
      const fr = frame.getBoundingClientRect();
      const below = Math.max(0, Math.min(80, pop.getBoundingClientRect().bottom - fr.bottom));   // popup's own edge under the form
      frame.dataset.snSpmFit = frame.style.cssText;
      frame.dataset.snSpmFitBase = JSON.stringify({ h: fr.height, below });
    }
    const base = JSON.parse(frame.dataset.snSpmFitBase);
    const top = frame.getBoundingClientRect().top;
    const h = Math.round(Math.max(Math.min(MIN_FORM, base.h), Math.min(base.h, limit - top - base.below)));
    if (frame.style.height !== `${h}px`) frame.style.setProperty("height", `${h}px`, "important");
    frame.dataset.snSpmFitSet = `${frame.style.height}@${pw.innerHeight}`;
  };

  // ServiceNow sizes the form's scrolling area to the frame without counting our header above it,
  // which pushed the last lines of the form out of reach below the frame.
  const formScroll = () => document.getElementById(`${CFG.table}.form_scroll`);
  const fitFormScroll = () => {
    const area = document.getElementById("sn-spm-card") && formScroll();
    if (!area) return;
    const over = area.getBoundingClientRect().bottom - innerHeight;
    if (over < 1 || area.offsetHeight - over < 100) return;
    area.dataset.snSpmHeight = area.style.height;   // ServiceNow's own, for when the header goes
    area.style.height = `${Math.floor(area.offsetHeight - over)}px`;
  };
  const restoreFormScroll = () => {
    const area = formScroll();
    if (!area || area.dataset.snSpmHeight === undefined) return;
    area.style.height = area.dataset.snSpmHeight;
    delete area.dataset.snSpmHeight;
  };

  // ServiceNow's ✕ lies over the top right corner of the form's frame, where our header is: the
  // header ends before it. And its window has round corners, but the frame inside it square ones.
  let closeX = null;
  const findCloseX = (frame, top, bottom) => {
    const pd = frame.ownerDocument, r = frame.getBoundingClientRect();
    for (let y = top + 2; y < bottom; y += 10) {
      for (let x = r.right - 4; x > r.right - 100; x -= 10) {
        const hit = pd.elementFromPoint(x, y);
        if (!hit || hit === frame || hit.contains(frame) || hit.closest(".spm-ui, .tooltip, [role=tooltip]")) continue;
        const b = hit.closest("button, a, [role=button], .close") || (pd.defaultView.getComputedStyle(hit).cursor === "pointer" ? hit : null);
        if (b && !b.contains(frame) && b.getBoundingClientRect().width <= 80) return b;
      }
    }
    return null;
  };
  const roomForClose = (frame) => {
    const card = document.getElementById("sn-spm-card");
    if (!card) return;
    const r = frame.getBoundingClientRect(), c = card.getBoundingClientRect(), top = r.top + frame.clientTop;
    if (!closeX || !closeX.isConnected || !closeX.getBoundingClientRect().width) closeX = findCloseX(frame, top + c.top, top + c.bottom);
    const x = closeX && closeX.getBoundingClientRect();
    const over = x && x.top < top + c.bottom && x.bottom > top + c.top && x.left < r.right;
    const margin = `${over ? Math.max(8, Math.ceil(r.right - x.left) + 4) : 8}px`;
    if (card.style.marginRight !== margin) card.style.marginRight = margin;
  };
  const CORNERS = [["Top", "Left"], ["Top", "Right"], ["Bottom", "Left"], ["Bottom", "Right"]];
  const roundCorners = (frame) => {
    const pw = frame.ownerDocument.defaultView, inside = [frame];
    let box = frame.parentElement;
    const rounded = (n) => CORNERS.some(([v, h]) => parseFloat(pw.getComputedStyle(n)[`border${v}${h}Radius`]) > 0);
    while (box && !box.matches("body, .modal, [role=dialog]") && (box.dataset.snSpmRound !== undefined || !rounded(box))) { inside.push(box); box = box.parentElement; }
    if (!box || box.matches("body") || !rounded(box)) return;
    const cs = pw.getComputedStyle(box), b = box.getBoundingClientRect(), edge = (side) => parseFloat(cs[`border${side}Width`]) || 0;
    const radii = CORNERS.map(([v, h]) => Math.max(0, (parseFloat(cs[`border${v}${h}Radius`]) || 0) - Math.max(edge(v), edge(h))));
    for (const n of inside) {
      const r = n.getBoundingClientRect(), at = (side) => { const k = side.toLowerCase(); return Math.abs(Math.abs(r[k] - b[k]) - edge(side)) < 1.5; };
      const want = CORNERS.map(([v, h], i) => (at(v) && at(h) ? radii[i] : 0));
      if (n.dataset.snSpmRound === undefined && !want.some(Boolean)) continue;
      n.dataset.snSpmRound = "";
      CORNERS.forEach(([v, h], i) => { const k = `border${v}${h}Radius`, px = `${want[i]}px`; if (n.style[k] !== px) n.style[k] = px; });
    }
  };
  const fitWindow = () => {
    const frame = window.frameElement;
    if (!frame || !onStoryForm()) return;
    roomForClose(frame);
    roundCorners(frame);
  };
  const unroundCorners = (doc) => doc.querySelectorAll("[data-sn-spm-round]").forEach((n) => { n.style.borderRadius = ""; delete n.dataset.snSpmRound; });

  let boardFrame = false, boardFrameAt = 0;   // asked several times a tick, looked up once
  // (the page around the board has the board's address inside its own, so the whole path has to match)
  const isBoardFrame = () => {
    if (Date.now() - boardFrameAt > 400) {
      boardFrameAt = Date.now();
      try { boardFrame = !onStoryForm() && (/^\/(\$|%24)?vtb\.do$/i.test(location.pathname) || !!document.querySelector(".sn-vtb, .sn-vtb-body")); }
      catch { boardFrame = false; }
    }
    return boardFrame;
  };
  // ---- Condensed view ------------------------------------------------------------
  // Hides fields outside CFG.condensedFields and brings Work notes and Enhancement up under
  // Description. Everything is put back with "Show all fields", when the mode is turned off,
  // or when the page leaves.
  const KEY_CONDENSED = "sn_spm_condensed";   // "0" = show all fields (this tab)
  const condensedWanted = () => {
    const tab = sessionStorage.getItem(KEY_CONDENSED);   // this tab's "Show all fields" / "Condensed view"
    return tab === null ? !!settings().condensed : tab !== "0";
  };
  let condensed = null;   // { hidden: [[node, display, prio]], moved: Map(field -> [node, parent, next]) }

  // The box (label + input) of a field. Normal fields have a container "element.rm_story.<field>";
  // Work notes on this form sits in the activity area of the Notes tab without one, so for it we
  // walk up from its input to the smallest box that also holds its label.
  const fieldBox = (f) => {
    const byId = document.getElementById(`element.${CFG.table}.${f}`);
    if (byId) return byId;
    let ctl = null, label = "";
    try { ctl = gf().getControl(f); label = (gf().getLabelOf(f) || "").trim().toLowerCase(); } catch {}
    if (!ctl || !label) return null;
    for (let n = ctl.parentElement; n && n !== document.body; n = n.parentElement) {
      const hasLabel = [...n.querySelectorAll("label, .control-label, span, div")]
        .some((x) => x.childElementCount === 0 && x.textContent.trim().toLowerCase().startsWith(label));
      if (hasLabel) return n;
    }
    return null;
  };
  const descriptionBox = () => fieldBox("description") || fieldBox("short_description");

  // Bring CFG.moveUnderDescription fields up under Description, in order. Runs on every check,
  // so a field that appears later (Work notes loads after the form) is still moved.
  const moveUp = () => {
    const desc = descriptionBox();
    if (!desc) return;
    let after = desc;
    for (const f of CFG.moveUnderDescription) {
      let box = condensed.moved.get(f)?.[0];
      if (!box) {
        box = fieldBox(f);
        if (!box || box === after || box.contains(desc) || desc.contains(box)) continue;
        condensed.moved.set(f, [box, box.parentNode, box.nextSibling]);
        if (box.style.display === "none") box.style.removeProperty("display");
        log(`moved ${f} under Description`);
      }
      if (after.nextElementSibling !== box) after.after(box);
      after = box;
    }
  };
  const applyCondensed = () => {
    if (condensed) { moveUp(); return; }
    const prefix = `element.${CFG.table}.`;
    const boxes = [...document.querySelectorAll(`[id^="${prefix}"]`)];
    if (!boxes.length) return;
    const keep = new Set(CFG.condensedFields);
    condensed = { hidden: [], moved: new Map() };
    for (const box of boxes) {
      if (keep.has(box.id.slice(prefix.length))) continue;
      condensed.hidden.push([box, box.style.getPropertyValue("display"), box.style.getPropertyPriority("display")]);
      box.style.setProperty("display", "none", "important");
    }
    moveUp();
  };
  // A field ServiceNow insists on (Acceptance criteria once the State is Complete) can't stay hidden
  const showInCondensed = (fields) => {
    if (!condensed) return;
    for (const f of fields) {
      const id = `element.${CFG.table}.${f}`;
      const i = condensed.hidden.findIndex(([node]) => node.id === id);
      if (i < 0) continue;
      const [[node, val, prio]] = condensed.hidden.splice(i, 1);
      val ? node.style.setProperty("display", val, prio) : node.style.removeProperty("display");
      log(`${f} is mandatory: shown in the condensed view`);
    }
  };
  const restoreCondensed = () => {
    if (!condensed) return;
    for (const [node, parent, next] of [...condensed.moved.values()].reverse()) {
      try { parent.insertBefore(node, next && next.parentNode === parent ? next : null); } catch {}
    }
    for (const [node, val, prio] of condensed.hidden) {
      val ? node.style.setProperty("display", val, prio) : node.style.removeProperty("display");
    }
    condensed = null;
  };

  // ---- Enhancement details -------------------------------------------------
  // When an Enhancement is selected, its short description is shown right under the field.
  const enhCache = {};   // sys_id -> "short description" (or "" while loading)
  const showEnhancementInfo = () => {
    if (!document.body || !onStoryForm()) return;
    const g = gf();
    let id = "", dbox = null;
    try { id = g.getValue("enhancement") || ""; dbox = g.getDisplayBox("enhancement"); } catch {}
    let info = document.getElementById("sn-spm-enh-info");
    if (!isOn() || !id || !dbox) { info?.remove(); return; }
    if (enhCache[id] === undefined) {
      enhCache[id] = "";
      api(`/api/now/table/${CFG.enhancementTable}/${id}?sysparm_fields=number,short_description`)
        .then((r) => { enhCache[id] = (r && r.short_description) || "(no short description)"; })
        .catch(() => { enhCache[id] = "(details unavailable)"; });
    }
    const text = enhCache[id];
    if (!text) return;
    const anchor = dbox.closest(".input-group") || dbox;
    if (!info) {
      ensureStyles();
      info = el("div", "", `margin-top:3px;font:13px ${FONT};color:${C.muted}`);
      info.id = "sn-spm-enh-info";
    }
    if (info.previousElementSibling !== anchor) anchor.after(info);
    if (info.textContent !== text) { info.textContent = text; info.title = `Enhancement: ${text}`; }
  };

  // An empty Enhancement on the story form: "+ New enhancement" under it. ServiceNow's own
  // search is already there, as the field's magnifier.
  const showNewEnhancement = () => {
    if (!document.body || !onStoryForm()) return;
    const g = gf();
    let id = "", dbox = null;
    try { id = g.getValue("enhancement") || ""; dbox = g.getDisplayBox("enhancement"); } catch {}
    let add = /** @type {HTMLButtonElement} */ (document.getElementById("sn-spm-enh-new"));
    if (!isOn() || id || !dbox || dbox.readOnly || dbox.disabled) { add?.remove(); return; }
    const anchor = dbox.closest(".input-group") || dbox;
    if (!add) {
      ensureStyles();
      add = el("button", "+ New enhancement", `display:block;margin-top:3px;padding:0;border:0;background:none;cursor:pointer;font:600 13px ${FONT};color:${C.original}`);
      add.id = "sn-spm-enh-new"; add.type = "button";
      add.addEventListener("mousedown", (e) => e.preventDefault());   // what's typed in the field stays, for the short description
      add.addEventListener("click", (e) => {
        e.preventDefault();
        const box = g.getDisplayBox("enhancement");
        newEnhancement(((box && box.value) || "").trim(), (o) => g.setValue("enhancement", o.value, o.number || o.name), () => box && box.focus());
      });
    }
    if (add.previousElementSibling !== anchor) anchor.after(add);
  };

  const syncCondensed = () => {
    if (!document.body || !onStoryForm()) return;
    isOn() && condensedWanted() ? applyCondensed() : restoreCondensed();
  };
  const condensedButton = () => {
    const label = () => (condensedWanted() ? "Show all fields" : "Condensed view");
    const b = smallButton(label(), () => {
      sessionStorage.setItem(KEY_CONDENSED, condensedWanted() ? "0" : "1");
      syncCondensed();
      b.textContent = label();
    });
    b.title = "Switch between the condensed form and all fields";
    return b;
  };

  // "Copy of <title>", which ServiceNow cuts off when the title is long
  const isCopyOf = (name, title) => {
    const n = String(name || ""), rest = n.replace(CFG.copyTitle, "").trim(), full = String(title || "").trim();
    return CFG.copyTitle.test(n) && (rest === full || (rest.length > 60 && full.startsWith(rest)));
  };
  const squash = (t) => String(t || "").replace(/\s+/g, " ").trim();
  // Whether ServiceNow's value is the one sent: it writes numbers and HTML its own way ("5.0", "<br />")
  const sameValue = (sent, got, number) => {
    const a = squash(sent), b = squash(got);
    return a === b || (number && a !== "" && b !== "" && Number(a) === Number(b)) || (/[<&]/.test(a + b) && squash(htmlToText(sent)) === squash(htmlToText(got)));
  };
  // null when it isn't JSON (a login page); a connection that drops halfway still throws
  const answer = (r) => r.json().then((j) => j.result, (err) => { if (err instanceof SyntaxError) return null; throw err; });
  const apiPatch = async (id, body, table = CFG.table) => {
    const late = (e) => { throw tooSlow(e, CFG.saveWaitMs); };
    const r = await fetch(`/api/now/table/${table}/${id}`, {
      method: "PATCH",
      credentials: "same-origin",
      headers: { Accept: "application/json", "Content-Type": "application/json", "X-UserToken": W.g_ck || "" },
      body: JSON.stringify(body),
      ...inTime(CFG.saveWaitMs)
    }).catch(late);
    if (!r.ok) {   // ServiceNow's own reason, such as a data policy's, where it gives one
      const e = await r.json().then((j) => j.error, () => null), why = r.status === 401 ? "" : squash(e && (e.detail || e.message)).slice(0, 300);
      throw Object.assign(httpError(r.status), { why });
    }
    for (const p of Object.values(progInfo)) p.at = 0;   // the Summary's points and counts: read again
    const saved = await answer(r).catch(late);
    if (!saved) throw new Error(`HTTP ${r.status}, but without the saved record; you may be signed out`);
    // ServiceNow answers "OK" to a field it doesn't have, without saving it. The answer is the whole
    // story, so a field missing from it wasn't saved
    const lost = saved && saved.sys_id ? Object.keys(body).filter((f) => !(f in saved)) : [];
    if (lost.length) {
      warnOnce(`unsaved-${lost.join()}`, `ServiceNow didn't confirm saving ${lost.map((f) => `"${f}"`).join(", ")}: the field may have been renamed or removed, or you can't see it`);
      throw Object.assign(new Error(`ServiceNow didn't confirm ${lost.join(", ")}`), { lost, saved });
    }
    // It also answers "OK" when a rule or a missing right kept the old value
    const kept = Object.keys(body).filter((f) => f !== CFG.notesField && f in saved && !sameValue(body[f], uvVal(saved[f]), f === CFG.pointsField));
    const cut = kept.length === 1 && uvVal(saved[kept[0]]).length > 30 && squash(body[kept[0]]).startsWith(squash(uvVal(saved[kept[0]])));
    if (kept.length) throw Object.assign(new Error(cut ? `ServiceNow didn't save all of ${kept[0]}: it only keeps ${uvVal(saved[kept[0]]).length} characters` : `ServiceNow didn't save ${kept.join(", ")}`), { lost: kept, saved });
    boardChanged();
    return saved;
  };
  const missingMandatory = () => { try { return gf().getMissingFields() || []; } catch { return []; } };

  // ---- Board cards: points badge + "Plan this story" ----------------------
  // Runs in the board frame. Cards are found by their STRY number text, so it doesn't depend on
  // the board's markup. Points: double-click to edit, Enter saves to the story, Esc cancels.
  // ⇥ opens Plan the sprint at that story (not shown on Complete/Closed/Cancelled, or without a sprint).
  const cardInfo = {};                       // number -> { id, points, state, stateLabel }
  const askedAt = {};                        // number -> when it was last asked for (some can't be read)
  let cardFetchAt = 0, cardFetching = false;
  const NUM_RE = /^STRY\d{5,}$/;

  const findCards = () => {
    const out = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      const num = t.nodeValue.trim();
      if (!NUM_RE.test(num)) continue;
      const leaf = t.parentElement;
      if (!leaf || leaf.closest(".spm-ui, .modal")) continue;
      // the card: nearest ancestor that looks like one, else the first box of card size
      // The board's cards are li.vtb-card. Otherwise the nearest box that looks like a card,
      // starting above the number itself (its own class can contain "card", e.g. "card-number").
      let card = leaf.closest("li.vtb-card") ||
        (leaf.parentElement && leaf.parentElement.closest('[class*="card"]:not([class*="cards"]):not([class*="component"]), li, [draggable="true"]'));
      if (!card) {
        for (let n = leaf.parentElement; n && n !== document.body; n = n.parentElement) {
          const r = n.getBoundingClientRect();
          if (r.width >= 150 && r.height >= 40) { card = n; break; }
        }
      }
      // a title or description can be another story's number: the card's own is in its number link
      const own = card && card.matches("li.vtb-card") && card.querySelector("a.sn-card-component-detail, a.open-record-button");
      if (own && NUM_RE.test(own.textContent.trim()) && !own.contains(leaf)) continue;
      if (card) out.push({ num, leaf, card });
    }
    return out;
  };

  const absentFields = new Set();
  let cardFieldsSig = null;
  const FIELD_USE = { story_points: "points badges and all point totals", state: "done/doing/to-do colours, finished-story checks",
    assigned_to: "capacity rings and the one-person capacity", sprint: "the sprint total's capacity and the several-sprints check",
    enhancement: "the E icon", theme: "the T icon", product: "the P icon", project: "the Project line",
    blocked: "the Blocked mark", blocked_reason: "the reason a story is blocked" };
  // The project's Green / Yellow / Red, for its circle, and Blocked: read with the cards, only when shown
  const statusFields = () => [...(shown("project") === "circle" ? ["project.status", "project.overall_health"] : []), ...blockedFields()];
  const blockedFields = () => (shown("blocked") !== "off" ? ["blocked", "blocked_reason"] : []);
  const storyFields = () => `sys_id,number,story_points,state,${CFG.sprintField},assigned_to,sys_created_on,sys_updated_on,${[...cardFields().map((m) => m.field), ...statusFields()].join(",")},enhancement.short_description,project,project.short_description,project.sys_class_name`;
  const storyInfo = (r) => {
    const v = (f) => (r[f] && typeof r[f] === "object" ? r[f].value : r[f]) || "";
    const d = (f) => (r[f] && typeof r[f] === "object" ? r[f].display_value : r[f]) || "";
    return { id: v("sys_id"), points: v("story_points"), state: v("state"), stateLabel: d("state"),
      empty: cardFields().filter((m) => !absentFields.has(m.field) && !String(v(m.field)).trim()).map((m) => m.field),
      enhancement: d("enhancement"), enhancementText: d("enhancement.short_description") || v("enhancement.short_description"),
      project: d("project"), projectId: v("project"), projectTable: v("project.sys_class_name"), projectText: d("project.short_description") || v("project.short_description") || (v("project") ? d("project") : ""),
      projectStatus: [d("project.status"), d("project.overall_health")].find((x) => statusHue(x)) || "",
      blocked: v("blocked") === "true", blockedReason: d("blocked_reason").trim(),
      sprint: v(CFG.sprintField), sprintLabel: d(CFG.sprintField), assignee: v("assigned_to"), assigneeName: d("assigned_to"),
      created: parseUtc(v("sys_created_on")), updated: parseUtc(v("sys_updated_on")) };
  };
  const fetchCardInfo = (nums) => {
    if (cardFetching || !nums.length) return;
    cardFetching = true;
    cardFetchAt = Date.now();
    for (const n of nums) askedAt[n] = cardFetchAt;
    inBatches(nums, 150, (chunk) => {
      const q = encodeURIComponent(`numberIN${chunk.join(",")}`);
      // enhancement.short_description: dot-walked, so one request covers the Enhancement text too
      return api(`/api/now/table/${CFG.table}?sysparm_query=${q}&sysparm_fields=${storyFields()}` +
        `&sysparm_display_value=all&sysparm_exclude_reference_link=true&sysparm_limit=${chunk.length}`, true)
        .then((rows) => {
          let changed = false;
          // A field that comes back on no row at all was renamed, removed, or isn't readable for this
          // user: say so, and don't treat it as empty (that would flag every card as missing it)
          if (rows && rows.length) {
            for (const f of ["story_points", "state", CFG.sprintField, "assigned_to", ...cardFields().map((m) => m.field), "project", ...blockedFields()]) {
              if (absentFields.has(f) || rows.some((r) => f in r)) continue;
              absentFields.add(f); changed = true;
              const own = cardFields().find((m) => m.field === f);
              warnOnce(`field-${f}`, `The story field "${f}" isn't returned (renamed, removed, or not readable for you?), so what depends on it is left off: ` +
                (FIELD_USE[f] || (own ? `the ${own.icon} tag (${own.label}); check the name in ⚙ > Fields every story should have` : "its icons and totals")));
            }
          }
          for (const r of rows || []) {
            const num = uvVal(r.number), was = cardInfo[num];
            cardInfo[num] = storyInfo(r);
            changed = changed || !was || JSON.stringify(was) !== JSON.stringify(cardInfo[num]);
          }
          if (changed) boardChanged(true);
        });
    })
      .then(() => worksAgain("card-lookup"))
      .catch((err) => { boardChanged(); warnOnce("card-lookup", `Couldn't read the stories on the board (${err.message}); badges, icons and totals can't be filled in`); })
      .finally(() => { cardFetching = false; });
  };

  const unit = (n) => (Number(n) === 1 ? "pt" : "pts");
  const fmtPts = (p) => (p === "" || p == null ? "– pts" : `${String(p).replace(/\.0+$/, "")} ${unit(p)}`);
  // Points pill with an optional size bar: the share of the sprint capacity (80 by default) the
  // story takes. Neutral up to 10%, amber up to 25%, red above, along the bottom of the pill.
  const setPill = (pill, points, busy) => {
    const p = parseFloat(points);
    const has = Number.isFinite(p);
    const cap = capacity();
    const text = busy ? "saving…" : fmtPts(points);
    const share = has ? (p / cap) * 100 : 0;
    const bar = settings().sizeBar && has && !busy && p > 0 && pill.dataset.noBar !== "1";
    const key = `${text}|${bar ? share.toFixed(1) : ""}|${cap}`;
    if (pill.dataset.key === key) return;
    pill.dataset.key = key;
    const nm = /^(\S+)(\s.*)$/.exec(text);   // "5 pts": the number and its unit, so styles can weigh them
    const label = mk(document, "span");   // one inline box, so the space between number and unit is kept
    if (nm && !busy) label.append(Object.assign(mk(document, "span", nm[1]), { className: "spm-n" }), Object.assign(mk(document, "span", nm[2]), { className: "spm-u" }));
    else label.textContent = text;
    pill.replaceChildren(label);
    if (bar) {
      const color = share > 25 ? "#c62828" : share > 10 ? "#e0a800" : "currentColor";
      pill.append(
        mk(document, "span", "", "position:absolute;left:0;right:0;bottom:0;height:.22em;background:currentColor;opacity:.12"),
        mk(document, "span", "", `position:absolute;left:0;bottom:0;height:.22em;width:${Math.min(100, Math.max(share, 3))}%;` +
          `background:${color};opacity:${color === "currentColor" ? 0.55 : 1}`));
    }
    pill.title = busy ? "Saving…" : has
      ? `${text} · ${Math.round(share)}% of ${/^(8|11|18)/.test(String(cap)) ? "an" : "a"} ${cap}-point sprint. Double-click to edit.`
      : "No story points. Double-click to add.";
  };
  const stopCardEvents = (node) => {
    for (const ev of ["click", "dblclick", "mousedown", "mouseup", "pointerdown", "dragstart"]) {
      node.addEventListener(ev, (e) => e.stopPropagation());
    }
  };

  // Our parts on a card or a header, where the board starts a drag on a press (jQuery UI's sortable). A click on
  // them stays ours, but a press that moves is handed to the board as a press on the card, so it can be dragged by
  // them too. It isn't handed over at once: the board drags from the first pixel, and a click with a slight
  // movement would be lost. The release always reaches the page, or the board would think the button is still down.
  const dragFrom = 4;   // px
  const boardPart = (node) => {
    for (const ev of ["click", "dblclick", "pointerdown", "dragstart"]) node.addEventListener(ev, (e) => e.stopPropagation());
    node.addEventListener("mousedown", (e) => {
      e.stopPropagation();
      if (node.closest(".spm-ag-card")) return;   // the browser's own dragging there
      if (e.button !== 0 || e.ctrlKey || !e.isTrusted) return;
      e.preventDefault();   // as the board does: no text selection, no dragging of the link itself
      const f = e.target.closest("[tabindex], a[href]");   // the focus still moves, so a field being edited is left as before
      if (f && node.contains(f)) f.focus({ preventScroll: true }); else document.activeElement?.blur();
      const from = node.closest("li.vtb-card") || node.parentElement;   // not the part: it may be drawn again
      if (!from) return;
      const end = () => { removeEventListener("mousemove", move, true); removeEventListener("mouseup", end, true); };
      const move = (m) => {
        if (!(m.buttons & 1)) { end(); return; }   // let go outside the window
        if (Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < dragFrom) return;
        end();
        hideNoteTip();
        from.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: window, button: 0, buttons: 1,
          clientX: e.clientX, clientY: e.clientY, screenX: e.screenX, screenY: e.screenY }));
        // dropped where it was: the browser may still send a click, which isn't one
        const noClick = (c) => { c.stopPropagation(); c.preventDefault(); };
        const clicksAgain = () => removeEventListener("click", noClick, true);
        addEventListener("click", noClick, true);
        addEventListener("mouseup", () => setTimeout(clicksAgain, 0), { capture: true, once: true });
        setTimeout(() => addEventListener("mousedown", clicksAgain, { capture: true, once: true }), 0);   // the release was missed (outside the window)
      };
      addEventListener("mousemove", move, true); addEventListener("mouseup", end, true);
    });
  };

  const editPoints = (num, pill) => {
    const info = cardInfo[num];
    if (!info) return;
    const input = mk(document, "input", "", `width:52px;font:13px ${FONT};padding:0 4px;border:1px solid #278efc;border-radius:3px`);
    input.type = "number"; input.step = "any"; input.min = "0";
    input.value = info.points;
    stopCardEvents(input);
    let finished = false;
    const done = (save) => {
      if (finished) return;   // Enter, then the blur caused by removing the input
      finished = true;
      input.replaceWith(pill);
      const val = input.value.trim();
      if (save && !input.validity.valid) { alert(`That isn't a number of points, so ${num} wasn't changed.`); return; }   // its value reads as empty
      if (!save || val === String(info.points)) return;
      pill.dataset.busy = "1";
      setPill(pill, val, true);
      apiPatch(info.id, { [CFG.pointsField]: val })
        .then(() => {
          logEvent(`${num} points changed from ${info.points || "(empty)"} to ${val || "(empty)"} on the board`);
          info.points = val;
          pill.dataset.busy = "";
          setPill(pill, val);
          if (planningRoot()) agSaved([info.sprint]);   // ServiceNow's own list and total
        })
        .catch((err) => { pill.dataset.busy = ""; setPill(pill, info.points); alert(`Points for ${num} weren't saved (${err.message}).`); });
    };
    input.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter") done(true);
      if (e.key === "Escape") done(false);
    });
    input.addEventListener("blur", () => done(true));
    pill.replaceWith(input);
    input.focus();
    input.select();
  };

  // The only ng-click the script will act on (the board's STRY number link)
  const NG_CLICK_FN = "openClassicFormDialog";
  const NG_CLICK_OK = /^\s*openClassicFormDialog\(\s*\$event\s*\)\s*;?\s*$/;

  const openRecordLink = (a) => {
    if (a.closest(".spm-ag-card")) { a.click(); return true; }   // a link of ours, with its own handler
    const $ = W.jQuery;
    try {   // 1) the link's own click handlers, without bubbling to the card
      const events = $ && $._data && $._data(a, "events");
      if (events && events.click) {
        $(a).triggerHandler("click");
        log("opened the story through its number link's own click handler");
        return true;
      }
    } catch (err) { log("link handler failed:", err.message); }
    try {   // 2) the link's ng-click, only if it is exactly openClassicFormDialog($event).
      // The attribute is never evaluated: the script calls that one named function on the link's
      // scope itself, so nothing else written in the page's markup can be run through here.
      const ng = W.angular, expr = a.getAttribute("ng-click");
      if (ng && expr) {
        if (!NG_CLICK_OK.test(expr)) {
          warnOnce("ng-click", `The STRY number link's ng-click isn't ${NG_CLICK_FN}($event) any more, so it isn't run`);
          return false;
        }
        const el = ng.element(a);
        const scope = el && (el.scope() || el.isolateScope());
        if (scope && typeof scope[NG_CLICK_FN] === "function") {
          const ev = $ ? $.Event("click") : { type: "click", preventDefault() {}, stopPropagation() {} };
          ev.target = ev.currentTarget = a;
          scope.$apply(() => scope[NG_CLICK_FN](ev));
          log("opened the story through the link's ng-click function");
          return true;
        }
      }
    } catch (err) { log("ng-click failed:", err.message); }
    return false;
  };

  let cardLook = new Map();   // card -> { still, color }, read at the start of each pass
  let wrapLater = [];         // { text, fill }: the wrapped notes of this pass, filled once their widths are read
  const isStill = (card) => !card.classList.contains("spm-pos") && getComputedStyle(card).position === "static";
  const holdPlace = (card) => { const look = cardLook.get(card); if (look ? look.still : isStill(card)) card.classList.add("spm-pos"); };
  // ---- The set places on a card ------------------------------------------------------------
  // The same for every mix of choices, so a card never looks thrown together:
  //   above the title   #number, time in step and labels as text (Quiet and Metric rail)
  //   under the title   the lines: blocked, description, enhancement, project, labels (Original); then the comment
  //   footer            the avatar, then short text: points, checklist, time in step (Original), project icon, missing fields
  //   footer, right     the circles, beside the text; on a line of their own only on a card where they don't fit
  //   last line         the board's own number and time (Original), beside the text while both fit
  //   right column      the rail, on every card as soon as one thing is set to it
  // Worked out once for all cards, from the choices and not from what one story has, so a number is in the
  // same place on each card. Only the circles' line is up to the card: an empty line looks like a mistake
  const FACT_WIDTH = { points: 56, check: 72, step: 54, alert: 48, project: 24 };   // px, with the gap after it
  const RAIL_WIDTH = 52;
  let cardPlan = { circles: [], rail: [], facts: [], plain: true };
  // Whether a card has anything for the rail: with nothing in it on the whole board there's no empty column
  const railHas = ({ card, num }) => {
    const info = cardInfo[num], rail = (k) => shown(k) === "rail";
    return !!info && (rail("points") || rail("note") || rail("step") || (rail("blocked") && isBlocked(info)) || (rail("alert") && missingList(num, info).length > 0) ||
      (rail("project") && !!(info.projectText || "").trim()) || (rail("labels") && !!card.querySelector(".sn-card-component-label")) || (rail("check") && !!checklistState(card, info)));
  };
  const planCards = (cards) => {
    const width = cards.find((c) => c.card.clientWidth)?.card.clientWidth || 280;
    const own = !settings().sketchCards, are = (how) => CX_ORDER.filter((k) => shown(k) === how);
    const circles = are("circle"), rail = cards.some(railHas) ? are("rail") : [];
    const facts = [...["points", "check", "step", "alert"].filter((k) => shown(k) === "text" && (own || k !== "step")), ...(shown("project") === "icon" ? ["project"] : [])];
    const room = width - 24 - 32 - (rail.length ? RAIL_WIDTH : 0), text = facts.reduce((w, k) => w + FACT_WIDTH[k], 0);
    // Original's checklist as text is the board's own count, left where it is while nothing else is in the footer
    const alone = own && facts.join() === "check" && !circles.length && !rail.length;
    return { circles, rail, facts: alone ? [] : facts,
      ownCheck: own && !alone,   // the board's count goes: it's drawn in its place here, or not wanted
      below: own && circles.length > 0 && text > room,   // the text alone takes two lines
      wraps: own && text > room,
      numberBelow: own && !alone && (circles.length > 0 || text + 84 > room),
      plain: own && alone && ["note", "labels"].every((k) => shown(k) === "off") };
  };
  // Original: the short text in the footer, after the avatar. Where the footer isn't found, before the number
  const factsRow = (card, leaf, num, info) => {
    const li = card.matches("li.vtb-card"), meta = li && card.querySelector(".vtb-card-component-meta-wrapper");
    const all = card.querySelectorAll(".spm-card-tools"), facts = cardPlan.facts;
    if ((settings().sketchCards && li) || !facts.length) { all.forEach((n) => n.remove()); return; }   // (the sketch layout has its own footer)
    let tools = all[0] || null;
    for (let k = 1; k < all.length; k++) all[k].remove();
    if (!tools || tools.dataset.num !== num || tools.dataset.inst !== INSTANCE || tools.dataset.facts !== facts.join()) {
      tools?.remove();
      tools = mk(document, "span", "", `display:inline-flex;align-items:center;vertical-align:middle;${meta ? "" : "gap:.3em;margin-right:.45em"}`);
      tools.className = "spm-ui spm-card-tools";
      tools.dataset.num = num;
      tools.dataset.inst = INSTANCE;
      tools.dataset.facts = facts.join();
      boardPart(tools);
      const make = {
        points: () => {
          const pill = mk(document, "span", "", "position:relative;overflow:hidden;display:inline-block;min-width:3.8em;" +
            "text-align:center;border:1px solid color-mix(in srgb, currentColor 45%, transparent);border-radius:1em;" +
            "padding:0 .6em .15em;font-size:13px;line-height:1.35;color:inherit;background:transparent;cursor:text;white-space:nowrap");
          pill.className = "spm-pts";
          pill.title = "Story points: double-click to edit";
          pill.addEventListener("dblclick", (e) => { e.preventDefault(); editPoints(num, pill); });
          return pill;
        },
        check: () => checkText(card, leaf, num),
        step: () => {
          const step = mk(document, "span");
          step.className = "spm-sk-step";
          hoverTip(step, () => step._spmTip && showListTip(step, step._spmTip.head, step._spmTip.lines));
          return step;
        },
        alert: () => Object.assign(mk(document, "span", "", "display:inline-flex;gap:.15em"), { className: "spm-miss" })
      };
      tools.append(...facts.filter((k) => make[k]).map((k) => make[k]()));
    }
    if (meta) {
      const av = meta.querySelector(":scope > .vtb-card-assignees-meta");
      if (tools.parentElement !== meta || tools.previousElementSibling !== av) av ? av.after(tools) : meta.prepend(tools);
    } else if (tools.nextElementSibling !== leaf) leaf.before(tools);
    const pill = tools.querySelector(".spm-pts"), step = tools.querySelector(".spm-sk-step"), check = tools.querySelector(".spm-ck-text");
    if (pill && pill.dataset.busy !== "1") setPill(pill, info.points);
    if (step) fillStep(step, stepFacts(info));
    if (check) fillCheckText(card, check, checklistState(card, info));
    renderMissing(tools.querySelector(".spm-miss"), num, info);
    if (facts.includes("project")) projIcon(card, info, num);
    tools.style.display = [...tools.children].some((n) => n.childNodes.length || n.matches("input")) ? "inline-flex" : "none";
  };
  // The checklist as the board writes it, "1 of 5" after a ticked box; a click opens it on the card
  const checkText = (card, leaf, num) => {
    const el = mk(document, "span");
    el.className = "spm-ck-text";
    el.setAttribute("role", "button");
    hoverTip(el, () => { if (!card.querySelector(".spm-sk-ckdrawer")) el._spmTip && showListTip(el, el._spmTip.head, el._spmTip.lines); });
    const toggle = (e) => { e.preventDefault(); hideNoteTip(); toggleDrawer(card, leaf, num); };
    el.addEventListener("click", toggle);
    el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") toggle(e); });
    return el;
  };
  const fillCheckText = (card, el, ck) => {
    const key = ck ? `${ck.done}|${ck.total}|${ck.list.map((i) => (i.done ? "1" : "0") + i.name).join("\u0001")}` : "";
    if (el.dataset.key !== key) {
      el.dataset.key = key;
      el.replaceChildren(...(ck ? [checkedIcon(), mk(document, "span", `${ck.done} of ${ck.total}`)] : []));
      el._spmTip = ck ? checklistTip(ck.list, ck.done, ck.total) : null;
      if (ck) el.setAttribute("aria-label", `${el._spmTip.head}. Opens the checklist`); else el.removeAttribute("aria-label");
    }
    const open = String(!!card.querySelector(".spm-sk-ckdrawer"));
    if (el.getAttribute("aria-expanded") !== open) el.setAttribute("aria-expanded", open);
  };
  const boardCards = () => {
    if (!CFG.boardCards || !document.body || !(isBoardFrame() || agCardsOn())) return;
    ensureStyles();
    // the fields to check changed (⚙ in the top frame): read the stories again with the new list
    const sig = [...cardFields().map((m) => m.field), ...statusFields()].join(",");
    if (sig !== cardFieldsSig) {
      if (cardFieldsSig !== null) { for (const o of [cardInfo, askedAt]) for (const k of Object.keys(o)) delete o[k]; absentFields.clear(); cardFetchAt = 0; }
      cardFieldsSig = sig;
    }
    const ag = agCardsOn(), cards = ag ? agCards() : findCards();
    boardCount = cards.length;
    if (cards.length && !boardFirst) boardFirst = Date.now();
    if (!cards.length && document.querySelector("li.vtb-card")) {
      noteOnce("no-numbers", "No story numbers (STRY…) found on this board's cards, so nothing is added to them. If this is a story board, its cards have changed: use Check this page in ⚙ and send the result");
    }
    if (cards.length && !cards.some((c) => c.card.matches("li.vtb-card"))) {
      warnOnce("cards", "Board cards aren't li.vtb-card any more; badges, icons and subheaders may be placed wrongly");
    }
    // One that didn't come back (deleted, or not yours to read) is asked for again with the rest, not on every pass
    const unknown = cards.map((c) => c.num).filter((n) => !cardInfo[n] && !(Date.now() - askedAt[n] < 20000));
    if (unknown.length && !cardFetching) fetchCardInfo([...new Set(unknown)]);
    else if (Date.now() - cardFetchAt > 20000 && cards.length) fetchCardInfo([...new Set(cards.map((c) => c.num))]);
    passColumns = null;
    cardMiddles = new Map(settings().quietCards ? cards.map((c) => [c.card, middleOf(c.card)]) : []);
    cardPlan = planCards(cards);
    // What is measured is read for all cards before anything is drawn: a read after each card's changes
    // makes the browser work the page out again for every card
    const lines = ["enh", "desc", "project", "blocked"].some((k) => shown(k) === "text");
    cardLook = new Map(cards.map((c) => [c.card, { still: isStill(c.card), color: lines ? getComputedStyle(c.leaf).color : "" }]));
    wrapLater = [];
    for (const { num, leaf, card } of cards) {
      const info = cardInfo[num];
      if (!info) continue;
      factsRow(card, leaf, num, info);
      const go = rolloverButton(card, num);
      if (go) {   // only while the mode is on, and not on finished stories
        const show = isOn() && settings().rollover && !!info.sprint && !CFG.noRolloverStates.test(info.stateLabel || "") && !isCopyCard(card);
        go.style.display = show ? "" : "none";
        go.hidden = !show;   // the sketch layout's stylesheet sets display, so hide with [hidden] too
        go.disabled = !show;
      }
      card.classList.toggle("spm-wrap-title", !!settings().wrapTitle);
      card.classList.toggle("spm-wrap-note", !!settings().wrapNote);
      card.classList.toggle("spm-flat-ages", settings().ageColors === false);
      enhancementSubheader(card, leaf, info);
      if (settings().sketchCards) { undress(card); sketchCard(card, leaf, num, info); }
      else { unsketch(card); dressCard(card, leaf, num, info); }
    }
    // wrapped notes: all the widths, then all the texts
    const caps = wrapLater.map(({ text }) => {
      const w = text.clientWidth, fs = parseFloat(getComputedStyle(text).fontSize) || 12;
      return w > 0 ? Math.max(30, Math.floor(w / (fs * 0.55)) * 3 - 10) : NOTE_WRAP_CHARS;
    });
    wrapLater.forEach(({ fill }, i) => fill(caps[i]));
    wrapLater = [];
    const notesOn = shown("note") !== "off", listsOn = shown("check") !== "off" && (ag || !cardPlan.plain);
    if (shown("step") !== "off") fetchStateDates([...new Set(cards.map((c) => (cardInfo[c.num] || {}).id).filter(Boolean))]);
    if (shown("desc") !== "off") fetchCardDescs(cards.map((c) => cardInfo[c.num]).filter(Boolean));
    if (notesOn || listsOn) {
      const ids = [...new Set(cards.map((c) => (cardInfo[c.num] || {}).id).filter(Boolean))];
      const missing = ids.filter((id) => !noteInfo[id]);
      if (notesOn && missing.length) fetchNotes(missing);
      else if (notesOn && Date.now() - notesAt > 60000) fetchNotes(ids);
      if (settings().quietCards || !settings().sketchCards) fetchNoteTexts(ids);
      const withList = !listsOn ? [] : [...new Set(cards.filter((c) => ag || c.card.querySelector(".vtb-checklist-compact, .sn-card-component_checklist"))
        .map((c) => (cardInfo[c.num] || {}).id).filter(Boolean))];
      const unread = withList.filter((id) => !checkInfo[id]);
      if (unread.length) fetchChecklists(unread);
      else if (withList.length && Date.now() - checksAt > 60000) fetchChecklists(withList);
    }
  };

  CLEANUPS.boardCards = () => {
    document.querySelectorAll(".spm-sketch").forEach(unsketch);
    document.querySelectorAll(".spm-orig").forEach(undress);
    document.querySelectorAll(".spm-card-tools, .spm-card-sub, .spm-roll").forEach((n) => n.remove());
    document.querySelectorAll(".spm-wrap-title, .spm-wrap-note, .spm-flat-ages").forEach((n) => n.classList.remove("spm-wrap-title", "spm-wrap-note", "spm-flat-ages"));
  };

  // Missing-field icons (fields marked "not needed" for this story are left out)
  const missingList = (num, info) => (CFG.noRolloverStates.test(info.stateLabel || "") || shown("alert") === "off" ? []
    : cardFields().filter((m) => (info.empty || []).includes(m.field) && !isDismissed(num, m.field)));
  const renderMissing = (miss, num, info) => {
    if (!miss) return;
    const list = missingList(num, info);
    const key = list.map((m) => m.field).join(",");
    if (miss.dataset.key === key) return;
    miss.dataset.key = key;
    miss.replaceChildren(...list.map((m) => missLetter(num, m, "display:inline-flex;align-items:center;justify-content:center;" +
      `width:1.65em;height:1.65em;border-radius:50%;background:${C.red};color:#fff;font:700 11px ${FONT}`)));
    miss.title = list.length ? `Missing ${list.map((m) => m.label).join(", ")}` : "";
  };

  // A click on a missing field's letter: that field's own editor from the story view, in a small box beside it
  const QUICK_KINDS = { acceptance_criteria: "html", description: "text", short_description: "line" };
  const quickKind = (field) => QUICK_KINDS[field] || (UV_GROUPS.flatMap(([, fs]) => fs).find(([f, , kind]) => f === field && /^(ref|number|line)$/.test(kind)) || [])[2];
  let quickBox = null;   // { pop, shut }
  const quickEdit = (num, field, anchor) => {
    const info = cardInfo[num], m = info && missingList(num, info).find((x) => x.field === field), kind = quickKind(field);
    hideNoteTip();
    if (!m) return;
    const typed = quickBox?.pop.querySelector("textarea");
    if (typed && typed.value.trim()) { typed.focus(); return; }   // not lost by a click elsewhere
    quickBox?.shut();
    if (!kind) {   // a field of your own, of a kind not known here
      const card = findCards().find((c) => c.num === num);
      if (card) openStoryView(card.card, card.leaf);
      return;
    }
    ensureStyles();
    const pop = mk(document, "div"), head = mk(document, "div"), host = mk(document, "div");
    pop.className = "spm-ui spm-quick"; head.className = "spm-quick-head";
    pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", `${m.label} of ${num}`);
    head.append(mk(document, "b", m.label), mk(document, "span", num));
    const others = missingList(num, info).filter((x) => quickKind(x.field));
    if (others.length > 1) {
      head.append(...others.map((x) => {
        const b = mk(document, "button", x.icon); b.type = "button"; b.title = x.label; b.setAttribute("aria-label", x.label); b.setAttribute("aria-pressed", String(x === m || x.field === field));
        b.addEventListener("mousedown", (e) => e.preventDefault());   // the search box keeps the focus
        b.addEventListener("click", () => { if (x.field !== field) quickEdit(num, x.field, anchor); });
        return b;
      }));
    }
    pop.append(head, host);
    stopCardEvents(pop);
    const up = anchor.getBoundingClientRect().bottom > innerHeight - 320;
    const place = () => {
      const at = anchor.isConnected && anchor.getBoundingClientRect();
      if (!at || !at.width) return;   // the card was drawn again: it stays where it is
      pop.style.left = `${Math.max(8, Math.min(at.left, document.documentElement.clientWidth - pop.offsetWidth - 8))}px`;
      pop.style[up ? "bottom" : "top"] = `${Math.max(8, up ? innerHeight - at.top + 4 : at.bottom + 4)}px`;
    };
    const outside = (e) => { const t = pop.querySelector("textarea"); if (t && !t.value.trim() && !pop.contains(e.target)) shut(); };   // the one-line editors close by themselves
    const shut = () => {
      pop.remove();
      if (quickBox?.pop === pop) quickBox = null;
      document.removeEventListener("pointerdown", outside, true); document.removeEventListener("scroll", place, true); removeEventListener("resize", place);
    };
    pop.addEventListener("keydown", (e) => { if (e.key === "Escape" && anchor.isConnected) setTimeout(() => anchor.focus({ preventScroll: true })); }, true);
    document.addEventListener("pointerdown", outside, true); document.addEventListener("scroll", place, true); addEventListener("resize", place);
    quickBox = { pop, shut };
    document.body.append(pop);
    // its group, for the choices offered first
    const rec = kind === "ref" ? api(`/api/now/table/${CFG.table}/${info.id}?sysparm_fields=assignment_group&sysparm_display_value=all&sysparm_exclude_reference_link=true`, true).catch(() => null) : null;
    openEditor(host, num, info, field, m.label, kind, { v: "", d: "" }, { rec, closed: shut, saved: () => {
      const now = cardInfo[num];
      if (now) now.empty = now.empty.filter((f) => f !== field);
      boardChanged();
    } });
    place();
  };
  // One missing field's letter, in the style of its place
  const missLetter = (num, m, css) => {
    const n = mk(document, "span", m.icon, css);
    n.classList.add("spm-miss-letter"); n.tabIndex = 0; n.title = `Missing ${m.label}: click to fill it in`;
    n.setAttribute("role", "button"); n.setAttribute("aria-label", n.title);
    boardPart(n);
    const go = (e) => { e.preventDefault(); e.stopPropagation(); quickEdit(num, m.field, n); };
    n.addEventListener("click", go);
    n.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") go(e); });
    return n;
  };

  // A story made by Copy Story ("Copy of …"): no ⇥ on it
  const isCopyCard = (card) => {
    const h = card.querySelector(".sn-card-component_headline");
    return CFG.copyTitle.test((h && h.textContent) || card.getAttribute("aria-label") || "");
  };

  // ---- Work-note counts (sketch card layout only) ----------------------------------------
  // Read-only: the number of work notes on each story on the board and when the newest was
  // written. Only counts and dates are requested, never the notes' text. Tries the Aggregate API
  // (one row per story), then the Table API (dates only); if both are refused, it gives up.
  const noteInfo = {};
  let notesAt = 0, notesBusy = false, notesOff = false;
  const parseUtc = (t) => { const ms = Date.parse(String(t || "").replace(" ", "T") + "Z"); return Number.isFinite(ms) ? ms : 0; };
  const fetchNotes = (ids) => {
    ids = ids.filter((id) => /^\w+$/.test(id));
    if (notesOff || notesBusy || !ids.length) return;
    notesBusy = true;
    notesAt = Date.now();
    const base = (chunk) => `element=${CFG.notesField}^element_idIN${chunk.join(",")}`;
    inBatches(ids, 100, (chunk) =>
      api(`/api/now/stats/${CFG.journalTable}?sysparm_query=${encodeURIComponent(base(chunk))}` +
        "&sysparm_count=true&sysparm_group_by=element_id&sysparm_max_fields=sys_created_on")
        .then((rows) => {
          for (const id of chunk) noteInfo[id] = { count: 0, last: 0 };
          for (const r of rows || []) {
            const id = ((r.groupby_fields || []).find((g) => g.field === "element_id") || {}).value;
            if (!id) continue;
            const st = r.stats || {};
            noteInfo[id] = { count: Number(st.count) || 0, last: parseUtc((st.max || {}).sys_created_on) };
          }
        })
        .catch(() => api(`/api/now/table/${CFG.journalTable}?sysparm_query=${encodeURIComponent(base(chunk) + "^ORDERBYDESCsys_created_on")}` +
          "&sysparm_fields=element_id,sys_created_on&sysparm_limit=2000")
          .then((rows) => {
            for (const id of chunk) noteInfo[id] = { count: 0, last: 0 };
            for (const r of rows || []) {
              const n = noteInfo[r.element_id];
              if (!n) continue;
              n.count++;
              n.last = Math.max(n.last, parseUtc(r.sys_created_on));
            }
          })))
      .catch((err) => {
        notesOff = true;
        noteOnce("note-counts", `Couldn't read work-note counts from ${CFG.journalTable} (${err.message}); the count and age are left off the cards`);
      })
      .finally(() => { notesBusy = false; });
  };

  // ---- Last work note tooltip (sketch card layout only) ----------------------------------
  // Hovering (or focusing) the work-note pill shows the newest work note: who wrote it, when, and
  // its text (up to 400 characters). Read only at that moment, for that one story, and kept in
  // memory for this page only; it's shown as plain text, never as HTML.
  const lastNote = {};   // story sys_id -> { at, by, text } | { error }
  let noteTip = null, noteTipFor = null;
  const plainNote = (v) => {
    const t = String(v || "").replace(/\[\/?code\]/gi, "");
    if (!/[<&]/.test(t)) return t.trim();
    try { return (new DOMParser().parseFromString(t, "text/html").body.textContent || "").trim(); } catch { return t.trim(); }
  };
  // Newest entry of a journal field's display value, as the Table API gives it for the story:
  // "<date time> - <name> (Work notes)\n<text>\n\n<older entries…>"
  const journalEntries = (display) => {   // newest first
    const t = String(display || "");
    // "<date time> - <name> (Work notes)", also with a bracketed note inside: "(Work notes (Internal Only))"
    // (the date part must hold a digit, so a note line such as "Status - waiting (see ticket)" isn't taken for a header)
    const heads = [...t.matchAll(/^([^\n]*?\d[^\n]*?) - (.+?) \((?:[^()\n]|\([^()\n]*\))*\)\s*$/gm)];
    if (!heads.length) return t.trim() ? [{ by: "", text: plainNote(t.split(/\n\s*\n/)[0]) }] : [];
    return heads.map((m, k) => ({ by: m[2].trim(), text: plainNote(t.slice(m.index + m[0].length, heads[k + 1]?.index)) }));
  };
  const newestJournalEntry = (display) => journalEntries(display)[0] || null;
  // The journal row first; when that's empty or refused (some roles can count journal entries but
  // not read them), the story's own Work notes field, which the user can read on the form anyway
  const fetchLastNote = (id, table = CFG.table) => api(`/api/now/table/${CFG.journalTable}?sysparm_query=` +
      encodeURIComponent(`element=${CFG.notesField}^element_id=${id}^ORDERBYDESCsys_created_on`) +
      "&sysparm_fields=value,sys_created_on,sys_created_by&sysparm_limit=1")
    .then((rows) => { const r = (rows || [])[0]; return r && String(r.value || "").trim() ? { at: parseUtc(r.sys_created_on), by: String(r.sys_created_by || ""), text: plainNote(r.value) } : null; })
    .catch(() => null)
    .then((n) => n || api(`/api/now/table/${table}/${id}?sysparm_fields=${CFG.notesField}&sysparm_display_value=true&sysparm_exclude_reference_link=true`)
      .then((r) => { const e = newestJournalEntry(r && r[CFG.notesField]); return e ? { at: 0, by: e.by, text: e.text } : { at: 0, by: "", text: "" }; }));
  // After a dropped connection: is the note there already? (the user's, so not one from before the try)
  // Someone may have added a note after it, so every note since the try is looked at, not only the newest
  const noteLanded = async (id, text, since, table) => {
    const is = (t) => squash(plainNote(t)) === squash(plainNote(text));
    tryAgain(id);
    const rows = await api(`/api/now/table/${CFG.journalTable}?sysparm_query=${encodeURIComponent(`element=${CFG.notesField}^element_id=${id}^ORDERBYDESCsys_created_on`)}&sysparm_fields=value,sys_created_on&sysparm_limit=50`, false, CFG.saveWaitMs).catch(() => null);
    if (rows && rows.length) return rows.some((r) => is(r.value) && !(parseUtc(r.sys_created_on) <= since - 3e5));
    // the journal can't be read: the field itself shows its notes, newest first, with no time to go by
    const r = await api(`/api/now/table/${table || CFG.table}/${id}?sysparm_fields=${CFG.notesField}&sysparm_display_value=true&sysparm_exclude_reference_link=true`, false, CFG.saveWaitMs);
    return journalEntries(r && r[CFG.notesField]).slice(0, 10).some((e) => is(e.text));
  };
  const dropped = (err) => !/^HTTP/.test(err.message) && !err.lost;
  // One tooltip at a time, for all of the sketch layout's hover details (never also a native title)
  const hideNoteTip = (anchor) => { if (!anchor || noteTipFor === anchor) { noteTip?.remove(); noteTip = null; noteTipFor = null; } };
  const openTip = (anchor) => {
    hideNoteTip();
    document.querySelectorAll(".spm-note-tip").forEach((t) => t.remove());
    noteTipFor = anchor;
    noteTip = mk(document, "div", "", "position:fixed;z-index:2147483647;max-width:24em;padding:8px 12px;background:#fff;color:" + C.text +
      `;border:1px solid ${C.border};border-radius:4px;box-shadow:0 2px 8px rgba(3,45,66,.2);font:13px/1.4 ${FONT};` +
      "white-space:pre-wrap;overflow-wrap:anywhere;pointer-events:none");
    noteTip.className = "spm-ui spm-note-tip";
    noteTip.setAttribute("role", "tooltip");
    document.body.appendChild(noteTip);
    return noteTip;
  };
  const placeTip = (anchor) => {
    if (!noteTip || noteTipFor !== anchor) return;
    const r = anchor.getBoundingClientRect(), t = noteTip.getBoundingClientRect();
    const top = r.bottom + 6 + t.height > innerHeight ? r.top - 6 - t.height : r.bottom + 6;
    noteTip.style.left = `${Math.max(4, Math.min(r.left, innerWidth - t.width - 4))}px`;
    noteTip.style.top = `${Math.max(4, top)}px`;
  };
  // A simple tooltip: a bold first line, then one line each
  const showListTip = (anchor, head, lines) => {
    const tip = openTip(anchor);
    tip.replaceChildren(mk(document, "div", head, "font-weight:600;margin-bottom:2px"), ...lines.map((l) => mk(document, "div", l)));
    placeTip(anchor);
  };
  // Hover shows the details; keyboard focus too. A mouse click goes through to the board's own
  // card click (its default view), and closes the tooltip.
  const hoverTip = (el, show) => {
    el.tabIndex = 0;
    el.addEventListener("mouseenter", show);
    el.addEventListener("focus", () => { if (el.matches(":focus-visible")) show(); });
    el.addEventListener("mouseleave", () => hideNoteTip(el));
    el.addEventListener("blur", () => hideNoteTip(el));
    el.addEventListener("mousedown", () => hideNoteTip());
  };
  addEventListener("scroll", () => hideNoteTip(), true);

  // Info icon's tooltip (Quiet / Metric rail): the story's title and its Description. The Description is
  // read when you hover, for that one story, and kept until the page reloads; plain text only.
  const descInfo = {};   // story sys_id -> { text } | { error }
  const showStoryTip = (anchor, num, title) => {
    const info = cardInfo[num];
    const id = info && info.id;
    const tip = openTip(anchor);
    const fill = (d) => {
      if (!noteTip || noteTipFor !== anchor) return;
      const body = mk(document, "div", "", "margin-top:3px");
      if (!d) body.textContent = "Loading the description…";
      else if (d.error) body.textContent = `Couldn't read the description (${d.error}).`;
      else body.textContent = d.text ? (d.text.length > 700 ? d.text.slice(0, 700).trimEnd() + "…" : d.text) : "(no description)";
      if (d && !d.text) body.style.color = C.muted;
      tip.replaceChildren(mk(document, "div", title, "font-weight:600"), body,
        mk(document, "div", `${num} · click to open`, "margin-top:4px;color:" + C.muted));
      placeTip(anchor);
    };
    if (!id || !/^\w+$/.test(id)) { fill({ text: "" }); return; }
    if (descInfo[id]) { fill(descInfo[id]); return; }
    fill(null);
    api(`/api/now/table/${CFG.table}/${id}?sysparm_fields=description&sysparm_exclude_reference_link=true`)
      .then((r) => { descInfo[id] = { text: plainNote(r && r.description) }; fill(descInfo[id]); })
      .catch((err) => { descInfo[id] = { error: err.message }; fill(descInfo[id]); });
  };
  // The board's own title tooltip is set aside while the card is restyled (the info icon has the full
  // title) and put back when the board default style returns
  const TITLE_ATTRS = [["title", "spmTitle"], ["data-original-title", "spmOrigTitle"]];
  const hideTitleTooltip = (headline) => {
    for (const [attr, key] of TITLE_ATTRS) {
      const v = headline.getAttribute(attr);
      if (v) { headline.dataset[key] = v; headline.setAttribute(attr, ""); }
    }
  };
  const restoreTitleTooltip = (card) => {
    for (const h of card.querySelectorAll(".sn-card-component_headline")) {
      for (const [attr, key] of TITLE_ATTRS) if (h.dataset[key]) { h.setAttribute(attr, h.dataset[key]); delete h.dataset[key]; }
    }
  };
  // ⓘ on the top line, right after the #number: hover or focus shows the title and Description, a
  // click opens the story. The title itself shows nothing on hover, so moving over the board stays quiet.
  const infoIcon = (card, leaf, num, numEl, headline) => {
    let el = card.querySelector(".spm-sk-info");
    if (!el || el.dataset.num !== num || el.dataset.inst !== INSTANCE) {
      el?.remove();
      el = mk(document, "span", "i");
      el.className = "spm-ui spm-sk-info";
      el.dataset.num = num;
      el.dataset.inst = INSTANCE;
      el.setAttribute("role", "button");
      el.setAttribute("aria-label", `${num} description: opens the story`);
      hoverTip(el, () => showStoryTip(el, num, (headline.textContent || "").trim()));
      boardPart(el);
      const go = (e) => { e.preventDefault(); hideNoteTip(); openStoryView(card, leaf); };
      el.addEventListener("click", go);
      el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") go(e); });
    }
    if (numEl.nextElementSibling !== el) numEl.after(el);
  };
  const showNoteTip = (anchor, num) => {
    const info = cardInfo[num];
    const id = info && info.id;
    if (!id || !/^\w+$/.test(id)) { log("last-note tooltip: no record id yet for", num); return; }
    log("last-note tooltip for", num);
    openTip(anchor);
    const ni = noteInfo[id] || {};
    const fill = (n) => {
      if (!noteTip || noteTipFor !== anchor) return;
      const when = n && n.at ? new Date(n.at) : ni.last ? new Date(ni.last) : null;
      const body = mk(document, "div");
      if (!n) body.textContent = "Loading…";
      else if (n.error) body.textContent = `Couldn't read the note's text (${n.error}).`;
      else body.textContent = n.text ? (n.text.length > 600 ? n.text.slice(0, 600).trimEnd() + "…" : n.text) : "(no text)";
      const foot = mk(document, "div", "", "margin-top:4px;color:" + C.muted);
      // the display name the note line shows, when known (the journal row only has the user ID)
      const by = (noteTexts[id] && noteTexts[id].by) || (n && n.by);
      foot.textContent = [by, when && when.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }),
        ni.count > 1 ? `${ni.count} work notes` : ""].filter(Boolean).join(" · ");
      noteTip.replaceChildren(body, ...(foot.textContent ? [foot] : []));
      placeTip(anchor);
    };
    const cached = lastNote[id];
    if (cached && (cached.error || !ni.last || cached.at >= ni.last)) { fill(cached); return; }
    fill(null);
    fetchLastNote(id)
      .then((n) => { lastNote[id] = n; fill(n); })
      .catch((err) => { lastNote[id] = { error: err.message }; fill(lastNote[id]); });
  };

  // ---- Checklist item names (sketch card layout only) -------------------------------------
  // Read-only: the names of each story's checklist items and whether they're done, for the boxes'
  // tooltips. Only for cards that show a checklist. If refused, the boxes keep working unnamed.
  const checkInfo = {};
  const checkEdited = {};   // story sys_id -> when a box was last ticked from the drawer
  const checkTried = {};    // story sys_id -> the new item whose answer never came
  const checkLists = {};    // story sys_id -> its checklist's sys_id (to add an item to it)
  // Add an item at the end of a story's checklist (the story view's side column): one POST
  const addCheckItem = (checklist, name, order) => fetch(`/api/now/table/${CFG.checklistItemTable}`, {
    method: "POST", credentials: "same-origin",
    headers: { Accept: "application/json", "Content-Type": "application/json", "X-UserToken": W.g_ck || "" },
    body: JSON.stringify({ checklist, name, order: String(order), complete: "false" })
  }).then(async (r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); const id = ((await answer(r)) || {}).sys_id; if (!id) throw new Error("HTTP 200, but without the new item"); return id; }).finally(boardChanged);
  // A story's checklist, made when it has none, by the request the board's own panel sends. ServiceNow makes
  // a second one if asked again, so it's looked for first (an empty one doesn't show in the items' read)
  let ckStarted = "";   // the open story whose checklist was just started here: the board's panel doesn't know until it's opened again, and would start a second one
  const ensureChecklist = async (id, num) => {
    if (checkLists[id]) return checkLists[id];
    const rows = await api(`/api/now/table/${CFG.checklistTable}?sysparm_query=${encodeURIComponent(`table=${CFG.table}^document=${id}^ORDERBYsys_created_on`)}&sysparm_fields=sys_id&sysparm_limit=1`);
    let list = ((rows || [])[0] || {}).sys_id;
    if (!list) {
      const r = await fetch("/api/now/checklist", {
        method: "POST", credentials: "same-origin",
        headers: { Accept: "application/json", "Content-Type": "application/json", "X-UserToken": W.g_ck || "" },
        body: JSON.stringify({ table: CFG.table, document: id })
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      ckStarted = num;
      list = ((await answer(r)) || {}).id;
    }
    if (!/^\w+$/.test(list || "")) throw new Error("ServiceNow didn't name the new checklist");
    return (checkLists[id] = list);
  };
  let checksAt = 0, checksBusy = false, checksOff = false;
  // Tick or untick one checklist item from the card's drawer: one PATCH of its "complete" field,
  // as the user, the same change as ticking it on the story form
  const checkSaving = new Set();   // items whose save is still running: their boxes stay off
  const setCheckItem = (itemId, done) => checkSaving.add(itemId) && fetch(`/api/now/table/${CFG.checklistItemTable}/${itemId}`, {
    method: "PATCH", credentials: "same-origin",
    headers: { Accept: "application/json", "Content-Type": "application/json", "X-UserToken": W.g_ck || "" },
    body: JSON.stringify({ complete: done ? "true" : "false" })
  }).then(async (r) => {
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const saved = await answer(r);
    if (!saved || ("complete" in saved && String(uvVal(saved.complete)) !== String(done))) throw new Error("ServiceNow didn't save it");
  }).finally(() => { checkSaving.delete(itemId); boardChanged(); });
  const fetchChecklists = (ids) => {
    ids = ids.filter((id) => /^\w+$/.test(id));
    if (checksOff || checksBusy || !ids.length) return;
    checksBusy = true;
    checksAt = Date.now();
    inBatches(ids, 100, (chunk) =>
      api(`/api/now/table/${CFG.checklistItemTable}?sysparm_query=${encodeURIComponent(`checklist.documentIN${chunk.join(",")}^ORDERBYorder`)}` +
        "&sysparm_fields=sys_id,checklist,checklist.document,name,complete,order&sysparm_exclude_reference_link=true&sysparm_limit=2000")
        .then((rows) => {
          const got = {};
          for (const r of rows || []) {
            const doc = r["checklist.document"];
            const id = doc && typeof doc === "object" ? doc.value : doc;
            if (!id) continue;
            (got[id] = got[id] || []).push({ id: /^\w+$/.test(r.sys_id || "") ? r.sys_id : "", name: String(r.name || "").trim(), done: String(r.complete) === "true",
              order: Number(r.order) || 0 });
            const cl = r.checklist && typeof r.checklist === "object" ? r.checklist.value : r.checklist;
            if (/^\w+$/.test(cl || "")) checkLists[id] = cl;
          }
          // a box just ticked in the drawer keeps its new state until the read catches up
          for (const id of chunk) {
            const mine = checkEdited[id] && Date.now() - checkEdited[id] < 5 * 60 * 1000 ? checkInfo[id] : null;
            // an item already on screen stays the same object, so a tick on its checkbox reaches what is shown
            const was = new Map((checkInfo[id] || []).map((i) => [i.id, i]));
            checkInfo[id] = mine && got[id] && mine.length === got[id].length ? mine : (got[id] || []).map((i) => i.id && was.has(i.id) ? Object.assign(was.get(i.id), i) : i);
          }
        }))
      .catch((err) => {
        checksOff = true;
        noteOnce("checklists", `Couldn't read checklist item names from ${CFG.checklistItemTable} (${err.message}); the boxes show without names`);
      })
      .finally(() => { checksBusy = false; });
  };

  // ---- Latest work note on the card, and days in this step (Quiet / Metric rail) ---------
  // The note's text comes from each story's own Work notes field (the display value: the user can
  // read it on the form; journal rows aren't always readable), re-read only when the note counts
  // show a newer note. Shown as plain text.
  const noteTexts = {};   // story sys_id -> { text, by, at } (at: the newest note's date when read)
  let noteTextsBusy = false;
  const fetchNoteTexts = (ids) => {
    if (noteTextsBusy) return;
    const want = ids.filter((id) => /^\w+$/.test(id) && noteInfo[id] && noteInfo[id].count &&
      (!noteTexts[id] || (noteInfo[id].last && noteTexts[id].at < noteInfo[id].last)));
    if (!want.length) return;
    noteTextsBusy = true;
    inBatches(want, 50, (chunk) =>
      api(`/api/now/table/${CFG.table}?sysparm_query=${encodeURIComponent(`sys_idIN${chunk.join(",")}`)}` +
        `&sysparm_fields=sys_id,${CFG.notesField}&sysparm_display_value=true&sysparm_exclude_reference_link=true&sysparm_limit=${chunk.length}`)
        .then((rows) => {
          const got = new Map();
          for (const r of rows || []) {
            const id = r.sys_id, e = newestJournalEntry(r[CFG.notesField]);
            if (id) got.set(id, e);
          }
          // a story that didn't come back can't be read: not asked for again until it has a newer note
          for (const id of chunk) { const e = got.get(id); noteTexts[id] = { text: e ? e.text : "", by: e ? e.by : "", at: (noteInfo[id] && noteInfo[id].last) || Date.now() }; }
        }))
      .catch((err) => noteOnce("note-texts", `Couldn't read the latest work notes for the cards (${err.message}); the note line shows the age only`))
      .finally(() => { noteTextsBusy = false; });
  };
  // The description line under the title (Circles): read once per story, again when the story changed
  const cardDescs = {};   // story sys_id -> { text, at: the story's updated date when read }
  let cardDescsBusy = false, cardDescsOff = false;
  const fetchCardDescs = (infos) => {
    if (cardDescsBusy || cardDescsOff) return;
    const at = new Map(infos.filter((i) => /^\w+$/.test(i.id) && (!cardDescs[i.id] || cardDescs[i.id].at !== i.updated)).map((i) => [i.id, i.updated]));
    if (!at.size) return;
    cardDescsBusy = true;
    inBatches([...at.keys()], 50, (chunk) =>
      api(`/api/now/table/${CFG.table}?sysparm_query=${encodeURIComponent(`sys_idIN${chunk.join(",")}`)}&sysparm_fields=sys_id,description&sysparm_limit=${chunk.length}`)
        .then((rows) => {
          for (const id of chunk) cardDescs[id] = { text: "", at: at.get(id) };
          for (const r of rows || []) if (cardDescs[r.sys_id]) cardDescs[r.sys_id].text = plainNote(r.description).replace(/\s+/g, " ").trim().slice(0, 300);
        }))
      .catch((err) => { cardDescsOff = true; noteOnce("card-descs", `Couldn't read the stories' descriptions (${err.message}); the description line is left off the cards`); })
      .finally(() => { cardDescsBusy = false; });
  };
  // Days in this step: when the state last changed. Read from the audit history (state changes
  // only); if that isn't readable, from the record history the form's activity stream shows
  // (sys_history_set / sys_history_line); a story never moved counts from its creation. If neither
  // is readable, the card shows the story's age instead, labelled as such.
  const stateDates = {};   // story sys_id -> ms (0: never moved, counts from creation; null: not known)
  let stateDatesBusy = false, stateDatesAt = 0, stepMode = "audit";   // audit | history | age
  const stepQueries = {
    audit: (chunk) => api(`/api/now/table/sys_audit?sysparm_query=${encodeURIComponent(`tablename=${CFG.table}^fieldname=state^documentkeyIN${chunk.join(",")}^ORDERBYDESCsys_created_on`)}` +
      `&sysparm_fields=documentkey,sys_created_on&sysparm_limit=${chunk.length * 10}`)
      .then((rows) => {
        if (!(rows || []).length && Object.keys(stateDates).length === 0) throw new Error("no rows (not readable?)");
        const out = {};
        for (const id of chunk) out[id] = 0;
        for (const r of rows || []) { const t = parseUtc(r.sys_created_on); if (r.documentkey in out && t > out[r.documentkey]) out[r.documentkey] = t; }
        return out;
      }),
    history: (chunk) => api(`/api/now/table/sys_history_set?sysparm_query=${encodeURIComponent(`table=${CFG.table}^idIN${chunk.join(",")}`)}` +
      `&sysparm_fields=sys_id,id&sysparm_exclude_reference_link=true&sysparm_limit=${chunk.length * 3}`)
      .then((sets) => {
        // An empty answer isn't a refusal (that's an HTTP error): those stories just have no history
        // kept yet, and show their age
        const out = {}, bySet = {};
        const val = (x) => (x && typeof x === "object" ? x.value : x) || "";   // a link object on some instances
        for (const id of chunk) out[id] = null;   // no history kept for it yet: not known
        for (const st of sets || []) {
          const id = val(st.id), sid = val(st.sys_id);
          if (id in out && /^\w+$/.test(sid)) { out[id] = 0; bySet[sid] = id; }
        }
        const setIds = Object.keys(bySet);
        if (!setIds.length) return out;
        return api(`/api/now/table/sys_history_line?sysparm_query=${encodeURIComponent(`setIN${setIds.join(",")}^field=state`)}` +
          `&sysparm_fields=set,update_time&sysparm_exclude_reference_link=true&sysparm_limit=${setIds.length * 10}`)
          .then((lines) => {
            for (const l of lines || []) {
              const setId = l.set && typeof l.set === "object" ? l.set.value : l.set, id = bySet[setId], t = parseUtc(l.update_time);
              if (id && t > out[id]) out[id] = t;
            }
            return out;
          });
      })
  };
  const fetchStateDates = (ids) => {
    if (stateDatesBusy || stepMode === "age") return;
    const want = ids.filter((id) => /^\w+$/.test(id) && !(id in stateDates));
    if (!want.length && Date.now() - stateDatesAt < 5 * 60 * 1000) return;
    const ask = want.length ? want : ids.filter((id) => /^\w+$/.test(id));
    if (!ask.length) return;
    stateDatesBusy = true;
    stateDatesAt = Date.now();
    const mode = stepMode;
    inBatches(ask, 50, (chunk) => stepQueries[mode](chunk).then((out) => Object.assign(stateDates, out)), 1)
      .catch((err) => {
        if (mode === "audit") { stepMode = "history"; stateDatesAt = 0; return; }   // try the record history next
        stepMode = "age";
        noteOnce("step-days", `Couldn't read when stories changed state (audit history and record history: ${err.message}); the cards show each story's age instead, and no Time in step circle`);
      })
      .finally(() => { stateDatesBusy = false; });
  };
  const daysSince = (ms) => (ms ? Math.max(0, Math.floor((Date.now() - ms) / 864e5)) : null);
  const SPEECH_PLUS = "M2 1h12a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H7l-4 3v-3H2a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1z";
  const speechPlusIcon = () => {
    const NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg");
    svg.setAttribute("width", "15"); svg.setAttribute("height", "14"); svg.setAttribute("viewBox", "0 0 16 15"); svg.setAttribute("aria-hidden", "true");
    for (const [d, fill] of [[SPEECH_PLUS, "none"], ["M8 3.3v4.4M5.8 5.5h4.4", "none"]]) {
      const path = document.createElementNS(NS, "path");
      path.setAttribute("d", d); path.setAttribute("fill", fill); path.setAttribute("stroke", "currentColor"); path.setAttribute("stroke-width", "1.3");
      svg.append(path);
    }
    return svg;
  };
  // Writing a work note on the card itself (Quiet): the speech bubble opens a box under the note
  // line. Only Save writes, to the story's Work notes field (the same field the form saves, as
  // you); Cancel or Esc closes it and writes nothing.
  // to: another record than a story on the board, such as a project ({ id, table, name, saved })
  const openComposer = (box, num, to = null) => {
    let comp = box.querySelector(".spm-sk-composer");
    if (comp) { comp.querySelector("textarea").focus(); return; }
    hideNoteTip();
    comp = mk(document, "div");
    comp.className = "spm-sk-composer";
    stopCardEvents(comp);
    for (const ev of ["keydown", "keyup", "keypress"]) comp.addEventListener(ev, (e) => e.stopPropagation());   // not the board's shortcuts
    const ta = mk(document, "textarea");
    ta.rows = 2;
    ta.placeholder = "Add a work note…";
    ta.setAttribute("aria-label", `Work note for ${to ? to.name : num}`);
    const bar = mk(document, "div"); bar.className = "spm-sk-compbar";
    const msg = mk(document, "span", "Saves to Work notes"); msg.className = "spm-sk-compmsg";
    const cancel = mk(document, "button", "Cancel"); cancel.type = "button"; cancel.className = "spm-sk-compbtn";
    const save = mk(document, "button", "Save"); save.type = "button"; save.className = "spm-sk-compbtn spm-sk-compsave";
    bar.append(msg, cancel, save);
    comp.append(ta, bar);
    box.append(comp);
    box.classList.add("spm-sk-writing");
    const close = () => { comp.remove(); box.classList.remove("spm-sk-writing"); };
    const busy = (on) => { save.disabled = cancel.disabled = on; ta.readOnly = on; };
    let tried = 0;   // when a save's answer never came
    const submit = async () => {
      const text = ta.value.trim();
      if (save.disabled) return;
      if (!text) { ta.focus(); return; }
      const info = to || cardInfo[num], table = to ? to.table : CFG.table;
      if (!info || !info.id) { msg.textContent = "Not saved: the story isn't known yet. Try again in a moment."; msg.classList.add("spm-sk-comperr"); return; }
      busy(true);
      msg.classList.remove("spm-sk-comperr");
      msg.textContent = "Saving…";
      const at = Date.now();
      try {
        if (!tried || !(await noteLanded(info.id, text, tried, table))) {
          await apiPatch(info.id, { [CFG.notesField]: text }, table);
          // ServiceNow says "OK" too when you may not write notes there, which is likelier on a project than on a story
          if (to && !(await noteLanded(info.id, text, at, table).catch(() => true))) throw new Error("ServiceNow said OK, but the note doesn't show there; check the project before you try again");
        }
      } catch (err) {
        if (dropped(err)) tried = tried || at;
        busy(false);
        msg.textContent = `Not saved (${err.message}). Your text is still here; try again.`;
        msg.classList.add("spm-sk-comperr");
        ta.focus();
        return;
      }
      if (to) { logEvent(`Work note added to a project from its card (${text.length} characters)`); close(); to.saved(text); return; }
      const ni = noteInfo[info.id] || { count: 0, last: 0 };
      noteInfo[info.id] = { count: ni.count + 1, last: Date.now() };
      // Shown at once; re-read on the next pass for the name and text as the story has them
      noteTexts[info.id] = { text, by: "You", at: 0 };
      logEvent(`${num} work note added from the card (${text.length} characters)`);
      close();
      const row = box.querySelector(".spm-sk-noterow");
      if (row) row.dataset.key = "";
    };
    save.addEventListener("click", (e) => { e.preventDefault(); submit(); });
    cancel.addEventListener("click", (e) => { e.preventDefault(); close(); });
    ta.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { e.preventDefault(); close(); }
      else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); submit(); }
    });
    ta.focus();
  };
  const NOTE_WRAP_CHARS = 140;
  // "Kevin Kramer" -> "KK"; one word (a user ID) stays as it is; your own note just saved -> "you"
  const initials = (name) => {
    if (name === "You") return "you";
    const w = String(name).trim().split(/\s+/).filter((x) => /^\p{L}/u.test(x));
    return w.length > 1 ? (w[0][0] + w[w.length - 1][0]).toUpperCase() : String(name).trim().slice(0, 12);
  };
  const noteRow = (card, leaf, num, info, meta) => {
    const ni = noteInfo[info.id];
    let box = card.querySelector(".spm-sk-notebox");
    card.querySelectorAll(".spm-sk-noterow").forEach((r) => { if (r.parentElement !== box) r.remove(); });
    if (box && box.dataset.num !== num) {   // the board can use a card again for another story
      if (box.querySelector("textarea")?.value.trim()) { box.querySelector(".spm-sk-compmsg").textContent = `This note is for ${box.dataset.num}`; return; }
      box.remove(); box = null;
    }
    if (!ni || !meta) { box?.remove(); return; }
    if (!box) {
      box = mk(document, "div");
      box.className = "spm-ui spm-sk-notebox";
      box.dataset.num = num;
      boardPart(box);
    }
    if (box.nextElementSibling !== meta) meta.before(box);
    let row = box.querySelector(".spm-sk-noterow");
    if (!row || row.dataset.inst !== INSTANCE) {
      row?.remove();
      row = mk(document, "div");
      row.className = "spm-sk-noterow";
      row.dataset.inst = INSTANCE;
      row.tabIndex = 0;
      row.setAttribute("role", "button");
      const chip = mk(document, "span"); chip.className = "spm-sk-chip";
      const text = mk(document, "span"); text.className = "spm-sk-notetext";
      const q = mk(document, "span"); q.className = "spm-sk-noteq";
      const who = mk(document, "span"); who.className = "spm-sk-notewho";   // initials, kept whole; the quote shortens instead
      text.append(q, who);
      const icon = mk(document, "span"); icon.className = "spm-sk-noteicon"; icon.append(speechPlusIcon());
      icon.tabIndex = 0;
      icon.setAttribute("role", "button");
      icon.setAttribute("aria-label", `Write a work note on ${num}`);
      row.append(chip, text, icon);
      boardPart(row);
      const open = (e) => { e.preventDefault(); hideNoteTip(); cvNotesFor = { num, seen: false }; openStoryView(card, leaf); };
      row.addEventListener("click", open);
      row.addEventListener("keydown", (e) => { if (e.target === row && (e.key === "Enter" || e.key === " ")) open(e); });
      row.addEventListener("mouseenter", () => { if (noteInfo[info.id] && noteInfo[info.id].count) showNoteTip(row, num); });
      row.addEventListener("mouseleave", () => hideNoteTip(row));
      const write = (e) => { e.preventDefault(); e.stopPropagation(); openComposer(box, num); };
      icon.addEventListener("click", write);
      icon.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") write(e); });
      icon.addEventListener("mouseenter", () => showListTip(icon, "Write a work note", ["Right here on the card"]));
      icon.addEventListener("mouseleave", () => { hideNoteTip(icon); if (row.matches(":hover") && noteInfo[info.id] && noteInfo[info.id].count) showNoteTip(row, num); });
      box.prepend(row);
    }
    const days = daysSince(ni.last), t = noteTexts[info.id];
    const expected = !CFG.notesNotExpected.test(info.stateLabel || "");
    const empty = !ni.count;
    const due = expected && (empty || (days !== null && days >= CFG.nudgeNoteDays));
    const chip = row.querySelector(".spm-sk-chip"), text = row.querySelector(".spm-sk-notetext");
    const chipText = empty ? "" : days === null ? "" : days === 0 ? "today" : `${days}d`;
    // Wrapped, a long note is cut at a word to about three lines of this card's width, so the
    // initials still follow it (the tooltip has the whole note); on one line the quote shortens
    // with "…" instead
    const wrap = card.classList.contains("spm-wrap-note");
    const fill = (cap) => {
      let body = t && t.text ? t.text.replace(/\s+/g, " ").trim() : "";
      if (wrap && body.length > cap) body = body.slice(0, cap).replace(/\s+\S*$/, "") + "…";
      const quote = body ? `“${body}”` : "";
      const by = !empty && t && t.by ? t.by : "";
      const key = `${chipText}|${quote}|${by}|${due}|${empty}|${cap}`;
      if (row.dataset.key !== key) {
        row.dataset.key = key;
        chip.textContent = chipText;
        chip.style.display = chipText ? "" : "none";
        row.querySelector(".spm-sk-noteq").textContent = empty ? "No work notes yet" : quote || "Latest work note";
        row.querySelector(".spm-sk-notewho").textContent = by ? `– ${initials(by)}` : "";
        row.classList.toggle("spm-sk-due", due);
        row.classList.toggle("spm-sk-empty", empty);
        const label = empty ? "No work notes yet" : `Latest work note${days !== null ? `, ${chipText === "today" ? "today" : `${days} days ago`}` : ""}`;
        row.setAttribute("aria-label", `${label}${by ? `, by ${by}` : ""}${due ? ", an update is due" : ""}. Opens the story`);
        if (empty) row.title = "Add the first work note"; else row.removeAttribute("title");
      }
    };
    if (wrap) wrapLater.push({ text, fill }); else fill(0);
  };
  // Quiet: the story's Project as a small folder with the indicators at the bottom right (in the
  // Metric rail, with its E/T/P tags); the details show on hover
  const FOLDER_PATH = "M1 2.2A1.2 1.2 0 0 1 2.2 1h3.6l1.6 1.7h6.4A1.2 1.2 0 0 1 15 3.9v6.9a1.2 1.2 0 0 1-1.2 1.2H2.2A1.2 1.2 0 0 1 1 10.8z";
  // Its hover: name, number and phase, the project manager, and how long ago it started. Read on
  // the first hover, through the story's own Project field (no project table assumed), and kept
  // until the page reloads.
  const projInfo = {};   // project sys_id -> { phase, manager, start, startLabel } | { error }
  const ageText = (ms) => {
    const days = Math.max(0, Math.floor((Date.now() - ms) / 864e5));
    if (days < 60) return days === 1 ? "1 day" : `${days} days`;
    const months = Math.round(days / 30.44);
    if (months < 24) return `${months} months`;
    const years = Math.round(days / 365.25 * 10) / 10;
    return `${years} years`;
  };
  const statusHue = (s) => {
    const t = String(s || "").toLowerCase();
    return /green/.test(t) ? "rgb(var(--now-color_alert--positive-2, 46, 125, 50))" : /yellow|amber/.test(t) ? "rgb(var(--now-color_alert--warning-2, 224, 168, 0))"
      : /red/.test(t) ? "rgb(var(--now-color_alert--critical-2, 198, 40, 40))" : "";
  };
  // A project's details, through a story that has it (projInfo keeps them until the page reloads)
  const fetchProject = (storyId, pid) => {
    // status: the project's Green / Yellow / Red field, "status" or "overall_health" depending on the instance
    const F = ["project.phase", "project.state", "project.status", "project.overall_health", "project.project_manager", "project.work_start", "project.start_date",
      "project.end_date", "project.sys_created_on", "project.percent_complete"];
    return api(`/api/now/table/${CFG.table}/${storyId}?sysparm_fields=${F.join(",")}&sysparm_display_value=all&sysparm_exclude_reference_link=true`)
      .then((r) => {
        const v = (f) => (r && r[f] && typeof r[f] === "object" ? r[f].value : r && r[f]) || "";
        const dv = (f) => (r && r[f] && typeof r[f] === "object" ? r[f].display_value : r && r[f]) || "";
        const started = parseUtc(v("project.work_start")), planned = parseUtc(v("project.start_date")), created = parseUtc(v("project.sys_created_on"));
        const start = started || planned || created;
        const status = [dv("project.status"), dv("project.overall_health")].find((x) => statusHue(x)) || "";
        projInfo[pid] = { phase: dv("project.phase"), state: dv("project.state"), status, manager: dv("project.project_manager"), start,
          startLabel: started ? "Started" : planned ? "Start date" : "Created", end: parseUtc(v("project.end_date")), percent: v("project.percent_complete") };
      })
      .catch((err) => { projInfo[pid] = { error: err.message }; });
  };
  const showProjectTip = (anchor, num) => {
    const info = cardInfo[num] || {};
    const name = (info.projectText || "").trim(), pid = info.projectId;
    const tip = openTip(anchor);
    const fill = (p) => {
      if (!noteTip || noteTipFor !== anchor) return;
      const lines = [];
      const idLine = [info.project && info.project !== name ? info.project : "", p && p.phase ? `Phase: ${p.phase}` : ""].filter(Boolean).join(" · ");
      if (idLine) lines.push(mk(document, "div", idLine));
      if (anchor.classList.contains("spm-cx") && info.projectStatus) lines.push(mk(document, "div", `Status: ${info.projectStatus}`));
      if (p && p.state) lines.push(mk(document, "div", `State: ${p.state}`));
      if (p && p.manager) lines.push(mk(document, "div", `Project manager: ${p.manager}`));
      if (p && p.start) lines.push(mk(document, "div", `${p.startLabel} ${fmtDay(p.start)} (${ageText(p.start)} ago)`));
      if (p && p.end) lines.push(mk(document, "div", `Planned end: ${fmtDay(p.end)}`));
      if (!p) lines.push(mk(document, "div", "Loading…", "color:" + C.muted));
      else if (p.error) lines.push(mk(document, "div", `Couldn't read the project's details (${p.error}).`, "color:" + C.muted));
      // The status (Green / Yellow / Red) as a coloured dot before the name; the word is kept for screen readers
      const head = mk(document, "div", "", "font-weight:600;display:flex;align-items:center;gap:6px");
      const hue = p && p.status ? statusHue(p.status) : "";
      if (hue) {
        head.append(Object.assign(mk(document, "span", "", `flex:0 0 auto;width:9px;height:9px;border-radius:50%;background:${hue}`), { className: "spm-proj-dot" }),
          Object.assign(mk(document, "span", `Status ${p.status}: `), { className: "spm-visually-hidden" }));
        head.lastChild.style.position = "absolute";
      }
      head.append(mk(document, "span", name || "Project"));
      tip.replaceChildren(head, ...lines,
        mk(document, "div", "Project · click to open", "margin-top:4px;color:" + C.muted));
      placeTip(anchor);
    };
    if (!pid || !/^\w+$/.test(pid) || !info.id || !/^\w+$/.test(info.id)) { fill({}); return; }
    if (projInfo[pid]) { fill(projInfo[pid]); return; }
    fill(null);
    fetchProject(info.id, pid).then(() => fill(projInfo[pid]));
  };
  // Opens the project's form in a new tab (the board stays as it is)
  const openProject = (num) => {
    const info = cardInfo[num] || {};
    if (!info.projectId || !/^\w+$/.test(info.projectId)) return;
    const table = /^\w+$/.test(info.projectTable || "") ? info.projectTable : "pm_project";
    W.open(`/nav_to.do?uri=${encodeURIComponent(`${table}.do?sys_id=${info.projectId}`)}`, "_blank", "noopener");
  };
  const projIcon = (card, info, num) => {
    const all = card.querySelectorAll(".spm-sk-projicon");
    for (let k = 1; k < all.length; k++) all[k].remove();
    let el = all[0] || null;
    const rail = shown("project") === "rail" && card.querySelector(":scope > .spm-rail .spm-rail-miss");
    const foot = shown("project") === "icon" && card.querySelector(".spm-sk-foot, .spm-card-tools");
    const proj = rail || foot ? (info.projectText || "").trim() : "";
    if (!proj) { el?.remove(); return; }
    if (!el || el.dataset.inst !== INSTANCE) {
      el?.remove();
      el = mk(document, "span");
      el.className = "spm-ui spm-sk-projicon";
      el.dataset.inst = INSTANCE;
      el.setAttribute("role", "link");
      const NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg");
      svg.setAttribute("width", "13"); svg.setAttribute("height", "11"); svg.setAttribute("viewBox", "0 0 16 13"); svg.setAttribute("aria-hidden", "true");
      const path = document.createElementNS(NS, "path"); path.setAttribute("d", FOLDER_PATH); path.setAttribute("fill", "currentColor");
      svg.append(path);
      el.append(svg);
      hoverTip(el, () => showProjectTip(el, num));
      boardPart(el);
      const go = (e) => { e.preventDefault(); hideNoteTip(); openProject(num); };
      el.addEventListener("click", go);
      el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") go(e); });
    }
    if (rail) { if (el.parentElement !== rail || el.nextElementSibling) rail.append(el); }
    else {
      const before = foot.querySelector(":scope > :is(.spm-sk-misstext, .spm-miss)");
      if (el.parentElement !== foot || el.nextElementSibling !== before) before ? before.before(el) : foot.append(el);
    }
    const number = info.project && info.project !== proj ? info.project : "";
    if (el.dataset.name !== proj || (el.dataset.number || "") !== number) {
      el.dataset.name = proj; el.dataset.number = number; el.setAttribute("aria-label", `Project: ${proj}`);
    }
  };
  // The column a card sits in (by position) and its header's name, without the count
  // For each pass over the cards, the headers' places and names and the cards' middles, read once and
  // before anything is drawn: measuring between changes makes the browser lay the board out per card
  let passColumns = null, cardMiddles = new Map();
  const middleOf = (card) => { const r = card.getBoundingClientRect(); return (r.left + r.right) / 2; };
  const columnName = (card) => {
    const x = cardMiddles.has(card) ? cardMiddles.get(card) : middleOf(card);
    passColumns = passColumns || [...document.querySelectorAll("li.v-lane-header-item")].map((h) => {
      const hr = h.getBoundingClientRect(), t = h.querySelector(".vtb-lane-header-title");
      return { left: hr.left, right: hr.right, name: t ? ownText(t) : "" };
    });
    return (passColumns.find((c) => x >= c.left && x <= c.right) || { name: "" }).name;
  };
  // Time in this step (Quiet): a clock with "41d" on the top line, tinted amber when it's been
  // CFG.nudgeNoteDays or more on a story not finished; hover tells the step, since when, and the
  // story's age. When the state history isn't readable: the story's age, "9mo old", instead.
  const shortAge = (ms) => {
    const days = daysSince(ms);
    if (days === null) return "";
    if (days < 60) return `${days}d`;
    const mo = Math.round(days / 30.44);
    return mo < 24 ? `${mo}mo` : `${Math.round((days / 365.25) * 10) / 10}y`;
  };
  const dayFormat = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" });   // one, kept: making it is the slow part
  const fmtDay = (ms) => dayFormat.format(ms);
  const clockIcon = () => {
    const NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg");
    svg.setAttribute("width", "10"); svg.setAttribute("height", "10"); svg.setAttribute("viewBox", "0 0 12 12"); svg.setAttribute("aria-hidden", "true");
    const c = document.createElementNS(NS, "circle"); c.setAttribute("cx", "6"); c.setAttribute("cy", "6"); c.setAttribute("r", "5");
    const p = document.createElementNS(NS, "path"); p.setAttribute("d", "M6 3v3l2 1.3");
    for (const e of [c, p]) { e.setAttribute("fill", "none"); e.setAttribute("stroke", "currentColor"); e.setAttribute("stroke-width", "1.4"); svg.append(e); }
    return svg;
  };
  // Time in this step for one story: { kind: "step" | "age" | "" (still being read), text, due, tip }
  const stepFacts = (info) => {
    const state = (info.stateLabel || "").trim();
    const known = stepMode !== "age" && info.id in stateDates && stateDates[info.id] !== null;
    const waiting = stepMode !== "age" && !(info.id in stateDates);   // still being read: nothing yet
    const kind = known ? "step" : waiting ? "" : "age";
    const since = kind === "step" ? (stateDates[info.id] || info.created) : info.created;
    const d = kind ? daysSince(since) : null;
    const closed = CFG.noRolloverStates.test(state);
    const due = kind === "step" && !closed && d !== null && d >= CFG.nudgeNoteDays;
    const text = d === null ? "" : kind === "step" ? shortAge(since) : `${shortAge(since)} old`;
    if (!text) return NO_STEP;
    const opened = info.created ? `Story opened ${fmtDay(info.created)} (${ageText(info.created)} ago)` : "";
    const tip = kind === "step"
      ? { head: `${state || "In this step"} for ${d} day${d === 1 ? "" : "s"}`,
          lines: [stateDates[info.id] ? `since ${fmtDay(since)}` : "since it was opened", opened].filter(Boolean) }
      : { head: info.created ? `Story opened ${fmtDay(info.created)}` : "Story age", lines: [info.created ? `${ageText(info.created)} ago` : "", "Time in this step isn't readable for your account"].filter(Boolean) };
    return { kind, text, due, tip, days: d, closed };
  };
  const NO_STEP = { kind: "", text: "", due: false, tip: null };
  const fillStep = (el, { kind, text, due, tip }) => {
    const key = `${kind}|${text}|${due}|${tip ? tip.head : ""}`;
    if (el.dataset.key === key) return;
    el.dataset.key = key;
    el.replaceChildren(...(text ? [...(kind === "step" ? [clockIcon()] : []), mk(document, "span", text)] : []));
    el.dataset.kind = text ? kind : "";
    el.classList.toggle("spm-sk-due", due);
    el._spmTip = tip;
    if (tip) el.setAttribute("aria-label", [tip.head, ...tip.lines].join(", ")); else el.removeAttribute("aria-label");
  };
  const stepAge = (card, num, info) => {
    const top = card.querySelector(".spm-sk-top");
    if (!top) return;
    let box = top.querySelector(".spm-sk-stepbox");
    if (!box) {
      box = mk(document, "span", "", "display:inline-flex;align-items:center;gap:.4em;min-width:0");
      box.className = "spm-sk-stepbox";
      const status = mk(document, "span"); status.className = "spm-sk-status";
      const step = mk(document, "span"); step.className = "spm-sk-step";
      hoverTip(step, () => step._spmTip && showListTip(step, step._spmTip.head, step._spmTip.lines));
      box.append(status, step);
    }
    const num0 = top.querySelector(".spm-sk-info") || top.querySelector(".spm-sk-num");
    if (num0 && box.previousElementSibling !== num0) num0.after(box);
    // the state only when the column doesn't already say it
    const col = columnName(card), state = (info.stateLabel || "").trim();
    const showState = !!state && col.toLowerCase() !== state.toLowerCase();
    const [statusEl, stepEl] = box.children;
    if (statusEl.textContent !== (showState ? state : "")) statusEl.textContent = showState ? state : "";
    statusEl.style.display = showState ? "" : "none";
    fillStep(stepEl, shown("step") === "text" ? stepFacts(info) : NO_STEP);
  };

  // ---- The board's card view (its "default view", opened by a card click) ---------------------
  // ServiceNow's own dialog (div.vtb-card-details-modal): header with the STRY link, title,
  // description, one activity stream with work notes and field changes mixed, and a side panel
  // (details, assignees, labels, attachments, checklist). The script only adds its own parts and
  // hides with a stylesheet; it never moves or removes the board's elements.
  //  - Key facts strip under the header (⚙ Card view > Key facts strip)
  //  - Summary / Work notes / Field changes / Related (⚙ Card view > Story tabs)
  // One story view: the card view the way a click on the card's title opens it (the board's own
  // click). With ⚙ Card view > Story details off, the story form instead, as before.
  const openStoryView = (card, leaf) => {
    if (settings().cvDetails === false || settings().cvOn === false) { const link = leaf.closest("a") || leaf; if (!openRecordLink(link)) link.click(); return; }
    (card.querySelector(".sn-card-component_headline") || card).click();
  };
  // ---- Story details in the card view ------------------------------------------------------
  // Every field from both views, grouped, each editable in place: a click turns the value into an
  // editor; Save (Enter) writes that one field with one PATCH, as the user, like the points edit.
  // The form's own browser-side rules (UI policies, client scripts) don't run here; the server's do.
  // "Classic form" (the header's STRY link) is one click away for anything else.
  // Every field on the story form (captured from the live "scrum" view), placed by what it's for;
  // short description, description and work notes are the card view's own
  /** @type {[title: string, fields: string[][], opts?: { fold: boolean }][]} */
  const UV_GROUPS = [
    ["Status", [["state", "State", "choice"], ["story_points", "Story points", "number"], ["sprint", "Sprint", "ref"], ["release", "Release", "ref"],
      ["blocked", "Blocked", "bool"], ["blocked_reason", "Blocked reason", "line"]]],
    ["People", [["assigned_to", "Assigned to", "ref"], ["assignment_group", "Assignment group", "ref"], ["opened_by", "Opened by", "ro"]]],
    ["Planning", [["enhancement", "Enhancement", "ref"], ["epic", "Epic", "ref"], ["project", "Project", "ref"]]],
    ["Classification", [["theme", "Theme", "ref"], ["product", "Product", "ref"]]],
    ["More fields", [["demand", "Demand", "ref"], ["defect", "Defect", "ref"], ["original_task", "Original task", "ro"]], { fold: true }]
  ];
  // Where each reference field points (from the live form)
  const UV_TABLES = { sprint: "rm_sprint", release: "rm_release_scrum", assigned_to: "sys_user", assignment_group: "sys_user_group",
    enhancement: "rm_enhancement", epic: "rm_epic", project: "pm_project", theme: "scrum_theme", product: "cmdb_model",
    demand: "dmn_demand", defect: "rm_defect" };
  const UV_FIELDS = [...UV_GROUPS.flatMap(([, fs]) => fs.map(([f]) => f)), "project_phase", "acceptance_criteria", "sys_created_on", "short_description", "description"];
  // What a linked record is called: its short description, whichever field its table displays by
  // default (some show the number, others the name). Its number and the rest are in the hover.
  // Read with the story (dot-walked: the story's own fields decide the table); [field, hover label]
  const UV_LINK_INFO = [["number", "Number"], ["state", "State"], ["assigned_to", "Assigned to"]];
  const UV_LINKS = {
    sprint: [["number", "Number"], ["state", "State"], ["start_date", "Starts"], ["end_date", "Ends"]],
    release: UV_LINK_INFO, enhancement: UV_LINK_INFO, epic: UV_LINK_INFO,
    project: [["number", "Number"], ["state", "State"], ["phase", "Phase"], ["project_manager", "Project manager"]],
    theme: [["number", "Number"]], product: [], demand: UV_LINK_INFO, defect: UV_LINK_INFO, original_task: UV_LINK_INFO };
  const UV_LINK_FIELDS = Object.entries(UV_LINKS).flatMap(([f, info]) => ["short_description", "description", ...info.map(([x]) => x)].map((x) => `${f}.${x}`));
  let uvFoldOpen = false;   // "More fields" open (this page only)
  // Acceptance criteria is an HTML field: shown and edited as text; saved as escaped lines
  const htmlToText = (h) => {
    let t = String(h || "");
    for (let k = 0; k < 3; k++) {   // some instances return the HTML escaped once more: decode until no markup is left
      const marked = t.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li|h\d)>/gi, "\n").replace(/<li[^>]*>/gi, "• ");
      const doc = new DOMParser().parseFromString(marked, "text/html");   // parsing only; nothing in it runs
      t = doc.body.textContent || "";
      if (!/<\/?(p|br|div|li|ul|ol|span|strong|b|i|em|h\d|a)\b[^>]*>/i.test(t)) break;
    }
    return t.replace(/\n{3,}/g, "\n\n").trim();
  };
  // What editing as text would lose
  const RICH_HTML = /(?:<|&lt;)(?:a|img|table|b|strong|i|em|u|h[1-6]|ol|pre|code)\b/i;
  const RICH_LOSS = "These acceptance criteria have formatting, such as links, images, tables or bold. Saving them here keeps only the text. Save again to go ahead, or edit them in the story form.";
  const textToHtml = (t) => String(t || "").split("\n").map((l) => l.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")).join("<br>");
  const numberLike = {};     // table -> one of its numbers, for the prefix and length (ENHC0001001)
  const searchFields = {};   // table -> the display fields it has (name, number, short_description), read once
  const uvData = {};       // story sys_id -> { f: { v, d } } | { error } | { loading }
  const uvChoices = {};    // field -> [{ value, label }] | { error } | { loading }
  const uvVal = (x) => (x && typeof x === "object" ? x.value : x) || "";
  const uvDisp = (x) => (x && typeof x === "object" ? x.display_value : x) || "";
  // A linked field's name and hover lines, from the story's details
  const uvLink = (f, field) => {
    const get = (x) => uvDisp(f[`${field}.${x}`]).trim();
    const shown = uvDisp(f[field]);
    // theme and product are known by their own name; their short description is extra
    const named = field === "theme" || field === "product", short = get("short_description");
    const name = (named ? shown || short : short || shown);
    // the story's own project phase (read-only on the form) stands for the project's phase
    const own = field === "project" ? uvDisp(f.project_phase).trim() : "";
    const lines = UV_LINKS[field].map(([x, label]) => [label, x === "phase" && own ? own : get(x)]).filter(([, v]) => v).map(([label, v]) => `${label}: ${v}`);
    if (named && short && short !== name) lines.push(short);
    const desc = get("description").replace(/\s+/g, " ");
    if (desc && desc !== name && desc !== short) lines.push(desc.length > 240 ? `${desc.slice(0, 240).trimEnd()}…` : desc);
    return { name, lines };
  };
  const fetchDetails = (id) => {
    if (!/^\w+$/.test(id)) return;
    uvData[id] = { ...(uvData[id] || {}), loading: true };
    return api(`/api/now/table/${CFG.table}/${id}?sysparm_fields=${[...UV_FIELDS, ...UV_LINK_FIELDS].join(",")}&sysparm_display_value=all&sysparm_exclude_reference_link=true`)
      .then((r) => { uvData[id] = { f: r || {} }; })
      .catch((err) => { uvData[id] = { error: err.message }; });
  };
  const fetchChoices = (field) => {
    if (uvChoices[field]) return;
    uvChoices[field] = { loading: true };
    // from the table's form metadata, not sys_choice (a refused read there leaves error messages on the next page)
    api(`/api/now/ui/meta/${CFG.table}`)
      .then((m) => { const col = ((m && m.columns) || {})[field]; if (!col || !Array.isArray(col.choices)) throw new Error(`no choices for ${field}`); const seen = new Set();
        uvChoices[field] = col.choices.map((r) => ({ value: String(r.value), label: String(r.label || r.value) })).filter((c) => !seen.has(c.value) && seen.add(c.value)); })
      .catch((err) => { uvChoices[field] = { error: err.message }; });
  };
  // "1001" or "enhc1001" as the table's whole number (ENHC0001001); "" when it isn't a number
  const wholeNumber = (table, t) => {
    const typed = /^([a-z]*)(\d+)$/i.exec(t), like = /^([A-Z]+)(\d+)$/i.exec(numberLike[table] || "");
    if (!typed) return "";
    if (!like) return typed[1] ? t.toUpperCase() : "";
    if (typed[1] && typed[1].toUpperCase() !== like[1].toUpperCase()) return "";
    return like[1] + typed[2].padStart(like[2].length, "0");
  };
  // What of the typed text the keyword search can take. Given only common words, one or two
  // characters or a wildcard, ServiceNow finds nothing and leaves a "common words" message on the
  // user's next page, so those are left out, and with nothing left there is no keyword search.
  const COMMON_WORDS = new Set(("about above after again against all also and any are because been before being below between both but can cannot could did does doing down during each " +
    "few for from further get had has have having her here hers herself him himself his how into its itself just more most myself nor not now off once only other our ours ourselves out over own " +
    "same she should some such than that the their theirs them themselves then there these they this those through too under until very was were what when where which while who whom why will with " +
    "would yet you your yours yourself yourselves").split(" "));
  const keywords = (t) => t.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > (/^\d+$/.test(w) ? 3 : 2) && !COMMON_WORDS.has(w.toLowerCase())).join(" ");
  // Search a referenced table on the display fields it actually has (read once from one row): a
  // condition on a field a table doesn't have can be ignored by the instance and match everything.
  // where: an extra condition
  const refSearch = (table, q, where) => {
    // Products share their table with the software inventory, whose many same-named entries would fill
    // the list: applications first, the rest only in the places left
    if (table === "cmdb_model" && !where) {
      const app = "cmdb_application_product_model";
      return refSearch(table, q, `sys_class_name=${app}`).then((apps) => apps.length >= 8 ? apps :
        refSearch(table, q, `sys_class_name!=${app}`).then((rest) => [...apps, ...rest.filter((x) => !apps.some((y) => y.value === x.value))].slice(0, 8), (err) => { if (apps.length) return apps; throw err; }));
    }
    const t = q.replace(/[\^=]/g, " ").trim();
    const named = /^(sys_user|sys_user_group)$/.test(table);
    const probe = named ? Promise.resolve(["name"]) : searchFields[table] ? Promise.resolve(searchFields[table]) :
      api(`/api/now/table/${table}?sysparm_fields=sys_id,name,number,short_description&sysparm_limit=1`).then((rows) => {
        const r = (rows || [])[0];
        // no row to look at (none readable this way): the fields task-like tables have
        if (!r) return ["number", "short_description"];
        if (/^[A-Z]+\d+$/i.test(r.number || "")) numberLike[table] = r.number;
        return (searchFields[table] = ["number", "short_description", "name"].filter((f) => f in r));
      }, () => ["number", "short_description"]);
    return probe.then((fs) => {
      if (!fs.length) throw new Error("no searchable field");
      const cond = fs.map((f, i) => `${i ? "^OR" : ""}${f}LIKE${t}`).join("");
      const query = `${named ? "active=true^" : ""}${where ? `${where}^` : ""}${cond}^ORDERBY${named ? "name" : table === "rm_sprint" ? "DESCstart_date" : fs.includes("number") ? "DESCnumber" : fs[0]}`;
      const pick = (rows) => (rows || []).filter((r) => /^\w+$/.test(r.sys_id || "")).map((r) => ({ value: r.sys_id,
        label: named ? r.name : [r.number, r.name || r.short_description].filter(Boolean).join(" · "),
        name: r.name || r.short_description || r.number, number: r.number || "" }));
      const get = (qq) => api(`/api/now/table/${table}?sysparm_query=${encodeURIComponent(qq)}&sysparm_fields=sys_id,${fs.join(",")}&sysparm_limit=8`);
      // Some instances don't let a "contains" condition match for every user (query ACLs): it comes
      // back empty. Then the keyword search the lookup window's "for text" box uses.
      // A typed number is also looked up as the whole number (1001 = ENHC0001001), which such
      // instances do allow and the keyword search can miss.
      const pre = `${named ? "active=true^" : ""}${where ? `${where}^` : ""}`;
      const whole = fs.includes("number") ? wholeNumber(table, t) : "";
      const kw = keywords(t);
      return get(query).then((rows) => (rows && rows.length) ? pick(rows) :
        Promise.all([whole ? get(`${pre}number=${whole}`).then(pick, () => []) : [], kw ? get(`${pre}123TEXTQUERY321=${kw}`).then(pick, () => []) : []])
          .then(([exact, words]) => [...exact, ...words.filter((w) => !exact.some((x) => x.value === w.value))]));
    });
  };
  // ServiceNow's reference lookup window. It hands the pick back by calling reflistPick(target,
  // value, display) on the page that opened it; that hand-off is caught here for our target only.
  let lookupPick = null;
  const openLookup = (table, where, onPick) => {
    if (!/^\w+$/.test(table)) return;
    const target = `spm_lookup_${Date.now()}`;
    lookupPick = { target, onPick };
    const prev = W.reflistPick;
    if (!W.__spmLookupHook) {
      W.__spmLookupHook = true;
      W.reflistPick = function (t, value) {   // (target, value, display)
        if (lookupPick && t === lookupPick.target && /^\w+$/.test(String(value || ""))) { const { onPick: cb, win } = lookupPick; lookupPick = null; try { win.close(); } catch {} cb(String(value), String(arguments[2] || "")); return; }
        if (typeof prev === "function") return prev.apply(this, arguments);
      };
    }
    const q = new URLSearchParams({ sysparm_target: target, sysparm_target_value: "", sysparm_reference: table, sysparm_nameofstack: "reflist",
      sysparm_clear_stack: "true", sysparm_view: "sys_ref_list", sysparm_query: where || "" });
    lookupPick.win = W.open(`/${table}_list.do?${q}`, "spm_lookup", "width=900,height=600,resizable=yes,scrollbars=yes");
    return !!lookupPick.win;
  };
  const POPUP_BLOCKED = "The browser blocked ServiceNow's search window. Allow pop-ups for this site and try again.";
  // A record picked or created in ServiceNow's own windows, as the lists here show it
  const readLink = (table, id, shown) => api(`/api/now/table/${table}/${id}?sysparm_fields=sys_id,name,number,short_description`).catch(() => null).then((x) => {
    const name = (x && (x.name || x.short_description || x.number)) || shown || id;
    return { value: id, label: name, name, number: (x && x.number) || "" };
  });
  // The last lines of every linked field's list: a new record, once a search was made (enhancements
  // only), and ServiceNow's own search window. They are rows like the others, for the arrow keys too.
  const listActions = (field, searched, create, lookup) => [
    ...(field === "enhancement" && searched ? [{ label: "+ New enhancement…", run: create }] : []),
    { label: "Search in ServiceNow…", run: lookup }];

  // ---- New enhancement -------------------------------------------------------
  // ServiceNow's own form for a new enhancement, in a dialog over the page. The form is the
  // instance's, with its mandatory fields and rules; its Save or Submit creates the record. A new
  // form already carries the sys_id its record will get, so once the form has gone, reading that id
  // says whether it was saved. Nothing is created by the script.
  // text: what was searched for, as the short description. done({ value, name, number }) or cancelled().
  const newEnhancement = (text, done, cancelled) => {
    if (document.getElementById("sn-spm-new")) return;
    ensureStyles();
    const table = CFG.enhancementTable;
    const root = mk(document, "div", "", "position:fixed;inset:0;z-index:2147483001;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(3,45,66,.45)");
    root.id = "sn-spm-new"; root.className = "spm-ui";
    root.setAttribute("role", "dialog"); root.setAttribute("aria-modal", "true"); root.setAttribute("aria-label", "New enhancement");
    const box = mk(document, "div", "", "display:flex;flex-direction:column;width:min(1100px,100%);height:min(760px,100%);background:#fff;border-radius:4px;overflow:hidden;box-shadow:0 5px 15px rgba(0,0,0,.45)");
    const head = mk(document, "div", "", `display:flex;align-items:center;gap:12px;padding:8px 12px;border-bottom:1px solid ${C.line};color:${C.text};font:13px ${FONT}`);
    const title = mk(document, "b", "New enhancement", "font-size:14px;font-weight:700;white-space:nowrap");
    const say = mk(document, "span", "", `flex:1;color:${C.muted}`); say.setAttribute("role", "status");
    const HINT = "Save or Submit creates it and fills in the field.";
    say.textContent = HINT;
    const frame = mk(document, "iframe", "", "flex:1;border:0;width:100%;background:#fff");
    frame.id = "sn-spm-new-frame"; frame.title = "New enhancement form";
    let id = "", typed = false, over = false, first = true;
    const close = () => { over = true; root.remove(); planCover(plan.open); };
    const cancel = smallButton("Cancel", () => {
      if (typed && cancel.dataset.sure !== "1") { cancel.dataset.sure = "1"; cancel.textContent = "Discard and close"; say.textContent = "This enhancement isn't saved yet."; return; }
      close(); cancelled();
    });
    const sayBad = (t) => { say.textContent = t; say.style.color = "#b3261e"; };
    // The form in the frame, once its g_form is there: { win, g } for an unsaved enhancement
    const readForm = async () => {
      for (let k = 0; k < 40 && !over; k++) {
        try {
          const win = frame.contentWindow, g = win.g_form;
          if (!win.location.pathname.endsWith(`/${table}.do`)) return null;
          if (g && g.getUniqueValue && g.getUniqueValue()) return g.isNewRecord() ? { win, g } : null;
        } catch {}
        await new Promise((r) => setTimeout(r, 150));
      }
      return null;
    };
    frame.addEventListener("load", async () => {
      if (over) return;
      if (id) {
        const made = id;
        let rec = null;
        try { rec = await api(`/api/now/table/${table}/${made}?sysparm_fields=sys_id,number,short_description`); }
        catch (err) {
          if (over) return;
          if (!/HTTP 404/.test(err.message)) { id = ""; frame.style.visibility = ""; sayBad(`Couldn't check whether it was saved (${err.message}). Look it up before making another.`); return; }
        }
        if (over) return;
        if (rec && rec.sys_id) {
          for (const k of Object.keys(shortLists)) if (k.startsWith("enhancement|")) delete shortLists[k];
          logEvent(`${rec.number || "An enhancement"} created`);
          close();
          done({ value: made, name: rec.short_description || rec.number || "", label: rec.short_description || rec.number || "", number: rec.number || "" });
          return;
        }
      }
      const form = await readForm();
      if (over) return;
      frame.style.visibility = "";
      if (!form) {
        if (id) { close(); cancelled(); return; }   // left the form (its Back button) without saving
        sayBad("ServiceNow didn't open a new enhancement here. You may not have the right to create one.");
        return;
      }
      say.textContent = first ? HINT : "Not saved yet. " + HINT; say.style.color = C.muted;
      id = /^\w+$/.test(form.g.getUniqueValue()) ? form.g.getUniqueValue() : "";
      if (first && text) { try { form.g.setValue("short_description", text); } catch {} }
      first = false;
      const doc = form.win.document;
      for (const ev of ["input", "change"]) doc.addEventListener(ev, (e) => { if (e.isTrusted) typed = true; }, true);
      form.win.addEventListener("pagehide", () => { if (!over) { frame.style.visibility = "hidden"; say.textContent = "Saving…"; } });
      try { (doc.getElementById(`${table}.short_description`) || form.win).focus(); } catch {}
    });
    stopCardEvents(root);
    for (const ev of ["keydown", "keyup", "keypress"]) root.addEventListener(ev, (e) => { e.stopPropagation(); if (ev === "keydown" && e.key === "Escape") { e.preventDefault(); cancel.click(); } });
    frame.src = `/${table}.do?sys_id=-1`;
    head.append(title, say, cancel); box.append(head, frame); root.append(box);
    document.body.appendChild(root);
    planCover(true);   // the buttons in the page's corners would sit on top
    cancel.focus();
  };
  // The sprints a story can move to: its team's current sprint and the next ones, soonest first (the
  // planning queue's list, from one sprint length ago, so the one running now is in it)
  const nextSprints = async (info) => {
    const cur = /^\w+$/.test(info.sprint || "") ? await api(`/api/now/table/rm_sprint/${info.sprint}?sysparm_fields=start_date,end_date,assignment_group&sysparm_exclude_reference_link=true`) : null;
    const group = (cur && uvVal(cur.assignment_group)) || uvVal(((uvData[info.id] || {}).f || {}).assignment_group);
    if (!/^\w+$/.test(group || "")) return [];   // no team known: the search instead
    const long = cur && cur.start_date && cur.end_date ? parseUtc(cur.end_date) - parseUtc(cur.start_date) : 0;
    const from = new Date(Date.now() - (long > 0 ? long : 14 * 864e5)).toISOString().slice(0, 19).replace("T", " ");
    return (await planLoadNext({ startRaw: from, group })).filter((s) => /^\w+$/.test(s.id || "") && s.id !== info.sprint);
  };
  // What a linked field offers before anything is typed, as the story form does: the sprints ahead for
  // Sprint; the assignment group's members for Assigned to; otherwise the form's own "Recent
  // selections" (its reference field service; nothing is written), then what the group's latest
  // stories use. Inactive records are left out. Typing still searches everything.
  const shortLists = {};   // field, group, sprint -> { at, list: promise }
  const recentPicks = async (field) => {
    const res = await fetch("/xmlhttp.do", { method: "POST", credentials: "same-origin", headers: { "X-UserToken": W.g_ck || "" },
      body: new URLSearchParams({ sysparm_processor: "Reference", sysparm_name: `${CFG.table}.${field}`, sysparm_max: "15", sysparm_chars: "", sysparm_value: "" }) });
    if (!res.ok) return [];
    const doc = new DOMParser().parseFromString(await res.text(), "text/xml");
    return [...doc.querySelectorAll("recent")].map((e) => e.getAttribute("name") || "").filter((id) => /^\w+$/.test(id));
  };
  const loadShortList = async (info, field, table, group, groupName) => {
    if (field === CFG.sprintField) return (await nextSprints(info)).map((x) => ({ value: x.id, label: x.name || x.id, name: x.name || x.id, number: "", head: "Current and next" }));
    if (field === "assigned_to" && group) {
      const rows = await api(`/api/now/table/sys_user_grmember?sysparm_query=${encodeURIComponent(`group=${group}^user.active=true^ORDERBYuser.name`)}` +
        "&sysparm_fields=user,user.name&sysparm_exclude_reference_link=true&sysparm_limit=60").catch(() => []);
      const seen = new Set();
      const people = (rows || []).map((x) => ({ value: uvVal(x.user), label: x["user.name"] || "" })).filter((x) => /^\w+$/.test(x.value) && x.label && !seen.has(x.value) && seen.add(x.value));
      if (people.length) return people.map((x) => ({ ...x, name: x.label, number: "", head: groupName }));
    }
    const people = /^(assigned_to|assignment_group)$/.test(field);
    const [recent, used] = await Promise.all([recentPicks(field).catch(() => []), people || !group ? [] :
      api(`/api/now/table/${CFG.table}?sysparm_query=${encodeURIComponent(`assignment_group=${group}^${field}ISNOTEMPTY^ORDERBYDESCsys_updated_on`)}` +
        `&sysparm_fields=${field}&sysparm_exclude_reference_link=true&sysparm_limit=100`).then((rows) => (rows || []).map((x) => uvVal(x[field])), () => [])]);
    const mine = [...new Set(recent)], theirs = [...new Set(used)].filter((id) => /^\w+$/.test(id) && !mine.slice(0, 6).includes(id));
    const ids = [...new Set([...mine, ...theirs])].slice(0, 40);
    if (!ids.length) return [];
    const rows = await api(`/api/now/table/${table}?sysparm_query=${encodeURIComponent(`sys_idIN${ids.join(",")}`)}&sysparm_fields=sys_id,name,number,short_description,active&sysparm_limit=${ids.length}`);
    const by = Object.fromEntries((rows || []).filter((x) => String(x.active) !== "false").map((x) => [x.sys_id, x]));
    const pick = (list, max, head) => list.filter((id) => by[id]).slice(0, max).map((id) => { const x = by[id], name = x.name || x.short_description || x.number || ""; return { value: id, label: name, name, number: x.number || "", head }; }).filter((x) => x.label);
    const first = pick(mine, 6, "Recent selections");
    return [...first, ...pick(theirs.filter((id) => !first.some((x) => x.value === id)), 8, `Used by ${groupName || "the team"}`)];
  };
  const shortList = (info, field, table, rec) => {
    const f = rec || (uvData[info.id] || {}).f || {}, id = uvVal(f.assignment_group), group = /^\w+$/.test(id) ? id : "";
    const key = [field, group, field === CFG.sprintField ? info.sprint : ""].join("|"), old = shortLists[key];
    if (old && Date.now() - old.at < 3e5) return old.list;
    const list = loadShortList(info, field, table, group, uvDisp(f.assignment_group));
    shortLists[key] = { at: Date.now(), list };
    list.catch(() => { delete shortLists[key]; });
    return list;
  };
  const saveField = (num, info, field, value) => apiPatch(info.id, { [field]: value }).then(() => {
    logEvent(`${num} ${field} changed in the card view`);
    for (const k of Object.keys(shortLists)) if (k.startsWith(`${field}|`)) delete shortLists[k];   // read again, with this one in it
    if (field === CFG.pointsField) info.points = String(value);
    const read = fetchDetails(info.id);
    if (planningRoot()) agSaved(field === CFG.sprintField ? [info.sprint, value] : [info.sprint]);
    // the story may have left the board (its sprint changed), so nothing else would update the strip
    if (field === CFG.sprintField && read) read.then(() => { const f = (uvData[info.id] || {}).f, now = cardInfo[num] || info; if (f && f.sprint) { now.sprint = uvVal(f.sprint); now.sprintLabel = uvDisp(f.sprint); } });
    cardFetchAt = 0;   // the cards pick the change up on the next pass
  });
  // One field's editor, in place of its value. kind: number | line | text | html | choice | ref
  // own: { save(value, shown), saved(), closed(), rec }: save, for a place that saves by itself; saved, after a save here; rec: the story's assignment group, read by it
  const openEditor = (cell, num, info, field, label, kind, cur, own = null) => {
    if (cell.querySelector(".spm-uv-editor")) return;
    const ed = mk(document, "div"); ed.className = "spm-uv-editor";
    stopCardEvents(ed);
    for (const ev of ["keydown", "keyup", "keypress"]) ed.addEventListener(ev, (e) => e.stopPropagation());
    const msg = mk(document, "div"); msg.className = "spm-uv-msg"; msg.hidden = true;
    const close = () => { hideNoteTip(); ed.remove(); cell.classList.remove("spm-uv-editing"); own?.closed(); };
    const tell = (text) => { msg.textContent = text; msg.hidden = false; };
    const fail = (err) => {
      if (!ed.isConnected) byToast(`${label} of ${num} not saved: ${err.message}`, { bad: true, num });   // the story was closed meanwhile
      tell(err.changed ? err.message : `Not saved (${err.message}). Change it in the classic form if this keeps happening.`); busy(false);
      if (kind === "ref" && document.activeElement === document.body) input.focus();   // disabling it took the focus, which would close the editor and the message with it
    };
    let input, started = "", saving = false, richOk = false;
    const typed = () => (input.value === started ? cur.v : kind === "html" ? textToHtml(input.value.trim()) : input.value.trim());
    const busy = (on) => { ed.classList.toggle("spm-uv-busy", on); if (input) input.disabled = on; };
    const commit = (value, shown = "") => {
      if (saving) return;
      if (own?.save) { saving = true; if (value !== cur.v) own.save(value, shown); close(); return; }
      if (kind === "number" && !input.validity.valid) { tell("That isn't a number, so nothing was saved. Esc cancels."); return; }   // its value reads as empty
      if (value === cur.v) { close(); return; }
      if (kind === "html" && !richOk && RICH_HTML.test(cur.v)) { richOk = true; tell(RICH_LOSS); return; }
      saving = true;
      busy(true);
      tryAgain(info.id);
      api(`/api/now/table/${CFG.table}/${info.id}?sysparm_fields=${field}&sysparm_exclude_reference_link=true`).then((r) => {
        const now = r && field in r ? uvVal(r[field]) : cur.v;
        if (now === cur.v) return saveField(num, info, field, value);
        cur = { ...cur, v: now };
        if (kind === "choice") input.value = now;
        const text = kind === "html" ? htmlToText(now) : /^(text|line|number)$/.test(kind) ? now || "(empty)" : "";
        throw Object.assign(new Error(`Someone changed this while it was open here, so nothing was saved.${text ? ` It now says: ${text}` : ""}\nSave again to replace it with yours.`), { changed: true });
      }).then(() => { own?.saved?.(); close(); }, fail).finally(() => { saving = false; });
    };
    if (kind === "number" || kind === "text" || kind === "html" || kind === "line") {
      const multi = kind === "text" || kind === "html";
      input = mk(document, multi ? "textarea" : "input");
      if (kind === "number") { input.type = "number"; input.step = "any"; input.min = "0"; }
      else if (multi) input.rows = 4;
      input.value = kind === "html" ? htmlToText(cur.v) : cur.v || "";
      started = input.value;
      input.setAttribute("aria-label", label);
      input.addEventListener("keydown", (e) => {
        if (e.key === "Escape") { e.preventDefault(); close(); }
        else if (e.key === "Enter" && (!multi || e.ctrlKey || e.metaKey)) { e.preventDefault(); commit(typed()); }
      });
      ed.append(input);
      if (multi) {
        const bar = mk(document, "div"); bar.className = "spm-uv-bar";
        const cancel = mk(document, "button", "Cancel"); cancel.type = "button"; cancel.className = "spm-sk-compbtn";
        const save = mk(document, "button", "Save"); save.type = "button"; save.className = "spm-sk-compbtn spm-sk-compsave";
        cancel.addEventListener("click", (e) => { e.preventDefault(); close(); });
        save.addEventListener("click", (e) => { e.preventDefault(); commit(typed()); });
        bar.append(mk(document, "span", "Ctrl+Enter saves · Esc cancels"), cancel, save);
        ed.append(bar);
      } else input.addEventListener("blur", () => { if (ed.isConnected && !ed.classList.contains("spm-uv-busy")) commit(typed()); });
    } else if (kind === "choice") {
      const ch = uvChoices[field];
      if (!Array.isArray(ch)) { msg.textContent = ch && ch.error ? `The choices can't be read here (${ch.error}); change it in the classic form.` : "Loading the choices…"; msg.hidden = false; ed.append(msg); cell.append(ed); setTimeout(close, 2500); return; }
      input = mk(document, "select");
      input.setAttribute("aria-label", label);
      for (const c of ch) { const o = mk(document, "option", c.label); o.value = c.value; if (c.value === cur.v) o.selected = true; input.append(o); }
      input.addEventListener("change", () => commit(input.value, input.selectedOptions[0]?.textContent || ""));
      input.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } });
      input.addEventListener("blur", () => setTimeout(() => { if (ed.isConnected && !ed.classList.contains("spm-uv-busy")) close(); }, 150));
      ed.append(input);
    } else if (kind === "ref") {
      const table = UV_TABLES[field];
      input = mk(document, "input"); input.type = "search"; input.placeholder = field === "theme" ? "Number or name…" : (UV_LINKS[field] || []).length ? "Number or description…" : `Search ${label.toLowerCase()}…`;
      input.setAttribute("aria-label", `Search ${label}`); input.setAttribute("role", "combobox"); input.setAttribute("aria-expanded", "false");
      const list = mk(document, "div"); list.className = "spm-uv-opts"; list.setAttribute("role", "listbox");
      let opts = [], at = -1, timer = 0, seq = 0, short = null;   // short: the list offered before typing, null while it loads
      // While a list or a search is still coming, arrow presses are kept and applied to it, and Enter
      // does nothing: nothing is saved that wasn't on screen.
      let searching = false, moves = 0;
      const waiting = () => searching || (!short && input.value.trim().length < 2);
      const move = (n) => { for (; n > 0; n--) at = Math.min(opts.length - 1, at + 1); for (; n < 0; n++) at = Math.max(0, at - 1); };
      const note = (text) => Object.assign(mk(document, "div", text), { className: "spm-uv-opt spm-uv-none" });
      const has = (o, q) => `${o.label} ${o.number}`.toLowerCase().includes(q.toLowerCase());
      const draw = () => {
        hideNoteTip();
        list.replaceChildren(...opts.flatMap((o, i) => { const b = mk(document, "div", o.label); b.className = "spm-uv-opt" + (i === at ? " spm-uv-on" : "") + (o.run ? " spm-act" : ""); b.setAttribute("role", "option");
          b.addEventListener("mousedown", (e) => { e.preventDefault(); choose(o); });
          if (o.number && o.name !== o.number) { b.addEventListener("mouseenter", () => showListTip(b, o.name, [`Number: ${o.number}`])); b.addEventListener("mouseleave", () => hideNoteTip(b)); }
          if (!o.head || (i && opts[i - 1].head === o.head)) return [b];
          const h = mk(document, "div", o.head); h.className = "spm-uv-opthead"; h.setAttribute("role", "presentation");
          h.addEventListener("mousedown", (e) => e.preventDefault());
          return [h, b]; }));
        input.setAttribute("aria-expanded", String(opts.length > 0));
        const on = list.querySelector(".spm-uv-on");   // keep the arrow keys' pick in view, without moving the panel
        if (on) { if (on.offsetTop < list.scrollTop) list.scrollTop = on.offsetTop; else if (on.offsetTop + on.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = on.offsetTop + on.offsetHeight - list.clientHeight; }
      };
      const actions = (searched) => listActions(field, searched, () => {
        busy(true);   // the editor stays while the form is open
        newEnhancement(input.value.trim(), (o) => { if (cell.isConnected) commit(o.value); else saveField(num, info, field, o.value).catch((err) => warnOnce("new-enhancement", `${o.number} was created but not filled in on ${num} (${err.message})`)); }, () => { busy(false); input.focus(); });
      }, lookUp);
      const lookUp = () => {
        const ok = openLookup(table, "", (value, shown) => {
          if (own) { commit(value, shown); return; }
          // clicking the window took the focus, which closed the editor: back, so a refused save shows
          if (!ed.isConnected && cell.isConnected && !cell.querySelector(".spm-uv-editor")) { cell.classList.add("spm-uv-editing"); cell.append(ed); }
          commit(value);
        });
        if (!ok) { msg.textContent = POPUP_BLOCKED; msg.hidden = false; }
      };
      const choose = (o) => { if (o.run) o.run(); else commit(o.value, o.value ? o.name || o.label : ""); };
      const drawShort = () => {
        const q = input.value.trim(), clear = short && cur.v && !q ? [{ value: "", label: `Clear ${label.toLowerCase()}` }] : [];
        opts = [...(short || []).filter((o) => o.value !== cur.v && has(o, q)), ...clear, ...(short ? actions(false) : [])]; at = -1;
        if (short && moves) { move(moves); moves = 0; }
        draw();
        if (!short) list.prepend(note("Loading…"));
      };
      const run = () => {
        const q = input.value.trim(), my = ++seq;
        if (q.length < 2) { searching = false; drawShort(); return; }
        refSearch(table, q, "").then((r) => { if (my !== seq) return;
          searching = false;
          const near = new Set((short || []).map((o) => o.value));   // the shortlist's matches first
          opts = [...r.filter((o) => near.has(o.value)), ...r.filter((o) => !near.has(o.value))];
          for (const o of (short || []).filter((x) => has(x, q) && !r.some((y) => y.value === x.value)).reverse()) opts.unshift({ ...o, head: "" });
          const found = opts.length > 0;
          at = found ? 0 : -1;
          opts.push(...actions(true));
          move(moves);
          moves = 0; draw();
          if (!found) list.prepend(note("No matches")); })
          .catch((err) => { if (my === seq) { searching = false; moves = 0; opts = actions(true); at = -1; draw(); msg.textContent = `Can't search ${label.toLowerCase()} here (${err.message}); change it in the classic form.`; msg.hidden = false; } });
      };
      input.addEventListener("input", () => { clearTimeout(timer); seq++; searching = true; moves = 0; timer = setTimeout(run, 250); });
      // 🔍: ServiceNow's own lookup window for the table (search, filter, all columns); a pick there
      // comes back here through the window's usual hand-off [unverified on every instance]
      const look = mk(document, "button", "🔍"); look.type = "button"; look.className = "spm-uv-look";
      look.setAttribute("aria-label", `Look up ${label} in ServiceNow's search window`);
      look.addEventListener("mousedown", (e) => e.preventDefault());
      look.addEventListener("click", (e) => { e.preventDefault(); lookUp(); });
      ed.append(look);
      input.addEventListener("keydown", (e) => {
        if (e.key === "Escape") { e.preventDefault(); close(); }
        else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); const n = e.key === "ArrowDown" ? 1 : -1; if (waiting()) moves = Math.max(0, moves + n); else { move(n); draw(); } }
        else if (e.key === "Enter") { e.preventDefault(); if (!waiting() && opts[at]) choose(opts[at]); }
      });
      input.addEventListener("blur", () => setTimeout(() => { if (ed.isConnected && document.activeElement !== input && !ed.classList.contains("spm-uv-busy")) close(); }, 150));
      ed.append(input, list);
      drawShort();
      Promise.resolve(own?.rec).then((rec) => shortList(info, field, table, rec)).catch(() => []).then((l) => { short = l; if (ed.isConnected && input.value.trim().length < 2) drawShort(); });
    }
    ed.append(msg);
    cell.classList.add("spm-uv-editing");
    cell.append(ed);
    input?.focus();
    if (input && input.select && kind !== "ref") input.select();
  };
  // The right column's order: one for every story, saved with the settings. A section has a grip in its
  // top left corner. Holding it shrinks them all to their titles, to drag one; letting go brings them back.
  // Only the CSS order changes, so nothing is redrawn and text being typed stays.
  const UV_SECTIONS = [...UV_GROUPS.map(([title]) => title), "Checklist", "Labels", "Attachments"].map((t) => t.toLowerCase());
  const uvOrder = () => {
    const saved = settings().cvOrder, out = [...new Set(Array.isArray(saved) ? saved : [])].filter((id) => UV_SECTIONS.includes(id));
    UV_SECTIONS.forEach((id, i) => { if (!out.includes(id)) out.splice(i ? out.indexOf(UV_SECTIONS[i - 1]) + 1 : 0, 0, id); });   // one added since: after its usual neighbour
    return out;
  };
  let uvHeld = null;   // the section being dragged; the column isn't redrawn meanwhile
  const uvSections = (aside) => [...aside.querySelectorAll(".spm-uv-grp[data-grp]")].sort((a, b) => a.style.order - b.style.order);
  const uvPlace = (aside) => {
    if (uvHeld) return;
    const order = uvOrder();
    for (const g of aside.querySelectorAll(".spm-uv-grp[data-grp]")) { const at = String(order.indexOf(g.dataset.grp) + 1); if (g.style.order !== at) g.style.order = at; }
  };
  // Tab follows the order on show too (the browser would go by the page's): between sections, and in and out of the column
  const uvTabOrder = (aside) => {
    if (aside.dataset.spmTab) return;
    aside.dataset.spmTab = "1";
    const stops = (shown) => {
      if (!settings().cvOrder || !aside.querySelector(":scope > .spm-uv-side") || aside.closest(".spm-uv-native")) return [];
      const all = [...aside.querySelectorAll(":is(.spm-uv-side,.spm-uv-panels) :is(a[href],button,input,select,textarea):not(:disabled)")].filter((x) => x.tabIndex >= 0 && x.getClientRects().length);
      const at = (x) => Number(x.closest(".spm-uv-grp")?.style.order || 99);
      return shown ? all.map((x) => [at(x), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x) : all;
    };
    aside.addEventListener("keydown", (e) => {
      if (e.key !== "Tab" || e.ctrlKey || e.altKey || e.metaKey) return;
      const shown = stops(true), i = shown.indexOf(e.target), to = shown[i + (e.shiftKey ? -1 : 1)];
      if (i < 0) return;
      if (to) { e.preventDefault(); to.focus(); } else { const page = stops(false); page[e.shiftKey ? 0 : page.length - 1].focus(); }   // then the browser moves on from the column's end
    }, true);
    aside.addEventListener("focusin", (e) => {
      if (!e.relatedTarget || aside.contains(e.relatedTarget) || !e.target.matches(":focus-visible")) return;
      const page = stops(false), i = page.indexOf(e.target), shown = stops(true);
      const to = i < 0 ? null : i === 0 ? shown[0] : i === page.length - 1 ? shown[i] : null;
      if (to && to !== e.target) to.focus();
    });
  };
  // ids: the sections on show, in their new order. Those this story doesn't show keep their place
  const uvSaveOrder = (ids, id) => {
    const all = uvOrder().filter((x) => x !== id), next = ids[ids.indexOf(id) + 1];
    all.splice(next ? all.indexOf(next) : all.indexOf(ids[ids.length - 2]) + 1, 0, id);
    setSetting("cvOrder", all.join() === UV_SECTIONS.join() ? undefined : all);
  };
  // Makes a change, then slides each section from where it was
  const uvSlide = (groups, change) => {
    const was = groups.map((g) => g.getBoundingClientRect().top);
    change();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !groups[0].animate) return;
    groups.forEach((g) => g.getAnimations().forEach((a) => a.cancel()));
    const now = groups.map((g) => g.getBoundingClientRect().top);
    groups.forEach((g, i) => { if (Math.abs(was[i] - now[i]) > 1) animate(g, [{ transform: `translateY(${was[i] - now[i]}px)` }, { transform: "none" }], { duration: 160, easing: "ease-out" }); });
  };
  const uvDrag = (e, g) => {
    const aside = g.closest(".sn-aside-wrapper");
    if (e.button || uvHeld || !aside) return;
    hideNoteTip();
    const box = aside.getBoundingClientRect(), hi = Math.max(box.top, 0), lo = Math.min(box.bottom, innerHeight), scrolled = aside.scrollTop, from = uvSections(aside), start = e.clientY;
    const minHeight = aside.style.minHeight;
    let now = [...from], y = start, moved = false, pad = 12, pitch = 38, h = 32;
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(Math.max(lo, hi), v));
    const follow = () => {
      const first = box.top + aside.clientTop + pad - aside.scrollTop, top = clamp(y - h / 2, hi, lo - h);
      const at = moved ? clamp(Math.round((top - first) / pitch), 0, now.length - 1) : now.indexOf(g);
      if (at !== now.indexOf(g)) uvSlide(from.filter((x) => x !== g), () => { now = now.filter((x) => x !== g); now.splice(at, 0, g); now.forEach((x, i) => { x.style.order = String(i + 1); }); });
      g.style.translate = `0 ${top - first - at * pitch}px`;
    };
    const move = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      if (!g.isConnected) { end(false); return; }
      y = ev.clientY; moved = moved || Math.abs(y - start) > 4;
      if (aside.scrollHeight > aside.clientHeight) aside.scrollTop += y < hi + 24 ? -12 : y > lo - 24 ? 12 : 0;   // a window too short for all the titles
      follow();
    };
    const up = (ev) => { if (ev.pointerId === e.pointerId) end(ev.type === "pointerup"); };
    const key = (ev) => {   // Esc puts it back, and doesn't close the story
      if (ev.key !== "Escape") return;
      ev.preventDefault(); ev.stopImmediatePropagation();
      if (ev.type === "keyup") removeEventListener("keyup", key, true); else if (uvHeld) end(false);
    };
    const blur = () => end(false);
    const end = (keep) => {
      if (!uvHeld) return;
      uvHeld = null;
      removeEventListener("pointermove", move, true); removeEventListener("pointerup", up, true); removeEventListener("pointercancel", up, true); removeEventListener("blur", blur);
      removeEventListener("keydown", key, true); setTimeout(() => removeEventListener("keyup", key, true), 1000);
      const changed = keep && g.isConnected && now.indexOf(g) !== from.indexOf(g), top = g.getBoundingClientRect().top;
      if (changed) uvSaveOrder(now.map((x) => x.dataset.grp), g.dataset.grp);
      uvSlide(from, () => {
        aside.classList.remove("spm-uv-arr"); aside.style.removeProperty("--spm-pad"); aside.style.minHeight = minHeight; g.classList.remove("spm-uv-held"); g.style.translate = "";
        uvPlace(aside);
        if (!changed) { aside.scrollTop = scrolled; return; }
        aside.scrollTop += g.getBoundingClientRect().top - top;   // where it was let go, and all of it in view if it fits
        const r = g.getBoundingClientRect();
        aside.scrollTop += clamp(r.bottom + 12 - box.bottom, 0, r.top - box.top - 12);
        g.scrollIntoView({ block: "nearest" });   // where the whole story scrolls instead of the column
      });
      if (!changed) return;
      g.classList.add("spm-uv-here"); setTimeout(() => g.classList.remove("spm-uv-here"), 1600);
    };
    uvSlide(from.filter((x) => x !== g), () => {
      aside.classList.add("spm-uv-arr"); g.classList.add("spm-uv-held"); aside.scrollTop = 0;
      aside.style.minHeight = `${box.height}px`;   // where only its sections give it a height, it would shrink away from the pointer
      h = g.offsetHeight; if (from[1]) pitch = from[1].getBoundingClientRect().top - from[0].getBoundingClientRect().top;
      pad = clamp(start - h / 2 - from.indexOf(g) * pitch - box.top - aside.clientTop, hi - box.top + 12, lo - box.top - from.length * pitch - 6);   // its title under the pointer
      aside.style.setProperty("--spm-pad", `${pad}px`);
    });
    uvHeld = g;
    follow();
    try { e.target.setPointerCapture(e.pointerId); } catch {}
    addEventListener("pointermove", move, true); addEventListener("pointerup", up, true); addEventListener("pointercancel", up, true); addEventListener("blur", blur);
    addEventListener("keydown", key, true); addEventListener("keyup", key, true);
  };
  const uvGrip = (g, title) => {
    g.dataset.grp = title.toLowerCase();
    g.style.order = String(uvOrder().indexOf(g.dataset.grp) + 1);
    const grip = mk(document, "button"); grip.type = "button"; grip.className = "spm-uv-grip"; grip.setAttribute("aria-label", `Move ${title}. Up and down arrow keys, or drag`);
    hoverTip(grip, () => { if (!uvHeld) showListTip(grip, `Move ${title}`, ["Hold and drag, or press ↑ ↓"]); });
    grip.addEventListener("pointerdown", (e) => uvDrag(e, g));
    grip.addEventListener("focus", () => {   // what the arrow keys did, for screen readers
      const modal = g.closest(".vtb-card-details-modal");
      if (modal && !modal.querySelector(".spm-uv-said")) { const s = mk(document, "div"); s.className = "spm-ui spm-uv-said spm-visually-hidden"; s.setAttribute("role", "status"); modal.append(s); }
    });
    grip.addEventListener("keydown", (e) => {
      const by = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0, aside = g.closest(".sn-aside-wrapper");
      if (!by || uvHeld || !aside) return;
      e.preventDefault(); e.stopPropagation(); hideNoteTip();
      const all = uvSections(aside), at = all.indexOf(g), to = at + by;
      if (to < 0 || to >= all.length) return;
      uvSlide(all, () => { const ids = all.map((x) => x.dataset.grp); ids.splice(at, 1); ids.splice(to, 0, g.dataset.grp); uvSaveOrder(ids, g.dataset.grp); uvPlace(aside); g.scrollIntoView({ block: "nearest" }); });
      const said = g.closest(".vtb-card-details-modal")?.querySelector(".spm-uv-said"); if (said) said.textContent = `${title}: ${to + 1} of ${all.length}`;
    });
    g.prepend(grip);
  };
  const drawDetails = (side, num, info) => {
    if (uvHeld) return;
    const data = uvData[info.id];
    const required = new Set([...(CFG.requiredFields || []), ...cardFields().map((m) => m.field)]);
    const key = !data || data.loading && !data.f ? "loading" : data.error ? `e|${data.error}` :
      [...UV_FIELDS, ...UV_LINK_FIELDS].map((f) => `${uvVal(data.f[f])}~${uvDisp(data.f[f])}`).join("|") + `|${Object.keys(uvChoices).join()}`;
    if (side.dataset.key === key && !side.querySelector(".spm-uv-editor")) return;
    if (side.querySelector(".spm-uv-editor")) return;   // never redraw under an open editor
    side.dataset.key = key;
    if (noteTipFor && side.contains(noteTipFor)) hideNoteTip();   // its field is about to be replaced
    if (!data || (data.loading && !data.f)) { side.replaceChildren(Object.assign(mk(document, "div", "Loading the story's details…"), { className: "spm-cv-relmsg" })); return; }
    if (data.error) { side.replaceChildren(Object.assign(mk(document, "div", `Couldn't read the story's details (${data.error}).`), { className: "spm-cv-relmsg" })); return; }
    const groups = [];
    const isBlocked = uvVal(data.f.blocked) === "true";
    for (const [title, fields, opts] of UV_GROUPS) {
      const rows = fields.filter(([f]) => f in data.f && (f !== "blocked_reason" || isBlocked || uvVal(data.f.blocked_reason)));
      if (!rows.length) continue;
      const g = mk(document, "div"); g.className = "spm-uv-grp"; uvGrip(g, title);
      if (opts && opts.fold) {
        const filled = rows.filter(([f]) => uvVal(data.f[f])).length;
        const hb = mk(document, "button"); hb.type = "button"; hb.className = "spm-uv-gh spm-uv-fold"; hb.setAttribute("aria-expanded", String(uvFoldOpen));
        hb.append(mk(document, "span", title), Object.assign(mk(document, "span", `${rows.length}${filled ? ` · ${filled} filled` : ""}`), { className: "spm-uv-count" }),
          Object.assign(mk(document, "span", uvFoldOpen ? "▾" : "▸"), { className: "spm-uv-caret" }));
        hb.addEventListener("click", (e) => { e.preventDefault(); uvFoldOpen = !uvFoldOpen; side.dataset.key = ""; drawDetails(side, num, info); });
        g.append(hb);
        groups.push(g);
        if (!uvFoldOpen) continue;
      } else g.append(Object.assign(mk(document, "div", title), { className: "spm-uv-gh" }));
      for (const [f, label, kind] of rows) {
        const cur = { v: uvVal(data.f[f]), d: uvDisp(data.f[f]) };
        const link = cur.v && UV_LINKS[f] ? uvLink(data.f, f) : null;
        if (link) cur.d = link.name;
        const row = mk(document, "div"); row.className = "spm-uv-f"; row.dataset.field = f;
        row.append(Object.assign(mk(document, "span", label), { className: "spm-uv-k" }));
        const cell = mk(document, "div"); cell.className = "spm-uv-cell";
        const val = mk(document, kind === "ro" ? "span" : "button"); val.className = "spm-uv-val" + (kind === "ro" ? " spm-uv-ro" : "");
        if (kind !== "ro") { val.type = "button"; val.setAttribute("aria-label", `${label}: ${cur.d || "empty"}. Edit`); }
        const empty = !cur.v;
        const miss = cardFields().find((m) => m.field === f);
        if (empty && required.has(f) && miss) val.append(Object.assign(mk(document, "span", miss.icon), { className: "spm-sk-misstag spm-uv-tag" }));
        if (kind === "bool") {
          const on = cur.v === "true";
          val.setAttribute("role", "switch"); val.setAttribute("aria-checked", String(on)); val.setAttribute("aria-label", `${label}: ${on ? "yes" : "no"}. Switch`);
          val.append(Object.assign(mk(document, "span"), { className: "spm-uv-switch" + (on ? " spm-uv-on" : "") }), mk(document, "span", on ? "Yes" : "No"));
          val.addEventListener("click", (e) => { e.preventDefault(); val.disabled = true; saveField(num, info, f, on ? "false" : "true").catch((err) => { val.disabled = false;
            cell.append(Object.assign(mk(document, "div", `Not saved (${err.message}).`), { className: "spm-uv-msg" })); }); });
          cell.append(val); row.append(cell); g.append(row);
          continue;
        }
        if (kind === "choice" && !empty) val.append(Object.assign(mk(document, "span", cur.d), { className: "spm-sk-status" }));
        else if (f === "opened_by" && data.f.sys_created_on) val.append(mk(document, "span", [cur.d, uvVal(data.f.sys_created_on) ? fmtDay(parseUtc(uvVal(data.f.sys_created_on))) : ""].filter(Boolean).join(" · ")));
        else val.append(Object.assign(mk(document, "span", empty ? (kind === "ro" ? "—" : "Add") : cur.d), { className: empty && kind !== "ro" ? "spm-uv-empty" + (required.has(f) ? " spm-uv-req" : "") : "" }));
        if (kind !== "ro") {
          val.append(Object.assign(mk(document, "span", "✎"), { className: "spm-uv-pen" }));
          val.addEventListener("click", (e) => { e.preventDefault(); if (kind === "choice") fetchChoices(f); openEditor(cell, num, info, f, label, kind, cur); });
        }
        if (link) hoverTip(val, () => showListTip(val, link.name, link.lines));
        cell.append(val);
        row.append(cell);
        g.append(row);
      }
      groups.push(g);
    }
    side.replaceChildren(...groups);
    if ("state" in data.f) fetchChoices("state");
  };
  // The rest of the right panel, in the same format: Checklist, Labels, Attachments; the board's own
  // panel (assignees, label editing, uploads, reordering) one click away at the bottom
  const attInfo = {};   // story sys_id -> [{ id, name, size, at }] | { error } | { loading }
  const fetchAttachments = (id) => {
    if (!/^\w+$/.test(id) || attInfo[id]) return;
    attInfo[id] = { loading: true };
    return api(`/api/now/table/sys_attachment?sysparm_query=${encodeURIComponent(`table_name=${CFG.table}^table_sys_id=${id}^ORDERBYDESCsys_created_on`)}` +
      "&sysparm_fields=sys_id,file_name,size_bytes,sys_created_on&sysparm_limit=20")
      .then((rows) => { attInfo[id] = (rows || []).filter((r) => /^\w+$/.test(r.sys_id || "")).map((r) => ({ id: r.sys_id, name: String(r.file_name || ""), size: Number(r.size_bytes) || 0, at: parseUtc(r.sys_created_on) })); })
      .catch((err) => { attInfo[id] = { error: err.message }; });
  };
  const fmtSize = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : b >= 1024 ? `${Math.round(b / 1024)} KB` : `${b} B`);
  const paperclipIcon = () => {
    const NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg");
    for (const [k, v] of [["viewBox", "0 0 16 16"], ["width", "14"], ["height", "14"], ["aria-hidden", "true"]]) svg.setAttribute(k, v);
    const p = document.createElementNS(NS, "path");
    for (const [k, v] of [["d", "M13.5 7.3 8 12.8a3.2 3.2 0 0 1-4.5-4.5l5.9-5.9a2.1 2.1 0 0 1 3 3L6.600 11.200a1 1 0 0 1-1.500-1.500l5-5"], ["fill", "none"], ["stroke", "currentColor"], ["stroke-width", "1.4"], ["stroke-linecap", "round"], ["stroke-linejoin", "round"]]) p.setAttribute(k, v);
    svg.append(p);
    return svg;
  };
  // The board's own labels panel, as its rows show them (name, colour, its switch)
  const nativeLabels = (modal) => [...modal.querySelectorAll(".aside-labels li[id^='vtb-label-']")].map((li) => {
    const cb = li.querySelector("input[type='checkbox']");
    const name = ((li.querySelector(".vtb-label-text label") || {}).textContent || (cb && cb.getAttribute("aria-label") || "").replace(/ label active$/i, "")).trim();
    const pill = li.querySelector(".label-pill, .vtb-filter-pill-decoration");
    return { cb, name, active: !!(cb && cb.checked), color: pill ? (pill.style.backgroundColor || pill.style.borderColor || getComputedStyle(pill).backgroundColor) : "" };
  }).filter((x) => x.cb && x.name);
  // Switch the board's (hidden) side panel to a view without showing it
  const nativeViewQuiet = (modal, view) => {
    const btn = modal.querySelector(`#${view}-view`);
    if (btn && !btn.classList.contains("state-active")) btn.click();
  };
  const nativeView = (modal, view) => {
    modal.classList.add("spm-uv-native");
    const btn = modal.querySelector(`#${view}-view`);
    if (btn && !btn.classList.contains("state-active")) btn.click();
  };
  // Back to the script's own boxes. The board has dropped its labels list for the view that was open: load it again
  const leaveNative = (modal) => {
    if (!modal.classList.contains("spm-uv-native")) return;
    modal.classList.remove("spm-uv-native"); delete modal.dataset.spmLabelsFor;
    boardChanged();
  };
  // The paperclip: ServiceNow's own Attachments window, the one the story form's paperclip opens. The board has no
  // code for it, so it comes from ServiceNow's small attachments page, in a see-through frame over this one.
  // done(opened): the window was closed, or couldn't be opened
  let attachStop = null;
  const attachWindow = (id, done) => {
    if (attachStop || !/^\w+$/.test(id)) return;
    const frame = mk(document, "iframe", "", "position:fixed;inset:0;width:100%;height:100%;border:0;z-index:2147483001;background:transparent;color-scheme:normal;cursor:progress");
    frame.id = "sn-spm-attach"; frame.title = "Attachments";
    let seen = false, gone = 0, waited = 0;
    const isOpen = () => { try { return !!frame.contentDocument.querySelector(".modal"); } catch { return false; } };
    const stop = attachStop = (tell = true) => {
      if (attachStop !== stop) return;
      attachStop = null; clearInterval(timer);
      frame.remove(); planCover(plan.open);
      if (tell) done(seen);
    };
    const timer = setInterval(() => {
      if (isOpen()) { seen = true; gone = 0; }
      else if (seen ? ++gone > 1 : ++waited > 100) stop();   // counted, not timed: a large board can hold the page up for long
    }, 150);
    frame.addEventListener("load", () => {
      if (seen) { stop(); return; }   // it went to another page
      try {
        const /** @type {any} */ win = frame.contentWindow, doc = win.document;
        if (!win.saveAttachment) { stop(); return; }
        doc.body.replaceChildren();   // that page's own list has the same element ids as the window's
        doc.documentElement.style.background = doc.body.style.background = "transparent";
        new win.MutationObserver(() => { seen = seen || isOpen(); }).observe(doc.body, { childList: true });
        win.saveAttachment(CFG.table, id);
        win.focus();
      } catch { stop(); }
    });
    frame.src = "/attachment.do";
    document.body.append(frame);
    planCover(true);   // the buttons in the page's corners would sit on top
  };
  CLEANUPS.attachWindow = () => attachStop && attachStop(false);
  const drawPanels = (side, modal, num, info) => {
    if (uvHeld) return;
    let box = side.parentElement && side.parentElement.querySelector(":scope > .spm-uv-panels");
    if (box && box.dataset.num !== num) { box.remove(); box = null; }
    if (!box) { box = mk(document, "div"); box.className = "spm-ui spm-uv-panels"; box.dataset.num = num; stopCardEvents(box);
      for (const ev of ["keydown", "keyup", "keypress"]) box.addEventListener(ev, (e) => e.stopPropagation()); }
    if (box.previousElementSibling !== side) side.after(box);
    if (!(info.id in checkInfo) && inStory("check")) fetchChecklists([info.id]);
    fetchAttachments(info.id);
    const items = checkInfo[info.id] || [], att = attInfo[info.id];
    const card = [...document.querySelectorAll("li.vtb-card")].find((c) => (c.querySelector("a.sn-card-component-detail, a.open-record-button") || {}).textContent?.trim() === num);
    const labels = card ? [...card.querySelectorAll(".sn-card-component_labels .sn-card-component-label")].map((e) => ({
      name: (e.getAttribute("aria-label") || e.getAttribute("data-original-title") || e.getAttribute("title") || "").trim(), bg: e.style.backgroundColor || getComputedStyle(e).backgroundColor })).filter((l) => l.name) : [];
    const native = modal.classList.contains("spm-uv-native");
    const key = [items.map((i) => `${i.id}:${i.done ? 1 : 0}${checkSaving.has(i.id) ? "s" : ""}:${i.name}`).join(","), info.id in checkInfo, checksOff, ckStarted, inStory("check"), labels.map((l) => l.name).join(","),
      nativeLabels(modal).map((l) => `${l.name}${l.active ? 1 : 0}`).join(","),
      Array.isArray(att) ? att.map((a) => a.id).join(",") : att && (att.error || "loading"), native].join("|");
    const /** @type {any} */ at = box.contains(document.activeElement) && document.activeElement.tagName === "INPUT" ? document.activeElement : null;
    if (box.dataset.key === key || at && at.type !== "checkbox") return;   // never redraw under typing
    const ticked = at && at.dataset.item, draft = box.querySelector(".spm-uv-ckadd input:not(:disabled)")?.value;
    box.dataset.key = key;
    const grp = (title, count, ...body) => { const g = mk(document, "div"); g.className = "spm-uv-grp";
      const h = mk(document, "div"); h.className = "spm-uv-gh"; h.append(mk(document, "span", title), ...(count !== "" ? [Object.assign(mk(document, "span", String(count)), { className: "spm-uv-count" })] : []));
      g.append(h, ...body); uvGrip(g, title); return g; };
    const link = (text, fn) => { const a = mk(document, "button", text); a.type = "button"; a.className = "spm-uv-link"; a.addEventListener("click", (e) => { e.preventDefault(); fn(); }); return a; };
    const parts = [];
    // Checklist
    if (inStory("check")) {
      const list = mk(document, "div"); list.className = "spm-uv-cklist";
      for (const it of items) {
        const row = mk(document, "label"); row.className = "spm-sk-ckrow" + (it.done ? " spm-sk-ckdone" : "");
        const b = mk(document, "input"); b.type = "checkbox"; b.checked = it.done; b.disabled = !it.id || checkSaving.has(it.id); b.dataset.item = it.id;
        b.addEventListener("change", () => {
          const want = b.checked; it.done = want; checkEdited[info.id] = Date.now(); row.classList.toggle("spm-sk-ckdone", want);
          const had = document.activeElement === b; let failed = ""; b.disabled = true;   // disabling drops the focus
          setCheckItem(it.id, want).then(() => logEvent(`${num} checklist item ${want ? "checked" : "unchecked"} in the card view`))
            .catch((err) => { it.done = !want; failed = `Not saved (${err.message}).`; })
            .finally(() => { if (box.isConnected) { box.dataset.key = ""; drawPanels(side, modal, num, info); }   // (gone: another story is shown now)
              if (failed) box.querySelector(".spm-uv-cklist")?.append(Object.assign(mk(document, "div", failed), { className: "spm-uv-msg" }));
              if (had && document.activeElement === document.body) box.querySelector(`input[data-item="${it.id}"]`)?.focus(); const c = card && card.querySelector(".spm-sk-check"); if (c) c.dataset.key = ""; });
        });
        row.append(b, mk(document, "span", it.name || "Item"));
        list.append(row);
      }
      const add = mk(document, "div"); add.className = "spm-uv-ckadd";
      if (info.id in checkInfo) {
        const inp = mk(document, "input"); inp.type = "text"; inp.placeholder = items.length ? "+ Add item" : "+ Start a checklist"; inp.setAttribute("aria-label", items.length ? "Add a checklist item" : "Start a checklist: its first item");
        inp.addEventListener("keydown", (e) => {
          if (e.key === "Escape") { inp.value = ""; inp.blur(); }
          if (e.key !== "Enter" || !inp.value.trim()) return;
          e.preventDefault();
          const name = inp.value.trim(), order = Math.max(0, ...items.map((i) => i.order || 0)) + 100;
          inp.disabled = true;
          add.querySelector(".spm-uv-msg")?.remove();
          // after a dropped connection: the item may be there already
          const there = (list) => (checkTried[info.id] || {}).name !== name ? "" :
            api(`/api/now/table/${CFG.checklistItemTable}?sysparm_query=${encodeURIComponent(`checklist=${list}`)}&sysparm_fields=sys_id,name&sysparm_limit=500`)
              .then((rows) => ((rows || []).find((r) => squash(r.name) === squash(name) && !checkTried[info.id].ids.includes(r.sys_id)) || {}).sys_id || "");
          ensureChecklist(info.id, num).then(async (list) => await there(list) || addCheckItem(list, name, order)).then((sysId) => {
            delete checkTried[info.id];
            checkInfo[info.id] = [...(checkInfo[info.id] || []).filter((i) => i.id !== sysId), { id: sysId, name, done: false, order }]; checkEdited[info.id] = Date.now();
            logEvent(`${num} checklist item added in the card view`);
            inp.value = ""; inp.disabled = false; box.dataset.key = ""; drawPanels(side, modal, num, info);
            box.querySelector(".spm-uv-ckadd input")?.focus();
          }).catch((err) => { if (dropped(err)) checkTried[info.id] = { ids: items.map((i) => i.id), ...checkTried[info.id], name }; inp.disabled = false; add.append(Object.assign(mk(document, "div", `Not added (${err.message.replace(/ for \/.*/, "")}).`), { className: "spm-uv-msg" })); });
        });
        if (draft) inp.value = draft;   // typed, not added yet
        add.append(inp);
      } else if (!checksOff) add.append(Object.assign(mk(document, "span", "Loading…"), { className: "spm-uv-none" }));
      else if (agStory) add.append(Object.assign(mk(document, "span", "Can't be read here."), { className: "spm-uv-none" }));
      else add.append(link("Open in the board's panel", () => { wantChecklist = { num, at: Date.now(), add: true }; nativeView(modal, "checklist"); }));
      const cg = grp("Checklist", items.length ? `${items.filter((i) => i.done).length} of ${items.length}` : "", list, add);
      cg.tabIndex = -1;
      parts.push(cg);
    }
    // Labels: every board label with a switch, working the board's own labels panel (loaded out of
    // sight): a switch here flips the board's own switch, which saves it the board's way. Creating
    // and renaming labels stay in the board's panel.
    const nl = nativeLabels(modal);
    const lab = mk(document, "div");
    if (nl.length) {
      lab.className = "spm-uv-labels";
      for (const l of nl) {
        const row = mk(document, "button"); row.type = "button"; row.className = "spm-uv-label" + (l.active ? " spm-uv-on" : "");
        row.setAttribute("role", "switch"); row.setAttribute("aria-checked", String(l.active)); row.setAttribute("aria-label", `${l.name} label`);
        const dot = mk(document, "span"); dot.className = "spm-uv-ldot"; dot.style.background = l.color || "#888";
        row.append(dot, mk(document, "span", l.name), Object.assign(mk(document, "span"), { className: "spm-uv-switch" + (l.active ? " spm-uv-on" : "") }));
        row.addEventListener("click", (e) => {
          e.preventDefault();
          const cb = nativeLabels(modal).find((x) => x.name === l.name)?.cb;
          if (!cb) return;
          cb.click();   // the board's own switch (its ng-change saves the label)
          logEvent(`${num} label "${l.name}" ${l.active ? "removed" : "added"} in the card view (through the board's labels panel)`);
          setTimeout(() => { box.dataset.key = ""; drawPanels(side, modal, num, info); }, 300);
        });
        lab.append(row);
      }
    } else {
      lab.className = "spm-uv-chips";
      if (labels.length) for (const l of labels) { const c = mk(document, "span", l.name); c.className = "spm-uv-chip"; c.style.setProperty("--spm-lc", l.bg || "#888"); lab.append(c); }
      else lab.append(Object.assign(mk(document, "span", modal.querySelector("#labels-view") ? "Loading…" : "None"), { className: "spm-uv-none" }));
      // load the board's labels panel out of sight, once per card, unless its panel is in use
      if (!native && modal.querySelector("#labels-view") && modal.dataset.spmLabelsFor !== num) { modal.dataset.spmLabelsFor = num; nativeViewQuiet(modal, "labels"); }
    }
    const lg = grp("Labels", nl.length ? `${nl.filter((x) => x.active).length} of ${nl.length}` : "", lab);
    lg.querySelector(".spm-uv-gh").append(link(nl.length ? "Create or rename" : "Add or edit", () => { nativeView(modal, "labels"); box.dataset.key = ""; drawPanels(side, modal, num, info); }));
    if (!agStory) parts.push(lg);   // labels belong to a board
    // Attachments
    const files = mk(document, "div"); files.className = "spm-uv-files";
    if (!att || att.loading) files.append(Object.assign(mk(document, "span", "Loading…"), { className: "spm-uv-none" }));
    else if (att.error) files.append(Object.assign(mk(document, "span", `Can't be read here (${att.error}).`), { className: "spm-uv-none" }));
    else if (!att.length) files.append(Object.assign(mk(document, "span", agStory ? "None" : "None. Drop files on this window to attach them."), { className: "spm-uv-none" }));
    else for (const a of att) {
      const f = mk(document, "a", a.name); f.href = `/sys_attachment.do?sys_id=${a.id}`; f.target = "_blank"; f.rel = "noopener"; f.className = "spm-uv-file";
      f.append(Object.assign(mk(document, "small", fmtSize(a.size)), { className: "spm-uv-size" }));
      files.append(f);
    }
    const ag = grp("Attachments", Array.isArray(att) && att.length ? att.length : "", files);
    if (agStory || modal.querySelector("#attachments-view")) {
      const clip = mk(document, "button"); clip.type = "button"; clip.className = "spm-uv-link spm-uv-clip"; clip.setAttribute("aria-label", "Manage attachments");
      clip.append(paperclipIcon());
      hoverTip(clip, () => showListTip(clip, "Manage attachments", ["Add, rename or remove files in ServiceNow's own window"]));
      clip.addEventListener("click", (e) => { e.preventDefault(); hideNoteTip(); attachWindow(info.id, async (opened) => {
        const again = () => { box.dataset.key = ""; drawPanels(side, modal, num, info); };
        if (!opened) { if (agStory) agForm(info.id); else { nativeView(modal, "attachments"); again(); } return; }   // the form, or the board's own panel, instead
        box.querySelector(".spm-uv-clip")?.focus();
        const before = attInfo[info.id];
        delete attInfo[info.id];
        await fetchAttachments(info.id);
        if (!Array.isArray(attInfo[info.id]) && Array.isArray(before)) attInfo[info.id] = before;
        const had = document.activeElement === document.body || box.contains(document.activeElement) && document.activeElement.classList.contains("spm-uv-clip");
        if (modal.isConnected) again();
        if (had) box.querySelector(".spm-uv-clip")?.focus();
      }); });
      ag.querySelector(".spm-uv-gh").append(clip);
    }
    parts.push(ag);
    if (agStory) { box.replaceChildren(...parts); if (ticked) box.querySelector(`input[data-item="${ticked}"]`)?.focus(); return; }
    // The board's own panel
    const more = mk(document, "div"); more.className = "spm-uv-native-bar";
    more.append(mk(document, "span", native ? "The board's panel" : "In the board's panel:"));
    const redraw = () => { box.dataset.key = ""; drawPanels(side, modal, num, info); };   // at once, so the links match what's shown
    if (native) more.append(link("Back to details", () => { leaveNative(modal); if (inStory("check")) fetchChecklists([info.id]); redraw(); }));
    else for (const [view, text] of [["assignees", "People"], ["labels", "Edit labels"], ["attachments", "Attachments"], ["checklist", "Reorder checklist"]])
      if (modal.querySelector(`#${view}-view`) && !(ckStarted && view === "checklist")) more.append(link(text, () => { nativeView(modal, view); redraw(); }));
    parts.push(more);
    box.replaceChildren(...parts);
    if (ticked) box.querySelector(`input[data-item="${ticked}"]`)?.focus();
  };
  const drawCriteria = (box, num, info) => {
    const data = uvData[info.id];
    if (!data || !data.f || !("acceptance_criteria" in data.f)) { box.hidden = true; return; }
    box.hidden = false;
    const cur = { v: uvVal(data.f.acceptance_criteria), d: uvDisp(data.f.acceptance_criteria) };
    if (box.querySelector(".spm-uv-editor") || box.dataset.key === cur.v) return;
    box.dataset.key = cur.v;
    const text = htmlToText(cur.v);
    const required = (CFG.cardViewRequired || []).includes("acceptance_criteria");
    const cell = mk(document, "div"); cell.className = "spm-uv-cell";
    const val = mk(document, "button"); val.type = "button";
    val.append(mk(document, "span", text || `Add acceptance criteria${required ? " (required)" : ""}`));   // in its own box, which Summary cuts to a few lines
    val.className = "spm-uv-val spm-uv-text" + (text ? "" : " spm-uv-empty" + (required ? " spm-uv-req" : ""));
    val.addEventListener("click", (e) => { e.preventDefault(); openEditor(cell, num, info, "acceptance_criteria", "Acceptance criteria", "html", cur); });
    cell.append(val);
    box.replaceChildren(Object.assign(mk(document, "div", "Acceptance criteria"), { className: "spm-uv-gh" }), cell);
  };
  let wantChecklist = null;   // { num, at, add }: open the card view's Checklist tab (and, with add, the cursor in Add Item)
  // The card view, the way a click on the card's title opens it (the board's own click), on its
  // Checklist tab: where a checklist is added, edited and reordered (the story form has none)
  const openChecklistView = (card, num, add) => {
    hideNoteTip();
    wantChecklist = { num, at: Date.now(), add: !!add };
    log("opening the card view's checklist for", num);
    (card.querySelector(".sn-card-component_headline") || card).click();
  };
  // From the key facts strip: the side panel moves to its Checklist (outlined for a moment; with add, the
  // cursor in its new item), or with Story details off, the board's own Checklist tab
  const goToChecklist = (modal, num, add) => {
    hideNoteTip();
    const box = modal.querySelector(".sn-aside-wrapper"), g = modal.querySelector(".spm-uv-panels [data-grp='checklist']"), inp = add && g && g.querySelector(".spm-uv-ckadd input");
    if (!g || !box || add && !inp) { wantChecklist = { num, at: Date.now(), add: !!add }; leaveNative(modal); cardView(); return; }
    leaveNative(modal);
    scrollBox(box, { top: box.scrollTop + g.getBoundingClientRect().top - box.getBoundingClientRect().top - 12, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    (inp || g).focus({ preventScroll: true });
    g.classList.add("spm-uv-here");
    setTimeout(() => g.classList.remove("spm-uv-here"), 1600);
  };
  let cvTab = "story";      // the open tab: story | notes | changes | related (kept from story to story, this page only)
  let cvNotesFor = null;    // { num, seen }: a story opened from its card's note line: it opens on Work notes, whatever cvTab says
  // The text of a part of the board's activity list. Formatted notes and values sit in the board's
  // <sn-html-content-wrapper>, whose text is out of the page's reach (a shadow root); its content
  // attribute has it. Parsed in documents of their own, so nothing in them loads or runs.
  const entryTexts = new WeakMap();   // element -> { html, text }: read again only when it changes
  const entryText = (el) => {
    if (!el) return "";
    const html = el.outerHTML, known = entryTexts.get(el);
    if (known && known.html === html) return known.text;
    const parse = (h) => new DOMParser().parseFromString(h, "text/html"), doc = parse(html);
    for (const w of doc.querySelectorAll("sn-html-content-wrapper[content]")) w.replaceWith(...parse(w.getAttribute("content").replace(/\s*[\r\n]\s*(<br)|(<br\s*\/?>)\s*[\r\n]\s*/gi, "$1$2")).body.childNodes);   // a line break and its <br> are one
    const text = htmlToText(doc.body.innerHTML).split("\n").map((l) => l.replace(/\s+/g, " ").trim()).join("\n").replace(/\n{3,}/g, "\n\n").trim();
    entryTexts.set(el, { html, text });
    return text;
  };
  const AUTO_NOTE = /^Checklist (created|deleted|item )/i;   // work notes ServiceNow writes itself
  const plainText = (t) => String(t || "").replace(/\s+/g, " ").trim();
  const myName = () => plainText((W.NOW && W.NOW.user_display_name) || (W.g_user && typeof W.g_user.getFullName === "function" && W.g_user.getFullName()));
  const myTag = (me) => new RegExp(`@\\[?${me.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "iu");
  // Who tagged the user ("@First Last", as ServiceNow writes a mention) in a work note they haven't
  // answered: no newer note of their own. entries: the activity's own list, newest first; nothing is read.
  const unansweredTag = (entries) => {
    const me = myName();
    if (!me) return null;
    const tag = myTag(me);
    for (const e of entries) {
      const text = plainText(entryText(e.querySelector(".sn-card-component_summary") || e));
      if (AUTO_NOTE.test(text)) continue;   // written by ServiceNow when a checklist changes: not an answer
      const by = plainText(e.querySelector(".sn-card-component-createdby")?.textContent);
      if (by.toLowerCase() === me.toLowerCase()) return null;
      if (tag.test(text)) return { by, when: plainText(e.querySelector(".date-calendar")?.textContent) };
    }
    return null;
  };
  // The dot on a tab: { tone: crit | warn | ok, head, line } or null for none
  const storyDot = (info) => {
    const f = info && settings().cvDetails !== false && (uvData[info.id] || {}).f;
    const missing = f ? [["acceptance_criteria", "Acceptance criteria"]].filter(([k]) => (CFG.cardViewRequired || []).includes(k) && k in f && !htmlToText(uvVal(f[k]))) : [];
    return missing.length ? { tone: "crit", head: "Required field missing", line: missing.map(([, label]) => label).join(", ") } : null;
  };
  const notesDot = (info, notes) => {
    const tag = unansweredTag(notes);
    if (tag) return { tone: "crit", head: "You were tagged", line: `${[tag.by, tag.when].filter(Boolean).join(", ")}. Clears when you add a note` };
    const ni = info && noteInfo[info.id];
    if (!ni) return null;   // not read yet, or not readable
    const d = ni.count ? daysSince(ni.last) : null;
    if (d !== null && d < CFG.nudgeNoteDays) return { tone: "ok", head: "Recent work note", line: d === 0 ? "Today" : `${d} day${d === 1 ? "" : "s"} ago` };
    if (CFG.notesNotExpected.test(info.stateLabel || "")) return null;   // as on the cards: no nudge in these states
    return { tone: "warn", head: `No work note in the last ${CFG.nudgeNoteDays} days`, line: d === null ? "None yet" : `The last was ${d} days ago` };
  };
  // Related stories: the story's enhancement and epic, then up to CFG.relatedLimit other stories
  // under either, newest first (number, short description, state, assignee). Read when the tab is
  // opened, once per story until the page reloads.
  const relatedInfo = {};   // story sys_id -> { rows, total, parents, q } | { none } | { error } | { loading }
  const PARENT_FIELDS = ["number", "short_description", "state", "assigned_to", "sys_created_on", "sys_class_name"];
  const fetchRelated = (info) => {
    const id = info.id;
    if (!/^\w+$/.test(id) || relatedInfo[id]) return;
    relatedInfo[id] = { loading: true };
    const v = (r, f) => { const x = r && r[f]; return (x && typeof x === "object" ? x.value : x) || ""; };
    const dv = (r, f) => { const x = r && r[f]; return (x && typeof x === "object" ? x.display_value : x) || ""; };
    // the story's enhancement and epic, with their own details (dot-walked: no parent table assumed)
    const F = ["enhancement", "epic", ...["enhancement", "epic"].flatMap((p) => PARENT_FIELDS.map((f) => `${p}.${f}`))];
    api(`/api/now/table/${CFG.table}/${id}?sysparm_fields=${F.join(",")}&sysparm_display_value=all&sysparm_exclude_reference_link=true`)
      .then((r) => {
        const parents = ["enhancement", "epic"].map((k) => ({ kind: k, id: v(r, k), number: dv(r, `${k}.number`), text: dv(r, `${k}.short_description`), state: dv(r, `${k}.state`),
          who: dv(r, `${k}.assigned_to`), created: parseUtc(v(r, `${k}.sys_created_on`)), table: v(r, `${k}.sys_class_name`) })).filter((x) => /^\w+$/.test(x.id));
        if (!parents.length) { relatedInfo[id] = { rows: [], total: 0, none: true, parents }; return; }
        const q = `${parents.map((x) => `${x.kind}=${x.id}`).join("^OR")}^sys_id!=${id}^ORDERBYDESCsys_created_on`;
        return fetch(`/api/now/table/${CFG.table}?sysparm_query=${encodeURIComponent(q)}&sysparm_fields=sys_id,number,short_description,state,assigned_to,sys_created_on` +
          `&sysparm_display_value=all&sysparm_exclude_reference_link=true&sysparm_limit=${CFG.relatedLimit}`,
          { credentials: "same-origin", headers: { Accept: "application/json", "X-UserToken": W.g_ck || "" } })
          .then(async (res) => {
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const rows = ((await res.json()).result || []).map((x) => ({ sys_id: v(x, "sys_id"), number: dv(x, "number"), short_description: dv(x, "short_description"),
              state: dv(x, "state"), assigned_to: dv(x, "assigned_to"), created: parseUtc(v(x, "sys_created_on")) })).filter((x) => /^\w+$/.test(x.sys_id));
            const total = Number(res.headers.get("X-Total-Count")) || rows.length;
            relatedInfo[id] = { rows, total, parents, q };
          });
      })
      .catch((err) => { relatedInfo[id] = { error: err.message }; });
  };
  // The story form's related lists (from the live form): scrum tasks; prerequisite and dependent
  // stories (both through m2m_story_dependencies); tests. Read when the Related tab is opened, once
  // per story; a list that can't be read says so and the others still show.
  const REL_LISTS = [
    { key: "tasks", title: "Scrum tasks", table: "rm_scrum_task", link: "story", ref: "" },
    { key: "pre", title: "Prerequisite stories", table: "m2m_story_dependencies", link: "dependent_story", ref: "prerequisite_story" },
    { key: "dep", title: "Dependent stories", table: "m2m_story_dependencies", link: "prerequisite_story", ref: "dependent_story" },
    { key: "tests", title: "Tests", table: "sn_test_management_m2m_task_test", link: "task", ref: "test" }
  ];
  const relLists = {};   // story sys_id -> { key: rows | { error } }
  const fetchRelLists = (id) => {
    if (!/^\w+$/.test(id) || relLists[id]) return;
    relLists[id] = {};
    const v = (r, f) => { const x = r && r[f]; return (x && typeof x === "object" ? x.value : x) || ""; };
    const dv = (r, f) => { const x = r && r[f]; return (x && typeof x === "object" ? x.display_value : x) || ""; };
    for (const l of REL_LISTS) {
      const pre = l.ref ? `${l.ref}.` : "";
      const fields = [...(l.ref ? [l.ref] : ["sys_id"]), ...["number", "short_description", "name", "state", "assigned_to", "sys_created_on", "sys_class_name"].map((f) => pre + f)];
      api(`/api/now/table/${l.table}?sysparm_query=${encodeURIComponent(`${l.link}=${id}^ORDERBY${pre}number`)}&sysparm_fields=${fields.join(",")}` +
        "&sysparm_display_value=all&sysparm_exclude_reference_link=true&sysparm_limit=20")
        .then((rows) => {
          relLists[id][l.key] = (rows || []).map((r) => ({ sys_id: l.ref ? v(r, l.ref) : v(r, "sys_id"), number: dv(r, `${pre}number`),
            short_description: dv(r, `${pre}short_description`) || dv(r, `${pre}name`), state: dv(r, `${pre}state`), assigned_to: dv(r, `${pre}assigned_to`),
            created: parseUtc(v(r, `${pre}sys_created_on`)), table: v(r, `${pre}sys_class_name`) || (l.ref === "test" ? "sn_test_management_test" : l.ref ? CFG.table : l.table) }))
            .filter((x) => /^\w+$/.test(x.sys_id));
        })
        .catch((err) => { relLists[id][l.key] = { error: err.message }; });
    }
  };
  const openRecordTab = (table, sysId) => {
    if (/^\w+$/.test(sysId) && /^\w+$/.test(table)) W.open(`/nav_to.do?uri=${encodeURIComponent(`${table}.do?sys_id=${sysId}`)}`, "_blank", "noopener");
  };
  const openStoryTab = (sysId) => openRecordTab(CFG.table, sysId);
  const stateChip = (state) => {
    const st = mk(document, "span", state || ""); st.className = "spm-cv-relstate";
    if (/complete|closed|done|cancel/i.test(state || "")) st.classList.add("spm-cv-reldone");
    if (!state) st.hidden = true;
    return st;
  };
  const ageEl = (ms) => {
    const a = mk(document, "span", ms ? shortAge(ms) : ""); a.className = "spm-cv-relage";
    if (ms) { a.setAttribute("aria-label", `Opened ${fmtDay(ms)}, ${ageText(ms)} ago`); hoverTip(a, () => showListTip(a, `Opened ${fmtDay(ms)}`, [`${ageText(ms)} ago`])); a.tabIndex = -1; }
    return a;
  };
  const relRow = (r, table) => {
    const row = mk(document, "div"); row.className = "spm-cv-relrow"; row.setAttribute("role", "listitem");
    const num = mk(document, "a", r.number || "Open"); num.href = "#"; num.className = "spm-cv-relnum";
    num.setAttribute("aria-label", `Open ${r.number || "it"} in a new tab`);
    num.addEventListener("click", (e) => { e.preventDefault(); openRecordTab(r.table || table, r.sys_id); });
    const sd = mk(document, "span", r.short_description || ""); sd.className = "spm-cv-relsd";
    const who = mk(document, "span", r.assigned_to || "Unassigned"); who.className = "spm-cv-relwho" + (r.assigned_to ? "" : " spm-cv-relnone");
    row.append(num, sd, stateChip(r.state), who, ageEl(r.created));
    return row;
  };
  const drawRelated = (panel, rel, info) => {
    const lists = relLists[info.id] || {};
    const lkey = REL_LISTS.map((l) => { const x = lists[l.key]; return !x ? "…" : x.error ? `e${x.error}` : x.map((r) => r.sys_id + r.state).join(","); }).join("|");
    const key = (!rel || rel.loading ? "loading" : rel.error ? `e|${rel.error}` : `${rel.total}|${(rel.parents || []).map((x) => x.id + x.state).join(",")}|${rel.rows.map((r) => r.sys_id + r.state + r.assigned_to).join(",")}`) + `#${lkey}`;
    if (panel.dataset.key === key) return;
    panel.dataset.key = key;
    const msg = (t) => Object.assign(mk(document, "div", t), { className: "spm-cv-relmsg" });
    // This story's own related lists first (only those with rows, or that can't be read)
    const own = [];
    for (const l of REL_LISTS) {
      const x = lists[l.key];
      if (!x || (Array.isArray(x) && !x.length)) continue;
      const head = mk(document, "div"); head.className = "spm-cv-relhead";
      head.append(mk(document, "span", l.title), mk(document, "span", Array.isArray(x) ? String(x.length) : ""));
      const body = Array.isArray(x) ? Object.assign(mk(document, "div"), { className: "spm-cv-rellist" }) : msg(`Can't be read here (${x.error}).`);
      if (Array.isArray(x)) { body.setAttribute("role", "list"); for (const r of x) body.append(relRow(r, l.table)); }
      const sec = mk(document, "div"); sec.className = "spm-cv-relsec"; sec.dataset.list = l.key; sec.append(head, body);
      own.push(sec);
    }
    const listsDone = REL_LISTS.every((l) => lists[l.key]);
    if (listsDone && !own.length) own.push(msg("No scrum tasks, prerequisite or dependent stories, or tests."));
    if (!rel || rel.loading) return panel.replaceChildren(...own, msg("Loading related stories…"));
    if (rel.error) return panel.replaceChildren(...own, msg(`Couldn't read the related stories (${rel.error}).`));
    if (rel.none) return panel.replaceChildren(...own, msg("This story has no enhancement or epic, so there are no sibling stories to show."));
    // The enhancement (and epic) the stories share: a link to it, its short description, state,
    // assignee and age
    const parents = rel.parents.map((x) => {
      const box = mk(document, "div"); box.className = "spm-cv-parent";
      const top = mk(document, "div"); top.className = "spm-cv-parenttop";
      const kind = mk(document, "span", x.kind === "epic" ? "Epic" : "Enhancement"); kind.className = "spm-cv-parentkind";
      const num = mk(document, "a", `${x.number || "Open"} ↗`); num.href = "#"; num.className = "spm-cv-relnum";
      num.setAttribute("aria-label", `Open ${x.kind} ${x.number} in a new tab`);
      num.addEventListener("click", (e) => { e.preventDefault(); openRecordTab(x.table || (x.kind === "epic" ? "rm_epic" : "rm_enhancement"), x.id); });
      top.append(kind, num, stateChip(x.state), ageEl(x.created));
      const sd = mk(document, "div", x.text || ""); sd.className = "spm-cv-parentsd";
      const who = mk(document, "div", x.who ? `Assigned to ${x.who}` : "Unassigned"); who.className = "spm-cv-parentwho" + (x.who ? "" : " spm-cv-relnone");
      box.append(top, ...(x.text ? [sd] : []), who);
      return box;
    });
    const head = mk(document, "div"); head.className = "spm-cv-relhead";
    const under = rel.parents.length > 1 ? "enhancement or epic" : rel.parents[0].kind;
    head.append(mk(document, "span", rel.rows.length ? `Other stories under this ${under}, newest first` : `No other stories under this ${under}.`),
      ...(rel.rows.length ? [mk(document, "span", rel.total > rel.rows.length ? `${rel.rows.length} of ${rel.total}` : `${rel.total}`)] : []));
    if (rel.total > rel.rows.length) {
      const all = mk(document, "a", "View all ↗"); all.href = "#";
      all.addEventListener("click", (e) => { e.preventDefault(); W.open(`/nav_to.do?uri=${encodeURIComponent(`${CFG.table}_list.do?sysparm_query=${rel.q}`)}`, "_blank", "noopener"); });
      head.append(all);
    }
    const list = mk(document, "div"); list.className = "spm-cv-rellist"; list.setAttribute("role", "list");
    for (const r of rel.rows) {
      const row = mk(document, "div"); row.className = "spm-cv-relrow"; row.setAttribute("role", "listitem");
      const num = mk(document, "a", r.number || ""); num.href = "#"; num.className = "spm-cv-relnum";
      num.setAttribute("aria-label", `Open ${r.number} in a new tab`);
      num.addEventListener("click", (e) => { e.preventDefault(); openStoryTab(r.sys_id); });
      const sd = mk(document, "span", r.short_description || ""); sd.className = "spm-cv-relsd";
      const who = mk(document, "span", r.assigned_to || "Unassigned"); who.className = "spm-cv-relwho" + (r.assigned_to ? "" : " spm-cv-relnone");
      row.append(num, sd, stateChip(r.state), who, ageEl(r.created));
      list.append(row);
    }
    panel.replaceChildren(...own, ...parents, head, ...(rel.rows.length ? [list] : []));
  };
  // ---- Summary tab ---------------------------------------------------------------------------
  // The description and criteria, then the board's own note box, the three newest entries of the
  // board's activity list (with the latest comment added when none of the three is one), then
  // progress tiles: the enhancement and epic (points and stories done, planned through which
  // sprint), the project, the assignee's sprint and the story itself. The long texts are cut to the
  // lines that leave the start of the latest comment in view; "Show all" opens them.
  const progInfo = {};      // query -> { at, busy, data, error }: points and stories by state
  const sprintsOf = {};     // story sys_id -> how many sprints it has been planned in, or null
  let sumOpen = { num: "" };   // the texts opened with "Show all", for the story on screen
  const fetchProgress = (q, withOpen) => {
    const p = progInfo[q] || (progInfo[q] = { at: 0 });
    if (p.busy || Date.now() - p.at < 5 * 60 * 1000) return p;
    p.busy = true; p.at = Date.now();
    const val = (x) => (x && typeof x === "object" ? x.value : x) || "";
    Promise.all([
      api(`/api/now/stats/${CFG.table}?sysparm_query=${encodeURIComponent(q)}&sysparm_count=true&sysparm_sum_fields=${CFG.pointsField}&sysparm_group_by=state&sysparm_display_value=all`),
      withOpen ? api(`/api/now/table/${CFG.table}?sysparm_query=${encodeURIComponent(`${q}^active=true`)}&sysparm_fields=sprint,sprint.short_description,sprint.end_date,${CFG.pointsField}` +
        "&sysparm_exclude_reference_link=true&sysparm_limit=200").catch(() => null) : null
    ]).then(([rows, open]) => {
      const d = { done: { n: 0, p: 0 }, doing: { n: 0, p: 0 }, todo: { n: 0, p: 0 } };
      for (const r of rows || []) {
        const g = (r.groupby_fields || [])[0] || {}, state = g.display_value || "", st = r.stats || {};
        if (CFG.skipStates.test(state)) continue;
        const k = d[CFG.doneStates.test(state) ? "done" : CFG.toDoStates.test(state) ? "todo" : "doing"];
        const s = (st.sum || {})[CFG.pointsField];
        k.n += Number(st.count) || 0; k.p += parseFloat(s && typeof s === "object" ? s.value : s) || 0;
      }
      d.n = d.done.n + d.doing.n + d.todo.n; d.p = d.done.p + d.doing.p + d.todo.p;
      if (open && open.length < 200) {   // past the limit the counts would be wrong, so they're left out
        const planned = open.filter((x) => val(x.sprint)).sort((a, b) => parseUtc(val(b["sprint.end_date"])) - parseUtc(val(a["sprint.end_date"])));
        Object.assign(d, { through: planned.length ? val(planned[0]["sprint.short_description"]) : "", unplanned: open.length - planned.length, unsized: open.filter((x) => !parseFloat(val(x[CFG.pointsField]))).length });
      }
      p.data = d; p.error = "";
    }).catch((err) => { p.error = err.message; }).finally(() => { p.busy = false; });
    return p;
  };
  // From the record history the activity list shows; not kept or not readable: null, and it isn't shown
  const fetchSprintsOf = (id) => {
    if (id in sprintsOf || !/^\w+$/.test(id)) return;
    sprintsOf[id] = null;
    const val = (x) => (x && typeof x === "object" ? x.value : x) || "";
    api(`/api/now/table/sys_history_set?sysparm_query=${encodeURIComponent(`table=${CFG.table}^idIN${id}`)}&sysparm_fields=sys_id&sysparm_limit=5`).then((sets) => {
      const ids = (sets || []).map((s) => val(s.sys_id)).filter((x) => /^\w+$/.test(x));
      return !ids.length ? [] : api(`/api/now/table/sys_history_line?sysparm_query=${encodeURIComponent(`setIN${ids.join(",")}^field=${CFG.sprintField}`)}&sysparm_fields=new&sysparm_limit=100`);
    }).then((rows) => { sprintsOf[id] = new Set((rows || []).map((x) => val(x.new)).filter(Boolean)).size || null; }).catch(() => {});
  };
  // One entry of the board's activity list, as text
  const readEntry = (li) => {
    const rec = li.querySelector(".sn-card-component_records"), when = plainText(li.querySelector(".date-calendar")?.textContent);
    // the board's "9h ago" (written twice in the page, short then long); the date and time without it
    const ago = (/^(.*?(?:ago|now))/i.exec(plainText(li.querySelector(".date-timeago time")?.textContent)) || [])[1] || when;
    const text = rec ? "" : entryText(li.querySelector(".sn-card-component_summary"));
    // a value's parts ("Ready", "was", "Draft") are elements with no space between them
    const cell = (c) => (c.children.length ? [...c.children].map((x) => plainText(entryText(x))).filter(Boolean).join(" ") : plainText(c.textContent));
    const rows = rec ? [...rec.querySelectorAll("li")].map((r) => [...r.querySelectorAll(".sn-widget-list-table-cell")].map(cell)).filter((r) => r[0]) : [];
    return { kind: rec ? "change" : AUTO_NOTE.test(text) ? "auto" : "comment", by: plainText(li.querySelector(".sn-card-component-createdby")?.textContent), when, ago, text, rows };
  };
  // The three newest; when none is a comment, the latest comment as well, however old
  const summaryEntries = (entries, info) => {
    const list = entries.slice(0, 3).map(readEntry);
    if (!list.length || list.some((e) => e.kind === "comment")) return list;
    let last = null;
    for (let i = 3; i < entries.length && !last; i++) { const e = entries[i].querySelector(".sn-card-component_records") ? null : readEntry(entries[i]); if (e && e.kind === "comment") last = e; }
    const nt = info && noteTexts[info.id], ni = info && noteInfo[info.id];   // not in the board's list: the story's own newest note
    if (!last && nt && nt.text && !AUTO_NOTE.test(nt.text)) last = { kind: "comment", by: nt.by, text: nt.text, rows: [], when: "", ago: ni && ni.last ? `${ageText(ni.last)} ago` : "" };
    return last ? [...list, { ...last, older: true }] : list;
  };
  // The note box's hint on Summary; put back on the other tabs
  const noteHint = (stream, text) => {
    const ta = stream.querySelector(".record-inputs textarea");
    if (!ta) return;
    if (text) { if (!("spmHint" in ta.dataset)) ta.dataset.spmHint = ta.placeholder; if (ta.placeholder !== text) ta.placeholder = text; }
    else if ("spmHint" in ta.dataset) { ta.placeholder = ta.dataset.spmHint; delete ta.dataset.spmHint; }
  };
  const openTab = (modal, k) => modal.querySelector(`.spm-cv-tab[data-k='${k}']`)?.click();
  const moreButton = (text, onClick) => {
    const b = mk(document, "button", text); b.type = "button"; b.className = "spm-cv-more";
    b.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); onClick(b); });
    return b;
  };
  const activityRow = (modal, e) => {
    const row = mk(document, "div"); row.className = "spm-cv-act"; row.setAttribute("role", "listitem"); row.dataset.kind = e.kind;
    if (e.kind === "comment") {
      row.classList.add("spm-cv-cmt");
      const head = mk(document, "div"); head.className = "spm-cv-cmthead";
      const ago = mk(document, "span", e.ago); if (e.when && e.when !== e.ago) ago.title = e.when;
      head.append(mk(document, "b", e.by || "Work note"), ago);
      const all = moreButton("Read all", () => openTab(modal, "notes")); all.hidden = true;
      row.append(head, Object.assign(mk(document, "div", e.text), { className: "spm-cv-cmttext" }), all);
      return row;
    }
    const cut = (s, n) => (s.length > n ? `${s.slice(0, n).trimEnd()}…` : s);
    const line = e.kind === "auto" ? e.text : e.rows.slice(0, 2).map(([f, v]) => (v ? `${f}: ${cut(v, 48)}` : `${f} changed`)).join(", ") + (e.rows.length > 2 ? ` and ${e.rows.length - 2} more` : "");
    const what = mk(document, "span", line || "Changed"); what.className = "spm-cv-actwhat";
    const who = mk(document, "span", [e.by, e.ago].filter(Boolean).join(" · ")); who.className = "spm-cv-actwho";
    row.append(what, who);
    hoverTip(what, () => showListTip(what, [e.by, e.when].filter(Boolean).join(", ") || "Change", e.rows.length ? e.rows.map(([f, v]) => cut(v ? `${f}: ${v}` : f, 120)) : [e.text]));
    return row;
  };
  const num1 = (n) => String(Math.round(n * 10) / 10);
  const count = (n, one, many) => `${num1(n)} ${n === 1 ? one : many || `${one}s`}`;
  const statTile = (key, head, name, onOpen) => {
    const t = mk(document, "div"); t.className = "spm-cv-stat"; t.dataset.stat = key;
    t.append(Object.assign(mk(document, "div", head), { className: "spm-cv-sumhead" }));
    if (name) {
      const a = mk(document, "a", name); a.className = "spm-cv-statname"; a.href = "#"; a.title = name;
      a.setAttribute("aria-label", `Open ${name} in a new tab`);
      a.addEventListener("click", (e) => { e.preventDefault(); onOpen(); });
      t.append(a);
    }
    return t;
  };
  const statSub = (t, ...lines) => { for (const l of lines) if (l) t.append(Object.assign(mk(document, "div", l.includes(" · ") ? l.split(" · ").map((x) => x.replace(/ /g, "\u00a0")).join(" · ") : l), { className: "spm-cv-statsub" })); };
  // "227 of 231 points done", the bar (done, in progress, to do) and the stories; in stories when nothing has points
  const statProgress = (t, p) => {
    const d = p.data;
    if (!d) { statSub(t, p.error ? "Couldn't be read here." : "Loading…"); return; }
    if (!d.n) { statSub(t, "No stories yet"); return; }
    const by = d.p ? "p" : "n", total = d[by], share = Math.floor((d.done[by] / total) * 100);
    const main = mk(document, "div"); main.className = "spm-cv-statmain";
    const words = mk(document, "span"); words.append(mk(document, "b", num1(d.done[by])), ` of ${by === "p" ? count(total, "point") : count(total, "story", "stories")} done`);
    main.append(words, mk(document, "span", `${share}%`));
    const bar = mk(document, "div"); bar.className = "spm-cv-statbar"; bar.setAttribute("aria-hidden", "true");
    for (const k of ["done", "doing"]) if (d[k][by]) { const i = mk(document, "i"); i.className = `spm-cv-${k}`; i.style.width = `${(d[k][by] / total) * 100}%`; bar.append(i); }
    t.append(main, bar);
    statSub(t, [by === "p" ? `${num1(d.done.n)} of ${count(d.n, "story", "stories")} done` : "", d.doing.n ? `${num1(d.doing.n)} in progress` : "", d.todo.n ? `${num1(d.todo.n)} to start` : ""].filter(Boolean).join(" · "));
  };
  const drawStats = (info) => {
    const f = (uvData[info.id] || {}).f;
    if (!f) return [];
    const ref = (k) => { const v = uvVal(f[k]); return /^\w+$/.test(v) ? v : ""; };
    const tiles = [], pts = parseFloat(info.points);
    const parents = [["enhancement", "Enhancement"], ["epic", "Epic"]].filter(([k]) => ref(k));
    for (const [k, label] of parents) {
      const p = fetchProgress(`${k}=${ref(k)}`, true), t = statTile(k, label, uvLink(f, k).name || label, () => openRecordTab(UV_TABLES[k], ref(k))), d = p.data;
      statProgress(t, p);
      if (d && d.n && d.unplanned !== undefined) statSub(t, d.through ? `Planned through ${d.through}` : "",
        [d.unplanned ? `${count(d.unplanned, "open story", "open stories")} not in a sprint` : "", d.unsized ? `${num1(d.unsized)} without points` : ""].filter(Boolean).join(" · "));
      tiles.push(t);
    }
    const pid = ref("project");
    if (pid) {
      if (!projInfo[pid] && !projBusy.has(pid)) { projBusy.add(pid); fetchProject(info.id, pid).finally(() => projBusy.delete(pid)); }
      const p = projInfo[pid], t = statTile("project", "Project", uvLink(f, "project").name || "Project", () => openRecordTab(UV_TABLES.project, pid));
      if (!p || p.error) statSub(t, p ? "Couldn't be read here." : "Loading…");
      else {
        const done = parseFloat(p.percent);
        if (Number.isFinite(done)) {
          const main = mk(document, "div"); main.className = "spm-cv-statmain"; const w = mk(document, "span"); w.append(mk(document, "b", `${Math.round(done)}%`), " complete"); main.append(w);
          const bar = mk(document, "div"); bar.className = "spm-cv-statbar"; bar.setAttribute("aria-hidden", "true"); const i = mk(document, "i"); i.style.width = `${Math.max(0, Math.min(100, done))}%`; bar.append(i);
          t.append(main, bar);
        }
        const phase = uvDisp(f.project_phase) || p.phase, left = p.end ? Math.round((new Date(p.end).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5) : 0, over = CFG.doneStates.test(p.state || "");
        statSub(t, [phase ? `Phase: ${phase}` : "", p.status ? `Status: ${p.status}` : ""].filter(Boolean).join(" · "),
          p.end ? `Planned end ${fmtDay(p.end)}${over ? "" : left < 0 ? ` (${ageText(p.end)} ago)` : left === 0 ? " (today)" : ` (in ${count(left, "day")})`}` : "", p.manager ? `Managed by ${p.manager}` : "");
      }
      tiles.push(t);
    }
    if (ref("assigned_to") && ref("sprint")) {
      const p = fetchProgress(`assigned_to=${ref("assigned_to")}^sprint=${ref("sprint")}`), t = statTile("person", `${uvDisp(f.assigned_to)} in ${uvDisp(f.sprint) || "this sprint"}`);
      statProgress(t, p);
      tiles.push(t);
    }
    fetchSprintsOf(info.id);
    const times = sprintsOf[info.id], par = parents[0] && progInfo[`${parents[0][0]}=${ref(parents[0][0])}`], all = par && par.data ? par.data.p : 0;
    const share = pts > 0 && all >= pts ? Math.round((pts / all) * 100) : null;
    if (times > 1 || share !== null) {
      const t = statTile("story", "This story");
      statSub(t, times > 1 ? `Planned in ${times} sprints so far` : "", share !== null ? `${share < 1 ? "Under 1" : share}% of the ${parents[0][1].toLowerCase()}'s points (${num1(pts)} of ${num1(all)})` : "");
      tiles.push(t);
    }
    return tiles;
  };
  const projBusy = new Set();
  const drawSummary = (box, modal, stream, num, info, entries) => {
    let acts = box.querySelector(".spm-cv-acts"), stats = box.querySelector(".spm-cv-stats");
    if (!acts) {
      acts = mk(document, "div"); acts.className = "spm-cv-acts"; acts.setAttribute("role", "list"); acts.setAttribute("aria-label", "Latest activity");
      stats = mk(document, "div"); stats.className = "spm-cv-stats"; stats.setAttribute("role", "group"); stats.setAttribute("aria-label", "Progress");
      box.append(acts, stats);
    }
    const list = summaryEntries(entries, info), key = `${num}|${JSON.stringify(list)}`;
    if (entries.length) noteHint(stream, list.some((e) => e.kind === "comment") ? "What's new? Add an update…" : "Add the first update…");
    if (acts.dataset.key !== key) {
      acts.dataset.key = key;
      acts.replaceChildren(...list.flatMap((e) => {
        const row = activityRow(modal, e);
        if (!e.older) return [row];
        const head = Object.assign(mk(document, "div", "Latest comment"), { className: "spm-cv-sumhead" }); head.setAttribute("role", "presentation");
        return [head, row];
      }));
    }
    for (const c of acts.querySelectorAll(".spm-cv-cmttext")) { const whole = c.scrollHeight <= c.clientHeight + 1; if (c.nextElementSibling.hidden !== whole) c.nextElementSibling.hidden = whole; }
    if (info && info.id) {
      if (!uvData[info.id]) fetchDetails(info.id);   // with Story details off, nothing else reads them
      const tiles = drawStats(info), now = tiles.map((t) => t.outerHTML).join("");
      if (stats._spmKey !== now) { stats._spmKey = now; stats.replaceChildren(...tiles); }
      stats.hidden = !tiles.length;
    }
  };
  // Cut the description and the criteria to the lines that leave the start of the latest comment (its
  // name and first line or two) in view, each at least one line and at most eight.
  const SUM_MAX = 8, SUM_PEEK = 56;
  const fitSummary = (modal, box, desc, num) => {
    if (sumOpen.num !== num) sumOpen = { num };
    // The board cuts a long description itself, behind its own "Show more...": opened once, so there is one way to open it
    const native = desc && desc.querySelector("a.btn-link");
    if (native && /more/i.test(native.textContent) && box.dataset.whole !== num) { box.dataset.whole = num; native.click(); }
    const scroller = (() => { for (let e = desc; e && e !== modal; e = e.parentElement) if (/auto|scroll/.test(getComputedStyle(e).overflowY)) return e; return modal; })();
    const texts = [];
    const crit = modal.querySelector(".spm-uv-crit:not([hidden])");
    for (const [k, el, host] of [["desc", desc && desc.querySelector(".sn-focus-textarea-value"), desc], ["crit", crit && crit.querySelector(".spm-uv-val:not(.spm-uv-empty) > span"), crit && crit.querySelector(".spm-uv-gh")]]) {
      if (!el || !host || !el.getClientRects().length) continue;   // empty, or being edited
      let more = host.querySelector(":scope > .spm-cv-more");
      if (!more) { more = moreButton("Show all", () => { sumOpen[k] = !sumOpen[k]; box.dataset.fit = ""; cardView(); }); more.hidden = true; host.append(more); }
      texts.push({ k, el, more });
    }
    const aim = box.querySelector(".spm-cv-cmt") || box.querySelector(".spm-cv-act") || modal.querySelector(".record-inputs");
    if (!aim) return;
    const from = scroller === modal ? 0 : scroller.getBoundingClientRect().top;
    const at = () => Math.round(aim.getBoundingClientRect().top - from + scroller.scrollTop);
    const room = Math.min(scroller.clientHeight, innerHeight - Math.max(0, from));
    const key = () => [num, room, at(), aim.className, texts.map((x) => `${x.k}${x.el.textContent.length}/${x.el.clientWidth}/${sumOpen[x.k] ? 1 : 0}`).join()].join("|");
    if (box.dataset.fit === key()) return;
    if (box.dataset.fit && modal.querySelector(".record-inputs textarea:focus")) return;   // nothing moves while a comment is being typed
    for (const x of texts) {
      x.el.classList.remove("spm-cv-clamp"); x.el.style.removeProperty("-webkit-line-clamp");
      const cs = getComputedStyle(x.el); x.lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.4;
      x.all = Math.max(1, Math.round((x.el.scrollHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)) / x.lh));
      x.n = sumOpen[x.k] ? x.all : 1;
    }
    const set = (x) => { const cut = x.n < x.all; x.el.classList.toggle("spm-cv-clamp", cut); cut ? x.el.style.setProperty("-webkit-line-clamp", String(x.n)) : x.el.style.removeProperty("-webkit-line-clamp"); };
    texts.forEach(set);
    let left = room - at() - Math.min(aim.offsetHeight, SUM_PEEK) - 4;
    for (;;) {   // a line at a time, to the shorter of the two
      const x = texts.filter((t) => !sumOpen[t.k] && t.n < Math.min(t.all, SUM_MAX) && t.lh <= left).sort((a, b) => a.n - b.n)[0];
      if (!x) break;
      x.n++; left -= x.lh;
    }
    for (const x of texts) {
      set(x);
      x.more.hidden = !sumOpen[x.k] && x.n >= x.all;
      x.more.textContent = sumOpen[x.k] ? "Show less" : "Show all";
      x.more.setAttribute("aria-expanded", String(!!sumOpen[x.k]));
      x.more.setAttribute("aria-label", `${x.more.textContent} of the ${x.k === "desc" ? "description" : "acceptance criteria"}`);
    }
    const d = texts.find((x) => x.k === "desc"), line = modal.querySelector(".spm-cv-tabs");   // "Show all" ends where the tabs' line does
    if (d && !d.more.hidden && line) { d.more.style.marginRight = ""; const by = d.more.getBoundingClientRect().right - line.getBoundingClientRect().right; if (by > 0.5) d.more.style.marginRight = `${by}px`; }
    box.dataset.fit = key();
  };
  const summaryOff = (modal) => {
    modal.querySelectorAll(".spm-cv-clamp").forEach((e) => { e.classList.remove("spm-cv-clamp"); e.style.removeProperty("-webkit-line-clamp"); });
    modal.querySelectorAll(".spm-cv-more").forEach((e) => e.remove());
    modal.querySelectorAll(".sn-stream").forEach((s) => noteHint(s, ""));
  };
  // The board keeps a closed card view in the page, so only an open one counts
  // (looked up by class name: the browser keeps that list, so asking twice a second costs nothing)
  const openCardView = () => [...document.getElementsByClassName("vtb-card-details-modal")].find((m) => m.matches(".in, [style*='block']")) || null;
  // Back to the board's own card view
  const cardViewOff = (modal) => {
    modal.querySelectorAll(".spm-cv-facts, .spm-cv-tabs, .spm-cv-empty, .spm-cv-relpanel, .spm-cv-sum, .spm-uv-side, .spm-uv-panels, .spm-uv-crit, .spm-uv-ttl, .spm-uv-said").forEach((n) => n.remove());
    summaryOff(modal);
    modal.classList.remove("spm-uv-on", "spm-uv-titled", "spm-uv-native", "spm-cv-tabbed", "spm-cv-story");
    modal.querySelectorAll(".sn-stream").forEach((st) => st.classList.remove("spm-cv-notes", "spm-cv-changes", "spm-cv-rel"));
  };
  CLEANUPS.cardView = () => document.querySelectorAll(".vtb-card-details-modal").forEach((m) => {
    m.classList.remove("spm-cv-on");   // first: this alone brings the board's own view back
    m.querySelectorAll(".spm-cv-mode").forEach((n) => n.remove());
    cardViewOff(m);
  });
  const cardView = () => {
    const modal = openCardView();
    for (const c of ["spm-cv-facts", "spm-cv-tabs", "spm-cv-empty"]) for (const n of [...document.getElementsByClassName(c)]) if (!modal || !modal.contains(n)) n.remove();
    const openNum = modal ? squash(modal.querySelector(".modal-title a")?.textContent) : "";
    if (openNum !== ckStarted) ckStarted = "";
    modal?.classList.toggle("spm-ck-new", !!ckStarted);
    if (!modal) { if (cvNotesFor && cvNotesFor.seen) cvNotesFor = null; return; }
    // All fields / Board card: a switch in the top bar, both views named, beside the board's arrows
    const on = settings().cvOn !== false;
    const hdr = modal.querySelector(".modal-header");
    if (hdr && !agStory) {
      let sw = hdr.querySelector(":scope > .spm-cv-mode");
      if (!sw) {
        sw = mk(document, "div"); sw.className = "spm-ui spm-cv-mode"; sw.setAttribute("role", "group"); sw.setAttribute("aria-label", "Card view"); stopCardEvents(sw);
        for (const [val, label, tip] of [[true, "All fields", "Every story field, editable here"], [false, "Board card", "The board's own card: work notes, assignee, labels and due date"]]) {
          const b = mk(document, "button", label); b.type = "button"; b.title = tip; b.dataset.on = String(val); sw.append(b);
          b.addEventListener("click", (e) => { e.preventDefault(); if ((settings().cvOn !== false) !== val) { setSetting("cvOn", val); hideNoteTip(); cardView(); } }); }
        const nav = hdr.querySelector(".vtb-card-details-swap-btn-group"); nav ? nav.after(sw) : hdr.prepend(sw);
      }
      sw.querySelectorAll("button").forEach((b) => { const v = String(b.dataset.on === String(on)); if (b.getAttribute("aria-pressed") !== v) b.setAttribute("aria-pressed", v); });
    }
    modal.classList.toggle("spm-cv-on", on);
    if (!on) { cardViewOff(modal); return; }
    const link = modal.querySelector("header .modal-title a, .modal-header .modal-title a");
    const num = link ? link.textContent.trim() : "";
    if (!NUM_RE.test(num)) { if (link) warnOnce("cv-number", "The card view's header doesn't show the story number; the key facts strip is left off"); }
    const info = NUM_RE.test(num) ? cardInfo[num] : null;
    // Opened from a card's add-checklist icon: switch the side panel to its Checklist tab and put the
    // cursor in "Add Item" (the board's own controls, clicked once)
    if (wantChecklist && Date.now() - wantChecklist.at > 8000) wantChecklist = null;
    // With the story details, the side column's own Checklist (wait until it's read), which also starts
    // one; if it can't be read, the board's panel
    let waitCk = false;
    if (wantChecklist && wantChecklist.num === num && settings().cvDetails !== false && info && inStory("check")) {
      if (!(info.id in checkInfo)) waitCk = !checksOff;
      else {
        const ours = modal.querySelector(".spm-uv-ckadd input");
        if (!ours) waitCk = true;
        else { leaveNative(modal); if (wantChecklist.add) ours.focus(); else ours.closest(".spm-uv-grp")?.scrollIntoView({ block: "nearest" }); wantChecklist = null; }
      }
    }
    if (agStory && !waitCk) wantChecklist = null;   // the board's own panel isn't here
    if (!waitCk && wantChecklist && wantChecklist.num === num) {
      if (settings().cvDetails !== false) modal.classList.add("spm-uv-native");
      const btn = modal.querySelector("#checklist-view, .sn-navhub-btn[aria-label='Checklist']");
      if (btn) {
        if (!btn.classList.contains("state-active")) btn.click();
        const add = modal.querySelector(".aside-checklist .add-item-placeholder .checklist-item-span, .aside-checklist .add-item-placeholder");
        if (!wantChecklist.add && modal.querySelector(".aside-checklist")) wantChecklist = null;   // just the tab
        else if (add) { add.click(); modal.querySelector(".aside-checklist input.checklist_item_name")?.focus(); wantChecklist = null; }
        else if (btn.classList.contains("state-active") && Date.now() - wantChecklist.at > 2500) wantChecklist = null;
      }
    }
    // The title in the top bar, next to the number (click to edit); the separate title block hidden
    const titleBox = modal.querySelector(".modal-header .modal-title");
    let ttl = modal.querySelector(".spm-uv-ttl");
    const td = info && uvData[info.id] && uvData[info.id].f;
    if (settings().cvDetails === false || !info || !titleBox || !td || !("short_description" in td)) ttl?.remove();
    else {
      if (!ttl || ttl.dataset.num !== num) { ttl?.remove(); ttl = mk(document, "span"); ttl.className = "spm-ui spm-uv-ttl"; ttl.dataset.num = num; stopCardEvents(ttl);
        for (const ev of ["keydown", "keyup", "keypress"]) ttl.addEventListener(ev, (e) => e.stopPropagation()); }
      if (ttl.parentElement !== titleBox) titleBox.append(ttl);
      const cur = { v: uvVal(td.short_description), d: uvDisp(td.short_description) };
      if (!ttl.querySelector(".spm-uv-editor") && ttl.dataset.key !== cur.v) {
        ttl.dataset.key = cur.v;
        const val = mk(document, "button", cur.v || "Add a title"); val.type = "button"; val.className = "spm-uv-val spm-uv-ttlval";
        val.setAttribute("aria-label", `Title: ${cur.v}. Edit`);
        val.addEventListener("click", (e) => { e.preventDefault(); openEditor(ttl, num, info, "short_description", "Title", "line", cur); });
        ttl.replaceChildren(val);
      }
    }
    modal.classList.toggle("spm-uv-titled", !!(ttl && ttl.isConnected));
    // Key facts
    const header = modal.querySelector(".modal-header");
    let facts = modal.querySelector(".spm-cv-facts");
    if (settings().cvFacts === false || !info || !header) facts?.remove();
    else {
      if (!facts || facts.dataset.num !== num) {
        facts?.remove();
        facts = mk(document, "div");
        facts.className = "spm-ui spm-cv-facts";
        facts.dataset.num = num;
        facts.setAttribute("role", "group");
        facts.setAttribute("aria-label", "Key facts");
      }
      if (facts.previousElementSibling !== header) header.after(facts);
      const st = stepFacts(info);
      const pv = parseFloat(info.points), share = Number.isFinite(pv) && pv > 0 ? Math.round((pv / capacity()) * 100) : null;
      const ckOn = inStory("check");
      if (ckOn && !(info.id in checkInfo)) fetchChecklists([info.id]);
      // the board's own checklist panel is open: what is started or changed there shows here too
      else if (ckOn && Date.now() - checksAt > 4000 && modal.querySelector(".aside-checklist")?.getClientRects().length) fetchChecklists([info.id]);
      const items = checkInfo[info.id] || [], ckDone = items.filter((i) => i.done).length;
      const ckKey = info.id in checkInfo ? items.map((i) => `${i.done ? 1 : 0}${i.name}`).join("\u0001") : "?";
      const proj = inStory("project") ? (info.projectText || "").trim() : "";
      const nk = noteInfo[info.id] ? `${noteInfo[info.id].count}/${noteInfo[info.id].last}/${(noteTexts[info.id] || {}).by || ""}` : "";
      const key = [settings().cvDetails, info.stateLabel, st.text, st.due, info.points, share, info.assigneeName, info.sprint, info.sprintLabel, ckKey, proj, ckOn, nk, info.created].join("|");
      if (facts.dataset.key !== key && !facts.querySelector(".spm-uv-editor")) {   // never redraw under an open editor
        facts.dataset.key = key;
        const fact = (label, ...value) => { const f = mk(document, "div"); f.className = "spm-cv-fact";
          const v = mk(document, "div"); v.className = "spm-cv-fv"; v.append(...value);
          f.append(Object.assign(mk(document, "div", label), { className: "spm-cv-fl" }), v); return f; };
        const parts = [];
        const stateEl = Object.assign(mk(document, "span", info.stateLabel || "—"), { className: "spm-sk-status" });
        const stepEl = mk(document, "span");
        if (st.text) {
          stepEl.className = "spm-sk-step" + (st.due ? " spm-sk-due" : "");
          if (st.kind === "step") stepEl.append(clockIcon());
          stepEl.append(mk(document, "span", st.kind === "step" ? `${st.text} in this step` : st.text));
          if (st.tip) { hoverTip(stepEl, () => showListTip(stepEl, st.tip.head, st.tip.lines)); stepEl.setAttribute("aria-label", `${st.tip.head}, ${st.tip.lines.join(", ")}`); }
        }
        parts.push(fact("State", stateEl, ...(st.text ? [stepEl] : [])));
        if (inStory("points")) {
          const pts = mk(document, "span"); pts.className = "spm-cv-pts"; pts.dataset.noBar = "1"; pts.tabIndex = 0;
          pts.setAttribute("aria-label", `Points: ${info.points || "none"}. Double-click or press Enter to edit`);
          setPill(pts, info.points);
          stopCardEvents(pts);
          pts.addEventListener("dblclick", (e) => { e.preventDefault(); editPoints(num, pts); });
          pts.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); editPoints(num, pts); } });
          hoverTip(pts, () => showListTip(pts, "Points", ["Double-click to edit"]));
          pts.tabIndex = 0;
          parts.push(fact("Points", pts, ...(share !== null ? [Object.assign(mk(document, "small", settings().cvDetails !== false ? `${share}%` : `${share}% of the sprint`), { title: "" })] : [])));
        }
        const withDetails = settings().cvDetails !== false;   // the details column shows the assignee and project
        if (!withDetails) parts.push(fact("Assigned to", mk(document, "span", info.assigneeName || "—")));
        const cell = mk(document, "div"); cell.className = "spm-uv-cell";
        const sv = mk(document, "button"); sv.type = "button"; sv.className = "spm-uv-val"; sv.setAttribute("aria-label", `Sprint: ${info.sprintLabel || "empty"}. Edit`);
        sv.append(Object.assign(mk(document, "span", info.sprintLabel || "Add"), { className: info.sprintLabel ? "" : "spm-uv-empty" }), Object.assign(mk(document, "span", "✎"), { className: "spm-uv-pen" }));
        sv.addEventListener("click", (e) => { e.preventDefault(); hideNoteTip(); openEditor(cell, num, info, CFG.sprintField, "Sprint", "ref", { v: info.sprint || "", d: info.sprintLabel || "" }); });
        hoverTip(sv, () => { const f = (uvData[info.id] || {}).f, l = f && uvVal(f.sprint) === info.sprint && info.sprint ? uvLink(f, "sprint") : null;   // as the side column's
          if (l) showListTip(sv, l.name, l.lines); });
        cell.append(sv);
        parts.push(fact("Sprint", cell));
        // Checklist: progress, its items on hover, a click goes to it; none yet: the cards' add icon
        if (ckOn && items.length) {
          const tip = checklistTip(items, ckDone, items.length);
          const go = mk(document, "button"); go.type = "button"; go.className = "spm-cv-ck"; go.setAttribute("aria-label", `${tip.head}. Go to the checklist`);
          const bar = mk(document, "div"); bar.className = "spm-cv-bar"; bar.append(mk(document, "i", "", `width:${Math.round((100 * ckDone) / items.length)}%`));
          go.append(mk(document, "span", `${ckDone} of ${items.length}`), bar);
          hoverTip(go, () => showListTip(go, tip.head, tip.lines));
          go.addEventListener("click", (e) => { e.preventDefault(); goToChecklist(modal, num, false); });
          parts.push(fact("Checklist", go));
        } else if (ckOn && info.id in checkInfo && !agStory) {
          const add = mk(document, "button"); add.type = "button"; add.className = "spm-cv-addck"; add.setAttribute("aria-label", "Add a checklist");
          add.append(checklistPlusIcon());
          hoverTip(add, () => showListTip(add, "Add a checklist", ["Type its first item"]));
          add.addEventListener("click", (e) => { e.preventDefault(); goToChecklist(modal, num, true); });
          parts.push(fact("Checklist", add));
        }
        const ni = noteInfo[info.id], nt = noteTexts[info.id], nd = ni && ni.count ? daysSince(ni.last) : null;
        if (ni) {
          const v = mk(document, "span", ni.count ? (nd === 0 ? "today" : `${nd} day${nd === 1 ? "" : "s"}`) : "none yet");
          if (ni.count && nd !== null && nd >= CFG.nudgeNoteDays && !CFG.notesNotExpected.test(info.stateLabel || "")) v.className = "spm-cv-due";
          const lf = fact("Last note", v);
          if (nt && nt.by && ni.count) { const tipEl = lf.querySelector(".spm-cv-fv"); hoverTip(tipEl, () => showListTip(tipEl, "Last work note", [`${nt.by}, ${ni.last ? fmtDay(ni.last) : ""}`])); }
          parts.push(lf);
        }
        if (info.created) { const af = fact("Story age", mk(document, "span", ageText(info.created))); const ae = af.querySelector(".spm-cv-fv");
          hoverTip(ae, () => showListTip(ae, "Story opened", [fmtDay(info.created)])); parts.push(af); }
        if (proj && !withDetails) {
          const p = mk(document, "span", proj); p.className = "spm-cv-proj"; p.setAttribute("role", "link");
          hoverTip(p, () => showProjectTip(p, num));
          p.addEventListener("click", (e) => { e.preventDefault(); hideNoteTip(); openProject(num); });
          p.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); openProject(num); } });
          parts.push(fact("Project", p));
        }
        facts.replaceChildren(...parts);
      }
    }
    // Story details: the fields in the side column, acceptance criteria under the description
    const aside = modal.querySelector(".sn-aside-wrapper");
    let side = modal.querySelector(".spm-uv-side"), crit = modal.querySelector(".spm-uv-crit");
    modal.classList.toggle("spm-uv-on", settings().cvDetails !== false && !!info && !!aside);
    if (settings().cvDetails === false || !info || !aside) { side?.remove(); crit?.remove(); modal.querySelector(".spm-uv-panels")?.remove(); modal.classList.remove("spm-uv-native"); }
    else {
      if (!uvData[info.id] || (side && side.dataset.num !== num)) { if (!uvData[info.id] || !uvData[info.id].loading) fetchDetails(info.id); }
      if (!side || side.dataset.num !== num) { side?.remove(); side = mk(document, "div"); side.className = "spm-ui spm-uv-side"; side.dataset.num = num; stopCardEvents(side); }
      if (aside.firstElementChild !== side) aside.prepend(side);
      drawDetails(side, num, info);
      drawPanels(side, modal, num, info);
      uvPlace(aside); uvTabOrder(aside);
      const after = modal.querySelector(".vtb-card-details-description") || modal.querySelector(".vtb-card-details-title");
      if (after) {
        if (!crit || crit.dataset.num !== num) { crit?.remove(); crit = mk(document, "div"); crit.className = "spm-ui spm-uv-crit"; crit.dataset.num = num; stopCardEvents(crit); }
        if (after.nextElementSibling !== crit) after.after(crit);
        drawCriteria(crit, num, info);
      }
    }
    // Tabs: summary, work notes, field changes, related
    const stream = modal.querySelector(".vtb-card-details-stream .sn-stream, .sn-stream");
    let tabs = modal.querySelector(".spm-cv-tabs");
    if (!stream || settings().cvSplit === false) {
      tabs?.remove();
      modal.querySelectorAll(".spm-cv-empty, .spm-cv-relpanel, .spm-cv-sum").forEach((n) => n.remove());
      summaryOff(modal);
      modal.classList.remove("spm-cv-tabbed", "spm-cv-story");
      stream?.classList.remove("spm-cv-notes", "spm-cv-changes", "spm-cv-rel");
      return;
    }
    const entries = [...stream.querySelectorAll("li.h-card")];
    const noteEntries = entries.filter((e) => !e.querySelector(".sn-card-component_records"));
    const notes = noteEntries.length, changes = entries.length - notes;
    const desc = modal.querySelector(".vtb-card-details-description");
    if (cvNotesFor && num) { if (cvNotesFor.num === num) cvNotesFor.seen = true; else cvNotesFor = null; }   // moved on to another story
    const tab = cvNotesFor ? "notes" : cvTab === "story" && !desc ? "notes" : cvTab;
    if (!tabs) {
      tabs = mk(document, "div");
      tabs.className = "spm-ui spm-cv-tabs";
      tabs.setAttribute("role", "group");
      tabs.setAttribute("aria-label", "Story");
      for (const [k, label] of [["story", "Summary"], ["notes", "Work notes"], ["changes", "Field changes"], ["related", "Related"]]) {
        const b = mk(document, "button"); b.type = "button"; b.className = "spm-cv-tab"; b.dataset.k = k;
        b.append(mk(document, "span", label), Object.assign(mk(document, "span"), { className: "spm-cv-count" }));
        b.addEventListener("click", (e) => { e.preventDefault(); hideNoteTip(); cvTab = k; cvNotesFor = null; tabs.dataset.key = ""; cardView(); });
        hoverTip(b, () => { if (b._spmDot) showListTip(b, b._spmDot.head, [b._spmDot.line]); });
        tabs.append(b);
      }
    }
    // above the description, which shows on Summary; the box to write a note shows on Summary and Work notes
    if (desc ? tabs.nextElementSibling !== desc : stream.firstElementChild !== tabs) desc ? desc.before(tabs) : stream.prepend(tabs);
    modal.classList.add("spm-cv-tabbed");
    modal.classList.toggle("spm-cv-story", tab === "story");
    let empty = stream.querySelector(".spm-cv-empty");
    if (!empty) {
      empty = Object.assign(mk(document, "div"), { className: "spm-ui spm-cv-empty", hidden: true });
      const box = stream.querySelector(":scope > .record-inputs-pad") || stream.querySelector(":scope > .record-inputs");
      box ? box.after(empty) : stream.prepend(empty);
      tabs.dataset.key = "";
    }
    // underlined in the colour of the side panel's own active tab (the page's theme)
    const active = modal.querySelector(".sn-navhub-btn.state-active");
    const accent = active ? getComputedStyle(active).color : "";
    if (accent && tabs.style.getPropertyValue("--spm-cv-accent") !== accent) tabs.style.setProperty("--spm-cv-accent", accent);
    if (accent && modal.style.getPropertyValue("--spm-cv-accent") !== accent) modal.style.setProperty("--spm-cv-accent", accent);   // the whole view (Post, links)
    stream.classList.toggle("spm-cv-notes", tab === "notes");
    stream.classList.toggle("spm-cv-changes", tab === "changes");
    stream.classList.toggle("spm-cv-rel", tab === "related");
    // Related: other stories under the same enhancement or epic, read when the tab is opened
    const rel = info && info.id ? relatedInfo[info.id] : null;
    if (tab === "related" && info && info.id && !rel) fetchRelated(info);
    if (tab === "related" && info && info.id) fetchRelLists(info.id);
    let panel = stream.querySelector(":scope > .spm-cv-relpanel");
    if (tab !== "related") panel?.remove();
    else {
      if (!panel) { panel = mk(document, "div"); panel.className = "spm-ui spm-cv-relpanel"; stopCardEvents(panel); }
      if (!panel.isConnected) tabs.parentElement === stream ? tabs.after(panel) : stream.prepend(panel);
      if (accent && panel.style.getPropertyValue("--spm-cv-accent") !== accent) panel.style.setProperty("--spm-cv-accent", accent);
      drawRelated(panel, rel, info);
    }
    let sum = stream.querySelector(":scope > .spm-cv-sum");
    if (tab !== "story") { sum?.remove(); noteHint(stream, ""); }
    else {
      if (!sum) { sum = mk(document, "div"); sum.className = "spm-ui spm-cv-sum"; stopCardEvents(sum); empty.after(sum); }
      if (accent && sum.style.getPropertyValue("--spm-cv-accent") !== accent) sum.style.setProperty("--spm-cv-accent", accent);
      drawSummary(sum, modal, stream, num, info, entries);
      fitSummary(modal, sum, desc, num);
    }
    const rl = info && relLists[info.id];
    const listCount = rl ? REL_LISTS.reduce((n, l) => n + (Array.isArray(rl[l.key]) ? rl[l.key].length : 0), 0) : 0;
    const relCount = rel && (rel.rows || rel.none) ? String((rel.total || 0) + listCount) : "";
    // The board's other styles don't count the notes, and a note just posted isn't counted yet: read this story's
    const before = Number(tabs.dataset.notes), same = tabs.dataset.num === num;
    if (info && (!noteInfo[info.id] ? !settings().sketchCards || shown("note") === "off" : same && tabs.dataset.loaded && notes > before)) fetchNotes([info.id]);
    Object.assign(tabs.dataset, { num, notes: String(notes), loaded: entries.length ? "1" : "" });
    const dots = { story: storyDot(info), notes: notesDot(info, noteEntries) };
    const key = `${tab}|${notes}|${changes}|${relCount}|${!!desc}|${JSON.stringify(dots)}`;
    if (tabs.dataset.key !== key) {
      tabs.dataset.key = key;
      for (const b of tabs.querySelectorAll(".spm-cv-tab")) {
        b.querySelector(".spm-cv-count").textContent = b.dataset.k === "notes" ? String(notes) : b.dataset.k === "changes" ? String(changes) : b.dataset.k === "related" ? relCount : "";
        if (b.dataset.k === "story") { b.hidden = !desc; }
        const dot = b._spmDot = dots[b.dataset.k] || null;
        b.querySelector(".spm-dot")?.remove();
        if (dot) {
          const d = mk(document, "span"); d.className = "spm-dot"; d.dataset.tone = dot.tone;
          d.append(Object.assign(mk(document, "span", ` ${dot.head}: ${dot.line}`), { className: "spm-visually-hidden" }));
          b.append(d);
        }
        b.setAttribute("aria-pressed", String(b.dataset.k === tab));
      }
      const none = tab === "notes" ? notes === 0 : tab === "changes" ? changes === 0 : false;
      empty.hidden = !none || !entries.length;
      empty.textContent = tab === "notes" ? "No work notes yet. Write the first one above." : "No field changes.";
    }
  };
  // ---- Checklist drawer (Quiet / Metric rail) --------------------------------------------------
  // Clicking the checklist bar opens a drawer at the bottom of the card, in the card's own flow
  // (the cards below move down; nothing is laid over the board). Each item has a checkbox: one click
  // saves that item (optimistic, put back if the save fails). Adding, renaming, removing and
  // reordering stay on the story form, one click away.
  // The checklist's tooltip, on the cards and in the key facts strip: how many are done, then each item
  const checklistTip = (list, done, total) => ({ head: done === total ? `Checklist complete (${total} of ${total})` : `Checklist: ${done} of ${total} done`,
    lines: list.map((it, i) => `${it.done ? "✓" : "☐"} ${it.name || `Item ${i + 1}`}`) });
  const checklistPlusIcon = () => {
    const NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg");
    svg.setAttribute("width", "15"); svg.setAttribute("height", "13"); svg.setAttribute("viewBox", "0 0 17 14"); svg.setAttribute("aria-hidden", "true");
    for (const dd of ["M1.5 2.5l1.2 1.2 2-2.2", "M1.5 8l1.2 1.2 2-2.2", "M7 3h5M7 8.5h3", "M13.5 8.5v5M11 11h5"]) {
      const p = document.createElementNS(NS, "path"); p.setAttribute("d", dd); p.setAttribute("fill", "none"); p.setAttribute("stroke", "currentColor");
      p.setAttribute("stroke-width", "1.4"); p.setAttribute("stroke-linecap", "round"); p.setAttribute("stroke-linejoin", "round"); svg.append(p);
    }
    return svg;
  };
  // The board's own ticked box
  const checkedIcon = () => {
    const svg = document.createElementNS(NS_SVG, "svg");
    svg.setAttribute("width", "12"); svg.setAttribute("height", "12"); svg.setAttribute("viewBox", "0 0 14 14"); svg.setAttribute("aria-hidden", "true");
    for (const d of ["M12.5 6.5v6h-11v-11h8", "M4 6.5l2.5 2.5 6-7"]) {
      const p = document.createElementNS(NS_SVG, "path"); p.setAttribute("d", d);
      for (const [k, v] of [["fill", "none"], ["stroke", "currentColor"], ["stroke-width", "1.5"], ["stroke-linecap", "round"], ["stroke-linejoin", "round"]]) p.setAttribute(k, v);
      svg.append(p);
    }
    return svg;
  };
  const CK_OPENER = ".spm-sk-prog, .spm-ck-text, .spm-cx[data-k='check']";   // the checklist bar, its text, or its circle
  const toggleDrawer = (card, leaf, num) => {
    const open = card.querySelector(".spm-sk-ckdrawer");
    if (open) { open.remove(); const opener = card.querySelector(CK_OPENER); opener?.setAttribute("aria-expanded", "false"); opener?.focus(); return; }
    const meta = card.querySelector(".vtb-card-component-meta-wrapper");
    if (!meta) return;
    const dr = mk(document, "div");
    dr.className = "spm-ui spm-sk-ckdrawer";
    dr.dataset.num = num;
    stopCardEvents(dr);
    for (const ev of ["keydown", "keyup", "keypress"]) dr.addEventListener(ev, (e) => e.stopPropagation());
    dr.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); toggleDrawer(card, leaf, num); } });
    const head = mk(document, "div"); head.className = "spm-sk-ckhead";
    const close = mk(document, "button", "×"); close.type = "button"; close.className = "spm-sk-ckclose"; close.setAttribute("aria-label", "Close the checklist");
    close.addEventListener("click", (e) => { e.preventDefault(); toggleDrawer(card, leaf, num); });
    head.append(mk(document, "span", "Checklist"), mk(document, "span", "", "font-weight:400"), close);
    const list = mk(document, "div"); list.className = "spm-sk-cklist"; list.setAttribute("role", "group"); list.setAttribute("aria-label", "Checklist");
    const err = mk(document, "div"); err.className = "spm-sk-ckerr"; err.hidden = true;
    const foot = mk(document, "div"); foot.className = "spm-sk-ckfoot";
    const edit = mk(document, "a", "Add, rename or reorder in the card view"); edit.href = "#";
    edit.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); toggleDrawer(card, leaf, num); openChecklistView(card, num, false); });
    foot.append(edit);
    dr.append(head, list, err, foot);
    meta.after(dr);
    card.querySelector(CK_OPENER)?.setAttribute("aria-expanded", "true");
    const info = cardInfo[num];
    if (info && info.id && !(checkInfo[info.id] && checkInfo[info.id].some((i) => i.id))) fetchChecklists([info.id]);   // ids for saving
    drawerFill(card, num, info, null, true);
    setTimeout(() => dr.querySelector("input:not(:disabled)")?.focus(), 0);
  };
  const drawerFill = (card, num, info, ckState, force) => {
    const dr = card.querySelector(".spm-sk-ckdrawer");
    if (!dr || !info) return;
    const meta = card.querySelector(".vtb-card-component-meta-wrapper");
    if (meta && dr.previousElementSibling !== meta) meta.after(dr);
    const items = checkInfo[info.id] || [];
    const key = items.map((i) => `${i.id}:${i.done ? 1 : 0}${checkSaving.has(i.id) ? "s" : ""}:${i.name}`).join("\u0001") + `|${checksOff}`;
    if (!force && dr.dataset.key === key) return;
    dr.dataset.key = key;
    const list = dr.querySelector(".spm-sk-cklist"), count = dr.querySelector(".spm-sk-ckhead > span:nth-child(2)");
    const done = items.filter((i) => i.done).length;
    count.textContent = items.length ? `${done} of ${items.length}` : "";
    if (!items.length) {
      list.replaceChildren(mk(document, "div", checksOff ? "The checklist items can't be read here; open the story to see them." : "Loading…",
        "color:color-mix(in srgb, currentColor 55%, transparent);padding:3px 0"));
      return;
    }
    const focused = document.activeElement && dr.contains(document.activeElement) ? document.activeElement.dataset.item : "";
    list.replaceChildren(...items.map((it, i) => {
      const row = mk(document, "label"); row.className = "spm-sk-ckrow" + (it.done ? " spm-sk-ckdone" : "");
      const box = mk(document, "input"); box.type = "checkbox"; box.checked = it.done; box.dataset.item = it.id || `n${i}`;
      if (checkSaving.has(it.id)) { box.disabled = true; row.classList.add("spm-sk-ckbusy"); }
      if (!it.id) { box.disabled = true; row.title = "This item can't be changed here; open the story"; }
      const name = mk(document, "span", it.name || `Item ${i + 1}`);
      row.append(box, name);
      box.addEventListener("change", () => {
        const want = box.checked, err = dr.querySelector(".spm-sk-ckerr");
        err.hidden = true;
        it.done = want; checkEdited[info.id] = Date.now();
        row.classList.toggle("spm-sk-ckdone", want); row.classList.add("spm-sk-ckbusy"); box.disabled = true;
        const refresh = () => { const c = card.querySelector(".spm-sk-check"); if (c) c.dataset.key = ""; dr.dataset.key = ""; };
        refresh();
        setCheckItem(it.id, want).then(() => {
          logEvent(`${num} checklist item ${want ? "checked" : "unchecked"} from the card`);
        }).catch((e) => {
          it.done = !want; refresh();
          err.textContent = `Not saved (${e.message}). Try again, or change it in the story.`; err.hidden = false;
        }).finally(() => {   // (drawn again meanwhile, maybe: the box shown now)
          drawerFill(card, num, info, ckState, true);
          if (dr.isConnected && (document.activeElement === document.body || dr.contains(document.activeElement))) list.querySelector(`input[data-item="${it.id}"]`)?.focus();
        });
      });
      return row;
    }));
    if (focused) list.querySelector(`input[data-item="${focused}"]`)?.focus();
  };

  // ---- Sketch card layout ---------------------------------------------------------------
  // #2076 before the title · Enhancement and Project lines · checklist boxes · footer: avatar and
  // points as one pill, work-note count, days since the last work note, E/T/P on the right ·
  // the story's share of the sprint capacity as a meter on the card's left edge · ⇥ as a corner.
  // The board's own parts are hidden with a stylesheet, never moved, so Angular keeps working.
  const SK_NODES = ".spm-sk-num, .spm-sk-check, .spm-sk-foot, .spm-sk-meter, .spm-sk-tabs, .spm-sk-top, .spm-sk-noterow";
  const unsketch = (card) => {
    if (!card.classList.contains("spm-sketch")) return;
    card.classList.remove("spm-sketch", "spm-sk-avatar", "spm-sk-tabbed", "spm-quiet", ...CARD_MARKS);
    card.style.removeProperty("--spm-rail-h");
    card.querySelectorAll(`${SK_NODES}, ${CARD_PARTS}`).forEach((n) => n.remove());
    restoreTitleTooltip(card);
  };
  // Dark or white text, whichever reads better on a label's colour
  const inkOn = (color) => {
    const m = /(\d+)\D+(\d+)\D+(\d+)/.exec(String(color || ""));
    if (!m) return C.text;
    const [r, g, b] = m.slice(1, 4).map((/** @type {any} */ v) => { v = Number(v) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? C.text : "#fff";
  };
  const shortNum = (num) => num.replace(/^\D+0*/, "") || "0";
  const shareColor = (share) => (share > 25 ? "#c62828" : share > 10 ? "#e0a800" : "currentColor");
  // The card's labels, from the board's own dots (name and colour), and what it says of any it left out ("+2")
  const cardLabels = (card) => {
    const box = card.querySelector(".sn-card-component_labels");
    const labels = box ? [...box.querySelectorAll(".sn-card-component-label")].map((e) => ({
      name: (e.getAttribute("aria-label") || e.getAttribute("data-original-title") || e.getAttribute("title") || "").trim(),
      bg: e.style.backgroundColor || getComputedStyle(e).backgroundColor, border: e.style.borderColor || "" })) : [];
    const more = box ? [...box.children].filter((e) => !e.classList.contains("sn-card-component-label") && e.textContent.trim())
      .map((e) => e.textContent.trim()).join(" ") : "";
    return { box, labels, more };
  };
  // Original, Labels as text: their names on a line where the board has its dots
  const labelLine = (card) => {
    const { box, labels, more } = shown("labels") === "text" ? cardLabels(card) : { labels: [] };
    let line = card.querySelector(".spm-lab-line");
    if (!labels.length) { line?.remove(); return; }
    if (!line) { line = mk(document, "div"); line.className = "spm-ui spm-lab-line"; }
    if (line.previousElementSibling !== box) box.after(line);
    const key = JSON.stringify([labels, more]);
    if (line.dataset.key === key) return;
    line.dataset.key = key;
    line.replaceChildren(...labels.map((l) => {
      const t = mk(document, "span", l.name);
      t.className = "spm-sk-tab"; t.title = l.name;
      t.style.setProperty("--spm-lc", l.bg);
      return t;
    }), ...(more ? [mk(document, "span", more)] : []));
  };
  // ---- Circles: the extras on an Original card as small rings, like a watch face's complications
  // Right-aligned in a fixed order, points last, so the same circle sits in the same place on every
  // card. A circle with nothing to say isn't there. The ring is one thing, the middle another:
  //  blocked  red, only while the story is blocked                       a no-entry bar
  //  alert    a slice per field to check, green filled in, red missing   the missing letters
  //  labels   a slice in each label's colour                             how many
  //  project  the project's status colour                                a folder
  //  check    items done                                                 2/4
  //  step     fills over 14 days, then amber                             days in this step
  //  note     full after a work note, empty 14 days later; red: tagged   days since the last note
  //  points   the share of the sprint capacity                           the points
  const CX_ORDER = ["blocked", "alert", "labels", "project", "check", "step", "note", "points"];
  const NS_SVG = "http://www.w3.org/2000/svg";
  // segs: [{ at, len, tone or color }] in percent of the circle. The same circles are kept from one drawing to
  // the next, so a change (a note written, an item ticked) is seen moving
  const drawRing = (cell, segs, dashed) => {
    const svg = cell.querySelector(".spm-cx-ring");
    if (!svg) return;   // in the rail there's no ring
    while (svg.childElementCount > segs.length + 1) svg.lastChild.remove();
    while (svg.childElementCount < segs.length + 1) {
      const c = document.createElementNS(NS_SVG, "circle");
      for (const [k, v] of /** @type {[string, any][]} */ ([["cx", 18], ["cy", 18], ["r", 16], ["pathLength", 100]])) c.setAttribute(k, v);
      svg.append(c);
    }
    svg.firstChild.style.strokeDasharray = dashed ? "3.25 3" : "none";
    segs.forEach((s, i) => {
      const c = svg.children[i + 1];
      c.dataset.tone = s.tone || "";
      c.style.stroke = s.color || "";
      c.style.strokeDasharray = `${s.len} ${100 - s.len}`;
      c.style.strokeDashoffset = String(-s.at);
    });
  };
  const folderIcon = () => {
    const svg = document.createElementNS(NS_SVG, "svg"), path = document.createElementNS(NS_SVG, "path");
    svg.setAttribute("width", "14"); svg.setAttribute("height", "12"); svg.setAttribute("viewBox", "0 0 16 13"); svg.setAttribute("aria-hidden", "true");
    path.setAttribute("d", FOLDER_PATH); path.setAttribute("fill", "currentColor");
    svg.append(path);
    return svg;
  };
  // What each circle is about, as a faint shape behind its number (36 x 36, like the ring): a warning
  // sign, a clipboard, a stopwatch, a speech bubble, a weight and a tag. A folder (project) and a no-entry bar (blocked) are
  // the middle itself, so none here
  const CX_ICONS = {
    alert: "M18 8.5L27.5 25.5H8.5Z",
    check: "M10 10H14V8H22V10H26V27H10Z",
    step: "M18 11A8.8 8.8 0 1 0 18 28.6A8.8 8.8 0 1 0 18 11ZM15.5 6.5H20.5V8.5H15.5ZM17.2 8.5H18.8V11H17.2ZM25.2 10.2L27.4 12.4L26.2 13.6L24 11.4Z",
    labels: "M9.5 11H20.5L28.5 18L20.5 25H9.5Z",
    note: "M9 10.5H27V23.5H18L13.5 27.5V23.5H9Z",
    points: "M12 14.5H24L27 26.5H9ZM18 8A3.6 3.6 0 0 0 15 13.6H16.9A2 2 0 1 1 19.1 13.6H21A3.6 3.6 0 0 0 18 8Z"
  };
  const cxIcon = (k) => {
    const svg = document.createElementNS(NS_SVG, "svg"), path = document.createElementNS(NS_SVG, "path");
    svg.setAttribute("class", "spm-cx-icon"); svg.setAttribute("viewBox", "0 0 36 36"); svg.setAttribute("aria-hidden", "true");
    path.setAttribute("d", CX_ICONS[k]);
    svg.append(path);
    return svg;
  };
  const barIcon = () => {
    const svg = folderIcon();
    /** @type {Element} */ (svg.firstChild).setAttribute("d", "M1 4H15V9H1Z");
    return svg;
  };
  const CX_MIDDLES = { project: folderIcon, blocked: barIcon };
  // One circle, or the same thing as a small icon and number in the rail
  const makeCell = (card, leaf, num, k, inRail) => {
    const cell = mk(document, "span"), mid = mk(document, "span");
    cell.className = inRail ? "spm-cx spm-rc" : "spm-cx"; cell.dataset.k = k; cell.hidden = true;
    mid.className = "spm-cx-mid";
    if (CX_ICONS[k]) cell.append(cxIcon(k));
    if (!inRail) {
      const svg = document.createElementNS(NS_SVG, "svg");
      svg.setAttribute("class", "spm-cx-ring"); svg.setAttribute("viewBox", "0 0 36 36"); svg.setAttribute("aria-hidden", "true");
      cell.append(svg);
    }
    cell.append(mid);
    boardPart(cell);
    if (k === "points") {   // as the points elsewhere: a double-click edits them
      mid.classList.add("spm-pts"); mid.dataset.noBar = "1";
      mid.addEventListener("dblclick", (e) => { e.preventDefault(); editPoints(num, mid); });
      return cell;
    }
    const story = () => openStoryView(card, leaf);
    const act = { project: () => openProject(num), alert: () => { const m = missingList(num, cardInfo[num] || {})[0]; if (m) quickEdit(num, m.field, cell); }, check: () => toggleDrawer(card, leaf, num),
      note: () => { const box = card.querySelector(".spm-sk-notebox"); if (box) openComposer(box, num); } }[k] || story;
    cell.setAttribute("role", k === "project" ? "link" : "button");
    hoverTip(cell, () => (k === "project" ? showProjectTip(cell, num) : k === "note" && cell.dataset.read === "1" ? showNoteTip(cell, num)
      : cell._spmTip && showListTip(cell, cell._spmTip.head, cell._spmTip.lines)));
    const go = (e) => { e.preventDefault(); hideNoteTip(); act(); };
    cell.addEventListener("click", go);
    cell.addEventListener("keydown", (e) => { if (e.target === cell && (e.key === "Enter" || e.key === " ")) go(e); });
    return cell;
  };
  // What each circle shows for one story: { segs, mid, tone, dashed, label, tip } or null for none
  const circleFacts = {
    blocked: (num, info) => {
      if (!inCell("blocked") || !isBlocked(info)) return null;
      const why = info.blockedReason || "No reason given";
      return { segs: [{ at: 0, len: 100, tone: "crit" }], tone: "crit", label: `Blocked: ${why}. Opens the story`, tip: { head: "Blocked", lines: [why] } };
    },
    alert: (num, info) => {
      const missing = shown("alert") === "circle" ? missingList(num, info) : [];
      if (!missing.length) return null;
      const asked = cardFields().filter((m) => !absentFields.has(m.field) && !isDismissed(num, m.field)), gap = asked.length > 1 ? 4 : 0, part = 100 / asked.length;
      const gone = new Set(missing.map((m) => m.field)), letters = missing.map((m) => m.icon).join("");
      return { segs: asked.map((m, i) => ({ at: i * part + gap / 2, len: part - gap, tone: gone.has(m.field) ? "crit" : "ok" })), mid: letters.length <= 3 ? letters : String(missing.length), tone: "crit",
        label: `Missing ${missing.map((m) => m.label).join(", ")}. Fill in`,
        tip: { head: `${missing.length} of ${asked.length} missing`, lines: asked.map((m) => `${gone.has(m.field) ? "✕" : "✓"} ${m.label}`).concat("Click to fill in") } };
    },
    labels: (num, info, ck, card) => {
      const { labels, more } = inCell("labels") ? cardLabels(card) : { labels: [] };
      if (!labels.length) return null;
      const count = labels.length + (parseInt((/\d+/.exec(more) || [])[0], 10) || 0), gap = labels.length > 1 ? 4 : 0, part = 100 / labels.length;
      const names = labels.map((l) => l.name).filter(Boolean);
      return { segs: labels.map((l, i) => ({ at: i * part + gap / 2, len: part - gap, color: l.bg })), mid: String(count),
        label: `Label${count === 1 ? "" : "s"}: ${[...names, more].filter(Boolean).join(", ")}. Opens the story`, tip: { head: count === 1 ? "Label" : `${count} labels`, lines: [...names, ...(more ? [more] : [])] } };
    },
    project: (num, info) => {
      const name = shown("project") === "circle" ? (info.projectText || "").trim() : "";
      if (!name) return null;
      const s = info.projectStatus || "", tone = /green/i.test(s) ? "ok" : /yellow|amber/i.test(s) ? "warn" : /red/i.test(s) ? "crit" : "";
      return { segs: tone ? [{ at: 0, len: 100, tone }] : [], label: `Project: ${name}${s ? `, status ${s}` : ""}` };
    },
    check: (num, info, ck) => {
      if (!ck || !inCell("check")) return null;
      const short = `${ck.done}/${ck.total}`, tip = checklistTip(ck.list, ck.done, ck.total);
      return { segs: ck.done ? [{ at: 0, len: (100 * ck.done) / ck.total, tone: "ok" }] : [], mid: ck.all ? "✓" : short.length > 4 ? `${Math.round((100 * ck.done) / ck.total)}%` : short,
        tone: ck.all ? "ok" : "", label: `${tip.head}. Opens the checklist`, tip };
    },
    // Fills up to CFG.nudgeNoteDays. Not there while it's being read, or when it can't be
    step: (num, info) => {
      const f = inCell("step") ? stepFacts(info) : NO_STEP;
      if (f.kind !== "step") return null;
      const len = f.closed ? 0 : Math.min(100, (100 * f.days) / CFG.nudgeNoteDays), warn = f.due && settings().ageColors !== false;
      return { segs: len ? [{ at: 0, len, tone: warn ? "warn" : "plain" }] : [], mid: f.text, tone: warn ? "warn" : "", label: `${f.tip.head}. Opens the story`, tip: f.tip };
    },
    // Full right after a note, empty at CFG.nudgeNoteDays: writing one is what fills it again
    note: (num, info) => {
      const ni = noteInfo[info.id];
      if (!inCell("note") || !ni) return null;
      const days = ni.count ? daysSince(ni.last) : null, t = noteTexts[info.id], me = myName();
      const ago = days === null ? "" : days === 0 ? "today" : `${days} day${days === 1 ? "" : "s"} ago`;
      // Only the latest note is read on the board: a tag with a newer note after it shows in the story view
      if (me && t && t.by !== "You" && t.by.toLowerCase() !== me.toLowerCase() && !AUTO_NOTE.test(t.text) && myTag(me).test(t.text)) {
        return { segs: [{ at: 0, len: 100, tone: "crit" }], mid: "@", tone: "crit", read: true, label: `${t.by || "Someone"} tagged you in the latest work note, ${ago}. Write an answer` };
      }
      const due = !CFG.notesNotExpected.test(info.stateLabel || "") && (days === null || days >= CFG.nudgeNoteDays);
      const left = days === null ? 0 : Math.max(0, 1 - days / CFG.nudgeNoteDays) * 100;
      const tone = due && settings().ageColors !== false ? "warn" : "";
      return { segs: left ? [{ at: 0, len: left, tone: "ok" }] : [], dashed: due, mid: days === null ? "+" : shortAge(ni.last), tone, read: days !== null,
        label: `${days === null ? "No work notes yet" : `Last work note ${ago}`}. Write a work note`, tip: { head: "No work notes yet", lines: ["Click to write the first one"] } };
    },
    points: (num, info) => {
      if (shown("points") !== "circle") return null;
      const p = parseFloat(info.points), share = p > 0 ? (p / capacity()) * 100 : 0;
      return { segs: share && settings().sizeBar ? [{ at: 0, len: Math.min(100, Math.max(share, 3)), tone: share > 25 ? "crit" : share > 10 ? "warn" : "plain" }] : [], dashed: !Number.isFinite(p) };
    }
  };
  const fillCells = (box, card, num, info, ckState) => {
    for (const cell of box.querySelectorAll(".spm-cx")) {
      const k = cell.dataset.k, f = circleFacts[k](num, info, ckState, card);
      if (cell.hidden !== !f) cell.hidden = !f;
      if (!f) continue;
      const mid = cell.querySelector(".spm-cx-mid");
      if (k === "points" && mid && mid.dataset.busy !== "1") setPill(mid, info.points);   // (no middle while they're being edited)
      if (k === "check") cell.setAttribute("aria-expanded", String(!!card.querySelector(".spm-sk-ckdrawer")));
      cell._spmTip = f.tip;
      const key = JSON.stringify([f.segs, f.dashed, f.mid, f.tone, f.label, f.read]);
      if (cell.dataset.key === key) continue;
      cell.dataset.key = key;
      drawRing(cell, f.segs, f.dashed);
      cell.dataset.tone = f.tone || "";
      cell.dataset.read = f.read ? "1" : "";
      if (f.label) cell.setAttribute("aria-label", f.label);
      if (CX_MIDDLES[k]) { if (!mid.firstChild) mid.append(CX_MIDDLES[k]()); } else if (k !== "points") mid.textContent = f.mid;
    }
  };
  // The story's checklist: from the board's own "N of M" text (no extra request), with the items'
  // names and which ones are done when they've been read and match the board's count; otherwise the
  // first N are done. A box just ticked in the drawer counts at once.
  const checklistState = (card, info) => {
    const src = card.querySelector(".vtb-checklist-compact, .sn-card-component_checklist .checklist-text-value .checklist-text-value");
    const m = src && /(\d+)\D+(\d+)/.exec(src.textContent), total = m ? Number(m[2]) : 0;
    if (!total) return null;
    const items = checkInfo[info.id], local = !!(items && checkEdited[info.id] && Date.now() - checkEdited[info.id] < 5 * 60 * 1000 && items.length === total);
    const done = local ? items.filter((i) => i.done).length : Math.min(Number(m[1]), total);
    const named = !!(items && items.length === total && items.filter((i) => i.done).length === done);
    return { done, total, named, all: done === total, list: named ? items : Array.from({ length: total }, (_, i) => ({ name: "", done: i < done })) };
  };
  // The parts both layouts share: the circles in the footer, the rail at the right, the checklist opened
  // on the card, and the box that a comment is written in
  const CARD_PARTS = ".spm-cx-row, .spm-rail, .spm-sk-notebox, .spm-sk-ckdrawer, .spm-sk-projicon";
  const CARD_MARKS = ["spm-note-cell", "spm-own-check", "spm-own-labels", "spm-cx-on", "spm-cx-below", "spm-num-below", "spm-facts-wrap", "spm-rail-on"];
  const markCard = (card) => {
    const marks = { "spm-note-cell": inCell("note"), "spm-own-check": cardPlan.ownCheck, "spm-own-labels": shown("labels") !== "off", "spm-cx-on": cardPlan.circles.length > 0,
      "spm-cx-below": cardPlan.below, "spm-num-below": cardPlan.numberBelow, "spm-facts-wrap": cardPlan.wraps, "spm-rail-on": cardPlan.rail.length > 0 };
    for (const [name, on] of Object.entries(marks)) if (card.classList.contains(name) !== on) card.classList.toggle(name, on);
  };
  const circleRow = (card, leaf, num, info, meta, after, ck) => {
    const picked = cardPlan.circles;
    let row = card.querySelector(".spm-cx-row");
    if (row && (!picked.length || row.dataset.num !== num || row.dataset.inst !== INSTANCE || row.dataset.picked !== picked.join())) { row.remove(); row = null; }
    if (!picked.length) return;
    if (!row) {
      row = mk(document, "span");
      row.className = "spm-ui spm-cx-row"; row.dataset.num = num; row.dataset.inst = INSTANCE; row.dataset.picked = picked.join();
      row.style.color = cardSurface().color;
      row.append(...picked.map((k) => makeCell(card, leaf, num, k)));   // only the circles chosen in ⚙ are built
    }
    if (row.parentElement !== meta || row.previousElementSibling !== after) after ? after.after(row) : meta.prepend(row);
    fillCells(row, card, num, info, ck);
    row.hidden = !row.querySelector(".spm-cx:not([hidden])");
  };
  // The rail: what is set to it, one under the other. The points large, with the sprint-share bar under them
  // (double-click the number to edit, as with the points pill); then the missing letters and the project's
  // folder; then a small icon and number for each of the rest, in the circles' order
  const railColumn = (card, leaf, num, info, ck) => {
    let rail = card.querySelector(":scope > .spm-rail");
    const picked = cardPlan.rail, small = picked.filter((k) => !["points", "alert", "project"].includes(k));
    if (rail && (!picked.length || rail.dataset.num !== num || rail.dataset.inst !== INSTANCE || rail.dataset.picked !== picked.join())) { rail.remove(); rail = null; }
    if (!picked.length) { if (card.style.getPropertyValue("--spm-rail-h")) card.style.removeProperty("--spm-rail-h"); return; }
    if (!rail) {
      holdPlace(card);
      rail = mk(document, "div", "", "position:absolute;top:0;right:0;bottom:0;width:3.6em;display:flex;flex-direction:column;" +
        "align-items:center;justify-content:center;gap:.3em;border-left:1px solid color-mix(in srgb, currentColor 14%, transparent)");
      rail.className = "spm-ui spm-rail";
      rail.dataset.num = num;
      rail.dataset.inst = INSTANCE;
      rail.dataset.picked = picked.join();
      if (!settings().sketchCards) rail.style.color = cardSurface().color;
      if (picked.includes("points")) {
        const rp = mk(document, "span", "", "display:inline-flex;cursor:text;color:inherit;line-height:1");
        rp.className = "spm-pts spm-rail-pts";
        rp.dataset.noBar = "1";
        boardPart(rp);
        rp.addEventListener("dblclick", (e) => { e.preventDefault(); editPoints(num, rp); });
        const bar = mk(document, "span", "", "position:relative;display:block;width:1.9em;height:.26em;border-radius:.13em;overflow:hidden;" +
          "background:color-mix(in srgb, currentColor 14%, transparent)");
        bar.className = "spm-rail-bar";
        bar.append(mk(document, "span", "", "position:absolute;left:0;top:0;bottom:0"));
        rail.append(rp, bar);
      }
      if (picked.includes("alert") || picked.includes("project")) {
        // Missing fields as small letter tags (E, T, P), the names on hover
        rail.append(Object.assign(mk(document, "span", "", "display:flex;flex-wrap:wrap;gap:.18em;justify-content:center;min-height:0"), { className: "spm-rail-miss" }));
      }
      if (small.length) {
        const cells = mk(document, "span");
        cells.className = "spm-rail-cells";
        cells.append(...small.map((k) => makeCell(card, leaf, num, k, true)));
        rail.append(cells);
      }
      card.appendChild(rail);
    }
    const rp = rail.querySelector(".spm-rail-pts");
    if (rp && rp.dataset.busy !== "1") setPill(rp, info.points);
    const pv = parseFloat(info.points), bar = rail.querySelector(".spm-rail-bar");
    if (bar) {
      const ok = settings().sizeBar && Number.isFinite(pv) && pv > 0, share = ok ? (pv / capacity()) * 100 : 0, c = shareColor(share);
      bar.style.display = ok ? "" : "none";
      bar.firstChild.style.width = `${Math.min(100, Math.max(share, 3))}%`;
      bar.firstChild.style.background = c === "currentColor" ? "color-mix(in srgb, currentColor 55%, transparent)" : c;
      rail.dataset.share = share.toFixed(1);
    }
    const rmiss = rail.querySelector(".spm-rail-miss");
    if (rmiss) {
      const list = shown("alert") === "rail" ? missingList(num, info) : [], key = list.map((m) => m.field).join(",");
      if (rmiss.dataset.key !== key) {
        rmiss.dataset.key = key;
        const keep = rmiss.querySelector(".spm-sk-projicon");
        rmiss.replaceChildren(...list.map((m) => missLetter(num, m,
          `display:inline-flex;align-items:center;justify-content:center;min-width:1.25em;height:1.25em;padding:0 .2em;border-radius:.25em;` +
          `background:${C.red};color:#fff;font:700 11px ${FONT};letter-spacing:.02em`)));
        if (keep) rmiss.append(keep);
        rmiss.title = list.length ? `Missing ${list.map((m) => m.label).join(", ")}` : "";
      }
    }
    if (picked.includes("project")) projIcon(card, info, num);
    if (rmiss) rmiss.style.display = rmiss.children.length ? "flex" : "none";
    const cells = rail.querySelector(".spm-rail-cells");
    if (cells) {
      fillCells(cells, card, num, info, ck);
      cells.hidden = !cells.querySelector(".spm-cx:not([hidden])");
    }
    // The rail can't stretch the card by itself. With more in it than the points and the letters, or little else
    // on the card, the card is made tall enough, and it starts under ⇥ while that is there
    const tags = rmiss ? rmiss.children.length : 0, roll = isOn() && settings().rollover && (small.length > 0 || shown("note") !== "text");
    rail.classList.toggle("spm-rail-under", roll);
    rail.classList.toggle("spm-rail-low", !roll && !!rp && tags > 0 && isOn() && settings().rollover);   // a little lower, clear of ⇥
    const height = small.length || roll ? `${12 + (roll ? 30 : 0) + (rp ? 44 : 0) + Math.ceil(tags / 3) * 20 + (cells ? cells.querySelectorAll(".spm-cx:not([hidden])").length * 20 : 0)}px` : "";
    if (card.style.getPropertyValue("--spm-rail-h") !== height) height ? card.style.setProperty("--spm-rail-h", height) : card.style.removeProperty("--spm-rail-h");
  };
  // Original: the board's own card as it is, with the extras picked in ⚙
  const undress = (card) => {
    if (!card.classList.contains("spm-orig")) return;
    card.classList.remove("spm-orig", ...CARD_MARKS);
    card.style.removeProperty("--spm-rail-h");
    card.querySelectorAll(`.spm-lab-line, .spm-card-tools, ${CARD_PARTS}`).forEach((n) => n.remove());
  };
  const dressCard = (card, leaf, num, info) => {
    const meta = card.matches("li.vtb-card") && card.querySelector(".vtb-card-component-meta-wrapper");
    if (!meta || cardPlan.plain) { undress(card); return; }
    card.classList.add("spm-orig");
    markCard(card);
    labelLine(card);
    if (shown("note") === "off") card.querySelector(".spm-sk-notebox")?.remove(); else noteRow(card, leaf, num, info, meta);
    const tools = meta.querySelector(":scope > .spm-card-tools"), ck = cardPlan.ownCheck && shown("check") !== "off" ? checklistState(card, info) : null;
    circleRow(card, leaf, num, info, meta, tools || meta.querySelector(":scope > .vtb-card-assignees-meta"), ck);
    railColumn(card, leaf, num, info, ck);
    if (ck) drawerFill(card, num, info, ck); else card.querySelector(".spm-sk-ckdrawer")?.remove();
  };
  const sketchCard = (card, leaf, num, info) => {
    if (!card.matches("li.vtb-card")) return;
    card.classList.add("spm-sketch");
    card.classList.toggle("spm-quiet", !!settings().quietCards);
    markCard(card);
    holdPlace(card);

    const quiet = !!settings().quietCards;
    if (!quiet) restoreTitleTooltip(card);
    // Quiet style: a top line with the #number on the left and the labels on the right, right above
    // the title, in the card's own flow (no extra room added at the top of the card)
    const head = card.querySelector(".vtb-card-header-wrapper");
    const headline = head && head.querySelector(".sn-card-component_headline");
    const tops = card.querySelectorAll(".spm-sk-top");
    for (let k = 1; k < tops.length; k++) tops[k].remove();
    let top = tops[0] || null;
    if (quiet && headline) hideTitleTooltip(headline);
    if (!quiet || !head) top?.remove();
    else {
      if (!top) {
        top = mk(document, "div", "", "display:flex;align-items:center;justify-content:flex-start;gap:.5em;min-width:0;" +
          "line-height:1.25;margin:0 44px .05em 0");
        top.className = "spm-ui spm-sk-top";
        boardPart(top);
      }
      if (top.nextElementSibling !== head) head.before(top);
    }
    // #number: on the top line (quiet) or before the title; opens the story like the STRY number link
    if (!headline) warnOnce("sk-title", "Card title (.vtb-card-header-wrapper) not found; the #number is left off");
    else {
      // Look anywhere in the card: in the quiet style it lives on the top line, not in the title row
      const nums = card.querySelectorAll(".spm-sk-num");
      for (let k = 1; k < nums.length; k++) nums[k].remove();
      let n = nums[0] || null;
      if (!n || n.dataset.num !== num) {
        n?.remove();
        n = mk(document, "a", "#" + shortNum(num), "flex:0 0 auto;color:inherit;text-decoration:none;cursor:pointer;opacity:.7;font-weight:inherit");
        n.className = "spm-ui spm-sk-num";
        n.dataset.num = num;
        n.href = "#";
        n.title = `${num}: open the story`;
        boardPart(n);
        n.addEventListener("click", (e) => {
          e.preventDefault();
          openStoryView(card, leaf);
        });
      }
      if (quiet && top) { if (n.parentElement !== top) top.prepend(n); infoIcon(card, leaf, num, n, headline); }
      else if (n.parentElement !== head || n.nextElementSibling !== headline) head.insertBefore(n, headline);
    }

    // Labels as tabs hanging from the card's top edge, from the board's own label dots (their
    // colour and name). They're drawn inside the card, in room made at its top: the card's own
    // overflow is never changed, because the board relies on it to size the card (v3.14.0 broke that).
    const { labels, more } = shown("labels") === "text" ? cardLabels(card) : { labels: [] };
    const allTabs = card.querySelectorAll(".spm-sk-tabs");   // on the card or on the quiet top line
    for (let k = 1; k < allTabs.length; k++) allTabs[k].remove();
    let tabs = allTabs[0] || null;
    if (!labels.length) { tabs?.remove(); card.classList.remove("spm-sk-tabbed"); }
    else if (quiet && top && tabs && tabs.parentElement !== top) top.appendChild(tabs);
    else if (!(quiet && top) && tabs && tabs.parentElement !== card) card.appendChild(tabs);
    else {
      if (!tabs) {
        tabs = mk(document, "div", "", "position:absolute;top:0;left:.5em;right:2.6em;display:flex;gap:.2em;overflow:hidden;" +
          "align-items:flex-start;pointer-events:auto");
        tabs.className = "spm-ui spm-sk-tabs";
        boardPart(tabs);
        (quiet && top ? top : card).appendChild(tabs);
      }
      const key = JSON.stringify([labels, more]);
      if (tabs.dataset.key !== key) {
        tabs.dataset.key = key;
        tabs.style.setProperty("--spm-tabs-w", `${labels.length * 40}px`);
        tabs.replaceChildren(...labels.map((l) => {
          const t = mk(document, "span", l.name, `flex:0 1 auto;min-width:1.4em;max-width:10em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;` +
            `padding:.08em .55em;font-size:11px;line-height:1.3;border:1px solid ${l.border || l.bg};border-top:0;` +
            `border-radius:0 0 .4em .4em;background:${l.bg};color:${inkOn(l.bg)}`);
          t.className = "spm-sk-tab";
          t.style.setProperty("--spm-lc", l.bg);
          t.title = l.name;
          return t;
        }), ...(more ? [Object.assign(mk(document, "span", more, "flex:0 0 auto;padding:.08em .45em;font-size:11px;line-height:1.3;" +
          "border:1px solid currentColor;border-top:0;border-radius:0 0 .4em .4em;opacity:.75"), { className: "spm-sk-tab spm-sk-tab-more" })] : []));
      }
      card.classList.add("spm-sk-tabbed");
    }

    // Checklist boxes, from the board's own "N of M" checklist text (no extra request)
    let ck = card.querySelector(".spm-sk-check");
    let ckState = null;   // for the quiet style's footer progress bar
    const checklistsOn = shown("check") !== "off", listAsText = shown("check") === "text";
    if (!checklistsOn) card.querySelector(".spm-sk-ckdrawer")?.remove();
    ckState = checklistsOn ? checklistState(card, info) : null;
    if (!ckState || !listAsText) ck?.remove();
    else {
      const { done, total, list, all, named } = ckState;
      if (!ck) {
        ck = mk(document, "div", "", "display:flex;flex-wrap:wrap;gap:.25em;align-items:center;margin:.3em 0");
        ck.className = "spm-ui spm-sk-check";
      }
      const key = `${done}/${total}|${named ? list.map((i) => (i.done ? "1" : "0") + i.name).join("\u0001") : ""}`;
      if (!quiet && ck.dataset.key !== key) {
        ck.dataset.key = key;
        const shown = Math.min(total, 12);
        ck.replaceChildren(...list.slice(0, shown).map((it, i) => {
          const box = mk(document, "span", it.done ? "✓" : "", "display:inline-flex;align-items:center;justify-content:center;" +
            "width:1.05em;height:1.05em;border:1.5px solid currentColor;border-radius:.18em;font-size:13px;line-height:1;cursor:help;" +
            (all ? `background:${C.copy};border-color:${C.copy};color:#fff` : "opacity:.8"));
          box.className = it.done ? "spm-sk-box spm-sk-done" : "spm-sk-box";
          box.title = (it.name || `Checklist item ${i + 1} of ${total}`) + (it.done ? " (done)" : "");
          return box;
        }), ...(total > shown ? [Object.assign(mk(document, "span", `+${total - shown}`, "opacity:.7"),
          { title: list.slice(shown).map((it) => (it.done ? "✓ " : "☐ ") + (it.name || "item")).join("\n") })] : []));
        ck.classList.toggle("spm-sk-complete", all);
        ck.setAttribute("aria-label", all ? `Checklist complete (${total} of ${total})` : `Checklist: ${done} of ${total} done`);
      }
      const subs = card.querySelectorAll(".spm-card-sub");
      const anchor = subs.length ? subs[subs.length - 1] : head;
      if (quiet) ck.remove();   // shown as the bar in the footer instead
      else if (anchor && ck.previousElementSibling !== anchor) anchor.after(ck);
    }

    // Footer: [avatar | points] [work notes] [age] … [E T P]
    const meta = card.querySelector(".vtb-card-component-meta-wrapper");
    if (!meta) warnOnce("sk-footer", "Card footer (.vtb-card-component-meta-wrapper) not found; the sketch footer is left off");
    else {
      const av = meta.querySelector(":scope > .vtb-card-assignees-meta");
      card.classList.toggle("spm-sk-avatar", !!(shown("points") !== "off" && av && av.querySelector(".avatar-container, .avatar")));
      const look = String(quiet);
      let foot = meta.querySelector(":scope > .spm-sk-foot");
      if (!foot || foot.dataset.num !== num || foot.dataset.inst !== INSTANCE || foot.dataset.look !== look) {
        foot?.remove();
        // position + z-index: above anything the board lays over the card, so hovering reaches the pills
        foot = mk(document, "span", "", "position:relative;z-index:3;display:flex;align-items:center;gap:.5em;flex:1 1 auto;min-width:0;white-space:nowrap");
        foot.className = "spm-ui spm-sk-foot";
        foot.dataset.num = num;
        foot.dataset.inst = INSTANCE;
        foot.dataset.look = look;
        // Clicks on the footer go through to the board's own card click (its default view), except
        // on the points, where a double-click edits them
        // Slim pills: as tall as the (reduced) avatar, with light borders
        const pill = mk(document, "span", "", "position:relative;display:inline-flex;align-items:center;align-self:stretch;min-width:3em;" +
          "justify-content:center;border:1px solid color-mix(in srgb, currentColor 25%, transparent);border-radius:1em;" +
          "padding:0 .5em;font-size:13px;color:inherit;cursor:text;white-space:nowrap");
        pill.className = "spm-pts spm-sk-pts";
        pill.dataset.noBar = "1";
        boardPart(pill);
        pill.addEventListener("dblclick", (e) => { e.preventDefault(); editPoints(num, pill); });
        // Work notes: [comment bubble with the count] [age], in one pill as tall as the avatar|points pill
        const act = mk(document, "span", "", "display:none;align-items:center;align-self:stretch;gap:.35em;padding:0 .5em;font-size:13px;" +
          "border:1px solid color-mix(in srgb, currentColor 25%, transparent);border-radius:1em;white-space:nowrap;cursor:help");
        act.className = "spm-sk-activity";
        hoverTip(act, () => showNoteTip(act, foot.dataset.num));   // the last work note
        const notes = mk(document, "span", "", "display:none;align-items:center;justify-content:center;min-width:1.4em;padding:0 .3em;" +
          "border:1px solid color-mix(in srgb, currentColor 35%, transparent);border-radius:.8em .8em .8em .15em;line-height:1.15");
        notes.className = "spm-sk-notes";
        const age = mk(document, "span", "", "display:none");
        age.className = "spm-sk-age";
        act.append(notes, age);
        const miss = mk(document, "span", "", "display:inline-flex;gap:.15em;margin-left:auto");
        miss.className = "spm-miss spm-sk-miss";
        // Quiet style only (hidden otherwise): the checklist as a bar with "3/5", missing fields as text
        const prog = mk(document, "span", "", "display:none;align-items:center;gap:.35em;cursor:pointer");
        prog.className = "spm-sk-prog";
        prog.setAttribute("role", "button");
        hoverTip(prog, () => { if (!card.querySelector(".spm-sk-ckdrawer")) prog._spmTip && showListTip(prog, prog._spmTip.head, prog._spmTip.lines); });
        boardPart(prog);
        const toggle = (e) => { e.preventDefault(); hideNoteTip(); toggleDrawer(card, leaf, num); };
        prog.addEventListener("click", toggle);
        prog.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") toggle(e); });
        // No checklist: a checklist-plus icon (on hover) that opens the card the board's own way (its
        // default view, where the checklist is shown and added; the story form doesn't show it)
        const addCk = mk(document, "span", "", "display:none;align-items:center;cursor:pointer");
        addCk.className = "spm-sk-addck";
        addCk.tabIndex = 0;
        addCk.setAttribute("role", "button");
        addCk.setAttribute("aria-label", "Add a checklist: opens the card");
        addCk.append(checklistPlusIcon());
        boardPart(addCk);
        hoverTip(addCk, () => showListTip(addCk, "Add a checklist", ["Opens the card"]));
        // Opens the card view the way a click on the card's title does (the board's own click), then
        // its Checklist tab; the icon's own click isn't left to bubble (the board may not take clicks
        // that start on an icon)
        const openCardView = (e) => { e.preventDefault(); e.stopPropagation(); openChecklistView(card, num, true); };
        addCk.addEventListener("click", openCardView);
        addCk.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") openCardView(e); });
        prog.append(Object.assign(mk(document, "span", "", "position:relative;display:inline-block;width:2.6em;height:.3em;border-radius:.15em;" +
          "background:color-mix(in srgb, currentColor 18%, transparent);overflow:hidden"), { className: "spm-sk-progbar" }), mk(document, "span"));
        prog.firstChild.append(mk(document, "span", "", `position:absolute;left:0;top:0;bottom:0;background:${C.copy}`));
        const missText = mk(document, "span", "", "display:none;margin-left:auto;white-space:nowrap;cursor:help");
        missText.className = "spm-sk-misstext";
        hoverTip(missText, () => missText._spmTip && showListTip(missText, "Missing", missText._spmTip));
        // No work notes yet, on a story in progress: an open slot that opens the form to write one
        const add = mk(document, "span", "+ Add first note", "display:none;align-items:center;padding:0 .55em;border:1px dashed #d9a441;" +
          "border-radius:.8em;background:#fff8e6;color:#a15c00;font-weight:600;white-space:nowrap;cursor:pointer;line-height:1.35");
        add.className = "spm-sk-addnote";
        add.tabIndex = 0;
        add.title = "No work notes yet: open the story to add one";
        boardPart(add);
        const openForm = (e) => { e.preventDefault(); const link = leaf.closest("a") || leaf; if (!openRecordLink(link)) link.click(); };
        add.addEventListener("click", openForm);
        add.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") openForm(e); });
        // No work notes yet where none are expected (Draft, Ready, finished): quiet text
        const none = mk(document, "span", "no notes", "display:none;opacity:.6;white-space:nowrap");
        none.className = "spm-sk-nonote";
        // the quiet styles show these elsewhere (the note line, the letters), so they aren't added there
        foot.append(pill, prog, addCk, ...(quiet ? [] : [act, add, none, miss]), missText);
      }
      const want = av ? av.nextElementSibling : meta.firstElementChild;
      if (want !== foot) av ? av.after(foot) : meta.prepend(foot);
      const pill = foot.querySelector(".spm-sk-pts");
      if (pill) {
        pill.style.display = shown("points") === "text" ? "inline-flex" : "none";
        if (pill.isConnected && pill.dataset.busy !== "1") setPill(pill, info.points);
      }
      renderMissing(foot.querySelector(".spm-sk-miss"), num, info);
      const prog = foot.querySelector(".spm-sk-prog"), missText = foot.querySelector(".spm-sk-misstext");
      if (prog) {
        prog.dataset.on = ckState && listAsText ? "1" : "";
        const open = !!card.querySelector(".spm-sk-ckdrawer"), key = ckState ? `${ckState.done}|${ckState.total}|${open}|${ckState.list.map((i) => (i.done ? "1" : "0") + i.name).join("\u0001")}` : "";
        if (ckState && prog.dataset.key !== key) {
          prog.dataset.key = key;
          prog.firstChild.firstChild.style.width = `${Math.round((100 * ckState.done) / ckState.total)}%`;
          prog.lastChild.textContent = ckState.all ? `✓ ${ckState.total}/${ckState.total}` : `${ckState.done}/${ckState.total}`;
          prog.lastChild.style.color = ckState.all ? C.copy : "";
          prog._spmTip = checklistTip(ckState.list, ckState.done, ckState.total);
          prog.setAttribute("aria-label", `${prog._spmTip.head}. Opens the checklist`);
          prog.setAttribute("aria-expanded", String(open));
        }
      }
      const addCkEl = foot.querySelector(".spm-sk-addck");
      if (addCkEl) addCkEl.dataset.on = listAsText && !ckState && !(checkInfo[info.id] && checkInfo[info.id].length) ? "1" : "";
      drawerFill(card, num, info, ckState);
      if (missText) {
        const list = shown("alert") === "text" ? missingList(num, info) : [];
        missText.dataset.on = list.length ? "1" : "";
        const key = list.map((x) => x.field).join(",");
        if (missText.dataset.key !== key) {
          missText.dataset.key = key;
          missText.replaceChildren(...list.map((x) => {
            const n = missLetter(num, x, ""); n.classList.add("spm-sk-misstag"); n.removeAttribute("title");   // the row's own tooltip has the names
            return n;
          }));
          missText._spmTip = [...list.map((x) => x.label), "Click a letter to fill it in"];
          if (list.length) missText.setAttribute("aria-label", `Missing ${list.map((x) => x.label).join(", ")}`); else missText.removeAttribute("aria-label");
        }
      }
      const ni = noteInfo[info.id];
      const notes = foot.querySelector(".spm-sk-notes"), age = foot.querySelector(".spm-sk-age");
      if (notes) {
        const c = ni ? ni.count : 0;
        notes.style.display = c ? "inline-flex" : "none";
        if (notes.textContent !== String(c)) notes.textContent = String(c);
        notes.dataset.count = String(c);
      }
      if (age) {
        const days = ni && ni.last ? Math.max(0, Math.floor((Date.now() - ni.last) / 864e5)) : null;
        age.style.display = days === null ? "none" : "";
        const txt = days === null ? "" : days === 0 ? "today" : `−${days}d`;
        if (age.textContent !== txt) age.textContent = txt;
        // Amber once the newest work note is older than CFG.staleNoteDays
        const stale = days !== null && days > CFG.staleNoteDays;
        age.classList.toggle("spm-sk-stale", stale);
        age.style.fontWeight = stale ? "600" : "";
        const act = age.parentElement;   // the whole pill turns amber
        if (act) {
          act.classList.toggle("spm-sk-stale", stale);
          act.style.background = stale ? "#ffe08a" : "";
          act.style.color = stale ? "#6b4700" : "";
          act.style.borderColor = stale ? "#e0a800" : "";
          act.style.display = (ni && ni.count) || days !== null ? "inline-flex" : "none";
        }
        if (act) act.setAttribute("aria-label", `${ni ? ni.count : 0} work notes` + (days === null ? "" : `, the last ${txt === "today" ? "today" : `${days} days ago`}`) +
          (stale ? `, more than ${CFG.staleNoteDays} days` : "") + ". Hover or focus to read it.");
        // The ladder: fresh notes look best (green); none at all on a story in progress is an open
        // slot, at least as noticeable as stale notes; none where they're not expected stays quiet
        const fresh = days !== null && days <= CFG.freshNoteDays;
        if (act) act.classList.toggle("spm-sk-fresh", fresh);
        const known = !!ni, empty = known && !ni.count && days === null;
        const expected = !CFG.notesNotExpected.test(info.stateLabel || "");
        const add = foot.querySelector(".spm-sk-addnote"), none = foot.querySelector(".spm-sk-nonote");
        if (add) add.style.display = empty && expected ? "inline-flex" : "none";
        if (none) none.style.display = empty && !expected ? "" : "none";
      }
    }

    // Quiet / Metric rail: the latest work note as its own line (also the way to add one), and the
    // time in the current step on the top line, with the state when the column doesn't show it
    if (quiet) { noteRow(card, leaf, num, info, shown("note") === "off" ? null : meta); stepAge(card, num, info); }
    else { card.querySelectorAll(".spm-sk-notebox, .spm-sk-noterow").forEach((n) => n.remove()); card.querySelector(".spm-sk-stepbox")?.remove(); }

    // Size meter on the left edge: the story's share of the sprint capacity
    let meter = card.querySelector(":scope > .spm-sk-meter");
    const p = parseFloat(info.points);
    if (!settings().sizeBar || inCell("points") || !Number.isFinite(p) || p <= 0) meter?.remove();   // a circle and the rail show it themselves
    else {
      if (!meter) {
        meter = mk(document, "span", "", "position:absolute;left:0;top:0;bottom:0;width:.3em;overflow:hidden;pointer-events:none;" +
          "border-radius:.25em 0 0 .25em;background:color-mix(in srgb, currentColor 10%, transparent)");
        meter.className = "spm-ui spm-sk-meter";
        meter.append(mk(document, "span", "", "position:absolute;left:0;right:0;bottom:0"));
        card.appendChild(meter);
      }
      const share = (p / capacity()) * 100, color = shareColor(share), fill = meter.firstChild;
      fill.style.height = `${Math.min(100, Math.max(share, 3))}%`;
      fill.style.background = color;
      fill.style.opacity = color === "currentColor" ? ".55" : "1";
      meter.dataset.share = share.toFixed(1);
    }

    if (!quiet) { card.querySelectorAll(CARD_PARTS).forEach((n) => n.matches(".spm-sk-ckdrawer") || n.remove()); return; }
    if (meta) circleRow(card, leaf, num, info, meta, meta.querySelector(":scope > .spm-sk-foot"), ckState);
    railColumn(card, leaf, num, info, ckState);
    if (shown("project") !== "rail") projIcon(card, info, num);
  };

  // ⇥ Plan this story: in the card's top-right corner, shown when the card is hovered or
  // focused (the stylesheet fades it in); hidden entirely while the mode is off
  const rolloverButton = (card, num) => {
    let go = card.querySelector(":scope > .spm-roll");
    if (go && go.dataset.inst === INSTANCE) return go;
    go?.remove();
    holdPlace(card);
    go = smallButton("⇥", () => planOpen(num), document);
    go.className = "spm-ui spm-btn spm-roll";
    go.dataset.inst = INSTANCE;
    go.title = "Plan this story: record what's done and move the rest to the next sprint, or close it";
    go.setAttribute("aria-label", `Plan ${num}`);
    go.style.cssText = "position:absolute;top:6px;right:14px;z-index:2;min-width:24px;height:24px;padding:0 .35em;font-size:13px;line-height:1;" +
      "display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;" +
      "color:inherit;background:inherit;border:1px solid currentColor;border-radius:6px;cursor:pointer";
    stopCardEvents(go);
    card.appendChild(go);
    return go;
  };

  // The card's title block. Never guessed: if it can't be found, no subheader is shown.
  //  1) the smallest element whose whole text is the card's title (its aria-label), widened to
  //     the outermost element holding only that title;
  //  2) else the first part of the card's content wrapper (div.vtb-card-component-wrapper) that
  //     has text and isn't the meta section with the date and STRY number.
  const titleBlocks = new WeakMap();   // card -> its title block, looked up again once it no longer holds just the title
  const cardTitleBlock = (card) => {
    const label = (card.getAttribute("aria-label") || "").trim();
    if (label) {
      const known = titleBlocks.get(card);
      if (known && card.contains(known) && ownText(known) === label) return known;
      const hits = [...card.querySelectorAll("*")].filter((n) => !n.closest(".spm-ui") && n.textContent.trim() === label);
      if (hits.length) {
        let block = hits[hits.length - 1];   // deepest match
        // (the script's own parts, such as the sketch layout's #number, don't count as text here)
        while (block.parentElement && block.parentElement !== card &&
          ownText(block.parentElement) === label) block = block.parentElement;
        titleBlocks.set(card, block);
        return block;
      }
    }
    const wrap = card.querySelector(".vtb-card-component-wrapper");
    if (wrap) {
      for (const part of wrap.children) {
        if (part.classList.contains("spm-ui") || part.matches(".vtb-card-component-meta-wrapper, [class*='_meta']")) continue;
        if (part.querySelector("a.open-record-button, .spm-card-tools")) continue;
        if (part.textContent.trim()) return part;
      }
    }
    return null;
  };
  // Subheaders under the card title, in the STRY number's colour: the Enhancement's short
  // description, then the Project's name, each only when the story has one
  const subLine = (card, cls, after, text, tip, color) => {
    let el = card.querySelector(`.${cls}`);
    if (!text) { el?.remove(); return after; }
    if (!el || el.previousElementSibling !== after) {
      el?.remove();
      el = mk(document, "div");
      el.className = `spm-ui spm-card-sub ${cls}`;
      after.after(el);
    }
    const css = `color:${color};font-size:13px;font-weight:400;line-height:1.3;margin-top:.15em;` +
      "white-space:nowrap;overflow:hidden;text-overflow:ellipsis";
    if (el.dataset.css !== css) { el.style.cssText = css; el.dataset.css = css; }
    if (el.textContent !== text) el.textContent = text;
    if (el.title !== tip) el.title = tip;
    return el;
  };
  const isBlocked = (info) => !!info.blocked && !CFG.noRolloverStates.test(info.stateLabel || "");
  const enhancementSubheader = (card, numberLeaf, info) => {
    const enh = shown("enh") === "text" ? (info.enhancementText || "").trim() : "";
    const desc = shown("desc") === "text" ? (cardDescs[info.id] || {}).text || "" : "";
    const proj = shown("project") === "text" ? (info.projectText || "").trim() : "";
    const stop = shown("blocked") === "text" && isBlocked(info) ? `Blocked${info.blockedReason ? `: ${info.blockedReason}` : ""}` : "";
    if (!enh && !proj && !desc && !stop) { card.querySelectorAll(".spm-card-sub").forEach((n) => n.remove()); return; }
    const title = cardTitleBlock(card);
    if (!title) warnOnce("card-title", "Card title not found (aria-label / .vtb-card-component-wrapper); the lines under the title are skipped");
    if (!title) return;
    const color = cardLook.get(card)?.color || getComputedStyle(numberLeaf).color;
    const top = subLine(card, "spm-blocked-sub", title, stop, stop, C.red);
    const first = subLine(card, "spm-desc-sub", top, desc, desc, color);
    const after = subLine(card, "spm-enh-sub", first, enh, info.enhancement ? `${info.enhancement}: ${enh}` : enh, color);
    const pl = subLine(card, "spm-proj-sub", after, proj, info.project && info.project !== proj ? `Project ${info.project}: ${proj}` : `Project: ${proj}`, color);
    if (pl !== after) pl.setAttribute("aria-label", `Project: ${proj}`);
  };
  // ---- Board totals --------------------------------------------------------------
  // Visual Task Board markup (captured from the live board):
  //   column headers: li.v-lane-header-item#lane_<id> > header.vtb-lane-header > .vtb-lane-header-title
  //   swimlanes:      li.swim-lane-li > .swim-lane-header .vtb-swimlane-header-title
  //                   ... li.vtb-lane#lane_<id> (a column within the swimlane) > ... li.vtb-card
  //   card number:    a.sn-card-component-detail
  // Only visible cards count: a card or swimlane hidden by a filter (ng-hide / display:none) is
  // left out. A collapsed swimlane still counts (its cards are not filtered, just folded away).
  const isShown = (n) => !n.classList.contains("ng-hide") && getComputedStyle(n).display !== "none";
  const cardPoints = (card) => {
    const a = card.querySelector("a.sn-card-component-detail, a.open-record-button");
    const num = a && a.textContent.trim();
    const p = num && cardInfo[num] ? parseFloat(cardInfo[num].points) : NaN;
    return Number.isFinite(p) ? p : 0;
  };
  const fmtTotal = (v) => { const r = Math.round(v * 10) / 10; return `${r} ${unit(r)}`; };
  // Pills take the board's own card colours and font, so they follow the theme.
  let surface = null, surfaceAt = 0;
  const cardSurface = () => {
    if (!surface || Date.now() - surfaceAt > 5000) {
      const ref = document.querySelector("li.vtb-card:not(.ng-hide)");
      let bg = "", color = "", font = "";
      for (const n of ref ? [ref, ...ref.querySelectorAll(":scope > *, :scope > * > *")] : []) {
        const cs = getComputedStyle(n);
        if (!bg && cs.backgroundColor && cs.backgroundColor !== "rgba(0, 0, 0, 0)" && cs.backgroundColor !== "transparent") bg = cs.backgroundColor;
        if (!color) color = cs.color;
        if (!font) font = cs.fontFamily;
      }
      surface = { bg: bg || "#fff", color: color || C.text, font: font || FONT };
      surfaceAt = Date.now();
    }
    return surface;
  };
  const pillCss = () => {
    const s = cardSurface();
    return `display:inline-block;background:${s.bg};color:${s.color};font:600 13px ${s.font};line-height:1.35;` +
      `padding:.08em .7em;border-radius:1em;box-shadow:0 0 0 1px color-mix(in srgb, ${s.color} 18%, transparent);white-space:nowrap`;
  };
  // Metric rail: the totals as square boxes like the cards' points column (bold number over a
  // small PTS), instead of round pills
  const metricTotals = () => shown("points") === "rail";
  const boxCss = (vertical) => {
    const s = cardSurface();
    return `display:inline-flex;${vertical ? "flex-direction:column;align-items:center;justify-content:center;gap:1px" : "align-items:baseline;gap:.3em"};` +
      `background:${s.bg};color:${s.color};font:700 13px ${s.font};line-height:1.1;padding:.2em .45em;border-radius:3px;` +
      `box-shadow:0 0 0 1px color-mix(in srgb, ${s.color} 18%, transparent);white-space:nowrap;box-sizing:border-box`;
  };
  const styleIf = (n, css) => { if (n.dataset.css !== css) { n.style.cssText = css; n.dataset.css = css; } };
  const fillPill = (pill, kind, value, title) => {
    if (metricTotals()) {
      const r = Math.round(value * 10) / 10, key = `m|${kind}|${r}`;
      if (pill.dataset.key !== key) {
        pill.dataset.key = key;
        pill.replaceChildren(...(kind === "cell" ? [] : [mk(document, "span", "Σ", "font-weight:600;opacity:.7")]),
          Object.assign(mk(document, "span", String(r)), { className: "spm-n" }),
          Object.assign(mk(document, "span", unit(r).toUpperCase(), "font-size:11px;font-weight:600;letter-spacing:.07em;opacity:.75"), { className: "spm-u" }));
      }
    } else {
      const text = `${kind === "cell" ? "" : "Σ "}${fmtTotal(value)}`;
      if (pill.dataset.key || pill.textContent !== text) { delete pill.dataset.key; pill.textContent = text; }
    }
    if (pill.title !== title) pill.title = title;
  };
  // A column within a swimlane: a pill at the top right of the cell
  // Where a cell's total goes, measured for all cells before any is drawn: with a read after each cell's
  // changes, the browser worked the whole page out again for every cell (seconds, on a large board)
  const cellPlace = (cell, cards, boxes) => {
    // over the cards' points column: as wide as it, its right edge on the cards' right edge. Measured
    // on a card that's shown (a card hidden by a filter measures 0 and pushed the total a column
    // left); with none shown, on the column's header box
    const cr = cell.getBoundingClientRect(), card = cards.find((c) => c.getBoundingClientRect().width > 0);
    const rail = card && card.querySelector(":scope > .spm-rail");
    const hbox = card ? null : boxes.get(cell.id);
    const ref = card ? card.getBoundingClientRect() : hbox ? hbox.getBoundingClientRect() : null;
    return { right: ref && ref.width > 0 ? Math.max(0, Math.min(Math.round(cr.right - ref.right), Math.round(cr.width / 2))) : 6,
      width: rail ? Math.round(rail.getBoundingClientRect().width) : hbox ? Math.round(hbox.getBoundingClientRect().width) : 0 };
  };
  const totalCell = (cell, value, title, place) => {
    let t = cell.firstElementChild && cell.firstElementChild.classList.contains("spm-total") ? cell.firstElementChild : null;
    if (!t) {
      t = mk(document, "div");
      t.className = "spm-ui spm-total spm-total-cell";
      stopCardEvents(t);
      t.appendChild(mk(document, "span"));
      cell.prepend(t);
    }
    if (place) {
      const { right, width } = place;
      styleIf(t, `display:flex;justify-content:flex-end;padding:.3em ${right}px 0 0`);
      styleIf(t.firstElementChild, boxCss(true) + (width ? `;width:${width}px` : ""));
    } else {
      styleIf(t, "display:flex;justify-content:flex-end;padding:.3em .45em 0");
      styleIf(t.firstElementChild, pillCss());
    }
    fillPill(t.firstElementChild, "cell", value, title);
  };
  // Swimlane header: a pill right after the header's count
  const totalLane = (anchor, value, title) => {
    if (!anchor) return;
    for (const old of anchor.parentElement ? anchor.parentElement.querySelectorAll(":scope > .spm-total-lane") : []) {
      if (old !== anchor.nextElementSibling) old.remove();
    }
    let t = anchor.nextElementSibling && anchor.nextElementSibling.classList.contains("spm-total-lane") ? anchor.nextElementSibling : null;
    if (!t) {
      t = mk(document, "span");
      t.className = "spm-ui spm-total spm-total-lane";
      boardPart(t);
      anchor.after(t);
    }
    styleIf(t, (metricTotals() ? boxCss(false) : pillCss()) + ";margin-left:.6em;vertical-align:middle");
    fillPill(t, "lane", value, title);
  };
  // Column header: a pill placed just after the count and centred vertically in the header,
  // measured from where the count actually is (independent of the header's own layout)
  const totalColumn = (header, countEl, value, title) => {
    if (!header || !countEl) return;
    if (metricTotals()) { header.querySelector(":scope > .spm-total-col")?.remove(); columnBox(header, value, title); return; }
    header.querySelector(":scope > .spm-total-colbox")?.remove();
    for (const old of header.querySelectorAll(".spm-total-col")) if (old.parentElement !== header) old.remove();
    if (getComputedStyle(header).position === "static") header.style.position = "relative";
    let t = header.querySelector(":scope > .spm-total-col");
    if (!t) {
      t = mk(document, "span");
      t.className = "spm-ui spm-total spm-total-col";
      boardPart(t);
      header.appendChild(t);
    }
    const hr = header.getBoundingClientRect(), cr = countEl.getBoundingClientRect();
    // measured live from where the count is now, plus a gap relative to the header's text size
    const left = Math.round(cr.right - hr.left);
    styleIf(t, pillCss() + `;position:absolute;top:50%;left:calc(${left}px + .7em);transform:translateY(-50%)`);
    fillPill(t, "col", value, title);
  };
  // Metric rail style: the column's total as a box at the header's right end, lined up with the
  // cards' points column below it (a column sum you read straight down). The board's own ⋮ menu
  // makes room on its left through header padding that applies only while the box is there.
  const columnBox = (header, value, title) => {
    if (getComputedStyle(header).position === "static") header.style.position = "relative";
    let box = header.querySelector(":scope > .spm-total-colbox");
    if (!box) {
      box = mk(document, "span", "", "position:absolute;top:0;bottom:0;display:flex;flex-direction:column;align-items:center;justify-content:center;" +
        "gap:.18em;border-left:1px solid color-mix(in srgb, currentColor 30%, transparent);line-height:1;color:inherit;pointer-events:auto");
      box.className = "spm-ui spm-total spm-total-colbox";
      boardPart(box);
      box.append(Object.assign(mk(document, "span", "", "font-size:14px;font-weight:700"), { className: "spm-n" }),
        Object.assign(mk(document, "span", "", "font-size:11px;text-transform:uppercase;letter-spacing:.07em;opacity:.8"), { className: "spm-u" }),
        Object.assign(mk(document, "span", "", "position:relative;display:block;width:1.8em;height:.24em;border-radius:.12em;overflow:hidden;" +
          "background:color-mix(in srgb, currentColor 25%, transparent)"), { className: "spm-colbox-bar" }));
      box.lastChild.append(mk(document, "span", "", "position:absolute;left:0;top:0;bottom:0"));
      header.appendChild(box);
    }
    // line up with the points column of a card under this header
    const hr = header.getBoundingClientRect();
    const card = [...document.querySelectorAll("li.vtb-card")].find((c) => { const r = c.getBoundingClientRect(), x = (r.left + r.right) / 2; return r.width && x >= hr.left && x <= hr.right; });
    const rail = card && card.querySelector(":scope > .spm-rail");
    const right = card ? Math.max(0, Math.round(hr.right - card.getBoundingClientRect().right)) : 0;
    const width = rail ? Math.round(rail.getBoundingClientRect().width) : 0;
    const css = `right:${right}px;width:${width ? `${width}px` : "3.6em"}`;
    if (box.dataset.pos !== css) {
      box.style.right = `${right}px`; box.style.width = width ? `${width}px` : "3.6em";
      header.style.setProperty("--spm-colbox-room", `calc(${width ? `${width}px` : "3.6em"} + ${right}px + .5em)`);
      box.dataset.pos = css;
    }
    const v = Math.round(value * 10) / 10, cap = boardCap ? boardCap.cap : capacity(), share = (v / cap) * 100;
    const key = `${v}|${cap}`;
    if (box.dataset.key !== key) {
      box.dataset.key = key;
      box.querySelector(".spm-n").textContent = String(v);
      box.querySelector(".spm-u").textContent = unit(v);
      // a column is measured against the whole sprint: amber over 90%, red over 100% (as the sprint total)
      const fill = box.querySelector(".spm-colbox-bar").firstChild, c = share > 100 ? C.red : share > 90 ? "#e0a800" : "currentColor";
      fill.style.width = `${Math.min(100, Math.max(v > 0 ? share : 0, v > 0 ? 3 : 0))}%`;
      fill.style.background = c === "currentColor" ? "currentColor" : c;
      box.title = `${title}: ${v} ${unit(v)}, ${Math.round(share)}% of a ${cap}-point sprint`;
      box.setAttribute("aria-label", box.title);
    }
  };
  // Put header totals after the header's own count ("Draft 27 Σ 120 pts"): skip past numeric
  // siblings that follow the title (and, if there are none, ones next to its parent).
  const afterCount = (title) => {
    if (!title) return null;
    const numeric = (n) => n && !n.classList.contains("spm-total") && /^\d+$/.test(n.textContent.trim());
    for (const start of [title, title.parentElement]) {
      if (!start) continue;
      let anchor = start, n = start.nextElementSibling;
      while (numeric(n)) { anchor = n; n = n.nextElementSibling; }
      if (anchor !== start) return anchor;
    }
    return title;
  };
  const removeTotals = () => { document.querySelectorAll(".spm-total, .spm-sprint-total").forEach((n) => n.remove()); clearRings(); };
  CLEANUPS.boardTotals = removeTotals;
  const boardTotals = () => {
    if (!CFG.boardTotals || !document.body || !isBoardFrame()) return;
    if (!settings().totals) { removeTotals(); return; }
    // Not one card's story could be read (refused, or the cards have changed): no total rather than a wrong 0
    const known = [...document.querySelectorAll("li.vtb-card")];
    if (!known.some(infoOf)) { removeTotals(); return; }
    const swimlanes = [...document.querySelectorAll("li.swim-lane-li")];
    const headers = [...document.querySelectorAll("li.v-lane-header-item")];
    if (!headers.length && document.querySelector("li.vtb-card")) warnOnce("columns", "Column headers (li.v-lane-header-item) not found; column totals skipped");
    ensureStyles();
    const colTotals = {};
    const showColumns = (tip) => {
      for (const h of headers) {
        totalColumn(h.querySelector("header.vtb-lane-header") || h, afterCount(h.querySelector(".vtb-lane-header-title")), colTotals[h.id] || 0, tip);
      }
    };
    // A board without swimlanes: each column's own cards. Columns are matched to their headers by
    // id (lane_<id>, as with swimlanes); if the board's columns carry no ids, by position: the
    // cards that sit under each header.
    if (!swimlanes.length) {
      const cards = [...document.querySelectorAll("li.vtb-card")].filter(isShown);
      if (!cards.length) return;
      const cells = [...document.querySelectorAll("li.vtb-lane")].filter((c) => c.id && headers.some((h) => h.id === c.id));
      if (cells.length) {
        for (const cell of cells) for (const card of cell.querySelectorAll("li.vtb-card")) if (isShown(card)) colTotals[cell.id] = (colTotals[cell.id] || 0) + cardPoints(card);
      } else {
        const cols = headers.map((h) => ({ id: h.id, r: h.getBoundingClientRect() }));
        for (const card of cards) {
          const r = card.getBoundingClientRect(), x = (r.left + r.right) / 2;
          const col = cols.find((c) => x >= c.r.left && x <= c.r.right);
          if (col) colTotals[col.id] = (colTotals[col.id] || 0) + cardPoints(card);
        }
      }
      showColumns("Points of the visible cards in this column");
      // Several sprints on one board (columns by sprint, or a board not filtered to one sprint):
      // no single sprint total and no capacity rings. Decided from the stories' data, not the layout.
      const sprints = new Set(cards.map(infoOf).filter(Boolean).map((i) => i.sprint).filter(Boolean));
      if (sprints.size > 1) {
        document.querySelectorAll(".spm-sprint-total").forEach((n) => n.remove());
        clearRings();
        noteOnce("several-sprints", `This board shows stories from ${sprints.size} sprints, so the sprint total and capacity rings are off here (they'd add up several sprints)`);
        return;
      }
      sprintTotal(cards);
      capacityRings();
      return;
    }
    // Read everything first, then draw (see cellPlace)
    const boxes = new Map(headers.map((h) => [h.id, h.querySelector(".spm-total-colbox")])), rail = metricTotals(), cells = [], lanes = [];
    for (const sl of swimlanes) {
      const laneShown = isShown(sl);
      let laneTotal = 0;
      for (const cell of sl.querySelectorAll("li.vtb-lane")) {
        const cards = [...cell.querySelectorAll("li.vtb-card")].filter(isShown);
        const cellTotal = cards.reduce((sum, card) => sum + cardPoints(card), 0);
        if (laneShown) {
          colTotals[cell.id] = (colTotals[cell.id] || 0) + cellTotal;
          laneTotal += cellTotal;
        }
        cells.push([cell, cellTotal, rail ? cellPlace(cell, cards, boxes) : null]);
      }
      lanes.push([afterCount(sl.querySelector(".vtb-swimlane-header-title")), laneTotal]);
    }
    for (const [cell, total, place] of cells) totalCell(cell, total, "Points of the visible cards in this column of this swimlane", place);
    for (const [anchor, total] of lanes) totalLane(anchor, total, "Points of the visible cards in this swimlane, all columns");
    showColumns("Points of the visible cards in this column, all swimlanes");
    document.querySelectorAll(".spm-sprint-total").forEach((n) => n.remove());   // several sprints: no single total
    clearRings();
    boardCap = null;
  };

  // ---- Sprint total -------------------------------------------------------------
  // On a board without swimlanes (one sprint, e.g. the Agile board's sprint tracking): the number
  // of visible stories, their points, and the share of the sprint capacity (⚙), beside the board's
  // title. Neutral up to 90%, amber up to 100%, red above. Follows the board's filter, like the
  // column totals. If no title can be found, it sits on a thin line above the column headers.
  // The sprint's own capacity: the sprint most of the visible stories are in, read once (refreshed
  // every 5 minutes); its capacity field is CFG.sprintCapacityField or the first numeric field
  // named like capacity / velocity. Used for the whole team, i.e. when no card is filtered out.
  const sprintCaps = {};   // sprint sys_id -> { cap, field, label } | { none } | "loading"
  const sprintCapacity = (stories) => {
    const tally = {};
    for (const c of stories) {
      const a = c.querySelector("a.sn-card-component-detail, a.open-record-button"), ci = a && cardInfo[a.textContent.trim()];
      if (ci && ci.sprint) tally[ci.sprint] = (tally[ci.sprint] || 0) + 1;
    }
    const id = Object.keys(tally).sort((x, y) => tally[y] - tally[x])[0];
    if (!id || !/^\w+$/.test(id)) return null;
    const known = sprintCaps[id];
    if (!known || (known !== "loading" && Date.now() - known.at > 5 * 60 * 1000)) {
      sprintCaps[id] = "loading";
      api(`/api/now/table/rm_sprint/${id}?sysparm_exclude_reference_link=true`).then((r) => {
        r = r || {};
        const num = (f) => { const x = parseFloat(r[f]); return Number.isFinite(x) && x > 0 ? x : 0; };
        const names = CFG.sprintCapacityField ? [CFG.sprintCapacityField]
          : ["capacity", "team_capacity", "sprint_capacity", "planned_capacity", "velocity", "team_velocity",
             ...Object.keys(r).filter((f) => /capacity|velocity/i.test(f))];
        const field = names.find((f) => num(f));
        sprintCaps[id] = field ? { cap: num(field), field, label: r.short_description || r.number || "", at: Date.now() }
          : { none: true, at: Date.now() };
        if (!field) log("sprint capacity: no capacity or velocity field with a value on", r.number || id, "- using the ⚙ capacity");
      }).catch((err) => { sprintCaps[id] = { none: true, at: Date.now(), error: err.message }; });
      return null;
    }
    return known === "loading" || known.none ? null : known;
  };
  let boardCap = null;   // { cap, why, … }: the capacity the board's totals are measured against
  // Capacity for the column and sprint totals (cards are always measured against one person's
  // capacity in ⚙): the group's pooled capacity, unless the filter leaves one person's stories:
  //   - one person selected (cards hidden, all visible stories theirs): that person, the ⚙ capacity
  //   - otherwise the sprint record's capacity field (sprintCapacity), if it has one
  //   - otherwise an estimate: ⚙ capacity × the number of people with stories on the board
  const infoOf = (c) => { const a = c.querySelector("a.sn-card-component-detail, a.open-record-button"); return a && cardInfo[a.textContent.trim()]; };
  const peopleChips = () => [...document.querySelectorAll("div.vtb-filter-pill_user")];
  const totalsCapacity = (all, stories, hidden) => {
    const people = (cards) => new Set(cards.map(infoOf).filter(Boolean).map((i) => i.assignee).filter(Boolean));
    // the board's own people filter: one selected = that person; several = their capacities added
    const chips = peopleChips(), selected = chips.filter((c) => c.classList.contains("state-selected")).length;
    if (chips.length && selected === 1) return { cap: capacity(), why: "individual" };
    if (chips.length && selected > 1) return { cap: capacity() * selected, why: "selected", people: selected };
    const shownPeople = people(stories);
    if (!chips.length && hidden > 0 && shownPeople.size === 1) return { cap: capacity(), why: "individual" };
    const sc = sprintCapacity(stories.length ? stories : all);
    if (sc) return { ...sc, why: "sprint" };
    const everyone = people(all).size;
    return everyone > 1 ? { cap: capacity() * everyone, why: "estimate", people: everyone } : { cap: capacity(), why: "individual" };
  };

  // ---- Capacity rings on the people filter -----------------------------------------
  // Single-sprint boards: each person's chip in the board's filter bar (div.vtb-filter-pill_user,
  // name in .vtb-filter-pill-label) gets a ring around its avatar (.user-pill): their stories'
  // points in this sprint against their capacity (⚙), green done, blue doing, grey to do; past
  // 100% the overflow wraps round in red. Counts every card on the board, filtered or not, so
  // the rings don't change as you filter. Matched by name to the stories' Assigned to.
  const RING = { done: C.copy, doing: C.original, todo: "#9fb3c2", free: "#e3e8ec", over: C.red };
  const ringTotals = () => {
    const by = {};
    for (const card of document.querySelectorAll("li.vtb-card")) {
      const i = infoOf(card);
      if (!i || !i.assigneeName || CFG.skipStates.test(i.stateLabel || "")) continue;
      const p = parseFloat(i.points) || 0;
      const t = (by[i.assigneeName.trim().toLowerCase()] = by[i.assigneeName.trim().toLowerCase()] || { done: 0, doing: 0, todo: 0, n: 0 });
      const k = CFG.doneStates.test(i.stateLabel || "") ? "done" : CFG.toDoStates.test(i.stateLabel || "") ? "todo" : "doing";
      t[k] += p; t.n++;
    }
    return by;
  };
  const clearRings = () => {
    document.querySelectorAll(".spm-ring").forEach((n) => n.remove());
    for (const chip of peopleChips()) {
      chip.classList.remove("spm-ring-chip");
      for (const n of chip.querySelectorAll("[data-spm-saved-title]")) { n.setAttribute(n.dataset.spmSavedAttr, n.dataset.spmSavedTitle); delete n.dataset.spmSavedTitle; delete n.dataset.spmSavedAttr; }
      chip.querySelector(".spm-ring-pct")?.remove();
    }
  };
  const capacityRings = () => {
    if (!settings().capacityRings) { clearRings(); return; }
    const chips = peopleChips();
    if (!chips.length) return;
    const by = ringTotals(), cap = capacity();
    for (const chip of chips) {
      const av = chip.querySelector(".user-pill, .avatar-container");
      const nameEl = chip.querySelector(".vtb-filter-pill-label");
      if (!av || !nameEl) continue;
      const name = nameEl.textContent.trim(), t = by[name.toLowerCase()] || { done: 0, doing: 0, todo: 0, n: 0 };
      const total = t.done + t.doing + t.todo;
      // the board's own name tooltips step aside while the ring's details show on hover
      for (const [n, attr] of /** @type {[Element, string][]} */ ([[chip.querySelector(".vtb-filter-pill-wrapper"), "data-original-title"], [av, "title"]])) {
        const v = n && n.getAttribute(attr);
        if (v) { n.dataset.spmSavedTitle = v; n.dataset.spmSavedAttr = attr; n.setAttribute(attr, ""); }
      }
      chip.classList.add("spm-ring-chip");
      let ring = av.querySelector(":scope > .spm-ring");
      if (!ring) {
        ring = mk(document, "span", "", "position:absolute;inset:-3px;border-radius:50%;pointer-events:none;z-index:0;" +
          "-webkit-mask:radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2.5px));mask:radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2.5px))");
        ring.className = "spm-ui spm-ring";
        av.appendChild(ring);
        hoverTip(chip, () => chip._spmTip && showListTip(chip, chip._spmTip.head, chip._spmTip.lines));
        chip.tabIndex = 0;
      }
      const key = `${t.done}|${t.doing}|${t.todo}|${cap}`;
      if (ring.dataset.key !== key) {
        ring.dataset.key = key;
        const deg = (v) => (v / cap) * 360;
        const seg = []; let a = 0;
        for (const [k, c] of [["done", RING.done], ["doing", RING.doing], ["todo", RING.todo]]) {
          if (!t[k]) continue;
          const end = Math.min(360, a + deg(t[k]));
          if (end > a) seg.push(`${c} ${a}deg ${end}deg`);
          a = end;
        }
        if (a < 360) seg.push(`${RING.free} ${a}deg 360deg`);
        let bg = `conic-gradient(${seg.join(",")})`;
        if (total > cap) { const over = Math.min(360, deg(total - cap)); bg = `conic-gradient(${RING.over} 0deg ${over}deg, transparent ${over}deg 360deg), ${bg}`; }
        ring.style.background = bg;
        const pct = Math.round((total / cap) * 100);
        let badge = chip.querySelector(".spm-ring-pct");
        if (total > cap) {
          if (!badge) { badge = mk(document, "span", "", `margin-left:.35em;color:${C.red};font-weight:700;font-size:11px`); badge.className = "spm-ui spm-ring-pct"; nameEl.after(badge); }
          badge.textContent = `${pct}%`;
        } else badge?.remove();
        const r = (v) => Math.round(v * 10) / 10;
        chip._spmTip = { head: `${name} · ${r(total)} of ${cap} pts (${pct}%)`,
          lines: [`Done ${r(t.done)} · Doing ${r(t.doing)} · To do ${r(t.todo)}`, `${t.n} stor${t.n === 1 ? "y" : "ies"} on this board · click to filter (the board's own filter)`] };
        chip.setAttribute("aria-description", chip._spmTip.head);
      }
    }
  };

  // An element's text without the script's own additions (the sprint total sits inside the title)
  const ownText = (n) => { if (!n.querySelector(".spm-ui")) return n.textContent.trim(); const c = n.cloneNode(true); c.querySelectorAll(".spm-ui").forEach((x) => x.remove()); return c.textContent.trim(); };
  // Where the board's title is (null: nowhere). Kept until something on the board changes
  let titleAt;   // undefined: look for it
  const boardTitle = () => {
    if (titleAt === undefined || (titleAt && !(titleAt.isConnected && isShown(titleAt)))) titleAt = findBoardTitle();
    return titleAt;
  };
  const findBoardTitle = () => {
    if (CFG.sprintTotalAnchor) { const n = document.querySelector(CFG.sprintTotalAnchor); if (n) return n; }
    const cols = document.querySelector(".v-lane-headers, li.v-lane-header-item");
    const pick = (sel) => {
      const cands = [...document.querySelectorAll(sel)].filter((n) =>
        !n.closest(".spm-ui, li.vtb-card, li.v-lane-header-item, li.swim-lane-li, .modal, #sn-spm-settings, a, button, nav, [role='tab'], [role='tablist']") &&
        isShown(n) && /\bsprint\b/i.test(ownText(n)) && ownText(n).length < 120 &&
        (!cols || !!(n.compareDocumentPosition(cols) & Node.DOCUMENT_POSITION_FOLLOWING)));
      // the innermost one: the title itself, not a wrapper around the whole header
      return cands.find((n) => !cands.some((m) => m !== n && n.contains(m))) || null;
    };
    // real headings first; then anything styled as a title
    return pick("h1, h2, h3, [role='heading']") || pick("[class*='title'], [class*='Title']");
  };
  const sprintTotal = (shown) => {
    let box = document.querySelector(".spm-sprint-total");
    if (!settings().totals || !settings().sprintTotal) { box?.remove(); return; }
    const all = [...document.querySelectorAll("li.vtb-card")];
    const stories = shown.filter((c) => { const a = c.querySelector("a.sn-card-component-detail, a.open-record-button"); return a && NUM_RE.test(a.textContent.trim()); });
    const pts = Math.round(stories.reduce((t, c) => t + cardPoints(c), 0) * 10) / 10;
    const hidden = all.length - shown.length;
    const tc = totalsCapacity(all, stories, hidden);
    boardCap = tc;
    try { window.top.__spmTeamCap = tc; } catch {}   // for ⚙ > Totals > Team
    const cap = tc.cap, share = (pts / cap) * 100;
    const color = share > 100 ? C.red : share > 90 ? "#e0a800" : "color-mix(in srgb, currentColor 55%, transparent)";
    const title = boardTitle();
    const inline = !!title;
    if (box && box.dataset.inline !== String(inline)) { box.remove(); box = null; }
    if (!box) {
      box = mk(document, inline ? "span" : "div", "", inline
        ? "display:inline-flex;align-items:center;gap:.6em;margin-left:1.2em;padding-left:1em;vertical-align:middle;white-space:nowrap;" +
          "border-left:1px solid color-mix(in srgb, currentColor 22%, transparent);font-size:13px;font-weight:400;line-height:1.3"
        : "display:flex;align-items:center;gap:.6em;padding:.35em .6em;font-size:13px;white-space:nowrap");
      box.className = "spm-ui spm-sprint-total";
      box.dataset.inline = String(inline);
      box.setAttribute("role", "status");
    }
    if (inline && box.parentElement !== title) title.appendChild(box);
    if (!inline) {
      const anchor = document.querySelector(".v-lane-headers") || document.querySelector("li.v-lane-header-item")?.parentElement;
      if (!anchor) { box.remove(); return; }
      if (box.nextElementSibling !== anchor) anchor.before(box);
    }
    // stories in progress with no work notes yet (only once the counts have been read)
    const silent = stories.filter((c) => {
      const a = c.querySelector("a.sn-card-component-detail, a.open-record-button"), ci = a && cardInfo[a.textContent.trim()];
      const ni = ci && noteInfo[ci.id];
      return ni && !ni.count && !CFG.notesNotExpected.test(ci.stateLabel || "");
    }).length;
    const key = `${stories.length}|${pts}|${cap}|${hidden}|${silent}|${tc.why}`;
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    const big = (t) => mk(document, "b", t, "font-size:14px;font-weight:700");
    const muted = (t) => mk(document, "span", t, "opacity:.65");
    const bar = mk(document, "span", "", "position:relative;display:inline-block;width:7em;height:.42em;border-radius:.21em;overflow:hidden;" +
      "background:color-mix(in srgb, currentColor 15%, transparent)");
    bar.append(mk(document, "span", "", `position:absolute;left:0;top:0;bottom:0;width:${Math.min(100, Math.max(share, 2))}%;background:${color}`));
    const pct = mk(document, "span", `${Math.round(share)}% of ${cap}` +
      (tc.why === "sprint" ? " (team capacity)" : tc.why === "estimate" ? ` (team: ${tc.people} × ${capacity()})`
        : tc.why === "selected" ? ` (${tc.people} people × ${capacity()})` : " (one person)"), share > 100 ? `color:${C.red};font-weight:600` : share > 90 ? "color:#a15c00;font-weight:600" : "opacity:.75");
    box.replaceChildren(
      mk(document, "span", "", ""), bar, pct);
    /** @type {Element} */ (box.firstChild).append(big(String(stories.length)), muted(stories.length === 1 ? " story " : " stories "), big(String(pts)), muted(` ${unit(pts)}`));
    if (silent > 0) box.append(Object.assign(mk(document, "span", `· ${silent} in progress with no notes`, "color:#a15c00"), { className: "spm-sprint-silent" }));
    if (hidden > 0) box.append(muted(`(filtered: ${hidden} hidden)`));
    box.title = `${pts} ${unit(pts)} on ${stories.length} visible stor${stories.length === 1 ? "y" : "ies"}: ${Math.round(share)}% of ` +
      (tc.why === "sprint" ? `the team's capacity, ${cap} points, from the sprint (${tc.label ? `${tc.label}, ` : ""}field ${tc.field})`
        : tc.why === "estimate" ? `an estimated team capacity of ${cap} points (${tc.people} people with stories × ${capacity()} in ⚙; the sprint record has no capacity field)`
        : tc.why === "selected" ? `the capacity of the ${tc.people} people selected in the filter, ${cap} points (${tc.people} × ${capacity()} in ⚙)`
        : `one person's capacity, ${cap} points (⚙)`) +
      (hidden > 0 ? `. ${hidden} card${hidden === 1 ? " is" : "s are"} hidden by the board's filter and not counted.` : "");
  };

  // ---- The story form ------------------------------------------------------------
  // A header over the form (its number, title and "Show all fields") and what's missing on it
  const formHeader = (num, title) => {
    document.getElementById("sn-spm-card")?.remove();
    const card = el("div", "", "margin:6px 8px"), head = el("div"), sub = el("span", title ? `${num} "${title}"` : num);
    card.id = "sn-spm-card"; card.className = "spm-ui spm-card"; head.className = "spm-head"; sub.className = "spm-sub";
    sub.title = sub.textContent;
    card.style.setProperty("--spm-c", C.original);
    head.append(sub, condensedButton());
    card.append(head);
    document.body.prepend(card);
  };
  let formShown = "";   // the story whose header is drawn on this page
  const processForm = () => {
    if (!isOn() || !document.body || !onStoryForm()) return;
    const num = storyNumber();
    if (!num.startsWith("STRY")) return;
    checkRequired();
    showInCondensed(missingMandatory());
    if (formShown === num) return;
    formShown = num;
    formHeader(num, gf().getValue("short_description") || "");
    let state = "";
    try { const sel = gf().getControl("state"); state = sel.options[sel.selectedIndex].text; } catch {}
    banner("save your changes with ServiceNow's own buttons." + (CFG.noRolloverStates.test(state) || !gf().getValue(CFG.sprintField) || !settings().rollover ? ""
      : ` To finish ${num} or move it to the next sprint, close this form and click ⇥ on its card.`));
  };

  // ---- Plan the sprint: a queue of the sprint's unfinished stories ---------------------------
  // One story at a time, in a small dialog over the board that asks what happened to it: partly done
  // (work completed beside work remaining), not worked on, finished or cancelled. Nothing is written
  // until Submit. Then the finished part (if there is one) is created already filled in and
  // Complete, the story itself is changed, and the next one loads.
  // In the code, "copy" is the completed copy and "orig" the story itself.
  const PLAN_KINDS = { state: "choice", story_points: "number", sprint: "sprint", description: "text", acceptance_criteria: "html" };   // the rest: ref
  const plan = { open: false, at: 0, queue: [], drafts: {}, recs: {}, results: {}, touched: new Set(), info: {}, stories: [], sprints: [], next: {}, nextBad: {}, full: {}, ahead: {}, run: null, sprint: "", busy: false, msg: "", sig: "" };
  const planRoot = () => document.getElementById("sn-spm-plan");
  const px = (tag, cls, text) => { const n = mk(document, tag, text); if (cls) n.className = cls; return n; };
  const planFieldOn = (f) => !!settings()[`plan_${f}`];
  const planCurrent = () => plan.queue[plan.at];
  const ensurePlanStyles = () => {
    if (document.getElementById("sn-spm-plan-style")) return;
    const css = mk(document, "style");
    css.id = "sn-spm-plan-style";
    css.textContent = `
      #sn-spm-plan{position:fixed;inset:0;z-index:2147483000;display:flex;background:rgba(3,45,66,.45);font-size:14px}
      .spm-pl-mid{flex:1;min-width:0;box-sizing:border-box;height:100%;display:flex;align-items:center;justify-content:center;padding:16px}
      #sn-spm-plan .spm-pl-box{outline:0;display:flex;flex-direction:column;width:780px;max-width:100%;max-height:100%;position:relative;background:#fff;color:${C.text};border-radius:8px;box-shadow:0 12px 40px rgba(3,45,66,.35);overflow:hidden}
      #sn-spm-plan button,#sn-spm-plan input,#sn-spm-plan select,#sn-spm-plan textarea{font-family:inherit;font-size:14px;margin:0}
      #sn-spm-plan button.spm-btn,#sn-spm-plan .spm-pl-head select{font-size:13px}
      /* fields: light grey under the pointer, white with the accent border while editing */
      #sn-spm-plan .spm-input:focus{background:#fff;border-color:#278efc}
      #sn-spm-plan :is(button,select,a,input):focus-visible{outline:2px solid #278efc;outline-offset:1px}
      .spm-pl-head{display:flex;align-items:center;gap:8px;padding:8px 12px 8px 16px;font-size:13px;border-bottom:1px solid ${C.line}}
      .spm-pl-head select{width:auto;max-width:260px;padding:3px 8px}
      /* two batteries, over the two cards below: this sprint's points drain, the next sprint's fill up */
      .spm-pl-bars{display:flex;align-items:flex-start;gap:8px;padding:8px 16px;font-size:13px;border-bottom:1px solid ${C.line}}.spm-pl-bars > .spm-pl-to{align-self:flex-start;margin-top:21px}
      .spm-pl-bar{flex:1 1 0;min-width:0}.spm-pl-bar > div{display:flex;flex-wrap:wrap;gap:0 12px}.spm-pl-bar b{font-weight:600}.spm-pl-left{margin-left:auto}.spm-pl-left.spm-over{color:${C.red};font-weight:600}
      .spm-pl-bar > .spm-pl-cell{position:relative;flex-wrap:nowrap;box-sizing:border-box;height:18px;margin:4px 5px 4px 0;padding:2px;border:1px solid #8496a3;border-radius:4px}
      .spm-pl-cell::after{content:"";position:absolute;right:-5px;top:4px;bottom:4px;width:4px;border-radius:0 2px 2px 0;background:#8496a3}
      .spm-pl-track{flex:1;min-width:0;position:relative;border-radius:2px;background:#eef2f4;overflow:hidden;display:flex}.spm-pl-fill{flex:none;height:100%;background:${C.original}}.spm-pl-fill.spm-dra{background:#a9b7c1}
      .spm-pl-cap{position:absolute;top:0;bottom:0;width:2px;margin-left:-1px;background:${C.red}}
      .spm-pl-key{min-height:17px;font-size:11px;color:${C.muted}}.spm-pl-pt::before{content:"";display:inline-block;width:8px;height:8px;margin-right:4px;border-radius:2px;background:#a9b7c1}.spm-pl-pt.spm-com::before{background:${C.original}}.spm-pl-pt.spm-don::before{background:${C.copy}}
      #sn-spm-plan .spm-pl-head > .spm-pl-fieldsbtn{margin-left:auto}
      .spm-pl-body{padding:12px 16px;overflow-y:auto;display:flex;flex-direction:column;gap:10px}
      .spm-pl-body > *{flex:0 0 auto}
      .spm-pl-meta{display:flex;gap:12px;font-size:13px;color:${C.muted};white-space:nowrap}.spm-pl-meta a{color:${C.original}}.spm-pl-meta span:last-child{min-width:0;overflow:hidden;text-overflow:ellipsis}
      #sn-spm-plan input.spm-pl-title{font-size:20px;padding:1px 6px;margin-left:-7px;width:calc(100% + 14px)}
      #sn-spm-plan input.spm-pl-title:not(:hover):not(:focus){border-color:transparent}
      .spm-pl-q{font-size:13px;font-weight:600;margin-bottom:4px}
      .spm-pl-mode{display:flex;border:1px solid ${C.border};border-radius:6px;overflow:hidden}
      .spm-pl-mode label{flex:1;padding:5px 4px;cursor:pointer;margin:0;font-weight:400;text-align:center}.spm-pl-mode label + label{border-left:1px solid ${C.border}}
      .spm-pl-mode label:not(.spm-on):hover{background:#f4f6f8}
      .spm-pl-mode label.spm-on{background:#e8f1fb;color:${C.original};font-weight:600}.spm-pl-mode label:focus-within{outline:2px solid #278efc;outline-offset:-2px}
      .spm-pl-say{font-size:13px;margin-top:-4px}
      .spm-pl-parts{display:grid;gap:8px}.spm-pl-parts.spm-two{grid-template-columns:minmax(0,1fr) auto minmax(0,1fr)}.spm-pl-to{align-self:center;color:${C.original};font-size:20px;line-height:1}
      .spm-pl-part{flex:1 1 0;box-sizing:border-box;min-width:0;border:1px solid ${C.line};border-radius:4px;padding:6px 10px 10px}.spm-pl-part.spm-done{background:#e9edf0}
      .spm-pl-top{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:20px;margin-bottom:4px}.spm-pl-top b{font-size:14px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .spm-pl-chip{flex:none;box-sizing:border-box;height:18px;padding:0 8px;border:1px solid #c9d1d8;border-radius:9px;background:#e9edf0;color:#44515c;font-size:11px;line-height:16px;font-weight:600;white-space:nowrap}
      .spm-pl-chip.spm-will{background:#e8f5e9;border-color:#a5d6a7;color:#1b5e20}.spm-pl-chip.spm-saved{background:${C.copy};border-color:${C.copy};color:#fff}.spm-pl-tick{display:inline-block}
      .spm-pl-chip.spm-new{animation:spm-pl-green .16s ease-out}.spm-new .spm-pl-tick{animation:spm-pl-tick .2s ease-out}
      @keyframes spm-pl-green{from{background:#e9edf0;border-color:#c9d1d8;color:#44515c}}@keyframes spm-pl-tick{from{transform:scale(.6)}}
      .spm-pl-row{display:flex;flex-wrap:wrap;gap:6px 8px}.spm-pl-shared{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 12px}
      .spm-pl-f{flex:1 1 120px;min-width:0;font-size:11px;color:${C.muted}}.spm-pl-f.spm-pts{flex:0 0 56px}.spm-pl-f.spm-wide{flex-basis:100%;grid-column:1 / -1}
      #sn-spm-plan .spm-pl-f .spm-input{display:block;font-size:13px;padding:4px 6px;min-height:29px}
      .spm-pl-f input[type=number]{appearance:textfield;-moz-appearance:textfield}.spm-pl-f input[type=number]::-webkit-inner-spin-button{display:none}
      .spm-pl-k{font-size:13px;color:${C.muted}}
      .spm-pl-opts{position:fixed;box-sizing:border-box;z-index:4;background:#fff;border:1px solid ${C.border};border-radius:4px;box-shadow:0 6px 18px rgba(3,45,66,.2);color:${C.text};overflow-y:auto}
      .spm-pl-opts:empty{display:none}.spm-pl-opts div{padding:4px 8px;cursor:pointer;font-size:13px}.spm-pl-opts div.spm-on,.spm-pl-opts div[role=option]:hover{background:#e8f1fb}
      .spm-pl-opts .spm-pl-opthead{padding:6px 8px 2px;font-size:11px;font-weight:600;color:${C.muted};cursor:default}.spm-pl-opts .spm-pl-optclear{border-top:1px solid ${C.line}}.spm-pl-opts .spm-pl-optnote{color:${C.muted};cursor:default}
      #sn-spm-plan button.spm-pl-undo{float:right;padding:0;border:0;background:none;color:${C.original};font-size:11px;line-height:inherit;cursor:pointer;text-decoration:underline}#sn-spm-plan button[hidden]{display:none}
      .spm-pl-note{display:block;margin:6px 0 0;font-size:11px;font-weight:400;color:${C.muted}}#sn-spm-plan .spm-pl-note textarea{display:block;min-height:48px;font-size:13px}
      .spm-pl-also{display:flex;align-items:center;gap:6px;margin:6px 0 0;font-size:13px;font-weight:400;cursor:pointer}.spm-pl-also[hidden]{display:none}.spm-pl-also input{flex:none;margin:0}.spm-pl-also a{min-width:0;overflow:clip;text-overflow:ellipsis;color:${C.original}}.spm-pl-also > span{display:flex;min-width:0;white-space:pre}.spm-pl-also span span{flex:none}
      .spm-pl-slot{flex:1 1 0;min-width:0;position:relative;display:flex}.spm-pl-slot > .spm-pl-card{background:#fff;border-color:${C.border};transition:transform .2s ease,box-shadow .2s ease}
      .spm-pl-next{border:1px dashed ${C.border}}.spm-pl-next > .spm-pl-k{margin-top:8px}
      .spm-pl-of{align-self:flex-end;padding-bottom:6px;font-size:13px;color:${C.muted}}
      .spm-pl-card + .spm-pl-ghost,.spm-pl-ghost:not(:only-child){position:absolute;inset:0}.spm-pl-big{font-size:20px;margin-top:8px}.spm-pl-ghost a{color:${C.original}}
      .spm-pl-slot > .spm-lift,.spm-pl-slot > .spm-fly{margin-top:34px}.spm-pl-slot > .spm-lift{transform:translate(10px,0);box-shadow:0 8px 20px rgba(3,45,66,.25);z-index:1}.spm-pl-slot > .spm-fly{z-index:1;box-shadow:0 8px 20px rgba(3,45,66,.25)}
      @media (prefers-reduced-motion:reduce){.spm-pl-slot > .spm-pl-card{transition:none}.spm-pl-chip.spm-new,.spm-new .spm-pl-tick{animation:none}}
      .spm-pl-msg{font-size:13px;padding:8px 12px;border-radius:4px;background:#fff4d6;color:#6b4700}.spm-pl-msg.spm-bad{background:#fdecea;color:#7f1d1d}
      .spm-pl-foot{display:flex;align-items:center;gap:8px;padding:8px 16px;border-top:1px solid ${C.line}}
      .spm-pl-last{flex:1;min-width:0;font-size:13px;color:${C.muted}}.spm-pl-last a,.spm-pl-list a{color:${C.original}}.spm-pl-last .spm-pl-tick{color:${C.copy};font-weight:600}
      #sn-spm-plan button.spm-pl-go{background:${C.copy};border-color:${C.copy};color:#fff;font-weight:600;padding:5px 16px}
      #sn-spm-plan button:disabled{opacity:.55;cursor:default}
      .spm-pl-list{margin:0;padding:0;list-style:none;font-size:13px}.spm-pl-list li{display:flex;gap:8px;padding:6px 0;border-top:1px solid ${C.line}}.spm-pl-list span:nth-child(2){flex:1}
      .spm-pl-fields{position:absolute;top:44px;right:12px;z-index:3;width:440px;max-width:calc(100% - 24px);max-height:calc(100% - 56px);overflow-y:auto;padding:8px 12px;border:1px solid ${C.border};border-radius:4px;background:#fff;box-shadow:0 6px 18px rgba(3,45,66,.2);font-size:13px;display:grid;grid-template-columns:1fr 1fr;gap:0 24px}
      .spm-pl-fields label{margin:0;font-weight:400}
      .spm-pl-saved{padding:12px 16px;border-radius:4px;background:#e8f5e9;color:#1b5e20}.spm-pl-saved a{color:${C.original}}
      /* the rail: every story in the queue, down the right edge */
      .spm-rl{position:relative;flex:none;box-sizing:border-box;display:flex;width:340px;height:100%;background:#eef2f4;color:${C.text};box-shadow:-10px 0 32px rgba(3,45,66,.3);transition:width .2s ease;animation:spm-rl-in .3s cubic-bezier(.2,.8,.2,1)}
      .spm-rl[hidden]{display:none}.spm-rl.spm-shut{width:36px}.spm-shut .spm-rl-panel{visibility:hidden}
      @keyframes spm-rl-in{from{transform:translateX(100%)}}@keyframes spm-rl-pop{from{transform:scale(.3)}60%{transform:scale(1.25)}}
      .spm-rl-strip{position:relative;flex:none;box-sizing:border-box;width:36px;display:flex;flex-direction:column;justify-content:center;padding:52px 0 16px;border-right:1px solid #d8e0e5;cursor:pointer;touch-action:none;user-select:none}
      .spm-rl-mark{flex:0 1 24px;min-height:0;display:flex;align-items:center;justify-content:center}.spm-rl-mark i{width:14px;height:4px;max-height:80%;border-radius:2px;background:#aab6bf;transition:width .12s,height .12s}
      .spm-rl-mark.spm-draft i{background:${C.original}}.spm-rl-mark.spm-later i{background:#e09a00}.spm-rl-mark.spm-ok i{width:8px;background:${C.copy}}
      .spm-rl-mark.spm-hot i{width:24px;height:6px}.spm-rl-mark.spm-cur i{width:24px;height:8px;border-radius:4px;background:${C.navy}}
      .spm-rl-tip{position:absolute;right:42px;z-index:3;transform:translateY(-50%);width:max-content;max-width:260px;padding:8px 12px;border-radius:4px;background:${C.navy};color:#fff;font-size:13px;pointer-events:none;box-shadow:0 6px 18px rgba(3,45,66,.35)}.spm-rl-tip b{display:block}
      #sn-spm-plan button.spm-rl-fold{position:absolute;z-index:1;top:10px;left:0;width:36px;height:36px;padding:0;border:0;background:none;color:inherit;font-size:20px;line-height:1;cursor:pointer}
      .spm-rl-panel{position:relative;flex:none;width:304px;min-height:0;display:flex;flex-direction:column}
      .spm-rl-head{display:flex;flex-direction:column;gap:8px;padding:12px 12px 8px}.spm-rl-count{display:flex;align-items:baseline;gap:8px;font-size:13px;color:#4a5863}.spm-rl-count b{color:${C.text};font-size:14px}.spm-rl-count b:last-child{margin-left:auto;font-size:13px}
      .spm-rl-bar{display:flex;gap:2px;height:10px;border-radius:5px;background:#cfd8de;overflow:hidden}.spm-rl-bar i{flex:none;background:${C.copy};transition:width .35s ease}.spm-rl-bar i + i{background:#e09a00}
      .spm-rl-tabs{display:flex;gap:2px}#sn-spm-plan .spm-rl-tabs button{flex:1 1 auto;height:28px;padding:0 4px;border:0;border-radius:14px;background:none;color:#4a5863;font-size:13px;white-space:nowrap;cursor:pointer}#sn-spm-plan .spm-rl-tabs button:hover{background:#dfe6ea}
      #sn-spm-plan .spm-rl-tabs button[aria-pressed=true]{background:#fff;color:${C.text};font-weight:600;box-shadow:0 1px 3px rgba(3,45,66,.25)}
      .spm-rl-list{position:relative;flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;padding:8px 12px 72px;display:flex;flex-direction:column;gap:6px}
      #sn-spm-plan button.spm-rl-card{flex:none;box-sizing:border-box;display:grid;grid-template-columns:18px minmax(0,1fr) auto;gap:0 10px;align-items:start;width:100%;padding:9px 12px;border:0;border-radius:6px;background:#fff;color:inherit;text-align:left;line-height:1.4;cursor:pointer;box-shadow:0 1px 2px rgba(3,45,66,.18);transition:transform .14s,box-shadow .14s}
      #sn-spm-plan button.spm-rl-card[hidden]{display:none}#sn-spm-plan button.spm-rl-card:hover{transform:translateX(-3px);box-shadow:0 4px 12px rgba(3,45,66,.22)}.spm-rl-text{min-width:0}
      .spm-rl-text > *{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px}.spm-rl-text b{font-size:14px;font-weight:600}.spm-rl-text > :nth-child(2){color:${C.muted}}.spm-rl-text > :nth-child(3){margin-top:4px;white-space:normal}.spm-rl-text > :empty{display:none}
      .spm-rl-pts{font-size:20px;font-weight:700;line-height:1.1}
      .spm-rl-dot{box-sizing:border-box;width:18px;height:18px;margin-top:1px;border:2px solid #aab6bf;border-radius:50%;font-size:11px;font-weight:700;line-height:14px;text-align:center;color:#fff}
      .spm-draft .spm-rl-dot{border-color:${C.original};background:linear-gradient(90deg,${C.original} 50%,#fff 50%)}.spm-draft .spm-rl-text > :nth-child(3){color:${C.original}}
      .spm-later .spm-rl-dot{border-color:#e09a00;background:#e09a00;color:${C.text}}.spm-later .spm-rl-text > :nth-child(3){color:#7a5200}
      #sn-spm-plan button.spm-rl-card.spm-ok{background:#e3e9ec;box-shadow:none}.spm-ok .spm-rl-text b{font-weight:400;color:#44515c}.spm-ok .spm-rl-text > :nth-child(2){color:#1f6a24}.spm-ok .spm-rl-pts{display:none}.spm-ok .spm-rl-dot{border-color:${C.copy};background:${C.copy};animation:spm-rl-pop .28s ease-out}
      #sn-spm-plan button.spm-rl-card.spm-cur{background:${C.navy};color:#fff;padding:14px 12px;box-shadow:0 8px 22px rgba(3,45,66,.4)}.spm-rl-card.spm-cur .spm-rl-text b{white-space:normal;color:#fff}.spm-rl-card.spm-cur .spm-rl-text > :nth-child(2){color:#c3d3dc}.spm-rl-card.spm-cur .spm-rl-text > :nth-child(3){color:#fff}
      .spm-rl-none{margin:16px 0;text-align:center;font-size:13px;color:#4a5863}
      #sn-spm-plan button.spm-rl-back{position:absolute;left:50%;bottom:16px;transform:translateX(-50%);height:36px;padding:0 16px;border:0;border-radius:18px;background:${C.original};color:#fff;font-weight:600;white-space:nowrap;cursor:pointer;box-shadow:0 6px 18px rgba(3,45,66,.4)}
      @media (max-width:1100px){.spm-rl:not(.spm-shut){width:304px}.spm-rl-panel{width:268px}}
      @media (max-width:820px){.spm-rl,.spm-rl:not(.spm-shut){width:36px}.spm-rl-panel{visibility:hidden}#sn-spm-plan button.spm-rl-fold{display:none}}
      @media (prefers-reduced-motion:reduce){.spm-rl,.spm-rl *{animation:none !important;transition:none !important}}`;
    document.head.appendChild(css);
  };
  const planRow = (r) => ({ num: uvVal(r.number), info: storyInfo(r), copy: CFG.copyTitle.test(uvVal(r.short_description)), title: uvVal(r.short_description) });
  // The stories of these sprints, from ServiceNow and not from the page; with an owner, only theirs
  const planRead = async (sprints, owner = "") => {
    const out = [];
    await inBatches(sprints, 100, async (ids) => {
      const rows = await api(`/api/now/table/${CFG.table}?sysparm_query=${encodeURIComponent(`${CFG.sprintField}IN${ids.join(",")}${owner ? `^assigned_to=${owner}` : ""}^ORDERBYglobal_rank`)}` +
        `&sysparm_fields=short_description,${storyFields()}&sysparm_display_value=all&sysparm_exclude_reference_link=true&sysparm_limit=${BY_LIMIT}`);
      if (!rows) throw new Error("no answer");
      if (rows.length >= BY_LIMIT) {   // too many for one answer: half the sprints at a time
        if (ids.length < 2) throw new Error(`more than ${BY_LIMIT} stories in one sprint`);
        const half = Math.ceil(ids.length / 2);
        out.push(...await planRead(ids.slice(0, half), owner), ...await planRead(ids.slice(half), owner));
        return;
      }
      out.push(...rows.map(planRow));
    });
    return out;
  };
  // What there is to plan: the stories a board shows, or those of every sprint listed on the Sprint Planning page
  const planFind = async () => {
    if (!planningRoot()) {
      for (let k = 0; k < 40 && ((uvChoices.state || {}).loading || !Object.keys(cardInfo).length || cardFetching); k++) await new Promise((r) => setTimeout(r, 150));
      // A large board can still be reading its stories: without them all, a sprint of yours could be missed
      for (let k = 0; k < 160 && plan.me && cardFetching && findCards().some(({ num }) => !cardInfo[num]); k++) await new Promise((r) => setTimeout(r, 150));
      const cards = findCards();
      if (plan.me) {
        // Your own come from ServiceNow, for every sprint with a card on the board: a board holds 1,000 cards at
        // most and leaves out the ones not updated lately. In the board's order, then the ones it doesn't show
        const sprints = [...new Set(cards.map(({ num }) => (cardInfo[num] || {}).sprint).filter((id) => /^\w+$/.test(id || "")))];
        const at = new Map(cards.filter(({ card }) => isShown(card)).map(({ num }, k) => [num, k])), place = (x) => (at.has(x.num) ? at.get(x.num) : Infinity);
        const mine = (await planRead(sprints, plan.me)).map((x) => ({ ...x, off: !at.has(x.num) }));
        return mine.sort((x, y) => (place(x) === place(y) ? 0 : place(x) - place(y)));
      }
      return cards.filter(({ num, card }) => cardInfo[num] && isShown(card)).map(({ num, card }) => ({ num, info: { ...cardInfo[num] }, copy: isCopyCard(card),   // (the board refreshes its own while this is open)
        title: (card.getAttribute("aria-label") || "").trim() || ownText(cardTitleBlock(card) || document.createElement("i")) }));
    }
    const ids = bySprints().map((s) => s.id);
    if (!ids.length) return [];
    const stories = await planRead(ids, plan.me);
    for (let k = 0; k < 40 && (uvChoices.state || {}).loading; k++) await new Promise((r) => setTimeout(r, 150));
    return stories;
  };
  // Whose stories: the signed-in user's, unless ⚙ > Plan says everyone's. plan.me is empty for everyone
  const planMyId = async () => {
    const id = String((W.NOW && W.NOW.user_id) || (W.g_user && W.g_user.userID) || "");
    if (/^\w+$/.test(id)) return id;
    const rows = await api(`/api/now/table/sys_user?sysparm_query=${encodeURIComponent("sys_id=javascript:gs.getUserID()")}&sysparm_fields=sys_id&sysparm_limit=2`).catch(() => null);
    if (!rows || rows.length !== 1 || !/^\w+$/.test(rows[0].sys_id || "")) throw new Error("ServiceNow didn't say who is signed in, so your stories can't be told apart. To plan everyone's, turn off ⚙ > Plan > Only my own stories");
    return rows[0].sys_id;
  };
  const planIsMine = (info) => !plan.me || info.assignee === plan.me;
  // The story ⇥ was clicked on, when it isn't among the ones found: someone else's, or not on this page
  const planReadAsked = async () => {
    const rows = await api(`/api/now/table/${CFG.table}?sysparm_query=${encodeURIComponent(`numberIN${plan.asked}`)}&sysparm_fields=short_description,${storyFields()}&sysparm_display_value=all&sysparm_exclude_reference_link=true&sysparm_limit=1`);
    return (rows || []).map(planRow);
  };
  // Every sprint on the board that still has unfinished stories, in date order, and which one to
  // plan: the one ServiceNow calls Current, else by date. A sprint that started less than two days
  // ago gives way to the one before it, whose leftovers are what planning day is about.
  const planPickSprint = (list, now = Date.now()) => {
    const live = list.find((s) => /^(current|active)$/i.test(s.state));
    if (live) return live.id;
    const started = list.filter((s) => s.start && s.start <= now).reverse();
    const pick = started[0] && started[1] && now - started[0].start < 2 * 864e5 ? started[1] : started[0];
    return (pick || list[0] || {}).id || "";
  };
  const planLoadSprints = async (nums) => {
    const ids = [...new Set(nums.map((n) => plan.info[n].sprint))].filter((id) => /^\w+$/.test(id));
    if (!ids.length) return [];
    const out = [];
    await inBatches(ids, 100, async (some) => {
      const rows = await api(`/api/now/table/rm_sprint?sysparm_query=${encodeURIComponent(`sys_idIN${some.join(",")}^ORDERBYstart_date`)}` +
        "&sysparm_fields=sys_id,short_description,start_date,state,assignment_group&sysparm_display_value=all&sysparm_exclude_reference_link=true&sysparm_limit=100");
      out.push(...(rows || []).map((r) => ({ id: uvVal(r.sys_id), name: uvDisp(r.short_description), startRaw: uvVal(r.start_date), start: parseUtc(uvVal(r.start_date)),
        state: uvDisp(r.state), group: uvVal(r.assignment_group) })).filter((s) => some.includes(s.id)));
    });
    return out.sort((a, b) => a.startRaw.localeCompare(b.startRaw));
  };
  // The sprints after this one for the same group, soonest first: the first is the default
  const planLoadNext = async (s) => {
    if (!s || !s.startRaw) return [];
    const team = /^\w+$/.test(s.group) ? s.group : "", family = (n) => String(n || "").replace(/\d{4}-\d{2}-\d{2}$/, "").trim();
    const q = `${team ? `assignment_group=${team}^` : ""}start_date>${s.startRaw}^ORDERBYstart_date`;
    const rows = await api(`/api/now/table/rm_sprint?sysparm_query=${encodeURIComponent(q)}&sysparm_fields=sys_id,short_description,start_date,assignment_group&sysparm_exclude_reference_link=true&sysparm_limit=${team ? 12 : 100}`);
    // without a team the list has every team's sprints: only one named like this one is suggested
    return sprintsAfter(rows, s.startRaw, team).map((r) => ({ id: r.sys_id, name: r.short_description, other: !team && (!family(s.name) || family(r.short_description) !== family(s.name)) }));
  };
  // links: also what its linked records are called, for the fields' names and hovers (nice to have: a refusal shows ServiceNow's own display value)
  const planLoadRec = async (num, links) => {
    const url = `/api/now/table/${CFG.table}/${plan.info[num].id}?sysparm_display_value=all&sysparm_exclude_reference_link=true`;
    const [rec, names] = await Promise.all([api(url, false, CFG.saveWaitMs), links ? api(`${url}&sysparm_fields=${UV_LINK_FIELDS.join(",")}`, false, CFG.saveWaitMs).catch(() => null) : null]);
    if (!rec || !uvVal(rec.number)) throw new Error("the story didn't come back");
    return { ...names, ...rec };
  };
  // What happened to the story, in the reader's terms, and what each answer writes:
  //  split  part of it is done: a new Complete story holds that part, this one moves on with the rest
  //  move   this story moves on, nothing new is made
  //  done / cancel  this story is closed where it is
  const PLAN_MODES = [["split", "Delivered part (continue)"], ["move", "No progress (move)"], ["done", "Finished"], ["cancel", "Cancelled"]];
  const planCancelled = () => ((Array.isArray(uvChoices.state) ? uvChoices.state : []).find((c) => CFG.skipStates.test(c.label)) || {}).value || "";
  const planSetMode = (d, mode, rec) => {
    const next = (plan.next[plan.sprint] || []).find((x) => !x.other), stays = mode === "done" || mode === "cancel";
    d.mode = mode;
    d.orig.state = mode === "done" ? planClosed() : mode === "cancel" ? planCancelled() : uvVal(rec.state);
    d.orig.sprint = stays || (!next && plan.nextBad[plan.sprint]) ? uvVal(rec.sprint) : next ? next.id : "";
    d.noNext = !stays && !next;   // nobody picked it: it follows once a next sprint is known
    return planPoints(d, rec);
  };
  // The points nobody typed yet. Taking the completed ones off, they have to be typed (the box starts
  // empty); otherwise both sides start at the story's points and the remaining ones follow the completed.
  const planSubtracts = () => !!settings().planSubtract && planFieldOn("story_points");
  const planPoints = (d, rec) => {
    const was = uvVal(rec.story_points), off = planSubtracts();
    if (d.made) return d;
    if (!d.copyTouched) d.copy.story_points = off ? "" : was;
    const done = d.copy.story_points;
    if (!d.pointsTouched) d.orig.story_points = d.mode !== "split" || (off && (!done || !was)) ? was : off ? String(Math.max(0, +(was - done).toFixed(2))) : done;
    return d;
  };
  // Who has to have the story still: you, or whoever had the one ⇥ was clicked on
  const planOwner = (rec) => plan.me && (uvVal(rec.number) === plan.asked ? plan.info[plan.asked].assignee : plan.me);
  // Closed, moved to another sprint or given to someone else after the queue was made: said once before it can be submitted
  const planGone = (rec) => (CFG.noRolloverStates.test(uvDisp(rec.state)) ? `is already ${uvDisp(rec.state)}` : uvVal(rec.sprint) !== plan.sprint ? `is ${uvVal(rec.sprint) ? `already in ${uvDisp(rec.sprint)}` : "no longer in a sprint"}`
    : planOwner(rec) && "assigned_to" in rec && uvVal(rec.assigned_to) !== planOwner(rec) ? (uvVal(rec.assigned_to) ? `is now assigned to ${uvDisp(rec.assigned_to)}` : `is no longer assigned to ${planOwner(rec) === plan.me ? "you" : "anyone"}`) : "");
  const planSayGone = (num) => {
    const rec = plan.recs[num], gone = num === planCurrent() && rec && !(plan.results[num] || {}).done && planGone(rec);
    if (gone) { plan.msg = `This story ${gone}: it was changed after this list was made. Use Skip to leave it as it is.`; plan.bad = true; }
    return !!gone;
  };
  const planStateName = (v) => ((Array.isArray(uvChoices.state) ? uvChoices.state : []).find((c) => c.value === v) || {}).label || "";
  // What Submit will do, with the numbers, kept in step with the choices below it
  const planOutcome = (d, rec) => {
    const here = uvDisp(rec.sprint), points = (v, word = "") => `${v} ${word}${Number(v) === 1 ? "point" : "points"}`;
    const same = d.orig.sprint === uvVal(rec.sprint), left = d.orig.story_points ? ` with ${points(d.orig.story_points)}` : "";
    const moves = `This story ${same ? `stays in ${here}` : d.orig.sprint ? `${d.mode === "split" ? "continues in" : "moves to"} ${planSprintName(d.orig.sprint)}` : "leaves its sprint"}${left}.`;
    if (d.mode === "split") {
      const got = d.copy.story_points;
      if (got && !Number(got)) return `${here} gets a new Complete story with ${points(got)}. If nothing got done, choose No progress (move) instead.`;
      return `${here} gets credit for ${got ? points(got) : "the completed work"}, on a new Complete story. ${moves}`;
    }
    if (d.mode === "move") return moves;
    return `Marks this story ${planStateName(d.orig.state) || "closed"} in ${here}${d.mode === "done" ? left : ""}. Nothing carries over.`;
  };
  const planClosed = () => {
    const ch = Array.isArray(uvChoices.state) ? uvChoices.state : [];
    for (const label of CFG.closedStateLabels) { const c = ch.find((x) => x.label.trim().toLowerCase() === label); if (c) return c.value; }
    return "";
  };
  // The enhancement and epic the story is under (as picked in this window), for the boxes that post the
  // update there too. d.posted: record id -> number, once it's there, so a retry doesn't post it twice
  const PLAN_PARENTS = ["enhancement", "epic"];
  // Ticked or not: as set by hand (d.also), else the enhancement's is ticked for a finished story
  const planAlsoOn = (d, f) => (f in d.also ? d.also[f] : f === "enhancement" && d.mode === "done");
  const planParent = (d, rec, f) => {
    const id = d.shared[f];
    if (!/^\w+$/.test(id || "")) return null;
    const link = d.names[`both.${f}`] || uvLink(rec, f), number = ((link.lines || []).find((l) => /^Number: /.test(l)) || "").slice(8) || (id === uvVal(rec[f]) && /^[A-Z]+\d+$/.test(uvDisp(rec[f])) ? uvDisp(rec[f]) : "");
    return { id, table: UV_TABLES[f], number: number || `the ${f}`, name: link.name === number ? "" : link.name, lines: link.lines || [] };
  };
  const planParentText = (d) => (d.mode === "split" && !settings().planOneNote ? d.copyNote : d.note).trim();
  const planPosted = (d) => Object.values(d.posted).map((p) => p.number).join(" and ");
  const planBegun = (d) => !!(d.made || d.noted || d.part || planPosted(d));
  // A save that stopped halfway (signed out, a closed connection) is kept for this tab, so that it can be finished
  // after a reload instead of started again. It goes once the story is saved, and with the tab
  const KEY_HALF = "sn_spm_half";
  const planUser = () => String((W.NOW && W.NOW.user_id) || (W.g_user && W.g_user.userID) || "");
  const planHalf = () => {
    try { const all = JSON.parse(sessionStorage.getItem(KEY_HALF)) || {}; return Object.fromEntries(Object.entries(all).filter(([, x]) => x && x.by === planUser() && x.draft && Date.now() - x.at < CFG.copyGuardMs)); } catch { return {}; }
  };
  const planKeep = (num) => {
    const all = planHalf(), d = plan.drafts[num];
    if (d && (planBegun(d) || d.before || d.noteTried || d.keep || Object.keys(d.alsoTried).length)) all[num] = { at: Date.now(), by: planUser(), sprint: d.copy.sprint, draft: d }; else delete all[num];
    try { if (Object.keys(all).length) sessionStorage.setItem(KEY_HALF, JSON.stringify(all)); else sessionStorage.removeItem(KEY_HALF); } catch {}   // full: it's kept until a reload, as before
  };
  // The first story with one. A story in another sprint than then got there after all: nothing left to finish
  const planRestore = () => {
    let first = "";
    for (const [num, x] of Object.entries(planHalf())) {
      if (!plan.info[num]) continue;
      if (plan.info[num].sprint !== x.sprint) { if (!plan.drafts[num]) planKeep(num); continue; }
      if (plan.drafts[num]) continue;
      plan.drafts[num] = { ...x.draft, dirty: true };
      first = first || num;
    }
    return first;
  };
  // What will be written, kept per story while the page is open, so closing the dialog or going
  // back loses nothing
  const planDraft = (num) => {
    const rec = plan.recs[num], was = plan.drafts[num], mod = uvVal(rec.sys_mod_count);
    if (was && was.mod === mod) return was;   // (changed by someone since: start from the latest values, below)
    const side = (over) => ({ state: uvVal(rec.state), story_points: uvVal(rec.story_points), assigned_to: uvVal(rec.assigned_to), ...over });
    const shared = {};
    for (const [f, , where] of PLAN_FIELDS) if (where === "both") shared[f] = f === "acceptance_criteria" ? htmlToText(uvVal(rec[f])) : uvVal(rec[f]);
    // Not started yet, or its work was recorded already: no work to record unless asked for
    const mode = CFG.toDoStates.test(uvDisp(rec.state)) || copiedAt(num) || !planClosed() || planGone(rec) ? "move" : "split";
    const d = { mod, title: uvVal(rec.short_description), shared, base: { ...shared }, names: {}, note: "", copyNote: "", also: {}, posted: {}, alsoTried: {}, pointsTouched: false, copyTouched: false,
      copy: side({ state: planClosed(), sprint: uvVal(rec.sprint) }), orig: side({}) };
    if (was) Object.assign(d, { note: was.note, copyNote: was.copyNote, also: was.also, posted: was.posted, alsoTried: was.alsoTried, noted: was.noted, noteTried: was.noteTried, triedShared: was.triedShared, part: was.part, before: was.before, made: was.made, copyTried: was.copyTried, copyDone: was.copyDone, dirty: true }, was.made ? { copy: was.copy, copyTouched: true } : {});
    return (plan.drafts[num] = planSetMode(d, was ? was.mode : mode, rec));
  };
  // Only what differs from the story as it was read; the note goes along when there is one
  const planChanges = (d, rec) => {
    const out = {};
    if (d.title.trim() !== uvVal(rec.short_description)) out.short_description = d.title.trim();
    for (const f of ["state", "story_points", "sprint", "assigned_to"]) if (d.orig[f] !== uvVal(rec[f])) out[f] = d.orig[f];
    for (const f of Object.keys(d.shared)) if (d.shared[f] !== d.base[f]) out[f] = f === "acceptance_criteria" ? textToHtml(d.shared[f]) : d.shared[f];
    if (d.note.trim() && !d.noted) out[CFG.notesField] = d.note.trim();
    return out;
  };
  // What completes the copy. ServiceNow's copy has the story's fields, but not its work notes, so the update goes on it here
  const planCopyBody = (d, rec) => {
    const out = { short_description: d.title.trim(), state: d.copy.state, story_points: d.copy.story_points, sprint: d.copy.sprint };
    if (!out.story_points && !("story_points" in rec)) delete out.story_points;   // can't be read: the copy keeps what ServiceNow gave it
    if (d.copy.assigned_to !== uvVal(rec.assigned_to)) out.assigned_to = d.copy.assigned_to;
    const note = (settings().planOneNote ? d.note : d.copyNote).trim();
    if (note) out[CFG.notesField] = note;
    return out;
  };
  // ServiceNow's own Copy Story, run the way its form runs it. When it's refused, the answer is still a
  // page (of some other story), so a copy only counts once a new record of this user's is there to see.
  // The same look finds the copy after a dropped connection: a retry never makes a second one.
  const planMakeCopy = async (num, d) => {
    const mine = async () => await api(`/api/now/table/${CFG.table}?sysparm_query=${encodeURIComponent("sys_created_by=javascript:gs.getUserName()^ORDERBYDESCsys_created_on")}` +
      "&sysparm_fields=sys_id,number,short_description&sysparm_exclude_reference_link=true&sysparm_limit=20", false, CFG.saveWaitMs) || [];
    const find = (rows) => rows.find((r) => !d.before.includes(r.sys_id) && isCopyOf(r.short_description, d.title));
    const rows = await mine();
    if (d.before) { const found = find(rows); if (found) return found; } else { d.before = rows.map((r) => r.sys_id); planKeep(num); }
    let dropped = false;
    try {
      const r = await fetch(`/${CFG.table}.do`, { method: "POST", credentials: "same-origin", ...inTime(2 * CFG.saveWaitMs), headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ sysparm_ck: W.g_ck || "", sys_target: CFG.table, sys_uniqueName: "sys_id", sys_uniqueValue: plan.info[num].id, sys_action: CFG.copyAction }) });
      r.body?.cancel();   // the page itself isn't needed
    } catch { dropped = true; }
    const made = await mine().then(find, () => { dropped = true; });
    if (made) return made;
    throw new Error(dropped ? "The connection dropped while ServiceNow was making the copy. Submit again: it looks for that copy first, so there won't be two."
      : "ServiceNow didn't make a copy. You may not have access to Copy Story, or it isn't offered for this story.");
  };
  const planSprintName = (id) => {
    const s = [...plan.sprints, ...(plan.next[plan.sprint] || [])].find((x) => x.id === id);
    return s ? s.name : "no sprint";
  };
  const planWhat = (r) => [r.moved ? `→ ${r.to}` : "", r.state].filter(Boolean).join(", ") || "updated";
  // Saved except for some fields: remember a comment that did go through, so it isn't posted twice
  const planLost = (d, body, err) => {
    if (body[CFG.notesField] && !err.lost.includes(CFG.notesField)) d.noted = true;
    d.dirty = true;
  };
  const planSubmit = async () => {
    const num = planCurrent(), d = plan.drafts[num];
    if (!num || !d || plan.busy || plan.results[num]) return;
    const say = (text, bad) => { plan.msg = text; plan.bad = !!bad; };
    if (planRoot().querySelector("input[data-points]:invalid")) { say("The points typed aren't a number, so they were put back. Check them, then submit again.", true); planDraw(); return; }
    if (!d.title.trim()) { say("The story needs a title.", true); planDraw(); return; }
    if (!d.richOk && d.shared.acceptance_criteria !== d.base.acceptance_criteria && RICH_HTML.test(uvVal(plan.recs[num].acceptance_criteria))) { d.richOk = true; say(RICH_LOSS, true); planDraw(); return; }
    if (!d.orig.sprint && !d.noSprintOk) { d.noSprintOk = true; say("No sprint is picked for this story. Pick one, or submit again to leave it without a sprint.", true); planDraw(); return; }
    const split = d.mode === "split";
    let began = planBegun(d);
    if (!began && !d.goneOk && planSayGone(num)) { d.goneOk = true; plan.msg += " Submit again to change it anyway."; planDraw(); return; }
    if (split && !d.made && planSubtracts() && !d.copy.story_points && uvVal(plan.recs[num].story_points)) {
      say("How many points were completed? Enter 0 if there were none.", true); planDraw(); planRoot().querySelector("[data-points='copy']")?.focus(); return;
    }
    if (!split && !began && !Object.keys(planChanges(d, plan.recs[num])).length) { say("Nothing would change. Use Skip to leave the story as it is.", true); planDraw(); return; }
    plan.busy = true; say(""); planDraw();
    tryAgain(plan.info[num].id, "getUserName", ...Object.keys(d.alsoTried), ...(d.made ? [d.made.sys_id] : []));
    const step = (text) => { const n = planRoot()?.querySelector(".spm-pl-say"); if (n) n.textContent = text; };
    const http = (err) => /^HTTP/.test(err.message);
    const touch = () => { for (const id of [uvVal(plan.recs[num].sprint), d.orig.sprint, plan.sprint]) if (id) plan.touched.add(id); };
    let moved = false;
    touch();   // the sprint it was in, before the save, and (below) the one it is in after
    try {
      // someone else changed it since it was read: show that, and let the next Submit go ahead
      let rec = await planLoadRec(num);
      if (d.noteTried && !d.noted && d.note.trim() && await noteLanded(plan.info[num].id, d.note.trim(), d.noteTried)) {
        d.noted = true;
        if (Number(uvVal(rec.sys_mod_count)) === Number(d.mod) + 1) {   // only that save, whose answer never came
          d.mod = uvVal(rec.sys_mod_count); d.base = d.triedShared;   // what was changed since is still to be saved
          rec = plan.recs[num] = await planLoadRec(num, true);
        }
      }
      if (uvVal(rec.sys_mod_count) !== d.mod) {
        plan.recs[num] = await planLoadRec(num, true);
        say(`This story was changed by someone while it was open here. ${began || d.noted ? "What was already saved stays." : "Nothing was saved."} The latest values are loaded and your comment is kept: check them, then submit again.`, true);
        return;
      }
      // 0. the enhancement and epic, where ticked: first, so a refusal there leaves the story untouched
      const text = planParentText(d);
      for (const f of PLAN_PARENTS) {
        const to = text && planAlsoOn(d, f) && planParent(d, plan.recs[num], f);
        if (!to || d.posted[to.id]) continue;
        step(`Posting your update on ${to.number}…`);
        try {
          if (!d.alsoTried[to.id] || !await noteLanded(to.id, text, d.alsoTried[to.id], to.table)) await apiPatch(to.id, { [CFG.notesField]: text }, to.table);
        } catch (err) {
          if (!http(err)) { d.alsoTried[to.id] = d.alsoTried[to.id] || Date.now(); d.dirty = true; }
          say(`${http(err) ? `Your update couldn't be posted on ${to.number} (${err.message})` : err.lost ? `${err.message} on ${to.number}, so your update may not be there` : `${cutOff(err)} while your update was being posted on ${to.number}`}. ${began ? "Nothing else changed." : "This story hasn't changed."} Submit again to retry, or untick ${to.number} to go on without it.`, true);
          return;
        }
        d.posted[to.id] = to; d.dirty = began = true;
        planKeep(num);
        logEvent(`${num} update also posted on ${to.number} (${text.length} characters)`);
      }
      if (split && !d.copyDone) {
        // 1. the update, and what both stories share, go on the story first, so the record stays with it
        const { state, story_points, sprint, assigned_to, ...first } = planChanges(d, rec);
        if (Object.keys(first).length) {
          step("Saving your update…");
          try { await apiPatch(plan.info[num].id, first); } catch (err) {
            if (err.lost) { planLost(d, first, err); say(`${err.message}, so the work wasn't recorded and this story hasn't moved. What else you changed is saved.`, true); return; }
            if (dropped(err) && first[CFG.notesField]) { d.noteTried = d.noteTried || Date.now(); d.triedShared = { ...d.shared }; }
            say(http(err) ? `Your update couldn't be saved (${err.message}), so ${planPosted(d) ? `this story hasn't changed. It is on ${planPosted(d)}, and won't be posted there twice` : "nothing changed"}.` : `${cutOff(err)} while your update was being saved. Submit again: the story is checked first.`, true);
            return;
          }
          if (first[CFG.notesField]) d.noted = true;
          d.base = { ...d.shared }; d.dirty = d.part = true;
          planKeep(num);
          const was = rec;
          rec = plan.recs[num] = await planLoadRec(num, true);
          if (["state", "story_points", "sprint", "assigned_to"].some((f) => uvVal(rec[f]) !== uvVal(was[f])) || squash(uvVal(rec.short_description)) !== squash(d.title)) {   // (d.mod stays: the draft starts again from these)
            say("Your update is saved, but someone changed this story at the same moment. The latest values are loaded: check them, then submit again.", true);
            return;
          }
          d.mod = uvVal(rec.sys_mod_count);
        }
        // 2. ServiceNow copies it
        if (!d.made) {
          step("Recording the completed work…");
          try { d.made = await planMakeCopy(num, d); } catch (err) {
            say(`${err.message} ${d.noted ? "Your update is saved on this story; nothing else changed." : "This story hasn't moved."}`, true);
            return;
          }
          d.dirty = true;
          planKeep(num);
          markCopied(num);
          logEvent(`${num} copied → ${d.made.number} (planning queue)`);
        }
        planMolt("copied", d);
        // 3. the copy is completed with its points
        step(`Completing ${d.made.number}…`);
        try {
          // tried before, and the answer never came: it may be done already
          const was = d.copyTried ? await api(`/api/now/table/${CFG.table}/${d.made.sys_id}?sysparm_fields=state`, false, CFG.saveWaitMs) : null;
          d.copyTried = true;
          planKeep(num);
          if (!was || was.state !== d.copy.state) d.made.state = ((await apiPatch(d.made.sys_id, planCopyBody(d, rec))) || {}).state;
        } catch (err) {
          if (err.lost) {
            d.copyDone = d.dirty = true;
            d.made.state = uvVal(err.saved.state);
            if (err.lost.includes("story_points") && "story_points" in err.saved) d.copy.story_points = uvVal(err.saved.story_points);
            say(`ServiceNow made the copy ${d.made.number}, but ${err.message.replace("ServiceNow ", "it ")} on it. Check that copy. This story hasn't moved; submit again to move it.`, true); return; }
          if (/^HTTP 404/.test(err.message)) {   // deleted since: made again, not tried forever
            const gone = d.made.number;
            Object.assign(d, { made: null, before: null, copyTried: false });
            say(`The copy ${gone} isn't there any more. This story hasn't moved. Submit again to make a new one.`, true);
            return;
          }
          say(`ServiceNow made the copy ${d.made.number}, but it couldn't be completed (${http(err) ? err.message : cutOff(err)}), so it may still be a draft. This story hasn't moved. Submit again to finish: no second copy is made.`, true);
          return;
        }
        d.copyDone = true;
        planKeep(num);
        logEvent(`${d.made.number} completed with ${d.copy.story_points || "no"} points (planning queue)`);
        planMolt("completed", d);
      }
      // 4. the story itself moves on (or is closed)
      if (split) step(`Moving this story to ${planSprintName(d.orig.sprint)}…`);
      const changes = planChanges(d, rec);
      try { if (Object.keys(changes).length) await apiPatch(plan.info[num].id, changes); } catch (err) {
        if (err.lost) { planLost(d, changes, err); say(`${err.message}. The rest is saved${d.made ? `, and the completed work is ${d.made.number}` : ""}. Open the story to check it before you go on.`, true); return; }
        if (dropped(err) && changes[CFG.notesField]) { d.noteTried = d.noteTried || Date.now(); d.triedShared = { ...d.shared }; }
        say(d.made ? `The completed work is saved as ${d.made.number}, but this story wasn't changed (${err.message}). Submit again to retry this story only; nothing is recorded twice.`
          : http(err) ? `Not saved (${err.message}). ${planPosted(d) ? `Your update is on ${planPosted(d)}, and won't be posted there twice.` : began ? "Nothing else changed." : "Nothing changed."}` : `${cutOff(err)} while saving. Submit again: the story is checked first.`, true);
        return;
      }
      if (split && "sprint" in changes) await planMolt("moved", d);
      plan.results[num] = { done: true, finished: split || d.mode === "done", points: split ? d.copy.story_points : d.mode === "done" ? d.orig.story_points : "", here: d.mode !== "done" && d.mode !== "cancel" && d.orig.sprint === plan.sprint ? d.orig.story_points : "", copy: d.made || null, also: Object.values(d.posted), open: !!d.made && d.made.state !== undefined && String(d.made.state) !== d.copy.state, to: planSprintName(d.orig.sprint), moved: "sprint" in changes, state: "state" in changes ? planStateName(d.orig.state) : "",
        sprint: d.orig.sprint, left: d.orig.story_points, who: d.orig.assigned_to, closed: d.mode === "cancel", stateNow: planStateName(d.orig.state) || uvDisp(rec.state) };
      logEvent(`${num} ${planWhat(plan.results[num]).replace("→", "moved to")} (planning queue)`);
      cardFetchAt = 0;
      delete plan.drafts[num];   // saved: planning this story again starts clean, so its update isn't posted twice
      plan.last = num;
      moved = true;
      if (d.mode !== "move" && (text || d.note.trim()) && Math.random() < (d.mode === "done" && planPosted(d) ? CFG.planFireworksParent : CFG.planFireworks)) planCelebrate(d.mode === "cancel");
      plan.railKeys = false;
      planGo();
    } catch (err) {
      say(planBegun(d) ? `Couldn't read the story (${err.message}). What was already saved stays: submit again to go on from there.` : `Couldn't check the story before saving (${err.message}), so nothing was saved.`, true);
    } finally {
      plan.busy = false; touch();
      if (!moved && plan.msg.includes(SIGNED_OUT)) d.keep = true;   // what was typed outlasts the reload that signing in takes
      planKeep(num); planDraw(moved);
    }
  };
  // What was saved, shown as it happens: the story lifts off a grey copy of itself (the copy exists), the
  // copy gets its tick (it's complete), and the story moves on to the next sprint (it's there). Only the
  // last one takes time of its own, under half a second, and any key or click skips it.
  const planGhost = (d, saved) => {
    const g = px("div", "spm-pl-part spm-done spm-pl-ghost"), line = px("div", "spm-pl-k");
    line.append(planLink(d.made.number, d.made.sys_id));
    g.append(planTop(`Work completed in ${planSprintName(d.copy.sprint)}`, planChip(saved ? "saved" : "wait")), line);
    if (d.copy.story_points) g.append(px("div", "spm-pl-big", `${d.copy.story_points} ${Number(d.copy.story_points) === 1 ? "point" : "points"}`));
    return g;
  };
  const planMolt = (stage, d) => {
    const slot = planRoot()?.querySelector(".spm-pl-slot"), card = slot && slot.querySelector(".spm-pl-card"), to = planRoot()?.querySelector(".spm-pl-next");
    if (!card || !to) return null;
    if (stage !== "moved") {
      slot.querySelector(".spm-pl-ghost")?.remove();
      slot.prepend(planGhost(d, stage === "completed"));
      if (stage === "completed") slot.querySelector(".spm-pl-chip").classList.add("spm-new");
      if (!card.classList.contains("spm-lift")) {   // from here on the card is the story itself, with what's left of it
        slot.style.minHeight = `${slot.offsetHeight}px`;
        const n = d.orig.story_points;
        card.replaceChildren(planTop(d.title.trim()), px("div", "spm-pl-k", planCurrent()), ...(n ? [px("div", "spm-pl-big", `${n} ${Number(n) === 1 ? "point" : "points"} left`)] : []));
        card.classList.add("spm-lift");
      }
      return null;
    }
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !card.animate) return null;
    const a = card.getBoundingClientRect(), b = to.getBoundingClientRect(), from = getComputedStyle(card).transform;
    card.classList.remove("spm-lift"); card.classList.add("spm-fly");
    const move = animate(card, [{ transform: from }, { transform: `translate(${b.left - slot.getBoundingClientRect().left}px,${b.top - a.top}px)` }], { duration: a.width ? 320 : 0, easing: "cubic-bezier(.3,.7,.2,1)", fill: "forwards" });
    return new Promise((/** @type {(done?: any) => void} */ done) => {
      const end = () => { clearTimeout(timer); document.removeEventListener("keydown", end, true); document.removeEventListener("pointerdown", end, true); move.finish(); done(); };
      const timer = setTimeout(end, 450);
      document.addEventListener("keydown", end, true); document.addEventListener("pointerdown", end, true);
    });
  };
  // Now and then, a small firework from the submit button once a story is saved with a comment: under a second,
  // never in the way of the mouse, and not for people who asked their system for less motion. A thumbs up for a cancelled one
  const planCelebrate = (thumb) => {
    const go = planRoot()?.querySelector(".spm-pl-go");
    if (!go || !go.animate || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const b = go.getBoundingClientRect(), layer = px("div");
    layer.id = "sn-spm-fireworks"; layer.setAttribute("aria-hidden", "true");
    layer.style.cssText = `position:fixed;left:${b.left + b.width / 2}px;top:${b.top + b.height / 2}px;width:0;height:0;z-index:2147483001;pointer-events:none`;
    document.body.appendChild(layer);
    if (thumb) {
      layer.id = "sn-spm-thumb";
      const hand = mk(document, "span", "👍", "position:absolute;left:-20px;top:-20px;width:40px;text-align:center;font-size:32px;line-height:40px;transform-origin:50% 80%;opacity:0");
      layer.append(hand);
      animate(hand, [
        { transform: "translateY(0) rotate(25deg) scale(.3)", opacity: 0, easing: "cubic-bezier(.2,.8,.3,1)" },
        { transform: "translateY(-46px) rotate(-14deg) scale(1.2)", opacity: 1, offset: 0.3, easing: "ease-in-out" },
        { transform: "translateY(-44px) rotate(5deg) scale(1)", opacity: 1, offset: 0.5, easing: "ease-in-out" },
        { transform: "translateY(-44px) rotate(0) scale(1)", opacity: 1, offset: 0.75, easing: "ease-in" },
        { transform: "translateY(-60px) rotate(0) scale(.9)", opacity: 0 }
      ], { duration: 1100 });
      setTimeout(() => layer.remove(), 1150);
      return;
    }
    const colors = ["#ffb300", "#e91e63", "#278efc", "#43a047", "#8e24aa", "#ff7043"], count = 28;
    for (let i = 0; i < count; i++) {
      const long = i % 3 === 0, angle = (i + Math.random() * 0.7) / count * 2 * Math.PI, far = (long ? 95 : 55) + Math.random() * 45;
      const x = Math.cos(angle) * far * 1.25, y = Math.sin(angle) * far - 25, turn = `rotate(${angle}rad)`;   // wider than tall, and a little upwards
      const spark = mk(document, "span", "", `position:absolute;left:-3px;top:-3px;width:${long ? 12 : 6}px;height:${long ? 3 : 6}px;border-radius:3px;background:${colors[i % colors.length]};opacity:0`);
      layer.append(spark);
      animate(spark, [
        { transform: `translate(0,0) ${turn} scale(.4)`, opacity: 1, easing: "cubic-bezier(.1,.7,.3,1)" },
        { transform: `translate(${x}px,${y}px) ${turn} scale(1)`, opacity: 1, offset: 0.55, easing: "ease-in" },
        { transform: `translate(${x * 1.08}px,${y + 38}px) ${turn} scale(.2)`, opacity: 0 }
      ], { duration: 650 + Math.random() * 250 });
    }
    setTimeout(() => layer.remove(), 950);
  };
  // The next story not looked at yet, after this one and then from the top. After those, the skipped
  // ones once more, in order. Then the end of the queue: the summary
  const planIsDone = (num) => !!(plan.results[num] || {}).done;
  const planNextAt = () => {
    const n = plan.queue.length, rest = plan.queue.map((_, i) => (plan.at + 1 + i) % n).filter((k) => k !== plan.at && !planIsDone(plan.queue[k]));
    const fresh = rest.find((k) => !plan.skipped[plan.queue[k]]);
    if (fresh !== undefined) return fresh;
    const again = plan.again ? rest.find((k) => k > plan.at) : rest.length ? Math.min(...rest) : undefined;
    return again === undefined ? n : again;
  };
  const planGo = () => {
    const at = planNextAt(), again = !plan.again && at < plan.queue.length && plan.skipped[plan.queue[at]];
    plan.at = at;
    plan.msg = ""; plan.bad = false;
    if (again) {
      const left = plan.queue.filter((n) => !planIsDone(n)).length;
      plan.again = true;
      plan.msg = left === 1 ? "This is the one you skipped. Everything else is done." : `Only the ${left} stories you skipped are left.`;
    }
    planLoadStep();
  };
  const planSkip = () => { plan.skipped[planCurrent()] = true; planGo(); };
  // Straight to one story. With the arrow keys, a story is only read once they rest on it
  const planJump = (num, keys) => {
    const at = plan.queue.indexOf(num);
    if (at < 0 || plan.busy || plan.loading) return;
    clearTimeout(plan.timer);
    tryAgain(plan.info[num].id);
    plan.railKeys = !!keys;
    plan.at = at; plan.msg = ""; plan.bad = false;
    if (!keys || plan.recs[num]) { planLoadStep(); return; }
    planDraw(true);
    plan.timer = setTimeout(() => { if (plan.open && planCurrent() === num) planLoadStep(); }, 200);
  };
  const planLoadStep = () => {
    const run = plan.run;
    planSayGone(planCurrent());
    planDraw(true);
    const want = [plan.queue[plan.at], plan.queue[plan.at < plan.queue.length ? planNextAt() : -1]].filter((n) => n && !plan.recs[n]);   // and the one after, so Submit moves on at once
    for (const num of want) {
      planLoadRec(num, true).then((rec) => { if (plan.run === run) plan.recs[num] = plan.recs[num] || rec; }, (err) => { if (plan.run === run && num === planCurrent()) { plan.msg = `Couldn't read ${num} (${err.message}). Skip it, or close and try again.`; plan.bad = true; } })
        .then(() => { if (plan.run === run && num === planCurrent()) { planSayGone(num); planDraw(true); } });
    }
  };
  // The later sprints, once. Not read: that stays on screen, with a Retry, and stories stay in their sprint
  // meanwhile, so it never looks as if there is no next sprint
  const planReadNext = async (id) => {
    if (plan.next[id]) return;
    const was = (plan.nextWas || {})[id];
    try {
      const list = await planLoadNext(plan.sprints.find((s) => s.id === id));
      plan.next[id] = [...list, ...(was || []).filter((x) => x.found && !list.some((y) => y.id === x.id))];
      delete plan.nextBad[id];
    } catch (err) {
      if (!was) { plan.nextBad[id] = err.message; return; }
      plan.next[id] = was;
    }
    const next = plan.next[id].find((x) => !x.other);
    if (next) for (const n of plan.queue) { const d = plan.drafts[n]; if (d && d.noNext) { d.orig.sprint = next.id; d.noNext = false; } }
  };
  const planRetryNext = async () => {
    const id = plan.sprint, run = plan.run;
    if (plan.busy || plan.loading) return;
    tryAgain("/table/rm_sprint?");
    plan.loading = true; planDraw();
    await planReadNext(id);
    if (plan.run !== run || plan.sprint !== id) return;
    planReadAhead(planNextOf(id));
    plan.loading = false;
    planDraw(true);
  };
  const planSetSprint = async (id, first) => {
    plan.sprint = id; plan.at = -1; plan.msg = ""; plan.again = false;
    plan.queue = plan.stories.filter((n) => plan.info[n].sprint === id);
    plan.loading = true; planDraw();
    const run = plan.run;
    await planReadNext(id);
    if (plan.sprint !== id || plan.run !== run) return;
    planReadAhead(planNextOf(id));   // not waited for: only its battery needs it
    plan.loading = false;
    plan.at = plan.queue.indexOf(first);
    if (plan.at < 0) planGo(); else planLoadStep();
  };
  // The status box and the buttons in the page's corners would sit on top of the dialog: out of sight while it's open
  const planCover = (on) => {
    try {
      const doc = window.top.document;
      if (on && !doc.getElementById("sn-spm-plan-cover")) {
        const css = mk(doc, "style", "html.spm-planning :is(#sn-spm-dock,#sn-spm-controls,#sn-spm-settings){display:none !important}");
        css.id = "sn-spm-plan-cover";
        doc.head.appendChild(css);
      }
      doc.documentElement.classList.toggle("spm-planning", on);
    } catch {}
  };
  // Leaving or reloading the page with something typed and not submitted, or a save on its way: the browser asks first
  const planLeaving = (e) => {
    const kept = planHalf();
    if (plan.busy || Object.keys(plan.drafts).some((n) => !kept[n] && planUnsent(n))) { e.preventDefault(); e.returnValue = ""; }
  };
  // asked: the story to start at (⇥ on its card), also when it's someone else's
  const planOpen = async (asked = "") => {
    if (plan.open) return;
    const run = plan.run = {}, left = () => !plan.open || plan.run !== run;   // closed meanwhile, or closed and opened again
    settingsCache = null;   // ⚙ is in the page's top frame: a switch flipped just now counts
    ensureStyles(); ensurePlanStyles();
    Object.assign(plan, { open: true, asked, fields: false, loading: true, busy: false, msg: "", bad: false, queue: [], at: 0, results: {}, touched: new Set(), recs: {}, skipped: {}, again: false, titles: {}, find: "", tab: "all", rail: null, railKeys: false, shown: null, sprints: [], stories: [], sprint: "", full: {}, ahead: {}, last: null, back: document.activeElement });
    // the stories are read again each time, so drafts are kept only for what was typed
    for (const n of Object.keys(plan.drafts)) if (!plan.drafts[n].dirty) delete plan.drafts[n];   // (a half-finished save stays, to go on from there)
    const root = px("div", "spm-ui"); root.id = "sn-spm-plan";
    root.setAttribute("role", "dialog"); root.setAttribute("aria-modal", "true"); root.setAttribute("aria-label", "Plan the sprint");
    plan.rail = planRailMake();
    addEventListener("beforeunload", planLeaving);   // (once, however often it's opened)
    tryAgain("/table/rm_sprint?", `/table/${CFG.table}?`, "/table/sys_user?");
    plan.nextWas = plan.next; plan.next = {}; plan.nextBad = {};   // a sprint made since counts
    root.append(px("div", "spm-pl-mid"), plan.rail.root);
    stopCardEvents(root);
    root.addEventListener("keydown", planKeys);
    root.addEventListener("mousedown", (e) => { if (plan.fields && !e.target.closest(".spm-pl-fields,.spm-pl-fieldsbtn")) planHideFields(); });
    for (const ev of ["keyup", "keypress"]) root.addEventListener(ev, (e) => e.stopPropagation());
    document.body.appendChild(root);
    planCover(true);
    planDraw(true);   // with the focus in it, so Esc closes it while it loads
    fetchChoices("state");
    try {
      const me = settings().planMine ? await planMyId() : "";
      if (left()) return;
      plan.me = me;
      const found = await planFind();
      if (asked && !found.some((x) => x.num === asked)) found.unshift(...await planReadAsked());
      if (left()) return;
      const all = found.filter((x, k, l) => (x.num === asked || planIsMine(x.info)) && l.findIndex((y) => y.num === x.num) === k), ended = (x) => CFG.noRolloverStates.test(x.info.stateLabel || "");
      const open = all.filter((x) => x.info.sprint && !ended(x) && !x.copy);
      plan.stories = open.map((x) => x.num);
      plan.titles = Object.fromEntries(all.map((x) => [x.num, x.title]));
      plan.info = Object.fromEntries(open.map((x) => [x.num, x.info]));
      plan.closed = Object.fromEntries(all.filter((x) => ended(x) && !CFG.skipStates.test(x.info.stateLabel)).map((x) => [x.num, x.info]));
      plan.off = open.filter((x) => x.off).map((x) => x.num);   // yours, but not among the cards the board shows
      plan.copies = all.filter((x) => x.copy && !ended(x)).map((x) => x.info);
      const sprints = await planLoadSprints(plan.stories);
      if (left()) return;
      plan.sprints = sprints;
      const kept = planRestore();
      if (plan.info[asked]) { await planSetSprint(plan.info[asked].sprint, asked); return; }
      await planSetSprint(kept ? plan.info[kept].sprint : planPickSprint(plan.sprints), kept);
      if (left()) return;
      if (kept && planCurrent() === kept) { plan.msg = `Saving ${kept} was interrupted. What was already saved is remembered: check it, then submit again to finish. Nothing is recorded twice.`; plan.bad = true; planDraw(); }
      if (asked) { plan.msg = `${asked} can't be planned any more: it's finished, or no longer in a sprint.`; plan.bad = true; planDraw(); }
    } catch (err) { if (left()) return; plan.loading = false; plan.msg = `Couldn't read the sprint (${err.message}).`; plan.bad = true; planDraw(); }
  };
  const planClose = () => {
    if (plan.busy) return;   // a save is on its way: its outcome has to be seen
    plan.open = false;
    hideNoteTip();
    planRoot()?.remove();
    planCover(false);
    // only the sprints a save touched: loading every sprint's list again can be a hundred requests
    if (planningRoot() && plan.touched.size) for (const { id } of bySprints()) if (plan.touched.has(id)) { if (byReads[id]) byReads[id].sig = null; byReloadList(id); }
    if (plan.back && plan.back.isConnected) plan.back.focus();
  };
  // no redraw: the click that closes the pop-over still lands on what's under it
  const planHideFields = () => {
    plan.fields = false;
    planRoot()?.querySelector(".spm-pl-fields")?.remove();
    planRoot()?.querySelector(".spm-pl-fieldsbtn")?.setAttribute("aria-expanded", "false");
  };
  const planKeys = (e) => {
    e.stopPropagation();
    if (e.key === "Escape") { e.preventDefault(); if (e.target === plan.rail.find && e.target.value) { e.target.value = plan.find = ""; planRail(true); } else if (plan.fields) { planHideFields(); planRoot().querySelector(".spm-pl-fieldsbtn")?.focus(); } else planClose(); return; }
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (!e.repeat) planSubmit(); return; }
    if (e.key !== "Tab") return;
    const all = [...planRoot().querySelectorAll("button,input,select,textarea,a[href]")].filter((n) => !n.disabled && n.offsetParent && n.tabIndex >= 0 && getComputedStyle(n).visibility !== "hidden");   // Tab stays in the dialog
    const first = all[0], last = all[all.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  const planLink = (num, id, table = CFG.table) => {
    const a = px("a", "", num); a.href = `/${table}.do?sys_id=${encodeURIComponent(id)}`; a.target = "_blank"; a.rel = "noopener";
    a.title = table === CFG.table ? "Open the story form in a new tab" : "Open it in a new tab";
    return a;
  };
  // The same link, with the record's details on hover (its own title would be a second tooltip). tip(): [heading, lines]
  const planTipLink = (num, id, table, tip) => {
    const a = planLink(num, id, table);
    a.removeAttribute("title");
    hoverTip(a, () => showListTip(a, ...tip()));
    return a;
  };
  // "Also post this on the enhancement: " and a link to it, here and in the note box on a Sprint Planning row
  const planParentLine = (text, to, f) => {
    const known = to.number !== `the ${f}`;
    return [px("span", "", text), planTipLink([known && to.number, to.name].filter(Boolean).join(" ") || "open it", to.id, to.table, () => [to.name || to.number, to.lines.length ? to.lines : known ? [`Number: ${to.number}`] : []])];
  };
  const planStoryLink = (num) => {
    const rec = plan.recs[num], id = plan.info[num].id;
    if (!rec) return planLink(num, id);
    const short = (t) => { const s = t.replace(/\s+/g, " ").trim(); return s.length > 240 ? `${s.slice(0, 240).trimEnd()}…` : s; };
    return planTipLink(num, id, CFG.table, () => [uvVal(rec.short_description) || num, [["State", uvDisp(rec.state)], ["Points", uvDisp(rec.story_points)], ["Sprint", uvDisp(rec.sprint)], ["Assigned to", uvDisp(rec.assigned_to)],
      ...["enhancement", "epic", "project"].map((f) => [{ enhancement: "Enhancement", epic: "Epic", project: "Project" }[f], uvVal(rec[f]) ? uvLink(rec, f).name : ""]),
      ["Created", uvDisp(rec.sys_created_on)], ["Updated", uvDisp(rec.sys_updated_on)], ["Description", short(uvVal(rec.description))], ["Acceptance criteria", short(htmlToText(uvVal(rec.acceptance_criteria)))]]
      .filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`)]);
  };
  const planSelect = (label, options, value, onChange) => {
    const s = px("select", "spm-input"); s.setAttribute("aria-label", label);
    const list = options.some((o) => o.value === value) ? options : [{ value, label: value ? value : "Pick one…" }, ...options];
    for (const o of list) { const op = px("option", "", o.label); op.value = o.value; s.append(op); }
    s.value = value;
    s.addEventListener("change", () => onChange(s.value));
    return s;
  };
  // A click opens the story view's short list, typing searches everything; the pick is only kept in the
  // draft. A box left empty gets its value back: removing it is a line of its own in the list.
  const planRef = (num, f, label, link, value, onPick) => {
    const box = px("div", "spm-pl-ref"), input = px("input", "spm-input"), list = px("div", "spm-pl-opts");
    input.type = "text"; input.placeholder = f === "assigned_to" || f === "product" ? "Search…" : f === "theme" ? "Number or name…" : "Number or description…";
    input.value = link.name; input.autocomplete = "off";
    input.setAttribute("aria-label", label); input.setAttribute("role", "combobox"); input.setAttribute("aria-expanded", "false"); list.setAttribute("role", "listbox");
    // busy: what's typed isn't answered yet, so Enter picks nothing that isn't on screen
    let open = false, busy = false, opts = [], at = -1, timer = 0, seq = 0, short = null;
    hoverTip(input, () => { if (!open && link.name && link.lines.length) showListTip(input, link.name, link.lines); });
    // Over the window's edges (its body scrolls and would cut it off): below the box, or above when there's more room
    const place = () => {
      if (!input.isConnected) { shut(); return; }
      const r = input.getBoundingClientRect(), v = input.closest(".spm-pl-body").getBoundingClientRect(), below = innerHeight - r.bottom - 8, above = r.top - 8;
      if (r.bottom < v.top || r.top > v.bottom) { shut(); return; }
      const up = below < 200 && above > below;
      Object.assign(list.style, { left: `${r.left}px`, width: `${r.width}px`, top: up ? "auto" : `${r.bottom}px`, bottom: up ? `${innerHeight - r.top}px` : "auto", maxHeight: `${Math.min(240, up ? above : below)}px` });
    };
    const moved = (e) => { if (e.target !== list) place(); };
    const draw = (note) => {
      hideNoteTip();
      const rows = opts.map((o, i) => {
        const row = px("div", [i === at && "spm-on", i && !o.value && !o.run && "spm-pl-optclear", o.run && "spm-act"].filter(Boolean).join(" "), o.label); row.setAttribute("role", "option"); row.setAttribute("aria-selected", String(i === at));
        row.addEventListener("click", () => pick(o));
        if (o.number && o.name !== o.number) { row.addEventListener("mouseenter", () => showListTip(row, o.name, [`Number: ${o.number}`])); row.addEventListener("mouseleave", () => hideNoteTip(row)); }
        return o.head && !(i && opts[i - 1].head === o.head) ? [px("div", "spm-pl-opthead", o.head), row] : [row];
      });
      const own = opts.filter((o) => !o.run).length;   // a note goes before the last lines
      list.replaceChildren(...rows.slice(0, own).flat(), ...(note ? [px("div", "spm-pl-optnote", note)] : []), ...rows.slice(own).flat());
      input.setAttribute("aria-expanded", "true");
      place();
      const on = list.querySelector(".spm-on");
      if (on) { if (on.offsetTop < list.scrollTop) list.scrollTop = on.offsetTop; else if (on.offsetTop + on.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = on.offsetTop + on.offsetHeight - list.clientHeight; }
    };
    const shut = () => {
      clearTimeout(timer); seq++; open = busy = false; opts = []; at = -1;
      hideNoteTip(); list.replaceChildren(); input.setAttribute("aria-expanded", "false");
      removeEventListener("scroll", moved, true); removeEventListener("resize", place);
    };
    // From ServiceNow's own windows: the step may have been drawn again meanwhile
    const take = (o) => {
      if (!plan.open || planCurrent() !== num) return;
      pick(o);
      if (input.isConnected) input.focus(); else planDraw();
    };
    const actions = (searched) => listActions(f, searched, () => {
      const text = input.value.trim();
      shut();
      newEnhancement(text, take, () => { if (input.isConnected) input.focus(); });
    }, () => {
      if (openLookup(UV_TABLES[f], "", (id, shown) => readLink(UV_TABLES[f], id, shown).then(take))) shut();
      else { opts = []; at = -1; draw(POPUP_BLOCKED); }
    });
    const pick = (o) => { if (o.run) { o.run(); return; } link = { name: o.value ? o.name || o.label : "", lines: o.number ? [`Number: ${o.number}`] : [] }; input.value = link.name; onPick(o.value, link); shut(); };
    const near = (q) => (short || []).filter((o) => `${o.label} ${o.number}`.toLowerCase().includes(q.toLowerCase()));
    const drawShort = (q) => {
      busy = !short; at = -1;
      const cur = value();
      opts = short ? [...near(q).filter((o) => o.value !== cur), ...(cur && !q ? [{ value: "", label: `Clear ${label.split(",")[0].toLowerCase()}` }] : [])] : [];
      const none = !opts.length;
      if (short) opts.push(...actions(false));
      draw(!short ? "Loading…" : none ? "Type to search" : "");
    };
    const show = () => {
      if (open) return;
      open = true;
      addEventListener("scroll", moved, true); addEventListener("resize", place);
      if (short) { drawShort(""); return; }
      const my = seq;
      drawShort("");
      shortList(plan.info[num], f, UV_TABLES[f], plan.recs[num]).catch(() => []).then((l) => { short = l; if (open && seq === my) drawShort(""); });
    };
    input.addEventListener("mousedown", () => { if (document.activeElement !== input) input.addEventListener("click", () => input.select(), { once: true }); });   // so typing replaces the name; not on a timer, which could catch the first letter typed
    input.addEventListener("click", show);
    input.addEventListener("input", () => {
      show(); clearTimeout(timer);
      const my = ++seq, q = input.value.trim();
      if (q.length < 2) { drawShort(q); if (!short) shortList(plan.info[num], f, UV_TABLES[f], plan.recs[num]).catch(() => []).then((l) => { short = l; if (open && seq === my) drawShort(q); }); return; }
      busy = true; at = -1; opts = near(q);
      draw("Searching…");
      timer = setTimeout(() => refSearch(UV_TABLES[f], q, "").then((r) => {
        if (my !== seq) return;
        const first = near(q).map((o) => r.find((x) => x.value === o.value) || { ...o, head: "" });   // the short list's matches first
        busy = false; opts = [...first, ...r.filter((o) => !first.some((x) => x.value === o.value))]; at = opts.length ? 0 : -1;
        const none = !opts.length;
        opts.push(...actions(true));
        draw(none ? "No matches" : "");
      }, (err) => { if (my === seq) { busy = false; opts = actions(true); at = -1; draw(`Can't search here (${err.message})`); } }), 250);
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (!open) show(); else if (!busy && opts.length) { at = Math.max(0, Math.min(opts.length - 1, at + (e.key === "ArrowDown" ? 1 : -1))); draw(); }
      } else if (!open) return;
      else if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) { e.preventDefault(); if (!busy && opts[at]) pick(opts[at]); }
      else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); input.value = link.name; shut(); }
    });
    input.addEventListener("blur", () => { input.value = link.name; shut(); });
    list.addEventListener("mousedown", (e) => e.preventDefault());   // the box keeps the cursor
    box.append(input, list);
    return box;
  };
  // Complete, as a sign rather than a field: before Submit it says what the work done will be saved as, in
  // soft green with a tick; solid green once it's saved. Grey while saving, and when no points were done.
  const planChip = (kind) => {
    const chip = px("span", `spm-pl-chip spm-${kind}`);
    if (kind === "wait") chip.textContent = "Completing…";
    else { if (kind !== "none") chip.append(px("span", "spm-pl-tick", "✓"), " "); chip.append("Complete"); }
    if (kind === "will" || kind === "none") chip.title = "Saved as Complete when you submit";
    return chip;
  };
  const planCardChip = (d) => planChip(d.copy.story_points && !Number(d.copy.story_points) ? "none" : "will");
  const planTop = (title, chip) => { const top = px("div", "spm-pl-top"); top.append(px("b", "", title), ...(chip ? [chip] : [])); top.firstChild.title = title; return top; };
  const planSay = (d, rec) => {
    if (d.mode === "split") planRoot()?.querySelector(".spm-pl-card .spm-pl-chip")?.replaceWith(planCardChip(d));
    const say = planRoot() && planRoot().querySelector(".spm-pl-say"); if (say) say.textContent = planOutcome(d, rec);
    planRail();
  };
  // Whether anything differs from how the story's step opened
  const planEdited = (num) => {
    const d = plan.drafts[num], rec = plan.recs[num];
    if (!d || !rec || planBegun(d) || d.before) return false;   // (a half-finished save is finished, not undone)
    delete plan.drafts[num];
    const fresh = planDraft(num);
    plan.drafts[num] = d;
    planPoints(fresh, rec);
    const all = (x) => JSON.stringify([x.title, x.mode, x.note, x.copyNote, PLAN_PARENTS.map((f) => planAlsoOn(x, f)), x.shared, x.copy, x.orig]);
    return all(d) !== all(fresh);
  };
  const planEdit = (d) => {
    d.dirty = true;
    const all = planRoot().querySelector(".spm-pl-undoall"); if (all) all.hidden = !planEdited(planCurrent());
    planRoot().querySelectorAll(".spm-pl-undo,.spm-pl-enh,.spm-pl-also").forEach((u) => u.dispatchEvent(new Event("spm-check")));
    planRail();
  };
  const planControl = (num, d, f, label, who) => {
    const rec = plan.recs[num], into = who === "both" ? d.shared : d[who], kind = PLAN_KINDS[f] || "ref";
    const name = who === "both" ? label : `${label}, ${who === "copy" ? "work completed" : "this story"}`;
    const set = (v) => { into[f] = v; planEdit(d); };
    if (kind === "choice") {
      const ch = Array.isArray(uvChoices[f]) ? uvChoices[f] : [];
      return planSelect(name, ch.length ? ch : [{ value: uvVal(rec[f]), label: uvDisp(rec[f]) }], into[f], (v) => { set(v); planDraw(); });
    }
    if (kind === "sprint") {
      const pick = (v) => { if (who === "orig") d.noNext = false; if ((plan.ahead[v] || {}).bad) delete plan.ahead[v]; set(v); };
      const cur = { value: uvVal(rec.sprint), label: uvDisp(rec.sprint) };
      const next = (plan.next[plan.sprint] || []).map((s) => ({ value: s.id, label: s.name }));
      const FIND = "find", from = plan.sprint;
      const s = planSelect(name, [...(who === "copy" ? [cur, ...next] : [...next, cur, { value: "", label: "No sprint" }]), { value: FIND, label: "Search in ServiceNow…" }], into[f], (v) => {
        if (v !== FIND) { pick(v); planDraw(); return; }
        s.value = into[f];
        const ok = openLookup("rm_sprint", "", (id, shown) => readLink("rm_sprint", id, shown).then((o) => {
          if (!plan.open || planCurrent() !== num) return;
          const list = plan.next[from] = plan.next[from] || [];
          if (id !== cur.value && !list.some((x) => x.id === id)) list.push({ id, name: o.name, found: true });
          pick(id); planDraw();
        }));
        if (!ok) { plan.msg = POPUP_BLOCKED; plan.bad = true; planDraw(); }
      });
      return s;
    }
    if (kind === "ref") {
      const known = d.names[`${who}.${f}`] || (uvVal(rec[f]) && UV_LINKS[f] ? uvLink(rec, f) : { name: uvDisp(rec[f]), lines: [] });
      return planRef(num, f, name, known, () => into[f], (v, link) => { d.names[`${who}.${f}`] = link; set(v); });
    }
    const input = px(kind === "number" ? "input" : "textarea", "spm-input");
    if (kind === "number") { input.type = "number"; input.step = "any"; input.min = "0"; input.dataset.points = who; }
    input.value = into[f];
    input.setAttribute("aria-label", name);
    input.addEventListener("input", () => {
      if (!input.validity.valid) return;   // not a number (yet): it reads as empty
      set(input.value.trim());
      if (f !== "story_points") return;
      // the remaining points follow the completed ones until they're changed themselves
      if (who === "orig") d.pointsTouched = true;
      else {
        d.copyTouched = true; planPoints(d, rec);
        const o = planRoot().querySelector("[data-points='orig']"); if (o) o.value = d.orig.story_points;
      }
      planSay(d, rec);
    });
    return input;
  };
  const planFieldSwitches = () => {
    const box = px("div", "spm-pl-fields");
    for (const k of planKeysList()) box.append(switchRow(SETTINGS.find((s) => s.key === k)));
    return box;
  };
  const planSig = () => planKeysList().map((k) => !!settings()[k]).join();
  const planStep = (num, body) => {
    const rec = plan.recs[num], info = plan.info[num];
    if (planIsDone(num)) { planSaved(num, body); return; }
    if (!rec && plan.titles[num]) body.append(px("div", "spm-pl-big", plan.titles[num]));
    if (!rec || plan.loading) { if (!plan.msg) body.append(px("div", "spm-pl-k", "Loading the story…")); return; }
    const d = planDraft(num);
    const meta = px("div", "spm-pl-meta");
    meta.append(planStoryLink(num), px("span", "", uvDisp(rec.assigned_to) || "Unassigned"));
    const enh = () => (d.names["both.enhancement"] || { name: info.enhancementText || "" }).name;
    const enhLine = px("span", "spm-pl-enh", enh()); enhLine.addEventListener("spm-check", () => { enhLine.textContent = enh(); });
    meta.append(enhLine);
    const split = d.mode === "split", title = px("input", "spm-input spm-pl-title"); title.value = d.title; title.setAttribute("aria-label", "Title");
    title.addEventListener("input", () => { d.title = title.value; planEdit(d); });
    const top = px("div"); top.append(title, meta);
    const mode = px("div", "spm-pl-mode"); mode.setAttribute("role", "radiogroup"); mode.setAttribute("aria-labelledby", "sn-spm-plan-q");
    const ask = px("div"), q = px("div", "spm-pl-q", "What happened to this story?"); q.id = "sn-spm-plan-q"; ask.append(q, mode);
    for (const [id, text] of PLAN_MODES) {
      const l = px("label", d.mode === id ? "spm-on" : ""), rb = px("input", "spm-visually-hidden");
      rb.type = "radio"; rb.name = "spm-plan-mode"; rb.value = id; rb.checked = d.mode === id;
      rb.disabled = !!d.made || (id === "split" && !planClosed()) || (id === "done" && !planClosed()) || (id === "cancel" && !planCancelled());
      rb.addEventListener("change", () => { planSetMode(d, id, rec); d.dirty = true; planDraw(); planRoot().querySelector("[name='spm-plan-mode']:checked")?.focus(); });
      l.append(rb, px("span", "", text));
      mode.append(l);
    }
    planPoints(d, rec);   // a switch in Fields may have changed how they start
    const say = px("div", "spm-pl-say", planOutcome(d, rec)); say.setAttribute("role", "status");
    body.append(top, ask, say);
    if (!d.made && copiedAt(num)) body.append(px("div", "spm-pl-msg", `Work on ${num} was already recorded at ${hhmm(copiedAt(num))}. Pick Delivered part only if there's more to record.`));
    const field = (f, label, who) => {
      const box = px("div", "spm-pl-f" + (f === "story_points" ? " spm-pts" : /text|html/.test(PLAN_KINDS[f] || "") || f === "assigned_to" ? " spm-wide" : ""));
      const name = px("span", "", label), kind = PLAN_KINDS[f] || "ref";
      box.append(name, planControl(num, d, f, label, who));
      if (!/ref|text|html/.test(kind)) return box;
      // a field that isn't part of the answer above: one changed by mistake can be put back by itself
      const into = who === "both" ? d.shared : d[who], was = () => who === "both" ? d.base[f] : uvVal(rec[f]);
      const undo = px("button", "spm-pl-undo", "Undo"); undo.type = "button"; undo.setAttribute("aria-label", `Undo ${label}`); undo.hidden = into[f] === was();
      undo.addEventListener("spm-check", () => { undo.hidden = into[f] === was(); });
      undo.addEventListener("click", () => {
        into[f] = was(); delete d.names[`${who}.${f}`];
        const again = planControl(num, d, f, label, who); box.lastChild.replaceWith(again);
        planEdit(d); (again.querySelector("input") || again).focus();
      });
      name.after(undo);
      return box;
    };
    // finished or cancelled already says the state and the sprint
    const closes = d.mode === "done" || d.mode === "cancel";
    const notes = (key, text, saved) => {
      const l = px("label", "spm-pl-note", text), t = px("textarea", "spm-input"); t.rows = 2; t.value = d[key]; t.dataset.note = key; t.setAttribute("aria-label", text); t.disabled = !!saved;
      t.addEventListener("input", () => { d[key] = t.value; planEdit(d); });
      l.append(t);
      return l;
    };
    const locked = !!planPosted(d);   // the same words everywhere: no editing once they're on one of the records
    const also = () => PLAN_PARENTS.filter((f) => f in rec).map((f) => {
      const l = px("label", "spm-pl-also"), cb = px("input"), name = px("span"); cb.type = "checkbox"; cb.dataset.also = f;
      const fill = () => {
        const to = planParent(d, rec, f), there = !!to && !!d.posted[to.id];
        l.hidden = !to;
        if (!to) return;
        cb.checked = there || planAlsoOn(d, f); cb.disabled = there;
        name.replaceChildren(...planParentLine(`${there ? "Posted" : "Also post this"} on the ${f}: `, to, f));
      };
      cb.addEventListener("change", () => { d.also[f] = cb.checked; planEdit(d); });
      l.addEventListener("spm-check", fill);
      l.append(cb, name); fill();
      return l;
    });
    const shown = PLAN_FIELDS.filter(([f]) => planFieldOn(f) && f in rec && !(closes && (f === "state" || f === "sprint"))), each = shown.filter(([, , where]) => where === "each"), both = shown.filter(([, , where]) => where === "both");
    const parts = px("div", "spm-pl-parts" + (split ? " spm-two" : "")), one = settings().planOneNote;
    const box = (cls, title, chip, fields, who, ...rest) => {
      const p = px("div", `spm-pl-part ${cls}`), row = px("div", "spm-pl-row");
      row.append(...fields.map(([f, label]) => field(f, label, who)));
      p.append(planTop(title, chip), ...(fields.length ? [row] : []), ...rest);
      return p;
    };
    if (split) {
      // the story as it stands, asking what got done; on Submit it moves over to the empty place beside it
      const slot = px("div", "spm-pl-slot"), to = px("span", "spm-pl-to", "→"), was = uvVal(rec.story_points); to.setAttribute("aria-hidden", "true");
      const left = box("spm-pl-card", `Work completed in ${planSprintName(d.copy.sprint)}`, planCardChip(d), each.filter(([f]) => f !== "state" && f !== "sprint").map(([f, label]) => [f, f === "story_points" ? "Points" : label]), "copy",
        one ? notes("note", "What got done? (optional, noted on both stories)", d.noted || locked) : notes("copyNote", "What got done? (optional, noted on the completed story)", locked), ...also());
      const pts = left.querySelector(".spm-pts"); if (pts && was) pts.after(px("span", "spm-pl-of", `of ${was} planned`));
      slot.append(d.copyDone ? planGhost(d, true) : left);
      parts.append(slot, to, box("spm-pl-next", d.orig.sprint ? `Work remaining for ${planSprintName(d.orig.sprint)}` : "Work remaining", null, each, "orig",
        one ? px("div", "spm-pl-k", "This story moves here when you submit.") : notes("note", "What's left? (optional, noted on this story)", d.noted)));
    } else parts.append(box("", "This story", d.mode === "done" ? planChip("will") : null, each, "orig", notes("note", d.mode === "cancel" ? "Why was it cancelled? (optional, saved as a work note)" : "Update (optional, saved as a work note)", d.noted || locked), ...also()));
    body.append(parts);
    if (both.length) { const g = px("div", "spm-pl-shared"); g.append(...both.map(([f, label]) => field(f, label, "both"))); body.append(g); }
  };
  const planAlsoLine = (r) => r.also.flatMap((p, i) => [i ? " and " : ". Update also on ", planLink(p.number, p.id, p.table)]);
  // A story that was submitted, opened again from the rail: what was saved, nothing to fill in
  const planSaved = (num, body) => {
    const r = plan.results[num], info = plan.info[num], meta = px("div", "spm-pl-meta"), box = px("div", "spm-pl-saved");
    meta.append(planStoryLink(num), px("span", "", info.assigneeName || "Unassigned"), px("span", "", info.enhancementText || ""));
    box.append(px("b", "", "Saved. "), planSavedLine(r));
    if (r.copy) box.append(". Completed copy: ", planLink(r.copy.number, r.copy.sys_id), r.open ? " (check its State)" : "");
    box.append(...planAlsoLine(r));
    body.append(px("div", "spm-pl-big", planTitle(num)), meta, box);
  };
  const planSummary = (body) => {
    const done = plan.queue.filter((n) => (plan.results[n] || {}).done), left = plan.queue.filter((n) => !(plan.results[n] || {}).done);
    if (!plan.queue.length) {
      const where = planningRoot() ? "in the sprints on this page" : plan.me ? "in the sprints on this board" : "on this board", hidden = planningRoot() || plan.me ? "" : " Stories hidden by the board's filter aren't included.";
      if (!plan.msg) body.append(px("div", "", plan.me ? `None of the unfinished stories ${where} are assigned to you.${hidden} To plan everyone's, turn off ⚙ > Plan > Only my own stories.` : `No unfinished stories to plan ${where}.${hidden}`));
      return;
    }
    const total = +done.reduce((sum, n) => sum + (plan.results[n].finished && !plan.results[n].open ? Number(plan.results[n].points) || 0 : 0), 0).toFixed(2);
    const tally = total ? `, ${total} ${total === 1 ? "point" : "points"} recorded as completed` : "";
    body.append(px("b", "", left.length ? `${done.length} planned, ${left.length} skipped${tally}` : `All ${done.length} planned${tally}`));
    const ul = px("ul", "spm-pl-list");
    for (const n of plan.queue) {
      const r = plan.results[n], li = px("li");
      li.append(planLink(n, plan.info[n].id), px("span", "", plan.recs[n] ? uvVal(plan.recs[n].short_description) : ""));
      const d = plan.drafts[n] || {}, begun = plan.drafts[n] && planBegun(d);
      const what = px("span", "", r ? planWhat(r) : begun ? "Not finished: your update is saved, but this story hasn't moved" : "Skipped, unchanged");
      if (!r && d.made) what.append(". Copy made: ", planLink(d.made.number, d.made.sys_id));
      if (r && r.copy) what.append(", completed copy ", planLink(r.copy.number, r.copy.sys_id), r.open ? " (check its State)" : "");
      li.append(what); ul.append(li);
    }
    body.append(ul);
  };
  // The sprint being closed: the points still in unfinished stories, and the ones completed. Counted from
  // the stories read when the window opened, then from what was submitted here.
  // Draft points are told apart from the committed ones: every other unfinished state.
  const planTally = () => {
    const done = {};
    let active = 0, draft = 0;
    for (const [n, i] of Object.entries(plan.closed || {})) if (i.sprint === plan.sprint) done[n] = Number(i.points) || 0;
    for (const n of plan.queue) {
      if (!planIsMine(plan.info[n])) continue;   // someone else's, from ⇥: not in your points
      const r = plan.results[n];
      const left = Number(r ? r.here : plan.recs[n] ? uvVal(plan.recs[n].story_points) : plan.info[n].points) || 0;
      const state = (r && r.state) || (plan.recs[n] ? uvDisp(plan.recs[n].state) : plan.info[n].stateLabel);
      active += left;
      if (CFG.draftStates.test(state || "")) draft += left;
      if (r && r.finished) done[r.copy ? r.copy.number : n] = Number(r.points) || 0;
    }
    return { active: +active.toFixed(2), draft: +draft.toFixed(2), committed: +(active - draft).toFixed(2), done: +Object.values(done).reduce((a, b) => a + b, 0).toFixed(2) };
  };
  // The next sprint: the points it holds already, then the stories sent there from here
  const planNextOf = (id) => (plan.next[id] || []).find((x) => !x.other && !x.found);
  // The sprint the open story is set to go to, when that's another one; without one, the next sprint
  const planTarget = () => {
    const id = plan.sprint, num = planCurrent(), d = !planIsDone(num) && plan.drafts[num];
    const picked = d && d.orig.sprint !== id && (d.mode === "move" || d.mode === "split") && (plan.next[id] || []).find((x) => x.id === d.orig.sprint);
    return picked || planNextOf(id);
  };
  const planReadAhead = async (next) => {
    const run = plan.run;
    if (!next || (plan.ahead[next.id] || {}).wait) return;
    plan.ahead[next.id] = { wait: true };
    const got = await planRead([next.id], plan.me).then((rows) => ({ rows: rows.filter((x) => !x.copy && !CFG.skipStates.test(x.info.stateLabel || "")) }), (err) => ({ bad: err.message }));
    if (plan.run !== run) return;
    plan.ahead[next.id] = got;
    planBarsRefresh();
  };
  const planAhead = (next) => {
    const by = Object.fromEntries(((plan.ahead[next.id] || {}).rows || []).map((x) => [x.num, { points: x.info.points, state: x.info.stateLabel, who: x.info.assignee }]));
    for (const [n, r] of Object.entries(plan.results)) {   // saved here: where it is now counts, whenever the sprint was read
      delete by[n];
      if (r.sprint === next.id && !r.closed && (!plan.me || r.who === plan.me)) by[n] = { points: r.left, state: r.stateNow, who: r.who };
    }
    const all = Object.values(by), sum = (l) => +l.reduce((t, x) => t + (Number(x.points) || 0), 0).toFixed(2);
    const total = sum(all), draft = sum(all.filter((x) => CFG.draftStates.test(x.state || "")));
    const people = plan.me ? 1 : Math.max(1, new Set([...all.map((x) => x.who), ...plan.stories.map((n) => plan.info[n]).filter((i) => i.sprint === plan.sprint).map((i) => i.assignee)].filter(Boolean)).size);
    return { total, draft, committed: +(total - draft).toFixed(2), people, cap: capacity() * people };
  };
  const planPts = (n) => `${n} ${n === 1 ? "pt" : "pts"}`;
  // One battery: its name and what it says, the fills (committed, then draft) on a scale of `full` points, and what the colours mean
  const planBattery = (key, name, says, { committed = 0, draft = 0, full = 0, cap = 0, done = 0 }, label, tip) => {
    const part = (v) => `${full ? Math.min(100, v / full * 100) : 0}%`, bar = px("div", `spm-pl-bar spm-${key}`), top = px("div"), cell = px("div", "spm-pl-cell"), track = px("div", "spm-pl-track"), legend = px("div", "spm-pl-key");
    top.append(px("b", "", name), px("span", "spm-pl-left" + (cap && full > cap ? " spm-over" : ""), says));
    for (const [cls, v] of [["spm-com", committed], ["spm-dra", draft]]) { const f = px("div", `spm-pl-fill ${cls}`); f.style.width = part(v); track.append(f); }
    if (cap && full > cap) { const line = px("div", "spm-pl-cap"); line.style.left = part(cap); track.append(line); }
    track.setAttribute("role", "meter"); track.setAttribute("aria-label", label); track.setAttribute("aria-valuemin", "0"); track.setAttribute("aria-valuemax", String(full)); track.setAttribute("aria-valuenow", String(+(committed + draft).toFixed(2)));
    const keys = [["spm-com", committed, "committed"], ["spm-dra", draft, "in draft"], ["spm-don", done, "completed"]].filter(([, v]) => v).map(([cls, v, what]) => [cls, `${v} ${what}`]);
    track.setAttribute("aria-valuetext", [says, ...keys.map(([, t]) => t)].join(", "));
    legend.append(...keys.map(([cls, t]) => px("span", `spm-pl-pt ${cls}`, t)));
    cell.append(track); bar.append(top, cell, legend); bar.title = tip;
    return bar;
  };
  const planBars = () => {
    const { active, draft, committed, done } = planTally(), id = plan.sprint, name = planSprintName(id), next = planTarget(), row = px("div", "spm-pl-bars");
    const full = plan.full[id] = Math.max(plan.full[id] || active + done, active);   // what it held when it was first shown
    const copies = (plan.copies || []).filter((i) => i.sprint === id), more = +copies.reduce((sum, i) => sum + (Number(i.points) || 0), 0).toFixed(2);
    const off = (plan.off || []).filter((n) => plan.queue.includes(n)).length, whose = plan.me ? ", your stories" : planningRoot() ? "" : ", stories shown on this board";
    row.append(planBattery("now", name, active ? `${planPts(active)} left` : "✓ No points left active", { committed, draft, full, done }, `Points left in ${name}`,
      `${name}${whose}: ${committed} points committed (blue: in Ready, Work in progress or any other state past Draft) and ${draft} still in Draft (grey) are left. ${done} completed. It drains as stories are finished, moved on or cancelled, and is empty when no active points are left.${off ? ` ${off} of the ${plan.queue.length} stories in the queue ${off === 1 ? "isn't" : "aren't"} among the cards this board shows.` : ""}${copies.length ? ` Not in the queue or the bar: ${copies.length} unfinished "Copy of" ${copies.length === 1 ? "story" : "stories"} (${more} points).` : ""}`));
    if (!next) return row;
    if (!plan.ahead[next.id]) planReadAhead(next);   // a later sprint is read once it's picked
    const got = plan.ahead[next.id], arrow = px("span", "spm-pl-to", "→"), label = `Points in ${next.name}`; arrow.setAttribute("aria-hidden", "true");
    if (!got.rows) row.append(arrow, planBattery("next", next.name, got.bad ? "Points couldn't be read" : "Reading…", {}, label, got.bad ? `The stories in ${next.name} couldn't be read (${got.bad}). Planning still works.` : ""));
    else {
      const a = planAhead(next);
      row.append(arrow, planBattery("next", next.name, `${a.total} of ${planPts(a.cap)}`, { ...a, full: Math.max(a.cap, a.total) }, label,
        `${next.name}${plan.me ? ", your stories" : ", everyone's stories"}: ${a.committed} points committed (blue) and ${a.draft} in Draft (grey), of a capacity of ${a.cap}${a.people > 1 ? ` (${a.people} people × ${capacity()})` : ""}${a.total > a.cap ? `. That's ${+(a.total - a.cap).toFixed(2)} over: the red line is the capacity` : ""}. It fills as you send stories there. Change the capacity per person in ⚙ > Totals.`));
    }
    row.lastElementChild.dataset.sprint = next.id;
    return row;
  };
  // Each draw makes new bars: their fills move on from where the last ones stood
  const planFills = () => Object.fromEntries([...planRoot().querySelectorAll(".spm-pl-fill")].map((f) => [`${f.closest(".spm-pl-bar").className} ${f.closest(".spm-pl-bar").dataset.sprint} ${f.className}`, f]));
  const planFillsFrom = () => {
    const was = Object.fromEntries(Object.entries(planFills()).map(([k, f]) => [k, f.getBoundingClientRect().width]));
    return () => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      for (const [k, f] of Object.entries(planFills())) {
        const now = f.getBoundingClientRect().width;
        if (k in was && Math.abs(now - was[k]) > 0.5) animate(f, [{ width: `${was[k]}px` }, { width: `${now}px` }], { duration: 500, easing: "ease-out" });
      }
    };
  };
  const planBarsRefresh = () => {   // the bars alone, so nothing being typed is disturbed
    const old = planRoot()?.querySelector(".spm-pl-bars");
    if (!old || plan.loading) return;
    const move = planFillsFrom();
    old.replaceWith(planBars());
    move();
  };
  // ---- The rail beside the window: every story in the queue, to look through, jump to and come back to.
  // Its parts stay in the page and are updated in place, so its scrolling, search and focus outlast each draw of the window.
  const PLAN_TABS = [["all", "All"], ["todo", "To do"], ["later", "Come back"], ["ok", "Done"]];
  const planTitle = (num) => (plan.drafts[num] && !planIsDone(num) && plan.drafts[num].title.trim()) || (plan.recs[num] ? uvVal(plan.recs[num].short_description) : plan.titles[num]) || num;
  const planSavedLine = (r) => [r.finished && Number(r.points) ? `${r.points} ${Number(r.points) === 1 ? "point" : "points"} done` : "", planWhat(r)].filter(Boolean).join(", ");
  // What was filled in on a story but not submitted, or nothing
  const planUnsent = (num) => {
    const d = plan.drafts[num];
    if (!d || planIsDone(num)) return "";
    if (planBegun(d)) return "Not finished: submit it again";
    if (!d.dirty || (plan.recs[num] && !planEdited(num))) return "";
    const got = d.copy.story_points;
    return `Not submitted: ${d.mode === "split" && got && planFieldOn("story_points") ? `${got} done, ${d.orig.story_points || 0} to continue` : PLAN_MODES.find(([id]) => id === d.mode)[1]}`;
  };
  const planCardAt = (num) => (plan.rail.cards[num] || {}).el;
  const planRailMake = () => {
    const root = px("aside", "spm-rl"), strip = px("div", "spm-rl-strip"), panel = px("div", "spm-rl-panel"), head = px("div", "spm-rl-head"), list = px("div", "spm-rl-list");
    root.setAttribute("aria-label", "Stories in the queue"); root.classList.toggle("spm-shut", !!plan.railShut);
    const count = px("div", "spm-rl-count"), done = px("span"), share = px("b"), bar = px("div", "spm-rl-bar"), find = px("input", "spm-input"), tabs = px("div", "spm-rl-tabs"), none = px("div", "spm-rl-none");
    count.append(px("b", "", "Stories"), done, share);
    bar.setAttribute("role", "progressbar"); bar.setAttribute("aria-label", "Stories done"); bar.setAttribute("aria-valuemin", "0"); bar.append(px("i"), px("i"));
    find.type = "search"; find.placeholder = "Find a story or person"; find.setAttribute("aria-label", "Find a story in the queue");
    find.addEventListener("input", () => { plan.find = find.value; planRail(true); });
    for (const [id] of PLAN_TABS) { const t = px("button"); t.type = "button"; t.dataset.tab = id; t.addEventListener("click", () => { plan.tab = id; planRail(true); }); tabs.append(t); }
    head.append(count, bar, find, tabs);
    const back = px("button", "spm-rl-back"); back.type = "button"; back.hidden = true;
    back.addEventListener("click", () => { if ((planCardAt(planCurrent()) || {}).hidden) { plan.tab = "all"; plan.find = find.value = ""; } planRail(true); });
    list.addEventListener("scroll", () => planRailLost());
    list.addEventListener("keydown", (e) => {
      const by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (!by || e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      const all = plan.queue.filter((n) => !planCardAt(n).hidden), at = all.findIndex((n) => planCardAt(n) === document.activeElement), to = all[at + by];
      if (at < 0 || !to || plan.busy) return;
      planJump(to, true);
      planCardAt(to).focus({ preventScroll: true });
    });
    panel.append(head, list, back);
    // the strip: one mark per story. Dragging along it runs through the list, and letting go opens the story
    strip.setAttribute("aria-hidden", "true");
    let dragging = false;
    const hot = (k) => {
      strip.querySelector(".spm-rl-tip")?.remove();
      [...strip.children].forEach((m, i) => m.classList.toggle("spm-hot", i === k));
      const num = plan.queue[k], mark = /** @type {HTMLElement} */ (strip.children[k]);
      if (!num || !mark) return;
      const tip = px("div", "spm-rl-tip"), i = plan.info[num];
      tip.append(px("b", "", planTitle(num)), [`#${shortNum(num)}`, i.assigneeName, i.points && `${i.points} ${Number(i.points) === 1 ? "point" : "points"}`].filter(Boolean).join(" · "));
      tip.style.top = `${mark.offsetTop + mark.offsetHeight / 2}px`;
      strip.append(tip);
      if (dragging) planRailTo(num);
    };
    const at = (e) => {
      const marks = [...strip.querySelectorAll(".spm-rl-mark")].map((m) => { const b = m.getBoundingClientRect(); return Math.abs(e.clientY - b.top - b.height / 2); });
      return marks.indexOf(Math.min(...marks));
    };
    strip.addEventListener("pointerdown", (e) => { if (e.button) return; e.preventDefault(); dragging = true; strip.setPointerCapture(e.pointerId); hot(at(e)); });
    strip.addEventListener("pointermove", (e) => hot(at(e)));
    strip.addEventListener("pointerup", (e) => { if (!dragging) return; dragging = false; const num = plan.queue[at(e)]; hot(-1); planJump(num); });
    strip.addEventListener("pointercancel", () => { dragging = false; hot(-1); });
    strip.addEventListener("pointerleave", () => { if (!dragging) hot(-1); });
    const fold = px("button", "spm-rl-fold"); fold.type = "button";
    const folded = () => { const t = plan.railShut ? "Show the list of stories" : "Shrink the list of stories"; fold.textContent = plan.railShut ? "‹" : "›"; fold.title = t; fold.setAttribute("aria-label", t); fold.setAttribute("aria-expanded", String(!plan.railShut)); };
    fold.addEventListener("click", () => { plan.railShut = !plan.railShut; root.classList.toggle("spm-shut", plan.railShut); folded(); });
    folded();
    root.append(strip, fold, panel);
    return { root, strip, list, done, share, bar, find, tabs, none, back, cards: {}, queue: "" };
  };
  const planRailTo = (num, smooth) => {
    const { list } = plan.rail, el = planCardAt(num);
    if (!el || el.hidden) return;
    scrollBox(list, { top: el.offsetTop - (list.clientHeight - el.offsetHeight) / 2, behavior: smooth && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "auto" });
  };
  // The story in the window is out of the list's sight (or filtered out): a button leads back to it
  const planRailLost = () => {
    const { list, back } = plan.rail, num = planCurrent(), el = planCardAt(num);
    back.hidden = !el || (!el.hidden && el.offsetTop + el.offsetHeight > list.scrollTop + 12 && el.offsetTop < list.scrollTop + list.clientHeight - 12);
    if (el) back.textContent = `Back to #${shortNum(num)}`;
  };
  const planRail = (center) => {
    const rail = plan.rail, cur = planCurrent();
    if (!rail) return;
    rail.root.hidden = !plan.queue.length;
    if (rail.queue !== plan.queue.join()) {
      rail.queue = plan.queue.join(); rail.cards = {};
      for (const num of plan.queue) {
        const el = px("button", "spm-rl-card"), dot = px("span", "spm-rl-dot"), text = px("span", "spm-rl-text"), pts = px("span", "spm-rl-pts"), parts = [px("b"), px("span"), px("span")];
        el.type = "button"; dot.setAttribute("aria-hidden", "true"); text.append(...parts); el.append(dot, text, pts);
        el.addEventListener("click", () => planJump(num));
        rail.cards[num] = { el, dot, pts, parts, mark: px("div", "spm-rl-mark") };
        rail.cards[num].mark.append(px("i"));
      }
      rail.list.replaceChildren(...plan.queue.map((n) => rail.cards[n].el), rail.none);
      rail.strip.replaceChildren(...plan.queue.map((n) => rail.cards[n].mark));
      rail.list.scrollTop = 0;
    }
    const put = (n, v) => { if (n.textContent !== v) n.textContent = v; }, n = { all: plan.queue.length, todo: 0, later: 0, ok: 0 }, words = plan.find.trim().toLowerCase();
    let first = null;
    for (const num of plan.queue) {
      const c = rail.cards[num], i = plan.info[num], rec = plan.recs[num], r = planIsDone(num) && plan.results[num], late = !r && plan.skipped[num], unsent = planUnsent(num);
      const group = r ? "ok" : late ? "later" : "todo", kind = r || late ? group : unsent ? "draft" : "todo", mine = num === cur, title = planTitle(num), who = i.assigneeName || "Unassigned";
      n[group]++;
      const cls = `spm-${kind}${mine ? " spm-cur" : ""}`;
      if (c.el.className !== `spm-rl-card ${cls}`) c.el.className = `spm-rl-card ${cls}`;
      c.mark.className = `spm-rl-mark ${cls}${c.mark.classList.contains("spm-hot") ? " spm-hot" : ""}`;
      put(c.dot, r ? "✓" : late ? "↩" : "");
      put(c.parts[0], title); c.el.title = title;
      put(c.parts[1], r ? planSavedLine(r) + (r.open ? " (check the copy)" : "") : [`#${shortNum(num)}`, who, mine && i.stateLabel].filter(Boolean).join(" · "));
      put(c.parts[2], [late && "Come back to this", unsent].filter(Boolean).join(". "));
      put(c.pts, (rec ? uvVal(rec.story_points) : i.points) || "");
      if (mine) c.el.setAttribute("aria-current", "true"); else c.el.removeAttribute("aria-current");
      c.el.disabled = plan.busy && !mine;
      c.el.hidden = !((plan.tab === "all" || plan.tab === group) && (!words || `${title} ${num} ${who}`.toLowerCase().includes(words)));
      c.el.tabIndex = -1;
      if (!c.el.hidden && (!first || mine)) first = c.el;
    }
    if (first) first.tabIndex = 0;   // one stop for Tab; the arrow keys move through the rest
    rail.none.textContent = first ? "" : words ? "No story matches." : "Nothing here.";
    for (const [k, [id, label]] of PLAN_TABS.entries()) { const t = rail.tabs.children[k]; put(t, `${label} ${n[id]}`); t.setAttribute("aria-pressed", String(plan.tab === id)); }
    const said = `${n.ok} of ${n.all} stories done, ${n.later} to come back to`, share = (v) => `${n.all ? v / n.all * 100 : 0}%`;
    put(rail.done, `${n.ok} of ${n.all} done`); put(rail.share, `${Math.round(n.ok / (n.all || 1) * 100)}%`);
    rail.bar.title = said; rail.bar.setAttribute("aria-valuemax", String(n.all)); rail.bar.setAttribute("aria-valuenow", String(n.ok)); rail.bar.setAttribute("aria-valuetext", said);
    rail.bar.children[0].style.width = share(n.ok); rail.bar.children[1].style.width = share(n.later);
    if (center) planRailTo(cur, plan.shown !== null);
    planRailLost();
  };
  function planDraw(focus) {
    const root = planRoot();
    if (!root || !plan.open) return;
    hideNoteTip();
    const num = planCurrent(), box = px("div", "spm-pl-box"), mid = root.querySelector(".spm-pl-mid"), old = mid.firstElementChild;
    const scroll = (root.querySelector(".spm-pl-body") || {}).scrollTop || 0;
    box.setAttribute("role", "group"); box.setAttribute("aria-label", num ? `Story ${num}` : "Summary"); box.tabIndex = -1;
    if (num && !plan.recs[num] && old) box.style.minHeight = `${old.offsetHeight}px`;   // no jump in size while a story loads
    plan.sig = planSig();
    const head = px("div", "spm-pl-head");
    head.append(px("b", "", plan.me ? "Planning my stories" : "Planning"));
    if (plan.sprints.length) {
      const pick = planSelect("Sprint to plan", plan.sprints.map((s) => ({ value: s.id, label: s.name })), plan.sprint, planSetSprint);
      pick.disabled = plan.busy;
      head.append(pick);
    }
    const fields = smallButton("Fields", () => { plan.fields = !plan.fields; planDraw(); planRoot().querySelector(".spm-pl-fieldsbtn")?.focus(); });
    fields.classList.add("spm-pl-fieldsbtn"); fields.setAttribute("aria-expanded", String(!!plan.fields));
    fields.title = "Choose which fields to show (also in ⚙ > Plan)";
    const x = smallButton("✕", planClose); x.setAttribute("aria-label", "Close"); x.disabled = plan.busy;
    head.append(fields, x);
    const body = px("div", "spm-pl-body");
    if (plan.loading) { if (!plan.msg) body.append(px("div", "spm-pl-k", "Reading the sprint…")); } else if (num) planStep(num, body); else planSummary(body);
    if (plan.msg) { const m = px("div", "spm-pl-msg" + (plan.bad ? " spm-bad" : ""), plan.msg); m.setAttribute("role", "alert"); body.append(m); }
    if (plan.nextBad[plan.sprint] && num && !plan.loading) {
      const m = px("div", "spm-pl-msg spm-bad", `The later sprints couldn't be read (${plan.nextBad[plan.sprint]}), so stories stay in this sprint unless you pick another. `), again = smallButton("Retry", planRetryNext);
      again.disabled = plan.busy; m.setAttribute("role", "alert"); m.append(again); body.append(m);
    }
    const foot = px("div", "spm-pl-foot"), last = px("span", "spm-pl-last"), r = plan.last && plan.results[plan.last];
    last.setAttribute("role", "status");
    if (r && num) {
      const own = planLink(plan.last, plan.info[plan.last].id), n = Number(r.points);
      if (r.finished && !r.open) {   // what was delivered comes first
        last.append(px("span", "spm-pl-tick", "✓"), n ? ` ${r.points} ${n === 1 ? "point" : "points"} completed (` : " Work completed (", r.copy ? planLink(r.copy.number, r.copy.sys_id) : own, ")", ...(r.copy ? [". ", own, ` ${planWhat(r)}`] : []));
      } else {
        last.append("Saved ", own, ` ${planWhat(r)}`);
        if (r.copy) last.append(", completed copy ", planLink(r.copy.number, r.copy.sys_id), " (ServiceNow didn't accept its State: check it)");
      }
    }
    if (r && num && r.also.length) last.append(...planAlsoLine(r));
    foot.append(last);
    if (num && planIsDone(num)) {
      const next = smallButton("Next open story", planGo); next.disabled = plan.busy; foot.append(next);
    } else if (num) {
      const skip = smallButton("Skip for now", planSkip);
      const d = plan.drafts[num], go = smallButton(plan.busy ? "Saving…" : d && planBegun(d) ? "Finish this story" : planNextAt() < plan.queue.length ? "Submit and next" : "Submit and finish", planSubmit);
      go.classList.add("spm-pl-go"); go.title = "Ctrl+Enter (⌘+Enter)";
      skip.disabled = plan.busy; skip.title = "Leave this story as it is. It comes back after the others";
      go.disabled = plan.busy || plan.loading || !plan.recs[num];
      const undo = smallButton("Undo changes", () => { delete plan.drafts[num]; plan.msg = ""; planDraw(true); });
      undo.classList.add("spm-pl-undoall"); undo.title = "Put this story back as it was. Nothing has been saved yet"; undo.hidden = !planEdited(num); undo.disabled = plan.busy;
      foot.append(undo, skip, go);
    } else if (!plan.loading) {
      if (plan.queue.some((n) => !(plan.results[n] || {}).done)) foot.append(smallButton("Go through the skipped ones", () => { plan.at = -1; plan.again = true; planGo(); }));
      const end = smallButton("Done", planClose); end.classList.add("spm-pl-go"); foot.append(end);
    }
    box.append(head, ...(plan.queue.length && !plan.loading ? [planBars()] : []), ...(plan.fields ? [planFieldSwitches()] : []), body, foot);
    if (plan.busy) body.querySelectorAll("input,select,textarea,.spm-pl-undo").forEach((n) => { n.disabled = true; });
    const act = document.activeElement, had = root.contains(act);
    const label = had && !plan.rail.root.contains(act) && act.getAttribute("aria-label"), key = had && act.closest("[data-key]") && act.closest("[data-key]").dataset.key;
    const move = planFillsFrom();
    mid.replaceChildren(box);
    const moved = plan.shown !== num, was = plan.queue.indexOf(plan.shown);
    planRail(moved);
    if (moved && was >= 0 && num && body.animate && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      animate(body, [{ opacity: 0, transform: `translateY(${plan.at > was ? 14 : -14}px)` }, { opacity: 1, transform: "none" }], { duration: 180, easing: "ease-out" });
    }
    plan.shown = num;
    move();
    body.scrollTop = focus ? 0 : scroll;
    if (plan.railKeys && plan.rail.list.contains(document.activeElement)) return;   // the arrow keys go on in the rail
    if (focus || (had && !root.contains(document.activeElement))) {
      const pts = body.querySelector("[data-points]");
      const same = focus ? null : [...box.querySelectorAll("input,select,textarea,button")].find((n) => (label && n.getAttribute("aria-label") === label) || (key && (n.closest("[data-key]") || { dataset: {} }).dataset.key === key));
      if (focus && pts && !pts.disabled) { pts.focus(); pts.select(); } else (same && !same.disabled ? same : box).focus();
    }
  }
  // The board's frame offers the queue to the page's top frame, where the button sits
  const planTick = () => {
    if (isBoardFrame() || planningRoot()) {
      try { window.top.__spmPlan = { win: window, open: planOpen }; } catch {}
      if (plan.open && !isOn() && !plan.busy) planClose();
      if (plan.open && !plan.busy && plan.sig !== planSig()) planDraw();   // a field was switched in ⚙
    }
    if (window !== window.top) return;
    const wrap = document.getElementById("sn-spm-controls");
    if (!wrap) return;
    let board = null;
    try { const p = window.__spmPlan; board = p && p.win && !p.win.closed && (p.win.document.getElementsByClassName("vtb-card").length || p.win.document.querySelector(".ag_sprint_planning .edit-sprint-link")) ? p : null; } catch {}
    let covered = false;
    try { covered = !!board && ["sn-spm-plan", "sn-spm-new"].some((id) => board.win.document.getElementById(id)); } catch {}
    if (!covered) planCover(false);   // e.g. the board was left with the dialog open
    let b = /** @type {HTMLButtonElement} */ (document.getElementById("sn-spm-plan-btn"));
    if (!board || !isOn()) { b?.remove(); return; }
    if (b) return;
    b = mk(document, "button", "▶ Plan the sprint", `padding:8px 16px;border-radius:18px;border:0;color:#fff;background:${C.original};font:600 13px ${FONT};cursor:pointer;box-shadow:0 4px 14px rgba(3,45,66,.3)`);
    b.id = "sn-spm-plan-btn"; b.type = "button";
    b.title = "Go through your unfinished stories in this sprint one by one: record what's done, move the rest, or close them";
    b.addEventListener("click", (e) => { if (e.isTrusted && window.__spmPlan) window.__spmPlan.open(); });
    wrap.prepend(b);
  };

  // ---- Sprint Planning page (Agile board): each sprint's stories by person -----------------
  // ServiceNow's own list stays in the page, hidden, while a sprint is shown by person: its rows say
  // which stories match the page's search, and its links open a story in the page's own popup.
  // A story can be dragged to another person, another sprint, or both: that saves it, with an Undo.
  const isAgilePage = /^\/(\$|%24)?agile_board\.do$/i.test(location.pathname);
  const planningRoot = () => (isAgilePage ? document.querySelector(".ag_sprint_planning") : null);
  const BY_LIMIT = 1000, BY_PAGE = 100;   // stories read per sprint; rows ServiceNow's list shows at first
  const BY_HUES = ["#0b5a73", "#6a4a8c", "#8a4b12", "#1f6b3a", "#8b2f55", "#3b4f9a"];
  const byHue = (who) => (who ? BY_HUES[[...who].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) % 9973, 7) % BY_HUES.length] : "#5a6a72");
  const byReads = {};                      // sprint -> { at, sig, busy, rows }
  let byAllOpen = false, byFlipped = new Set();   // everyone open or closed, and the ones switched since
  const byOn = () => settings().spBy === "person";
  const agCardsOn = () => !!planningRoot() && settings().spPeople && settings().spBy === "cards";
  const byIsOpen = (key) => byAllOpen !== byFlipped.has(key);
  // The columns are the ones each person has set up for ServiceNow's own list, in their order. That list names some
  // by way of the original task ("original_task.short_description"): `key` is the story's own field
  const BY_COLS = [["number", "Number", 3], ["short_description", "Title", 8], ["state", "State", 2], [CFG.pointsField, "Points", 1]].map(([name, label, width]) => ({ name, key: name, label, width }));
  const BY_TYPED = /(^|\.)(work_notes|comments|comments_and_work_notes)$/;   // text added over time: nothing to sort by
  const byCols = (id) => {
    let own = [];
    try { own = lsScope(byPanelOf(id).querySelector(".sn-ag-table")).displayColumns || []; } catch {}
    const cols = own.filter((c) => c && /^[\w.]+$/.test(c.name || "")).map((c) => ({ name: c.name, key: c.name === "original_task" ? "number" : c.name.replace(/^original_task\./, ""), label: c.label || c.name, width: Number(c.width) || 2 }));
    if (!cols.length) return BY_COLS;
    return cols.some((c) => c.key === "number") ? cols : [BY_COLS[0], ...cols];   // the number opens the story
  };
  // Sorting changes the view only: "story_points:-1" is points, highest first; none is ServiceNow's order
  const bySort = (cols) => {
    const [key, dir] = String(settings().spBySort || "").split(":"), was = { num: "number", title: "short_description", points: CFG.pointsField };   // 3.92's names
    const col = cols.find((c) => c.key === (was[key] || key) && !BY_TYPED.test(c.key));
    return col ? { ...col, dir: dir === "-1" ? -1 : 1 } : null;
  };
  // What a cell sorts by: numbers and dates by their value (so states and priorities in ServiceNow's order), the rest as shown
  const byKey = (c) => { const v = c ? c.v : ""; return v !== "" && !isNaN(v) ? Number(v) : /^\d{4}-\d\d-\d\d/.test(v) ? v : c ? c.d : ""; };
  const bySorted = (rows, cols) => {
    const by = bySort(cols);
    if (!by) return rows;
    // @ts-expect-error: true and false subtract as 1 and 0
    return rows.map((r) => ({ r, k: byKey(r.cells[by.name]) })).sort((a, b) => (a.k === "") - (b.k === "") ||   // blanks last, both ways
      by.dir * (typeof a.k === "number" && typeof b.k === "number" ? a.k - b.k : String(a.k).localeCompare(String(b.k), undefined, { numeric: true }))).map((x) => x.r);
  };
  const byRound = (v) => Math.round(v * 100) / 100;
  const byCount = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const byRead = (id, sig, cols) => {
    const was = byReads[id];
    if (was && (was.busy || (was.sig === sig && (document.hidden || Date.now() - was.at < 60000)))) return;
    const now = byReads[id] = { ...was, busy: true }, moves = byMoves;
    api(`/api/now/table/${CFG.table}?sysparm_query=${encodeURIComponent(`${CFG.sprintField}=${id}^ORDERBYglobal_rank`)}` +
      `&sysparm_fields=${[...new Set(["sys_id", "number", "short_description", "state", "assigned_to", CFG.pointsField, CFG.sprintField, ...cols.map((c) => c.name)])].join()}&sysparm_display_value=all&sysparm_exclude_reference_link=true&sysparm_limit=${BY_LIMIT}`, true)
      .then((rows) => {
        if (!rows) throw new Error("no answer");
        if (rows.length && !rows.some((r) => CFG.pointsField in r && "assigned_to" in r && CFG.sprintField in r)) throw new Error("the points, the assignee or the sprint can't be read");
        if (rows.length >= BY_LIMIT) throw new Error(`more than ${BY_LIMIT} stories`);
        if (moves !== byMoves) { sig = null; return; }   // a story was dragged meanwhile: this answer may be from before
        now.rows = rows.filter((r) => uvVal(r[CFG.sprintField]) === id).map((r) => ({ id: uvVal(r.sys_id), num: uvVal(r.number), title: uvVal(r.short_description), state: uvDisp(r.state),
          who: uvVal(r.assigned_to), name: uvDisp(r.assigned_to), points: uvVal(r[CFG.pointsField]),
          cells: Object.fromEntries(cols.map((c) => { const f = uvVal(r[c.name]) || uvDisp(r[c.name]) ? r[c.name] : r[c.key]; return [c.name, { v: uvVal(f), d: squash(uvDisp(f)).slice(0, 300) }]; })) }));
      })
      .catch((err) => { delete now.rows; warnOnce("by-person", `Couldn't read a sprint's stories (${err.message}), so it stays a list`); })
      .finally(() => { now.sig = sig; now.at = Date.now(); now.busy = false; safely("byPerson", byPerson); });
  };
  // The stories ServiceNow's list has for its search. It shows them a page at a time, so when there are more pages
  // the list's own query is asked for all of them. null: not known yet; false: they can't be read
  const byMatches = {};   // sprint -> { key, at, busy, ids }
  const byListed = (id, table, shown, rows, sig) => {
    const ng = lsScope(table), total = Number(ng?.pagination?.totalItems) || 0;
    if (total ? total <= shown.size : shown.size < BY_PAGE) return shown;
    if (!total || !ng.query || total >= rows.length) return new Set(rows.map((r) => r.id));   // no search
    const key = `${ng.query}|${total}|${sig}`, was = byMatches[id];
    if (was && was.key === key && (was.busy || document.hidden || Date.now() - was.at < 60000)) return was.ids;
    const now = byMatches[id] = { key, busy: true, at: Date.now(), ids: was && was.key === key ? was.ids : null };
    api(`/api/now/table/${CFG.table}?sysparm_query=${encodeURIComponent(ng.query)}&sysparm_fields=sys_id&sysparm_limit=${BY_LIMIT}`, true)
      .then((found) => { if (!found) throw new Error("no answer"); now.ids = new Set(found.map((r) => uvVal(r.sys_id))); })
      .catch((err) => { now.ids = false; warnOnce("by-search", `Couldn't read all the stories a search found (${err.message}), so the sprint stays a list`); })
      .finally(() => { now.busy = false; safely("byPerson", byPerson); });
    return now.ids;
  };
  // The bar's colours: finished first, then tested, in progress and ready, with Draft last. Next to each other they're
  // told apart by colour-blind eyes too. The second one is for the group's other states, such as "Ready for testing"
  const BY_STATES = /** @type {[RegExp, RegExp, string[], string[]?][]} */ ([
    [CFG.doneStates, /./, [C.copy, "#fff"]],
    [/test|qa|review|accept|uat/i, /^(?!ready)/i, ["#b57edc", "#172b31"], ["#d9b8ef", "#172b31"]],
    [CFG.draftStates, /./, ["#a9b7c1", "#172b31"]],
    [CFG.toDoStates, /./, ["#00a3a3", "#172b31"]],
    [/./, /progress|wip/i, [C.original, "#fff"], ["#7db3ea", "#172b31"]]
  ]);
  const BY_ORDER = [0, 1, 4, 3, 2];   // as shown, by place in the list above
  const byStateLook = (name) => {
    const i = Math.max(0, BY_STATES.findIndex(([is]) => is.test(name || "?"))), [, main, one, other] = BY_STATES[i], first = main.test(name) || !other;
    const [color, ink] = first ? one : other;
    return { color, ink, at: BY_ORDER.indexOf(i) * 2 + (first ? 0 : 1) };
  };
  const byStates = (rows) => {
    const by = new Map();
    for (const r of rows) {
      const name = r.state || "No state";
      if (!by.has(name)) by.set(name, { name, points: 0, count: 0, ...byStateLook(name) });
      const x = by.get(name);
      x.points += Number(r.points) || 0; x.count++;
    }
    return [...by.values()].map((x) => ({ ...x, points: byRound(x.points) })).sort((a, b) => a.at - b.at || a.name.localeCompare(b.name));
  };
  const byOnly = new Map();   // sprint -> the one state whose stories show
  const byShowOnly = (sprint, state, open) => {
    if (byOnly.get(sprint) === state) byOnly.delete(sprint);
    else { byOnly.set(sprint, state); for (const key of open) if (!byIsOpen(key)) { if (!byFlipped.delete(key)) byFlipped.add(key); } }
    hideNoteTip(); byPerson();
  };
  // Pointing at a piece names every colour in that bar, its own in bold
  const byKeyTip = (piece, states, now, only) => {
    const tip = openTip(piece);
    tip.replaceChildren(...states.map((x) => {
      const row = mk(document, "div"), dot = mk(document, "i"); row.className = "spm-by-keyrow" + (x.name === now ? " spm-now" : ""); dot.style.background = x.color;
      row.append(dot, mk(document, "span", x.name), mk(document, "span", `${byCount(x.points, "point")}, ${byCount(x.count, "story", "stories")}`));
      return row;
    }), mk(document, "div", only === now ? "Click to show every state" : `Click to show only ${now}`, "margin-top:4px"));
    placeTip(piece);
  };
  // cap: 0 for nobody's stories, which have none; scale: the points a full bar stands for
  const byBar = (states, points, cap, scale, only, pick) => {
    const bar = mk(document, "span"), shown = states.filter((x) => x.points > 0), full = Math.max(points, scale);
    bar.className = "spm-by-bar" + (cap ? "" : " spm-none");
    bar.setAttribute("role", "img"); bar.setAttribute("aria-label", shown.map((x) => `${x.name} ${x.points}`).join(", ") || "no points");
    let from = 0;
    for (const x of shown) {
      const piece = mk(document, "span"); piece.className = "spm-by-piece" + (only && only !== x.name ? " spm-by-dim" : ""); piece.dataset.state = x.name;
      piece.style.cssText = `width:${x.points / full * 100}%;background:${x.color};color:${x.ink}`;
      piece.append(mk(document, "span", String(x.points)));
      if (cap > from && cap < from + x.points) piece.style.justifyContent = cap - from > x.points / 2 ? "flex-start" : "flex-end";   // beside the line, not under it
      from += x.points;
      piece.addEventListener("mouseenter", () => byKeyTip(piece, states, x.name, only));
      piece.addEventListener("mouseleave", () => hideNoteTip(piece));
      piece.addEventListener("click", (e) => { e.stopPropagation(); pick(x.name); });
      bar.append(piece);
    }
    if (shown.length && points >= scale) bar.lastElementChild.classList.add("spm-end");
    if (cap && points > cap) { const line = mk(document, "span"); line.className = "spm-by-cap"; line.style.left = `${cap / full * 100}%`; bar.append(line); }
    return bar;
  };
  // Without the states: one fill, and how full it is
  const byPlainBar = (points, cap) => {
    const bar = mk(document, "span"), pct = cap ? Math.round(points / cap * 100) : 0; bar.className = "spm-by-bar" + (cap ? "" : " spm-none");
    if (!cap) { bar.setAttribute("aria-hidden", "true"); return bar; }
    bar.setAttribute("role", "img"); bar.setAttribute("aria-label", `${pct}% of capacity`);
    const fill = mk(document, "span"), text = mk(document, "span", `${pct}%`); fill.className = "spm-by-fill" + (points > cap ? " spm-over" : ""); text.className = "spm-by-pct";
    fill.style.width = `${Math.min(100, points / cap * 100)}%`;
    if (pct < 12) bar.append(fill, text); else { fill.append(text); bar.append(fill); }   // beside a fill too short to hold it
    return bar;
  };
  // The whole sprint's bar, in ServiceNow's own header row between the dates and its points
  const byTop = (panel, sprint, groups, cap) => {
    const place = panel.querySelector(".panel-heading .panel-info");
    if (!place) { noteOnce("by-top", "The sprint's header row isn't built as expected, so it has no bar for the whole sprint"); return; }
    const rows = groups.flatMap((g) => g.rows), states = byStates(rows), points = byRound(rows.reduce((n, r) => n + (Number(r.points) || 0), 0));
    const people = groups.filter((g) => g.who).length, all = cap * people, over = !!all && points > all, only = byOnly.get(sprint), split = settings().spStates;
    const look = JSON.stringify([states, points, all, only, split, groups.map((g) => g.who)]);
    let top = place.querySelector(".spm-by-top");
    if (top && top.bySig === look) return;
    if (!top) { top = mk(document, "div"); top.className = "spm-ui spm-by-top"; for (const ev of ["mouseover", "focusin"]) top.addEventListener(ev, (e) => e.stopPropagation()); place.append(top); }
    top.bySig = look;
    const pick = (state) => byShowOnly(sprint, state, groups.filter((g) => g.rows.some((r) => (r.state || "No state") === state)).map((g) => `${sprint}|${g.who}`));
    const line = mk(document, "div"), count = mk(document, "span", byCount(rows.length, "story", "stories")), sum = mk(document, "span");
    const bar = split ? byBar(states, points, all, all, only, pick) : byPlainBar(points, all);
    count.className = "spm-by-stories"; sum.className = "spm-by-of";
    sum.append(mk(document, "b", String(points)), all ? ` / ${all}` : "");
    if (over) { const o = mk(document, "span", ` ${byRound(points - all)} over`); o.className = "spm-by-flag spm-over"; sum.append(o); }
    if (all) { sum.addEventListener("mouseenter", () => showListTip(sum, `${points} of ${all} points`, [`${byCount(people, "person", "people")} with stories here × ${cap}`, "Change the capacity per person in ⚙ > Totals"])); sum.addEventListener("mouseleave", () => hideNoteTip(sum)); }
    if (split) {   // by keyboard: each piece is a button here, as this row isn't one
      bar.setAttribute("role", "group"); bar.setAttribute("aria-label", "The sprint's points by state");
      for (const x of states) {
        const piece = [...bar.querySelectorAll(".spm-by-piece")].find((n) => n.dataset.state === x.name);
        if (!piece) continue;
        piece.tabIndex = 0; piece.setAttribute("role", "button"); piece.setAttribute("aria-pressed", String(only === x.name));
        piece.setAttribute("aria-label", `${x.name}: ${byCount(x.points, "point")}, ${byCount(x.count, "story", "stories")}`);
        piece.addEventListener("focus", () => { if (piece.matches(":focus-visible")) byKeyTip(piece, states, x.name, only); });
        piece.addEventListener("blur", () => hideNoteTip(piece));
        piece.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); pick(x.name); } });
      }
    }
    line.append(count, bar, sum);
    const focus = top.contains(document.activeElement) && document.activeElement.dataset.state;
    top.replaceChildren(line);
    if (focus) [...top.querySelectorAll("[data-state]")].find((n) => n.dataset.state === focus)?.focus();
  };
  const byGroups = (rows) => {
    const people = new Map();
    for (const r of rows) {
      if (!people.has(r.who)) people.set(r.who, { who: r.who, name: r.who ? r.name || "Name not readable" : "Unassigned", rows: [], points: 0, blank: 0 });
      const p = people.get(r.who);
      p.rows.push(r); p.points += Number(r.points) || 0;
      if (r.points === "") p.blank++;
    }
    // @ts-expect-error: true and false subtract as 1 and 0
    return [...people.values()].sort((a, b) => !a.who - !b.who || b.points - a.points || a.name.localeCompare(b.name));
  };
  const byStoryLink = (r) => {
    const a = mk(document, "a", r.num);
    a.href = `/${CFG.table}.do?sys_id=${r.id}`;
    a.dataset.by = r.id;
    a.target = "_blank";
    a.draggable = false;   // the whole line is dragged, not the link
    a.addEventListener("click", (e) => {
      const own = document.getElementById(`sn_ag_id_${r.id}`)?.querySelector(`a[href*="${CFG.table}.do"]`);
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;   // a new tab, as the browser does it
      if (e.isTrusted && agStoryOn() && !a.closest(".spm-ag-card")) { e.preventDefault(); agOpen(r.id, r.num, a); return; }   // on a card the number opens the form, as on a board
      if (!own) return;
      e.preventDefault();
      own.click();
    });
    return a;
  };
  // Dragging. What's shown changes at once; the save follows, and ServiceNow's own lists and sprint totals
  // are then asked to load again
  let byDrag = null, byTarget = null, byMoves = 0;   // the story being dragged, the place it's over, saves begun or ended
  const byMoved = new Map(), bySaving = new Set();   // story -> the sprint it went to, until ServiceNow's list has it
  const bySprintOf = (panel) => { const a = panel && panel.querySelector(".edit-sprint-link"); return a ? { id: (/sys_id=(\w{32})/.exec(a.getAttribute("href") || "") || [])[1], name: a.textContent.trim() } : null; };
  const byPanelOf = (id) => [...document.querySelectorAll(".ag_sprint_planning .edit-sprint-link")].map((a) => a.closest(".panel")).find((p) => p && bySprintOf(p).id === id);
  const bySprints = () => [...document.querySelectorAll(".ag_sprint_planning .edit-sprint-link")].map((a) => bySprintOf(a.closest(".panel"))).filter((x) => x && x.id);
  const byReloadList = (id) => {
    try {
      const panel = byPanelOf(id), ng = W.angular;
      const list = ng.element(panel.querySelector(".sn-ag-table")).isolateScope(), head = ng.element(panel.querySelector(".edit-sprint-link")).scope().hdr;
      list.$evalAsync(() => list.getTableData());
      head.getStoryPoints();
    } catch (err) { noteOnce("by-reload", `ServiceNow's own list couldn't be loaded again after a story was moved (${err.message}). Reload the page to see where it is now`); }
  };
  // The latest move's message, whichever is answered first; what went wrong with another story stays until it's closed
  let byLast = "";   // the story moved last
  const byToast = (text, { undo, bad, num = "" } = /** @type {{ undo?: () => void, bad?: boolean, num?: string }} */ ({})) => {
    let stack = document.getElementById("sn-spm-by-toasts");
    if (!text) { stack?.remove(); return; }
    if (!stack) { stack = mk(document, "div"); stack.id = "sn-spm-by-toasts"; stack.className = "spm-ui"; document.body.append(stack); }
    const latest = !num || num === byLast;
    for (const old of [...stack.children]) { if (old.dataset.num === num || (latest && !old.classList.contains("spm-bad"))) old.remove(); else if (latest) old.removeAttribute("id"); }
    if (!latest && !bad) return;
    const box = mk(document, "div"), say = mk(document, "span", text); if (latest) box.id = "sn-spm-by-toast"; box.className = "spm-by-toast" + (bad ? " spm-bad" : ""); box.dataset.num = num;
    box.setAttribute("role", bad ? "alert" : "status");
    const x = mk(document, "button", "✕"); x.type = "button"; x.setAttribute("aria-label", "Close"); x.addEventListener("click", () => box.remove());
    box.append(say);
    if (undo) { const u = mk(document, "button", "Undo"); u.type = "button"; u.addEventListener("click", undo); box.append(u); }
    box.append(x);
    stack.append(box);
  };
  const byPut = (r, to) => {   // in what's shown here
    for (const read of Object.values(byReads)) if (read.rows) read.rows = read.rows.filter((x) => x.id !== r.id);
    if (byReads[to.sprint]?.rows) byReads[to.sprint].rows.push({ ...r, who: to.who, name: to.name });
    byMoved.set(r.id, to.sprint);
    byMoves++;
  };
  const byMove = async (r, was, to, undoing) => {
    if (bySaving.has(r.id)) return;
    bySaving.add(r.id);
    tryAgain(r.id);
    byPut(r, to);
    byLast = r.num;
    byToast(`${undoing ? "Undoing the move of" : "Moving"} ${r.num}…`, { num: r.num });
    byPerson();
    const same = (a, b) => a.sprint === b.sprint && a.who === b.who;
    const what = (at) => [at.sprint !== was.sprint ? `moved to ${at.sprintName}` : "", at.who !== was.who ? (at.who ? `assigned to ${at.name}` : "unassigned") : ""].filter(Boolean).join(" and ");
    const known = (key, value, name, shown) => ([to, was].find((x) => x[key] === value) || { [name]: shown })[name];
    const place = (x) => {
      if (!x || !(CFG.sprintField in x) || !("assigned_to" in x)) throw new Error("its sprint or assignee can't be read");   // unread isn't empty: Undo would clear it
      const sprint = uvVal(x[CFG.sprintField]), who = uvVal(x.assigned_to);
      return { sprint, sprintName: known("sprint", sprint, "sprintName", uvDisp(x[CFG.sprintField]) || "no sprint"), who, name: known("who", who, "name", uvDisp(x.assigned_to)) };
    };
    const read = async () => place(await api(`/api/now/table/${CFG.table}/${r.id}?sysparm_fields=${CFG.sprintField},assigned_to&sysparm_display_value=all&sysparm_exclude_reference_link=true`, true));
    let sent = false, failed = null, at = null;
    try {
      if (!same(await read(), was)) throw new Error("its sprint or assignee was changed by someone else meanwhile. The latest is loading");
      sent = true;
      at = place(await apiPatch(r.id, { ...(to.sprint !== was.sprint && { [CFG.sprintField]: to.sprint }), ...(to.who !== was.who && { assigned_to: to.who }) }));
    } catch (err) { failed = err; }
    // Once sent, a save can have gone through whole or in part all the same: a lost answer, or one field refused.
    // And a rule in ServiceNow can change the field that wasn't sent
    if (sent && (!at || !same(at, to))) at = await read().catch(() => null);
    const ours = at && [was, to].some((x) => x.sprint === at.sprint) && [was, to].some((x) => x.who === at.who);
    const undo = undoing || !at ? null : () => byMove({ ...r, who: at.who, name: at.name }, at, was, true);
    const say = (text, bad) => byToast(`${r.num} ${text}`, { bad, undo: bad && same(at || was, was) ? null : undo, num: r.num });
    if (at && same(at, to)) say(undoing ? "is back where it was" : what(to));
    else if (at && !same(at, was) && (ours || !failed)) {
      byPut(r, at);
      if (failed) say(`was ${what(at)}, but not ${at.sprint !== to.sprint ? `moved to ${to.sprintName}` : to.who ? `assigned to ${to.name}` : "unassigned"}: ${failed.message}`, true);
      else say(`was ${what(at)}. ServiceNow or someone else changed the ${at.sprint !== to.sprint ? "sprint" : "assignee"} at the same time`, true);
    } else {
      byPut(r, was);
      if (sent && !at) say(`may have been moved, it couldn't be checked: ${failed ? failed.message : "no answer"}. Reload the page to see where it is`, true);
      else say(`wasn't moved: ${failed ? failed.message : "ServiceNow put it back"}`, true);
    }
    bySaving.delete(r.id);
    byMoves++;
    for (const id of new Set([was.sprint, to.sprint, at ? at.sprint : ""].filter(Boolean))) { if (byReads[id]) byReads[id].sig = null; byReloadList(id); }
    byPerson();
  };
  // Within one person's stories a drop changes the order, through the call ServiceNow's own list makes: the story
  // goes right above or below the one it's dropped at, and every other story keeps its place in the sprint
  const byRank = async (id, sprint, after, before) => {
    const r = await fetch(`/api/now/${CFG.table}/move`, {
      method: "PUT", credentials: "same-origin",
      headers: { Accept: "application/json", "Content-Type": "application/json", "X-UserToken": W.g_ck || "" },
      body: JSON.stringify({ sysparm_sys_ids: id, sysparm_old_sprint_id: sprint, sysparm_new_sprint_id: sprint, sysparm_move_after_story: after || null, sysparm_move_before_story: before || null })
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    let done = await answer(r);
    if (typeof done === "string") try { done = JSON.parse(done); } catch {}
    if (![].concat(done || []).some((x) => x && (x.sysId || x.sys_id) === id)) throw new Error("ServiceNow didn't confirm the new order");
  };
  const byOrder = async (r, sprint, { after, before }, say, undoing) => {
    const read = byReads[sprint];
    if (bySaving.has(r.id) || !read?.rows) return;
    const at = read.rows.findIndex((x) => x.id === r.id), old = { after: read.rows[at - 1]?.id, before: read.rows[at + 1]?.id };
    const rest = read.rows.filter((x) => x.id !== r.id), next = before ? rest.findIndex((x) => x.id === before) : rest.length;
    if (at < 0 || next < 0) return;
    bySaving.add(r.id);
    tryAgain(r.id);
    read.rows = [...rest.slice(0, next), read.rows[at], ...rest.slice(next)];
    byMoves++;
    byLast = r.num;
    byToast(`${undoing ? "Undoing the move of" : "Moving"} ${r.num}…`, { num: r.num });
    byPerson();
    const done = () => byToast(say, { undo: undoing ? null : () => byOrder(r, sprint, old, `${r.num} is back where it was`, true), num: r.num });
    let sent = false;
    try {
      const now = await api(`/api/now/table/${CFG.table}/${r.id}?sysparm_fields=${CFG.sprintField}&sysparm_exclude_reference_link=true`, true);
      if (!now || uvVal(now[CFG.sprintField]) !== sprint) throw new Error("it was moved to another sprint meanwhile. The latest is loading");
      sent = true;
      await byRank(r.id, sprint, after, before);
      done();
    } catch (err) {
      // a lost answer: it may be in its new place all the same
      const ids = sent ? await api(`/api/now/table/${CFG.table}?sysparm_query=${encodeURIComponent(`${CFG.sprintField}=${sprint}^ORDERBYglobal_rank`)}&sysparm_fields=sys_id&sysparm_limit=${BY_LIMIT}`, true).then((rows) => rows.map((x) => uvVal(x.sys_id))).catch(() => null) : [];
      const is = ids ? ids.indexOf(r.id) : -1;
      if (is >= 0 && ids[is - 1] === after && ids[is + 1] === before) done();
      else byToast(ids ? `${r.num} wasn't moved: ${err.message}` : `${r.num} may have been moved, it couldn't be checked: ${err.message}. Reload the page to see where it is`, { bad: true, num: r.num });
    }
    bySaving.delete(r.id);
    byMoves++;
    if (byReads[sprint]) byReads[sprint].sig = null;   // ServiceNow's order, whatever came of it
    byReloadList(sprint);
    byPerson();
  };
  // Where a drop beside another story of the same person puts it in the sprint's whole order
  const byBeside = (e, sprint) => {
    const line = e.target.closest(".spm-by-story, .spm-ag-card"), rows = byReads[sprint]?.rows, { r } = byDrag;
    if (!line || !rows || line.dataset.story === r.id) return null;
    const box = line.getBoundingClientRect(), card = line.matches(".spm-ag-card"), below = card ? e.clientX > box.left + box.width / 2 : e.clientY > box.top + box.height / 2;
    const by = card ? null : bySort(byCols(sprint));
    if (by) return { sorted: by.label };
    const rest = rows.filter((x) => x.id !== r.id), ref = rest.findIndex((x) => x.id === line.dataset.story), next = below ? ref + 1 : ref;
    const beside = below ? line.nextElementSibling : line.previousElementSibling;
    if (ref < 0 || beside === byDrag.line) return null;   // that's where it is
    return { el: line, mark: below ? "spm-by-below" : "spm-by-above", order: { after: rest[next - 1]?.id, before: rest[next]?.id }, say: `${r.num} is now right ${card ? (below ? "after" : "before") : below ? "below" : "above"} ${rest[ref].num}` };
  };
  // Over a person: that person, in that sprint. Anywhere else on a sprint, open or not: the same person, there
  const byPlace = (e) => {
    const panel = e.target.closest?.(".ag_sprint_planning .panel"), sprint = bySprintOf(panel);
    if (!byDrag || !sprint || !sprint.id) return null;
    const group = e.target.closest(".spm-by-group"), { r, was } = byDrag;
    const to = { sprint: sprint.id, sprintName: sprint.name, who: group ? group.dataset.who : r.who, name: group ? group.dataset.name : r.name };
    return to.sprint === was.sprint && to.who === was.who ? byBeside(e, sprint.id) : { to, el: group || panel };
  };
  const byMark = (el, mark = "spm-by-drop") => {
    if (byTarget === el && (!el || el.classList.contains(mark))) return;
    byTarget?.classList.remove("spm-by-drop", "spm-by-above", "spm-by-below"); byTarget = el; el?.classList.add(mark);
  };
  const byDragEnd = () => { if (!byDrag) return; byDrag.line.classList.remove("spm-by-held"); byDrag = null; byMark(null); byPerson(); };
  const byDragging = () => {
    // Before the page's own handlers, which can keep these to themselves
    for (const ev of ["dragenter", "dragover"]) document.addEventListener(ev, (/** @type {DragEvent} */ e) => { if (!byDrag) return; const place = byPlace(e); byMark(place?.el || null, place?.mark); if (place) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; } }, true);
    document.addEventListener("drop", (e) => {
      const place = byPlace(e);
      if (!place || !e.isTrusted) return;
      e.preventDefault();
      const { r, was } = byDrag;
      byDragEnd();
      if (place.sorted) byToast(`The stories are sorted by ${place.sorted}. Click ${place.sorted} until its arrow is gone, then drag them into order`);
      else if (place.order) byOrder(r, was.sprint, place.order, place.say);
      else byMove(r, was, place.to);
    }, true);
    document.addEventListener("dragend", byDragEnd, true);
    document.addEventListener("pointermove", byDragEnd);   // none come during a drag, so one that never said it ended is over
  };
  const byDraggable = (line, sprint, story) => line.addEventListener("dragstart", (e) => {
    if (line.contains(document.activeElement) && document.activeElement.matches("input, textarea, select")) { e.preventDefault(); return; }   // selecting text in it
    const at = bySprintOf(line.closest(".panel")), r = story();
    byDrag = { r, line, was: { sprint, sprintName: at ? at.name : "", who: r.who, name: r.name } };
    e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", r.num);
    line.classList.add("spm-by-held");
  });
  // What a double-click edits, here and in ServiceNow's own lists, the backlog too: values are { v, d }, as stored and as
  // shown. Not Order: ServiceNow can replace a story's by its enhancement's, and its priority with it
  const BY_EDITS = {
    [CFG.pointsField]: { name: "points", label: "Points", kind: "number", say: (x) => (x.v === "" ? "no points" : byCount(byRound(Number(x.v)), "point")), now: "now has " },
    state: { name: "state", label: "State", kind: "choice", say: (x) => x.d || "no state", now: "is now " },
    priority: { name: "priority", label: "Priority", kind: "choice", say: (x) => (x.v ? `priority ${x.d}` : "no priority"), now: "now has " },
    short_description: { name: "title", label: "Title", kind: "text", say: (x) => `“${x.v}”`, now: "is now called " },
    assigned_to: { name: "assignee", label: "Assigned to", kind: "ref", say: (x) => (x.v ? `assigned to ${x.d}` : "unassigned"), now: "is now " },
    [CFG.notesField]: { name: "work note", label: "Work notes", kind: "note", say: () => "", now: "" }   // adds one: byNote
  };
  const byField = (name) => { const key = String(name || "").replace(/^original_task\./, ""); return Object.hasOwn(BY_EDITS, key) ? key : ""; };
  // The box goes beside what the cell shows, which is hidden meanwhile: in ServiceNow's lists that is Angular's
  const byEdit = (cell, story, key, was) => {
    const field = BY_EDITS[key];
    if (cell.querySelector(".spm-by-edit")) return;
    hideNoteTip();
    if (field.kind === "note") { byNote(cell, story); return; }
    if (field.kind === "choice" || field.kind === "ref") { byPick(cell, story, key, was); return; }
    const number = field.kind === "number", input = mk(document, "input"); input.className = "spm-by-edit";
    if (number) { input.type = "number"; input.step = "any"; input.min = "0"; }
    input.value = was.v;
    input.setAttribute("aria-label", `${field.label} for ${story.num}`);
    stopCardEvents(input);
    let finished = false;
    const done = (save) => {
      if (finished) return;
      finished = true;
      const val = input.value.trim(), valid = number ? input.validity.valid : !!val, focus = document.activeElement === input;
      cell.classList.remove("spm-by-editing");
      input.remove();
      if (focus && cell.dataset.by) cell.focus();
      if (save && !valid) byToast(number ? `That isn't a number of points, so ${story.num} wasn't changed` : `A story needs a title, so ${story.num} wasn't changed`, { bad: true, num: story.num });
      else if (save && !sameValue(val, was.v, number)) { const text = cell.querySelector(".spm-by-shown"); if (text) text.textContent = val || "no points"; bySaveField(story, key, was, { v: val, d: val }); }
      byPerson();
    };
    input.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter") done(true);
      if (e.key === "Escape") done(false);
    });
    // Not at once: new points can put the stories in another order, and the click that ends this may be the
    // first half of a double-click on the next one
    input.addEventListener("blur", () => setTimeout(() => done(true), 500));
    cell.classList.add("spm-by-editing");
    cell.append(input);
    input.focus(); input.select();
  };
  // A new work note, in a box over the page: the lists are drawn again at any time, which would take the text along.
  // A posted note can't be taken back, so only Post (or Ctrl/⌘+Enter) sends it, never a click elsewhere
  const byNote = (cell, story) => {
    const { id, num } = story, open = document.getElementById("sn-spm-by-note");
    if (open) {
      const ta = open.querySelector("textarea"), said = open.querySelector(".spm-sk-compmsg");
      if (open.dataset.story === id || ta.value.trim()) { if (open.dataset.story !== id && !ta.readOnly) said.textContent = "Post or cancel this note first"; ta.focus(); return; }
      open.remove();
    }
    const pop = mk(document, "div"), box = mk(document, "div"), head = mk(document, "b", `New work note on ${num}`);
    pop.id = "sn-spm-by-note"; pop.className = "spm-ui"; pop.dataset.story = id; box.className = "spm-sk-composer";
    pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", head.textContent);
    const ta = mk(document, "textarea"), bar = mk(document, "div"), said = mk(document, "span"), cancel = mk(document, "button", "Cancel"), post = mk(document, "button", "Post");
    ta.rows = 4; ta.placeholder = "Add a work note…"; ta.setAttribute("aria-label", `Work note for ${num}`);
    bar.className = "spm-sk-compbar"; said.className = "spm-sk-compmsg"; said.setAttribute("role", "status");
    cancel.type = post.type = "button"; cancel.className = "spm-sk-compbtn"; post.className = "spm-sk-compbtn spm-sk-compsave";
    bar.append(said, cancel, post); box.append(head, ta, bar); pop.append(box);
    // The enhancement and epic the story is under, once they're read: ticked, they get the same note
    const parents = /** @type {{ to: { id: string, table: string, number: string }, cb: HTMLInputElement, name: HTMLElement, f: string, posted?: boolean, tried?: number }[]} */ ([]);
    const lineFor = (x) => { x.name.replaceChildren(...planParentLine(`${x.posted ? "Posted" : "Also post this"} on the ${x.f}: `, x.to, x.f)); x.cb.checked = x.posted || x.cb.checked; x.cb.disabled = !!x.posted; };
    api(`/api/now/table/${CFG.table}/${id}?sysparm_fields=${[...PLAN_PARENTS, ...UV_LINK_FIELDS.filter((x) => PLAN_PARENTS.includes(x.split(".")[0]))].join(",")}&sysparm_display_value=all&sysparm_exclude_reference_link=true`, true).then((rec) => {
      if (!pop.isConnected) return;
      for (const f of PLAN_PARENTS) {
        const to = rec && f in rec && planParent({ shared: { [f]: uvVal(rec[f]) }, names: {} }, rec, f);
        if (!to) continue;
        const l = mk(document, "label"), cb = mk(document, "input"), name = mk(document, "span"), x = { to, cb, name, f };
        l.className = "spm-by-also"; cb.type = "checkbox"; cb.dataset.also = f; cb.disabled = post.disabled;
        l.append(cb, name); parents.push(x); lineFor(x); bar.before(l);
      }
      place();
    }).catch((err) => { if (pop.isConnected && !said.textContent) said.textContent = `Its enhancement and epic can't be read (${err.message})`; });
    // Beside its cell, also once the page is scrolled or the row drawn again
    const place = () => {
      const at = cell.isConnected && cell.getBoundingClientRect();
      if (!at || !at.width) return;
      const w = pop.offsetWidth, h = pop.offsetHeight, under = at.bottom + 4;
      pop.style.left = `${Math.max(8, Math.min(at.left, document.documentElement.clientWidth - w - 8))}px`;
      pop.style.top = `${Math.max(8, Math.min(under + h > innerHeight - 8 ? at.top - h - 4 : under, innerHeight - h - 8))}px`;
    };
    const outside = (e) => { if (!pop.isConnected) close(); else if (!pop.contains(e.target) && !ta.value.trim()) close(); };
    const close = () => {
      pop.remove();
      document.removeEventListener("pointerdown", outside, true); document.removeEventListener("scroll", place, true); window.removeEventListener("resize", place);
    };
    const own = { to: { id, table: CFG.table, number: num }, posted: false, tried: 0 };   // tried: when a save's answer never came
    const there = () => [own, ...parents].filter((x) => x.posted).map((x) => x.to.number).join(", ").replace(/, ([^,]*)$/, " and $1");
    const busy = (on) => { post.disabled = cancel.disabled = on; ta.readOnly = on || own.posted; for (const x of parents) x.cb.disabled = on || !!x.posted; };   // the same words everywhere: no editing once they're on one
    // The story first: what the box was opened for. A retry never posts twice
    const send = async () => {
      const text = ta.value.trim();
      if (post.disabled) return;
      if (!text) { ta.focus(); return; }
      busy(true);
      said.classList.remove("spm-sk-comperr");
      for (const x of [own, ...parents.filter((p) => p.cb.checked)]) {
        if (x.posted) continue;
        const { to } = x, at = Date.now();
        said.textContent = x === own ? "Posting…" : `Posting on ${to.number}…`;
        try {
          if (!x.tried || !(await noteLanded(to.id, text, x.tried, to.table))) await apiPatch(to.id, { [CFG.notesField]: text }, to.table);
        } catch (err) {
          if (dropped(err)) x.tried = x.tried || at;
          busy(false);
          const why = err.why ? `${err.why} (${err.message})` : err.message;
          said.classList.add("spm-sk-comperr"); said.textContent = x === own ? `Not posted: ${why}. Your text is still here; try again.` : `The note is on ${there()}, but not on ${to.number}: ${why}. Post again to retry only what's missing, or close this.`;
          if (own.posted) cancel.textContent = "Close";
          place(); ta.focus();
          return;
        }
        x.posted = true;
        if (x !== own) { lineFor(x); logEvent(`${num} work note also posted on ${to.number} (${text.length} characters)`); continue; }
        const ni = noteInfo[id] || { count: 0 };
        noteInfo[id] = { count: ni.count + 1, last: Date.now() };
        noteTexts[id] = { text, by: "You", at: 0 };
        logEvent(`${num} work note added from its row (${text.length} characters)`);
        byReload(id);
        byPerson();
      }
      close();
      byLast = num; byToast(`Work note added to ${there()}`, { num });
    };
    stopCardEvents(pop);
    for (const ev of ["keyup", "keypress"]) pop.addEventListener(ev, (e) => e.stopPropagation());
    pop.addEventListener("keydown", (e) => {
      e.stopPropagation();   // not the page's shortcuts
      if (e.key === "Escape" && !post.disabled) { e.preventDefault(); close(); }
      else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); }
    });
    cancel.addEventListener("click", close); post.addEventListener("click", send);
    document.addEventListener("pointerdown", outside, true); document.addEventListener("scroll", place, true); window.addEventListener("resize", place);
    document.body.append(pop);
    place(); ta.focus();
  };
  // A choice or a person: the story view's own editors
  const byPick = async (cell, story, key, was) => {
    const { label, kind } = BY_EDITS[key], host = mk(document, "span"); host.className = "spm-by-edit spm-by-pick";
    host.textContent = "Loading…";
    cell.classList.add("spm-by-editing");
    cell.append(host);
    const closed = () => { host.remove(); cell.classList.remove("spm-by-editing"); byPerson(); };
    if (kind === "choice") {
      fetchChoices(key);
      for (let n = 0; uvChoices[key].loading && n < 100; n++) await new Promise((ok) => setTimeout(ok, 100));
      if (!Array.isArray(uvChoices[key])) {
        const why = uvChoices[key].error || "no answer";
        delete uvChoices[key];   // asked again next time
        closed(); byToast(`The choices for ${label} can't be read (${why}), so ${story.num} wasn't changed`, { bad: true, num: story.num });
        return;
      }
    }
    if (!host.isConnected) { closed(); return; }   // drawn again meanwhile
    host.textContent = "";
    // its group, for the list of people offered first
    const rec = kind === "ref" ? api(`/api/now/table/${CFG.table}/${story.id}?sysparm_fields=assignment_group&sysparm_display_value=all&sysparm_exclude_reference_link=true`, true).catch(() => null) : null;
    const at = host.getBoundingClientRect();   // its list opens where there's room
    host.classList.toggle("spm-by-up", at.bottom > innerHeight - 230);
    host.style.setProperty("--spm-by-x", `${Math.min(0, document.documentElement.clientWidth - 8 - at.left - 240)}px`);
    openEditor(host, story.num, { id: story.id }, key, label, kind, was, { rec, closed, save: (v, d) => bySaveField(story, key, was, { v, d }) });
    const pick = host.querySelector("select");
    host.addEventListener("keyup", (e) => { if (e.key === "Escape") pick?.blur(); }, true);   // the first Esc goes to the browser's own list of choices
    if (pick) try { pick.showPicker(); } catch {}   // the double-click opened it, so the choices show at once
  };
  const byRowTable = (id) => document.getElementById(`sn_ag_id_${id}`)?.closest(".sn-ag-table");
  // After a save: everything is read again, ServiceNow's own list and total once nothing is being typed in it
  const byReload = (id) => {
    for (const r of Object.values(byReads)) r.sig = null;
    const list = () => {
      const table = byRowTable(id);
      if (!table) return;
      if (table.querySelector(".spm-by-edit")) setTimeout(list, 500); else agSaved([bySprintOf(table.closest(".panel"))?.id || ""]);
    };
    list();
  };
  const byTurn = new Map();   // story -> its last save that waits: one at a time, in the order they were made
  const bySaveField = async (story, F, was, to, undoing) => {
    const { id, num } = story, { name, kind, say, now } = BY_EDITS[F], number = kind === "number";
    const same = (a, b) => sameValue(a.v, b.v, number), is = (k) => k === F || k.endsWith(`.${F}`);
    const put = (x) => {
      const own = { [CFG.pointsField]: { points: x.v }, state: { state: x.d }, short_description: { title: x.v }, assigned_to: { who: x.v, name: x.d } }[F];
      for (const read of Object.values(byReads)) if (read.rows) read.rows = read.rows.map((r) => (r.id !== id ? r : { ...r, ...own, cells: Object.fromEntries(Object.entries(r.cells).map(([k, c]) => [k, is(k) ? x : c])) }));
      byMoves++;
      const table = byRowTable(id), ng = table && !table.closest(".spm-by-on") && lsScope(table), item = ng && ng.items?.find((i) => uvVal(i.sys_id) === id);
      if (item) ng.$evalAsync(() => { for (const k of Object.keys(item)) if (is(k)) item[k] = { value: x.v, display_value: x.d }; });
    };
    const read = async () => {
      const x = await api(`/api/now/table/${CFG.table}/${id}?sysparm_fields=${F}&sysparm_display_value=all&sysparm_exclude_reference_link=true`, true);
      if (!x || !(F in x)) throw new Error(`its ${name} can't be read`);
      return { v: uvVal(x[F]), d: uvDisp(x[F]) };
    };
    if (bySaving.has(id) || byTurn.has(id)) {
      const last = byTurn.get(id);
      let done;
      const mine = new Promise((/** @type {(x?: any) => void} */ ok) => { done = ok; });
      byTurn.set(id, mine);
      put(to); byPerson();   // shown meanwhile
      await last;
      while (bySaving.has(id)) await new Promise((ok) => setTimeout(ok, 50));
      if (byTurn.get(id) === mine) byTurn.delete(id);
      setTimeout(done);   // the next one waits for this one's bySaving
    }
    tryAgain(id);
    bySaving.add(id);
    put(to);
    byLast = num;
    byToast(`${undoing ? "Undoing" : "Saving"} the ${name} of ${num}…`, { num });
    byPerson();
    let sent = false, failed = null, at = null;
    try {
      at = await read();
      if (!same(at, was)) throw new Error(`someone else changed it to ${say(at)} meanwhile`);
      sent = true;
      const v = uvVal((await apiPatch(id, { [F]: to.v }))[F]);
      at = { v, d: number || kind === "text" ? v : to.d };
    } catch (err) { failed = err; if (sent) at = await read().catch(() => null); }   // a lost answer: it may be saved all the same
    put(at || was);
    if (at && sent && same(at, to)) byToast(`${num} ${undoing ? "is back to " : now}${say(at)}`, { num, undo: undoing ? null : () => bySaveField(story, F, at, was, true) });
    else if (sent && !at) byToast(`The ${name} of ${num} may have been saved, it couldn't be checked: ${failed.message}. Reload the page to see`, { bad: true, num });
    else byToast(`The ${name} of ${num} ${number ? "weren't" : "wasn't"} saved: ${failed.why ? `${failed.why} (${failed.message})` : failed.message}`, { bad: true, num });
    bySaving.delete(id);
    byReload(id);
    byPerson();
  };
  // The cell of ServiceNow's own list at an event, when it can be edited: { td, key, name, item }
  const lsCell = (td) => {
    const table = td.closest(".sn-ag-table"), head = table.querySelectorAll("th")[td.cellIndex]?.dataset, name = head && (head.spmCol || head.spmTyped), key = byField(name);
    const id = td.parentElement.id.slice(9), item = key && lsScope(table)?.items?.find((x) => uvVal(x.sys_id) === id);
    return item && name in item ? { id, key, item, x: item[name] } : null;
  };
  const LS_CELLS = ".ag_sprint_planning .sn-ag-table tbody tr[id^='sn_ag_id_'] > td";
  const lsEdit = (e) => {
    const td = settings().spPeople && e.target.closest?.(LS_CELLS), at = td && lsCell(td);
    if (!at || e.target.closest(".spm-by-edit")) return;
    e.preventDefault();
    const { id, key, item, x } = at, link = BY_EDITS[key].kind === "ref" && x && /\/(\w{32})(\?|$)/.exec(x.link || "");   // a linked record comes as its address
    byEdit(td, { id, num: uvVal(item.number) || "this story" }, key, { v: uvVal(x) || (link ? link[1] : ""), d: uvDisp(x) });
  };
  // ⇥ on a story's row, beside its number: the same as on a card
  const byPlanButton = (num) => {
    const go = smallButton("⇥", () => { hideNoteTip(); planOpen(num); }, document);
    go.className = "spm-ui spm-by-go"; go.dataset.num = num;
    go.setAttribute("aria-label", `Plan ${num}`);
    hoverTip(go, () => showListTip(go, "Plan this story", ["Record what's done and move the rest to the next sprint, or close it"]));   // no title: the page would hide it
    stopCardEvents(go);
    return go;
  };
  const byPlannable = (state, title) => isOn() && settings().rollover && !CFG.noRolloverStates.test(state || "") && !CFG.copyTitle.test(title || "");
  // ServiceNow's own rows are Angular's, and drawn again at any time: one button goes to the row pointed at, or with the focus
  const lsPlan = (e) => {
    const row = e.target.closest?.(".ag_sprint_planning .sn-ag-table tbody tr[id^='sn_ag_id_']"), table = row && row.closest(".sn-ag-table");
    if (!table) return;
    if (settings().spPeople) for (const td of row.cells) if (!td.classList.contains("spm-by-can") && lsCell(td)) td.classList.add("spm-by-can");
    if (row.querySelector(".spm-by-go")) return;
    document.querySelectorAll(".sn-ag-table .spm-by-go").forEach((n) => n.remove());
    const link = agRowLink(row), item = lsScope(table)?.items?.find((x) => uvVal(x.sys_id) === row.id.slice(9));
    if (!link || !settings().spPeople || !bySprintOf(table.closest(".panel"))?.id) return;   // the backlog: no sprint to move on from
    if (!byPlannable(item && uvDisp(item.state), item && uvDisp(item.short_description || item["original_task.short_description"]))) return;
    const td = link.closest("td");
    td.classList.add("spm-by-number");
    td.append(byPlanButton(link.textContent.trim()));
  };
  const byHead = (sprint, cols) => {
    const head = mk(document, "div"), now = bySort(cols); head.className = "spm-by-head";
    const cog = byPanelOf(sprint)?.querySelector(".sn-ag-table th [ng-click^='handleColumnConfiguration']");
    if (cog) {   // the list's own, which is hidden with it
      const b = mk(document, "button", "⚙"); b.type = "button"; b.className = "spm-by-cog"; b.dataset.by = `${sprint}|cols`; b.setAttribute("aria-label", "Choose the columns, in ServiceNow's own list settings");
      b.addEventListener("click", () => cog.click());
      head.append(b);
    } else head.append(mk(document, "span"));   // above the grips
    for (const col of cols) {
      if (BY_TYPED.test(col.key)) { head.append(mk(document, "span", col.label)); continue; }
      const first = col.key === CFG.pointsField ? -1 : 1, dir = now && now.key === col.key ? now.dir : 0;
      const b = mk(document, "button", col.label); b.type = "button"; b.dataset.by = `${sprint}|sort|${col.key}`;
      if (dir) { const arrow = mk(document, "span", dir > 0 ? " ▲" : " ▼"); arrow.setAttribute("aria-hidden", "true"); b.append(arrow); }
      b.setAttribute("aria-label", `Sort by ${col.label.toLowerCase()}${dir ? `, now ${dir > 0 ? "ascending" : "descending"}` : ""}`);
      b.addEventListener("click", () => { setSetting("spBySort", !dir ? `${col.key}:${first}` : dir === first ? `${col.key}:${-first}` : ""); byPerson(); });
      head.append(b);
    }
    return head;
  };
  const byDraw = (box, sprint, groups, notes, cols) => {
    const cap = capacity(), only = byOnly.get(sprint), parts = [byHead(sprint, cols)];
    if (only) {
      const say = mk(document, "div", `Showing only ${only}`), b = mk(document, "button", "Show every state"); say.className = "spm-by-note"; b.type = "button"; b.className = "spm-by-clear";
      b.addEventListener("click", () => byShowOnly(sprint, only, [])); say.append(b); parts.unshift(say);
    }
    box.style.setProperty("--spm-by-cols", `16px ${cols.map((c) => `minmax(${Math.max(56, c.width * 34)}px,${c.width}fr)`).join(" ")}`);
    box.style.setProperty("--spm-by-min", `${Math.max(800, 88 + cols.reduce((n, c) => n + Math.max(56, c.width * 34) + 12, 0))}px`);
    for (const g of groups) {
      const key = `${sprint}|${g.who}`, open = byIsOpen(key), points = byRound(g.points), over = !!g.who && points > cap;
      const row = mk(document, "button"); row.type = "button"; row.className = "spm-by-who"; row.dataset.by = key;
      row.setAttribute("aria-expanded", String(open));
      const cell = (cls, text = "") => { const c = mk(document, "span", text); c.className = cls; return c; };
      const face = cell("spm-by-face", g.who ? initials(g.name).slice(0, 2) : "?");
      face.style.background = byHue(g.who);
      const arrow = cell("spm-by-arrow", open ? "▾" : "▸"), sum = cell("spm-by-sum");
      const bar = !settings().spStates ? byPlainBar(points, g.who ? cap : 0) : byBar(byStates(g.rows), points, g.who ? cap : 0, cap, only, (state) => byShowOnly(sprint, state, [key]));
      for (const n of [face, arrow]) n.setAttribute("aria-hidden", "true");
      sum.append(mk(document, "b", String(points)), g.who ? ` / ${cap}` : ""); sum.title = g.who ? `${points} of ${cap} points. Change the capacity per person in ⚙ > Totals` : "Points nobody has yet";
      const flags = [over ? `${byRound(points - cap)} over` : "", g.blank ? `${byCount(g.blank, "story", "stories")} without points` : ""].filter(Boolean).join(", ");
      row.append(arrow, face, cell("spm-by-name", g.name), cell("", byCount(g.rows.length, "story", "stories")), bar, sum, cell("spm-by-flag" + (over ? " spm-over" : ""), flags));
      row.addEventListener("click", () => { if (!byFlipped.delete(key)) byFlipped.add(key); byPerson(); });
      const group = mk(document, "div"); group.className = "spm-by-group"; group.dataset.who = g.who; group.dataset.name = g.name;
      group.append(row); parts.push(group);
      if (!open) continue;
      const lines = bySorted(only ? g.rows.filter((r) => (r.state || "No state") === only) : g.rows, cols);
      if (!lines.length) { const n = mk(document, "div", `No stories in ${only}`); n.className = "spm-by-note"; group.append(n); }
      for (const r of lines) {
        const line = mk(document, "div"); line.className = "spm-by-story"; line.dataset.story = r.id;
        const show = (col) => {
          if (col.key === "number") {
            const c = cell("spm-by-number"); c.append(byStoryLink(r));
            if (byPlannable(r.state, r.title)) { const go = byPlanButton(r.num); go.dataset.by = `${r.id}|plan`; c.append(go); }
            return c;
          }
          if (col.key === CFG.pointsField) {
            const c = cell("spm-by-num"), edit = (e) => { e.preventDefault(); byEdit(c, r, col.key, { v: r.points, d: r.points }); };
            c.append(r.points === "" ? cell("spm-by-none spm-by-shown", "no points") : cell("spm-by-pts spm-by-shown", String(byRound(Number(r.points)))));
            hoverTip(c, () => showListTip(c, "Points", ["Double-click to edit"]));
            c.dataset.by = `${r.id}|points`; c.setAttribute("role", "button");
            c.setAttribute("aria-label", `Points for ${r.num}: ${r.points || "none"}. Double-click or press Enter to edit`);
            c.addEventListener("dblclick", edit);
            c.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target === c) edit(e); });
            return c;
          }
          const text = r.cells[col.name]?.d || "", c = cell("spm-by-text", text);
          if (col.key === "short_description") { c.classList.add("spm-by-title"); if (!text) { c.classList.add("spm-by-untitled"); c.textContent = "No title"; } }
          c.addEventListener("pointerenter", () => { if (!c.title && c.scrollWidth > c.clientWidth) c.title = text; });   // only one that's cut short
          if (!byField(col.key)) return c;
          const box = cell("spm-by-can"); c.classList.add("spm-by-shown"); box.append(c);
          const x = r.cells[col.name] || { v: "", d: "" };
          box.addEventListener("dblclick", (e) => { if (e.target.closest(".spm-by-edit")) return; e.preventDefault(); byEdit(box, r, col.key, col.key === "short_description" ? { v: r.title, d: r.title } : x); });
          return box;
        };
        line.draggable = !bySaving.has(r.id);
        line.classList.toggle("spm-by-saving", !line.draggable);
        byDraggable(line, sprint, () => r);
        const grip = cell("spm-by-grip", "≡"); grip.setAttribute("aria-hidden", "true");
        line.append(grip, ...cols.map(show));
        group.append(line);
      }
    }
    if (notes.length) { const n = mk(document, "div", notes.join(". ")); n.className = "spm-by-note"; parts.push(n); }
    const focus = box.contains(document.activeElement) && document.activeElement.dataset.by;
    box.replaceChildren(...parts);
    if (focus) [...box.querySelectorAll("[data-by]")].find((n) => n.dataset.by === focus)?.focus();
  };
  // ServiceNow's own lists (each sprint's and the backlog) get sorting by column too. The server sorts, so it covers
  // every page of a long list. Only that one read is changed: the list's own query keeps ServiceNow's order, which
  // "Move to top" and the like go by. The order of a sorted list can't be changed by dragging
  const lsSorts = new Map();   // list (sprint id, or the backlog's) -> { col, name, dir, items, from, at }
  const lsScope = (table) => { try { return W.angular.element(table).isolateScope(); } catch { return null; } };
  const lsId = (table) => table.querySelector("tbody")?.id || "";
  const lsLoad = (table, sort) => {
    const ng = lsScope(table);
    if (!ng || typeof ng.getTableData !== "function") return;
    if (sort) { sort.from = ng.items; sort.items = null; sort.at = Date.now(); }
    ng.$evalAsync(() => {
      const own = ng.query, by = sort && `ORDERBY${sort.dir < 0 ? "DESC" : ""}${sort.col}^`;
      try { if (sort) ng.query = own.includes("ORDERBY") ? own.replace("ORDERBY", `${by}ORDERBY`) : `${by}${own}`; ng.getTableData(); } finally { ng.query = own; }
    });
  };
  const lsClear = (table, reload = true) => { if (lsSorts.delete(lsId(table)) && reload) lsLoad(table, null); lsHeads(table); };
  const lsHeads = (table) => {
    const sort = lsSorts.get(lsId(table));
    for (const th of table.querySelectorAll("th")) {
      if (th.dataset.spmCol === undefined) {
        let col = "";
        try { col = W.angular.element(th).scope().column?.name || ""; } catch {}
        if (!col || BY_TYPED.test(col)) { th.dataset.spmCol = ""; th.dataset.spmTyped = col; continue; }   // not sorted
        th.dataset.spmCol = col; th.tabIndex = 0;
      }
      if (!th.dataset.spmCol) continue;
      const way = sort && sort.col === th.dataset.spmCol ? (sort.dir > 0 ? "ascending" : "descending") : "none";
      if (th.getAttribute("aria-sort") !== way) th.setAttribute("aria-sort", way);
    }
  };
  const lsClick = (e) => {
    const th = e.target.closest?.(".ag_sprint_planning .sn-ag-table th"), col = th && th.dataset.spmCol, table = th && th.closest(".sn-ag-table");
    if (!col || !settings().spPeople || (e.type === "keydown" && e.key !== "Enter" && e.key !== " ")) return;
    if (e.type === "keydown") e.preventDefault();
    const was = lsSorts.get(lsId(table)), first = col === CFG.pointsField ? -1 : 1, dir = was?.col === col ? was.dir : 0;
    if (dir === -first) { lsClear(table); return; }
    const sort = { col, name: th.textContent.trim(), dir: dir ? -first : first };
    lsSorts.set(lsId(table), sort);
    lsHook(table);
    lsLoad(table, sort); lsHeads(table);
  };
  const lsHook = (table) => {
    const ng = lsScope(table);
    if (!ng || ng.spmSorts) return;
    ng.spmSorts = true;
    const stop = () => {
      const sort = lsSorts.get(lsId(table));
      if (!sort) return false;
      byToast(`This list is sorted by ${sort.name}, so nothing was moved. Click ${sort.name} until its arrow is gone, then drag stories into order`);
      lsLoad(table, sort);
      return true;
    };
    const { sameListDrop, onBulkMove } = ng;
    ng.sameListDrop = function () { if (!stop()) return sameListDrop.apply(this, arguments); };
    ng.onBulkMove = function (move) { if (!(move?.$data && move.$data.prevTableId === move.$data.currentTableId && stop())) return onBulkMove.apply(this, arguments); };
  };
  // A story dragged into another list lands between two stories there, so the other lists go back to
  // ServiceNow's order as the drag begins
  let lsHeld = null;
  const lsDrag = (e) => {
    if (e.type === "mousedown") { lsHeld = e.button === 0 && lsSorts.size ? e.target.closest?.(".ag_sprint_planning .sn-ag-table tbody tr")?.closest(".sn-ag-table") : null; return; }
    if (!lsHeld) return;
    const from = lsHeld; lsHeld = null;
    if (!(e.buttons & 1)) return;
    for (const table of document.querySelectorAll(".ag_sprint_planning .sn-ag-table")) {
      const ng = table !== from && lsSorts.has(lsId(table)) && lsScope(table);
      if (!ng) continue;
      ng.$apply(() => ng.items.sort((a, b) => Number(uvVal(a.global_rank)) - Number(uvVal(b.global_rank))));
      const more = ng.pagination && ng.pagination.totalItems > ng.items.length;
      lsClear(table, false);
      if (more) setTimeout(() => lsLoad(table, null), 4000);   // a page of the sorted list isn't a page of the ordered one
    }
  };
  const lsTick = (root) => {
    for (const table of root.querySelectorAll(".sn-ag-table")) {
      lsHeads(table);
      const sort = lsSorts.get(lsId(table)), ng = sort && lsScope(table);
      if (!ng) continue;
      if (!sort.items) {   // waiting for the sorted list
        if (ng.items !== sort.from) sort.items = ng.items;
        else if (Date.now() - sort.at > 15000) { lsClear(table, false); byToast(`ServiceNow didn't answer, so the list isn't sorted by ${sort.name}`, { bad: true }); }
      } else if (ng.items !== sort.items) lsLoad(table, sort);   // the page loaded it again, in its own order
    }
  };
  const lsOff = () => {
    document.querySelectorAll(".sn-ag-table .spm-by-can").forEach((n) => n.classList.remove("spm-by-can"));
    document.querySelectorAll(".sn-ag-table .spm-by-go").forEach((n) => n.remove());
    for (const table of document.querySelectorAll(".sn-ag-table")) if (lsSorts.has(lsId(table))) lsClear(table);
    document.querySelectorAll("th[data-spm-col]").forEach((th) => { delete th.dataset.spmCol; delete th.dataset.spmTyped; th.removeAttribute("aria-sort"); th.removeAttribute("tabindex"); });
  };
  const bySwitch = (root) => {
    const bar = root.querySelector(".filters-left");
    if (!bar) { warnOnce("by-switch", "The Sprint Planning page's toolbar wasn't found, so there's no By person switch"); return; }
    let box = bar.querySelector(".spm-by-switch");
    if (!box) {
      box = mk(document, "div"); box.className = "spm-ui spm-by-switch";
      const seg = mk(document, "div"); seg.setAttribute("role", "group"); seg.setAttribute("aria-label", "Show stories");
      for (const [id, text] of [["list", "As a list"], ["cards", "As cards"], ["person", "By person"]]) {
        const b = mk(document, "button", text); b.type = "button"; b.dataset.mode = id;
        b.addEventListener("click", () => { setSetting("spBy", id); byPerson(); });
        seg.append(b);
      }
      const all = mk(document, "button"); all.type = "button"; all.className = "spm-by-all";
      all.addEventListener("click", () => { byAllOpen = !byAllOpen; byFlipped = new Set(); byPerson(); });
      box.append(seg, all);
      bar.append(box);
    }
    for (const b of box.querySelectorAll("[data-mode]")) { const on = String(b.dataset.mode === (byOn() ? "person" : agCardsOn() ? "cards" : "list")); if (b.getAttribute("aria-pressed") !== on) b.setAttribute("aria-pressed", on); }
    const all = box.querySelector(".spm-by-all"), text = byAllOpen ? "Close all" : "Open all";
    all.hidden = !byOn();
    if (all.textContent !== text) all.textContent = text;
  };
  // The story view on this page. It has no card view to add to, only the story form in a popup, so the window is the
  // script's own, with the board's class names: cardView fills it in as it does the board's.
  let agStory = null;   // the open one: { id, num, modal, near, back, key, readAt, actAt, stale }
  const agStoryOn = () => !!planningRoot() && settings().spStory && settings().cvOn !== false && settings().cvDetails !== false && !partsOff.has("cardView") && !partsOff.has("agStory");
  const agRow = (id) => document.getElementById(`sn_ag_id_${id}`);
  const agRowLink = (row) => [...row.querySelectorAll(`a[href*="${CFG.table}.do"]`)].find((a) => NUM_RE.test(a.textContent.trim()));
  // ServiceNow's story form: its popup, through the list's own link, or a new tab for a story the list doesn't show
  const agForm = (id) => {
    const row = agRow(id), link = row && (agRowLink(row) || row.querySelector(`a[href*="${CFG.table}.do"]`));
    if (!agClose()) return;
    if (link) link.click(); else openStoryTab(id);
  };
  // The stories around it, as the page shows them: the arrows go through these
  const agNear = (from) => {
    const panel = from.closest(".panel, .sn-ag-table");
    return [...(panel ? panel.querySelectorAll(".spm-ag-card, .spm-by-story, tr[id^='sn_ag_id_']") : [])].filter((n) => n.getClientRects().length).map((n) => {
      const a = n.querySelector("a[data-by]") || (n.matches("tr") && agRowLink(n));
      return a ? { id: a.dataset.by || n.id.slice(9), num: a.textContent.trim() } : null;
    }).filter(Boolean);
  };
  // Text not saved yet: asked about before it's lost
  const agLeave = () => {
    const typed = agStory && [...agStory.modal.querySelectorAll(".comment-box textarea, .spm-uv-editor textarea, .spm-uv-ckadd input")].some((n) => n.value.trim() && n.value !== n.defaultValue && !n.disabled);
    return !typed || confirm(`What you typed on ${agStory.num} isn't saved yet. Leave it?`);
  };
  const agClose = (sure = false) => {
    if (!agStory) return true;
    if (!sure && !agLeave()) return false;
    const { modal, back, id } = agStory, row = agRow(id);
    agStory = null;
    hideNoteTip();
    modal.parentElement?.remove();
    // to the story last looked at, where the page shows it now
    const to = [document.querySelector(`.ag_sprint_planning a[data-by="${id}"]`), row && agRowLink(row), back].find((n) => n && n.getClientRects().length);
    if (to) to.focus({ preventScroll: true });
    return true;
  };
  CLEANUPS.agStory = () => agClose(true);
  // A save changed what the page's own lists show. "" is the backlog
  const agSaved = (sprints) => {
    if (agStory) Object.assign(agStory, { stale: true, actAt: 0 });   // the story and its activity, on the next tick
    for (const id of new Set(sprints)) {
      if (id && byPanelOf(id)) { if (byReads[id]) byReads[id].sig = null; byReloadList(id); }
      else if (!id) for (const table of document.querySelectorAll(".ag_sprint_planning .sn-ag-table")) if (!bySprintOf(table.closest(".panel"))) lsLoad(table, lsSorts.get(lsId(table)) || null);
    }
  };
  // The list ServiceNow's own forms show under Activities: work notes, comments and field changes, newest first
  const agActivity = async (id) => {
    const q = new URLSearchParams({ sysparm_type: "list_history", table: CFG.table, action: "get_new_entries", sysparm_silent_request: "true", sysparm_auto_request: "true", sysparm_timestamp: "", include_attachments: "", sys_id: id });
    const r = await fetch(`/angular.do?${q}`, { credentials: "same-origin", headers: { Accept: "application/json", "X-UserToken": W.g_ck || "" } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const all = (await r.json()).entries;
    if (!Array.isArray(all)) throw new Error("no list of activities in the answer");
    const words = (x, v) => (x.field_type === "html" || /\[code\]/.test(v) ? htmlToText(v.replace(/\[\/?code\]/g, "")) : String(v)).trim();
    return all.flatMap((e) => {
      const own = e.entries || {}, base = { by: e.sys_created_by || "", at: parseUtc(e.sys_created_on), when: e.sys_created_on_adjusted || "" };
      const rows = (own.changes || []).map((x) => [x.field_label || x.field_name || "", words(x, x.new_value || ""), words(x, x.old_value || "")]);
      return [...(own.journal || []).map((x) => ({ ...base, label: x.field_label || "", text: words(x, x.new_value || "") })), ...(rows.length ? [{ ...base, label: "Field changes", rows }] : [])];
    });
  };
  const agEl = (tag, cls, ...kids) => { const n = mk(document, tag); n.className = cls; n.append(...kids); return n; };
  const agAgo = (ms) => { const min = Math.floor((Date.now() - ms) / 60000); return !ms ? "" : min < 1 ? "just now" : min < 60 ? `${min}m ago` : min < 1440 ? `${Math.floor(min / 60)}h ago` : `${ageText(ms)} ago`; };
  const agEntry = (e) => {
    const cut = (t) => (t.length > 300 ? `${t.slice(0, 300).trimEnd()}…` : t);
    const cell = (...kids) => agEl("span", "sn-widget-list-table-cell", ...kids);
    const time = agEl("span", "sn-card-component-time", mk(document, "span", e.label), " • ", agEl("span", "date-timeago", mk(document, "time", agAgo(e.at))), agEl("span", "date-calendar", e.when));
    return agEl("li", "h-card h-card_md h-card_comments", agEl("div", "spm-ag-by", agEl("span", "sn-card-component-createdby", e.by), time),
      e.rows ? agEl("div", "sn-card-component_records", agEl("ul", "sn-widget-list", ...e.rows.map(([label, now, was]) => agEl("li", "", cell(label),
        cell(mk(document, "span", cut(now) || "(empty)"), ...(was ? [" ", agEl("span", "spm-ag-was", "was"), " ", agEl("span", "spm-ag-was", cut(was))] : []))))))
        : agEl("div", "sn-card-component_summary", e.text));
  };
  const agReadActivity = (story) => {
    story.actAt = Date.now();
    const said = story.modal.querySelector(".spm-ag-acts-said");
    return agActivity(story.id).then((all) => {
      said.textContent = "";
      const key = JSON.stringify(all) + Math.floor(Date.now() / 3e5);   // and the ages now and then
      if (story.key === key) return;
      story.key = key;
      story.modal.querySelector("ul.h-card-wrapper").replaceChildren(...all.map(agEntry));
    }).catch((err) => { said.textContent = `The activity can't be read here (${err.message}). Story form, at the top, has it.`; }).finally(() => { if (agStory === story) safely("cardView", cardView); });
  };
  const agPost = async (story, ta, post, said) => {
    const text = ta.value.trim();
    if (post.disabled) return;
    if (!text) { ta.focus(); return; }
    post.disabled = ta.readOnly = true; said.textContent = "";
    const at = Date.now();
    try {
      if (!story.tried || !(await noteLanded(story.id, text, story.tried))) await apiPatch(story.id, { [CFG.notesField]: text });
      story.tried = 0; ta.value = "";
      const ni = noteInfo[story.id] || { count: 0 };
      noteInfo[story.id] = { count: ni.count + 1, last: Date.now() };
      noteTexts[story.id] = { text, by: "You", at: 0 };
      logEvent(`${story.num} work note added from the story view (${text.length} characters)`);
      agSaved([]);
      await agReadActivity(story);
    } catch (err) {
      if (dropped(err)) story.tried = story.tried || at;
      said.textContent = `Not posted (${err.message}). Your text is still here; try again.`;
    } finally { post.disabled = ta.readOnly = false; }
  };
  // This page styles every button itself, more strongly than the script's stylesheet does. So inside the window the
  // stylesheet applies once more, nested to outweigh that, over buttons put back to plain
  const agStyles = () => {
    const own = document.getElementById("sn-spm-style");
    if (!own || document.getElementById("sn-spm-view-style")) return;
    const css = mk(document, "style"), box = ".spm-ag-view.spm-ag-view";
    css.id = "sn-spm-view-style";
    css.textContent = `${box} button{min-width:0;min-height:0;margin:0;padding:0;border:0;border-radius:0;background:none;box-shadow:none;color:inherit;font:inherit;text-transform:none}\n${box}{${own.textContent}}`;
    own.after(css);
  };
  const agOpen = (id, num, from, near = null) => {
    if (!/^\w+$/.test(id) || !agLeave()) return;
    const back = agStory ? agStory.back : from;
    near = near || agNear(from);
    agClose(true);
    hideNoteTip();
    ensureStyles(); agStyles();
    const btn = (text, label, fn) => { const b = mk(document, "button", text); b.type = "button"; b.setAttribute("aria-label", label); b.addEventListener("click", (e) => { e.preventDefault(); fn(); }); return b; };
    const at = near.findIndex((s) => s.id === id), go = (n) => { const s = near[at + n]; if (s) agOpen(s.id, s.num, from, near); };
    const up = btn("▲", "Previous story", () => go(-1)), down = btn("▼", "Next story", () => go(1));
    up.disabled = at < 1; down.disabled = at < 0 || at >= near.length - 1;
    const link = mk(document, "a", num); link.href = `/${CFG.table}.do?sys_id=${id}`; link.target = "_blank";
    link.addEventListener("click", (e) => { if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; e.preventDefault(); agForm(id); });
    const form = btn("Story form", "Open in ServiceNow's story form", () => agForm(id)), x = btn("✕", "Close", () => agClose());
    x.className = "spm-ag-close";
    const ta = mk(document, "textarea"), post = btn("Post", "Post the work note", () => agPost(story, ta, post, said)), said = agEl("div", "spm-ag-said"); said.setAttribute("role", "alert");
    ta.id = "activity-stream-textarea"; ta.placeholder = "Work notes (Internal Only)"; ta.setAttribute("aria-label", `Work note for ${num}`);
    ta.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); ta.blur(); content.focus(); } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); agPost(story, ta, post, said); } });
    post.className = "activity-submit";
    const content = agEl("div", "modal-content",
      agEl("header", "modal-header", agEl("h4", "modal-title", link), agEl("div", "spm-cv-mode", form), agEl("div", "spm-ag-near", up, down), x),
      agEl("div", "modal-body",
        agEl("div", "sn-stream-wrapper", agEl("div", "vtb-card-details-description"),
          agEl("div", "vtb-card-details-stream", agEl("div", "sn-stream", agEl("div", "record-inputs", agEl("div", "comment-box", ta, agEl("div", "sn-controls", post)), said), agEl("div", "record-inputs-pad"),
            agEl("div", "spm-ag-said spm-ag-acts-said"), agEl("ul", "h-card-wrapper")))),
        agEl("div", "sn-aside-wrapper")));
    content.tabIndex = -1;
    const modal = agEl("div", "vtb-card-details-modal modal in spm-ag-story", agEl("div", "modal-dialog", content));
    modal.setAttribute("role", "dialog"); modal.setAttribute("aria-modal", "true"); modal.setAttribute("aria-label", `Story ${num}`);
    modal.addEventListener("mousedown", (e) => { if (e.target === modal || e.target === content.parentElement) { e.preventDefault(); agClose(); } });
    // The page's own shortcuts and tooltips (see byPerson) don't hear about it
    for (const ev of ["mouseover", "focusin", "keyup", "keypress"]) modal.addEventListener(ev, (e) => e.stopPropagation());
    modal.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Escape") { e.preventDefault(); agClose(); return; }
      if (e.key !== "Tab") return;
      const all = [...modal.querySelectorAll("a[href], button:not(:disabled), input:not(:disabled), select, textarea, [tabindex='0']")].filter((n) => n.getClientRects().length), end = e.shiftKey ? all[0] : all[all.length - 1];
      if (document.activeElement === end || (e.shiftKey && document.activeElement === content)) { e.preventDefault(); all[e.shiftKey ? all.length - 1 : 0].focus(); }
    });
    const story = agStory = { id, num, modal, near, back, key: "", readAt: 0, actAt: 0, stale: false, tried: 0 };
    delete uvData[id]; delete attInfo[id]; fetchChecklists([id]);   // as they are now, not when last opened
    document.body.append(agEl("div", "spm-ag-view", modal));
    content.focus({ preventScroll: true });
    safely("agStory", agStoryTick); safely("cardView", cardView);
  };
  // What the board reads for its cards, for this one story; and the description, which the board draws itself
  const agStoryTick = () => {
    if (!agStory) return;
    if (!agStoryOn()) { agClose(true); return; }
    const story = agStory, { id, num, modal } = story, now = Date.now();
    if (!cardFetching && (!cardInfo[num] ? now - story.readAt > 5000 : story.stale || now - story.readAt > 20000)) {
      story.readAt = now; story.stale = false;
      const was = cardFetchAt;
      fetchCardInfo([num]);
      cardFetchAt = was;   // the cards on the page keep their own pace
    }
    if (!noteInfo[id]) fetchNotes([id]);
    if (inStory("step")) fetchStateDates([id]);
    fetchNoteTexts([id]);
    if (!document.hidden && now - story.actAt > 60000) agReadActivity(story);
    const f = (uvData[id] || {}).f, info = cardInfo[num], box = modal.querySelector(".vtb-card-details-description");
    if (!f || !info || !("description" in f) || box.querySelector(".spm-uv-editor")) return;
    const cur = { v: uvVal(f.description), d: uvVal(f.description) };
    if (story.desc === cur.v) return;
    story.desc = cur.v;
    const cell = agEl("div", "spm-uv-cell"), val = agEl("div", "sn-focus-textarea-value", cur.v || "Add a description");
    val.tabIndex = 0; val.setAttribute("role", "button"); val.setAttribute("aria-label", "Description. Edit");
    if (!cur.v) val.classList.add("spm-uv-empty");
    const edit = (e) => { e.preventDefault(); if (!String(getSelection())) openEditor(cell, num, info, "description", "Description", "text", cur); };
    val.addEventListener("click", edit);
    val.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") edit(e); });
    cell.append(val);
    box.querySelector(".spm-uv-cell")?.remove();
    box.prepend(cell);
  };
  // A click on a story in ServiceNow's own lists. The script's click on the same link (agForm) goes through to the form
  const agListClick = (e) => {
    const row = e.isTrusted && !e.defaultPrevented && e.button === 0 && !(e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) && e.target.closest?.(".ag_sprint_planning tr[id^='sn_ag_id_']");
    const a = row && e.target.closest("a"), num = a && a.textContent.trim();
    if (!num || !NUM_RE.test(num) || !agStoryOn()) return;
    e.preventDefault(); e.stopImmediatePropagation();
    agOpen(row.id.slice(9), num, a);
  };
  if (isAgilePage) document.addEventListener("click", (e) => safely("agStory", () => agListClick(e)), true);
  // As cards: a card per story, built like the board's own, so that boardCards gives it the card style. A card stays
  // in the page while its story does: a note or a number being typed on it isn't lost
  const agCard = (sprint, r) => {
    const part = (tag, cls, ...kids) => { const n = mk(document, tag); n.className = cls; n.append(...kids); return n; };
    const li = part("li", "vtb-card spm-ag-card"), title = r.title || "No title", link = byStoryLink(r), face = mk(document, "span", r.who ? initials(r.name).slice(0, 2) : "?");
    link.className = "sn-card-component-detail open-record-button";
    li.dataset.story = r.id; li.setAttribute("aria-label", title);
    const avatar = part("div", "avatar", part("div", "sub-avatar", face)), who = part("div", "vtb-card-assignees-meta", part("div", "avatar-xs avatar-container", avatar));
    avatar.style.background = byHue(r.who);
    who.title = r.who ? r.name : "Unassigned";
    const count = part("div", "vtb-checklist-compact", checkedIcon(), mk(document, "span")); count.hidden = true;
    li.append(part("div", "vtb-card-component-wrapper",
      part("div", "vtb-card-header-wrapper", Object.assign(part("div", "sn-card-component sn-card-component_headline", title), { title })),
      part("div", "vtb-card-component-meta-wrapper", who, part("div", "vtb-compact-sla-checklist", count),
        part("div", "vtb-card-component_meta_last", link, part("span", "sn-card-component-time")))));
    li.addEventListener("click", (e) => { if (e.target.closest("a, button, input, textarea, .spm-sk-ckdrawer, .spm-sk-composer")) return; if (agStoryOn()) agOpen(r.id, r.num, li); else link.click(); });
    byDraggable(li, sprint, () => li.spmRow);
    return li;
  };
  const agDraw = (box, sprint, rows, notes) => {
    let list = box.querySelector("ul"), note = box.querySelector(".spm-by-note");
    if (!list) { list = mk(document, "ul"); list.className = "spm-ag-cards"; note = mk(document, "div"); note.className = "spm-by-note"; box.append(list, note); }
    const have = new Map([...list.children].map((li) => [li.dataset.story, li]));
    rows.forEach((r, at) => {
      const look = JSON.stringify([r.num, r.title, r.who, r.name]);
      let li = have.get(r.id);
      if (!li || (li.spmLook !== look && !li.querySelector("textarea, input"))) { const was = li; li = agCard(sprint, r); li.spmLook = look; was?.remove(); }
      have.delete(r.id);
      li.spmRow = r;
      li.draggable = !bySaving.has(r.id);
      li.classList.toggle("spm-by-saving", !li.draggable);
      if (list.children[at] !== li) list.insertBefore(li, list.children[at] || null);
    });
    for (const li of have.values()) li.remove();
    note.hidden = !notes.length; note.textContent = notes.join(". ");
    boardChanged();
  };
  // The cards to draw on, with what a board writes on its own cards itself: the checklist's count and the story's age
  const agCards = () => [...document.querySelectorAll(".spm-ag-card")].map((card) => {
    const leaf = card.querySelector("a.open-record-button"), num = leaf.textContent, info = cardInfo[num], items = info && checkInfo[info.id];
    const count = card.querySelector(".vtb-checklist-compact"), time = card.querySelector(".sn-card-component-time");
    const done = items && items.length ? `${items.filter((i) => i.done).length} of ${items.length}` : "", age = info && info.updated ? `${ageText(info.updated)} ago` : "";
    if (count.lastChild.textContent !== done) { count.lastChild.textContent = done; count.hidden = !done; }
    if (time.textContent !== age) time.textContent = age;
    for (const a of card.querySelectorAll("a")) a.draggable = false;   // the whole card is dragged, not the link
    return { num, leaf, card };
  });
  // Only when it differs: setting a class again counts as a change on the page, so the cards were gone over without end
  const byPanelOn = (panel, on) => { if (panel.classList.contains("spm-by-on") !== on) panel.classList.toggle("spm-by-on", on); };
  const byToList = (panel) => { byPanelOn(panel, false); panel.querySelector(".spm-by, .spm-ag-box")?.remove(); panel.querySelector(".spm-by-top")?.remove(); };
  const byClear = () => { document.querySelectorAll(".spm-by-on").forEach(byToList); document.querySelectorAll(".spm-by-switch").forEach((n) => n.remove()); lsOff(); byToast(); document.getElementById("sn-spm-by-note")?.remove(); };
  CLEANUPS.byPerson = byClear;
  let byWatching = false;
  function byPerson() {
    const root = planningRoot();
    if (!root) { if (isAgilePage) byToast(); return; }
    if (byDrag) return;   // drawing would take the dragged line away
    if (!settings().spPeople) { byClear(); return; }
    if (!byWatching) {   // a sprint that is opened changes at once, not on the next tick
      byWatching = true;
      document.addEventListener("click", () => setTimeout(() => safely("byPerson", byPerson), 60), true);
      byDragging();
      for (const ev of ["click", "keydown"]) document.addEventListener(ev, (e) => safely("byPerson", () => lsClick(e)));
      document.addEventListener("dblclick", (e) => safely("byPerson", () => lsEdit(e)));
      for (const ev of ["mouseover", "focusin"]) document.addEventListener(ev, (e) => safely("byPerson", () => lsPlan(e)), true);
      for (const ev of ["mousedown", "mousemove"]) window.addEventListener(ev, lsDrag, true);
    }
    ensureStyles();
    bySwitch(root);
    lsTick(root);
    if (!isOn() || !settings().rollover) document.querySelectorAll(".sn-ag-table .spm-by-go").forEach((n) => n.remove());
    const asCards = agCardsOn();
    for (const link of root.querySelectorAll(".edit-sprint-link")) {
      const panel = link.closest(".panel"), id = panel && bySprintOf(panel).id;
      if (!panel || !id) continue;
      const list = panel.querySelector(".sn-ag-table"), body = panel.querySelector(`tbody[id="${id}"]`);
      // nothing in ServiceNow's list (loading, empty, or no match for the search): it says so itself
      const own = (byOn() || asCards) && panel.querySelector(".panel-collapse.in") && list && body ? [...body.querySelectorAll("tr[id^='sn_ag_id_']")] : [];
      const wrong = panel.querySelector(asCards ? ".spm-by" : ".spm-ag-box");
      if (wrong) byToList(panel);
      if (!own.length) { if (!panel.querySelector(".panel-collapse.in :is(.spm-ag-card :is(textarea, input), .spm-by-edit)")) byToList(panel); continue; }
      const cols = byCols(id);
      const sig = `${body.textContent}|${cols.map((c) => c.name)}`;
      byRead(id, sig, cols);
      const read = byReads[id];
      if (!read.rows) { byToList(panel); continue; }
      const ids = new Set(own.map((r) => r.id.slice(9))), found = byListed(id, list, ids, read.rows, sig);
      if (found === false) byToList(panel);
      if (!found) continue;
      const listed = read.rows.filter((r) => found.has(r.id) || byMoved.get(r.id) === id);
      for (const [story, sprint] of byMoved) if (sprint === id && ids.has(story) && !bySaving.has(story)) byMoved.delete(story);
      const rows = listed.filter((r) => !CFG.skipStates.test(r.state)), cancelled = listed.length - rows.length;
      const notes = [read.rows.length > listed.length ? `Showing ${listed.length} of the sprint's ${read.rows.length} stories, the ones in the list for your search` : "",
        cancelled ? `${byCount(cancelled, "cancelled story", "cancelled stories")} left out` : ""].filter(Boolean);
      let box = panel.querySelector(asCards ? ".spm-ag-box" : ".spm-by");
      if (!box) {
        box = mk(document, "div"); box.className = asCards ? "spm-ag-box" : "spm-ui spm-by"; box.setAttribute("role", "group"); box.setAttribute("aria-label", `${link.textContent.trim()}, stories ${asCards ? "as cards" : "by person"}`);
        // The page makes its own tooltips of titles, and closing one hides what it was on (its Prototype library
        // answers to "hide"), which moved a story's other columns over. Unheard, the browser shows the title itself
        for (const ev of ["mouseover", "focusin"]) box.addEventListener(ev, (e) => e.stopPropagation());
        list.before(box);
      }
      byPanelOn(panel, true);
      if (!settings().spStates || !rows.some((r) => (r.state || "No state") === byOnly.get(id))) byOnly.delete(id);   // switched off, or the last one left that state
      if (!asCards) byTop(panel, id, byGroups(rows), capacity());
      const look = JSON.stringify([rows, notes, capacity(), settings().spBySort, settings().spStates, cols, byOnly.get(id), byAllOpen, [...byFlipped], [...bySaving], isOn() && settings().rollover]);
      if (box.bySig === look || box.querySelector(".spm-by-edit")) continue;
      box.bySig = look;
      if (asCards) { agDraw(box, id, rows, notes); continue; }
      byDraw(box, id, byGroups(rows), notes, cols);
    }
  }

  // ---- Project page (My Projects Space): the projects by status, phase or state ------------
  // Counted from the cards the page itself holds, so it follows the page's filter and asks ServiceNow for nothing
  const isProjectPage = /^\/(\$|%24)?pmhome\.do$/i.test(location.pathname) && /[?&]sysparm_entity=project(&|$)/i.test(location.search);
  const PM_COLORS = { green: "#71e279", yellow: "#fcc742", red: "#f95050" }, PM_NONE = "none";   // the cards' own colours
  // read: a card's value and its name; order: ServiceNow's, any others come after
  /** @type {{ id: string, label: string, order: string[], read: (c: any) => string[] }[]} */
  const PM_BY = [
    { id: "status", label: "Status", order: ["green", "yellow", "red"],
      read: (c) => (c.header.status === "no_status" ? [] : [c.header.status, (c.content || []).find((x) => x && x.internalValue === c.header.status)?.value]) },
    { id: "phase", label: "Phase", order: ["initiating", "planning", "executing", "delivering", "closing"],
      read: (c) => { const p = (c.content || []).find((x) => x && /^phase$/i.test(x.displayName || "")); return p ? [p.internalValue, p.value] : []; } },
    { id: "state", label: "State", order: ["pending", "open", "work in progress", "closed complete", "closed incomplete", "closed skipped"],
      read: (c) => [c.header.state, c.header.state] }
  ];
  let pmBy = "status", /** @type {Record<string, string>} */ pmPicks = {};   // for this visit only, and never the page's own filter
  const pmKey = (by, c) => String(by.read(c)[0] || "").trim().toLowerCase() || PM_NONE;
  const pmMatch = (c, but = "") => PM_BY.every((by) => by.id === but || !pmPicks[by.id] || pmKey(by, c) === pmPicks[by.id]);
  const pmHide = (root) => {
    const any = Object.keys(pmPicks).length;
    for (const n of root.querySelectorAll(".pm-home-card-wrpr")) {
      const card = any && W.angular.element(n).scope()?.card, hide = !!card && !pmMatch(card);
      if (n.classList.contains("spm-pm-hidden") !== hide) n.classList.toggle("spm-pm-hidden", hide);
    }
  };
  // Sort by: the first click's direction (-1 the most first), then the other way, then the page's own order.
  // The page's list itself is put in order, so its cards, and the Tab key, follow; asked of ServiceNow: nothing
  // read: what to sort by, NaN or empty when there's none, which comes last either way
  const pmStart = (c) => {
    const at = (Array.isArray(c.header.dates) ? c.header.dates : []).find((x) => x && /start/i.test(x.displayName || ""));
    return at ? pmReadDate(at.value) : null;
  };
  /** @type {{ id: string, label: string, first: number, down: string, up: string, read: (c: any) => any }[]} */
  const PM_SORTS = [
    { id: "percent", label: "Percent complete", first: -1, down: "most first", up: "least first", read: (c) => parseFloat((c.content || []).find((x) => x && /percent/i.test(x.displayName || ""))?.internalValue) },
    { id: "age", label: "Age", first: -1, down: "earliest start date first", up: "latest start date first",
      read: (c) => { const day = pmStart(c); return day ? -day : NaN; } },
    { id: "budget", label: "Budget", first: -1, down: "largest first (planned cost where there's no budget)", up: "smallest first (planned cost where there's no budget)",
      read: (c) => { const x = settings().pmCards && pmData.info.get(c.projectId)?.costs; return x ? +x.budget_cost || +x.cost || NaN : NaN; } },   // the compact cards' read
    { id: "manager", label: "Project manager", first: 1, down: "Z to A", up: "A to Z", read: (c) => squash(c.header.managerName || "") }
  ];
  const pmNone = (v) => v === "" || Number.isNaN(v);
  let pmSort = "", pmDir = 0, /** @type {{ list: any[], was: any[] } | null} */ pmOwn = null;   // the page's order, while ours is on
  const pmOrder = (page) => {
    const list = page && page.cards;
    if (!Array.isArray(list)) { pmOwn = null; return; }
    if (pmOwn && pmOwn.list !== list) pmOwn = null;   // a new filter's projects, in the page's order
    if (!pmSort && !pmOwn) return;
    pmOwn = pmOwn || { list, was: list.slice() };
    const has = new Set(list), known = new Set(pmOwn.was), was = pmOwn.was = [...pmOwn.was.filter((c) => has.has(c)), ...list.filter((c) => !known.has(c))];
    const by = PM_SORTS.find((x) => x.id === pmSort), cmp = (a, b) => (typeof a === "string" ? a.localeCompare(b, undefined, { sensitivity: "base" }) : a - b);
    const want = !by ? was : was.map((c) => ({ c, v: by.read(c) })).sort((a, b) => +pmNone(a.v) - +pmNone(b.v) || (pmNone(a.v) ? 0 : cmp(a.v, b.v) * pmDir)).map((x) => x.c);
    if (!pmSort) pmOwn = null;
    if (want.some((c, i) => c !== list[i])) page.$evalAsync(() => { list.splice(0, list.length, ...want); });
  };
  const pmClear = () => {
    if (pmSort) pmVersion++;   // the cards say what they're sorted by
    if (pmOwn) { pmSort = ""; try { pmOrder(W.angular.element(document.getElementById("sn-pm-home")).scope()); } catch {} }
    pmSort = ""; pmOwn = null; pmPicks = {}; document.querySelector(".spm-pm-health")?.remove(); document.querySelectorAll(".spm-pm-hidden").forEach((n) => n.classList.remove("spm-pm-hidden"));
  };
  const pmPick = (id, key) => { const { [id]: was, ...rest } = pmPicks; pmPicks = was === key ? rest : { ...rest, [id]: key }; safely("pmHealth", pmHealth); };
  // Every value the cards have, in order, with its colour: from all of them, so a colour stays the same while picking
  const pmValues = (by, cards) => {
    const names = new Map();
    for (const c of cards) { const key = pmKey(by, c); if (!names.has(key)) names.set(key, key === PM_NONE ? `No ${by.label.toLowerCase()}` : squash(by.read(c)[1] || key)); }
    const at = (key) => (key === PM_NONE ? 1e3 : by.order.includes(key) ? by.order.indexOf(key) : 99);
    const keys = [...names.keys()].sort((a, b) => at(a) - at(b) || a.localeCompare(b)), steps = keys.filter((k) => k !== PM_NONE).length;
    return keys.map((key, i) => ({ key, name: names.get(key),
      color: key === PM_NONE ? "#a9b7c1" : by.id === "status" ? PM_COLORS[key] || "#7db3ea" : `hsl(197 55% ${steps < 2 ? 45 : Math.round(80 - 54 * i / (steps - 1))}%)` }));
  };
  CLEANUPS.pmHealth = pmClear;
  const pmHealth = () => {
    if (!isProjectPage) return;
    const root = document.getElementById("sn-pm-home"), before = root && root.querySelector(".home-card-container");
    if (!before || !settings().pmHealth) { pmClear(); return; }
    let page = null;
    try { page = W.angular.element(root).scope(); } catch {}
    const cards = page && page.cards;
    if (!Array.isArray(cards) || cards.some((c) => !c || !c.header || !("status" in c.header))) {
      if (root.querySelector(".pm-home-card-wrpr")) warnOnce("pm-health", "The project page isn't built as expected, so it has no status bar");
      pmClear();
      return;
    }
    if (!page.loaded) return;   // a new filter's projects are on their way
    if (!cards.length) { pmClear(); return; }
    const costsWait = settings().pmCards && !pmData.done.has("costs");   // a new filter's costs: Budget stays
    const sorts = PM_SORTS.filter((x) => (x.id === "budget" && costsWait) || cards.some((c) => !pmNone(x.read(c))));
    const bys = PM_BY.filter((by) => by.id === "status" || cards.some((c) => pmKey(by, c) !== PM_NONE)), by = bys.find((x) => x.id === pmBy) || bys[0];
    if (!cards.some((c) => pmMatch(c))) pmPicks = {};   // the page's filter left none of those
    pmOrder(page);
    pmHide(root);
    const base = cards.filter((c) => pmMatch(c, by.id)), left = cards.filter((c) => pmMatch(c)).length;   // the bar ignores the pick in what it shows
    const list = pmValues(by, cards).map((x) => ({ ...x, n: base.filter((c) => pmKey(by, c) === x.key).length })).filter((x) => x.n);
    const tags = bys.filter((x) => pmPicks[x.id]).map((x) => ({ id: x.id, key: pmPicks[x.id], text: `${x.label}: ${pmValues(x, cards).find((v) => v.key === pmPicks[x.id])?.name}` }));
    const look = JSON.stringify([list, tags, by.id, bys.map((x) => x.id), cards.length, left, pmSort, pmDir, sorts.map((x) => x.id)]);
    let box = root.querySelector(".spm-pm-health");
    if (box && box.pmSig === look) return;
    ensureStyles();
    if (!box) { box = mk(document, "div"); box.className = "spm-ui spm-pm-health"; box.setAttribute("role", "group"); box.setAttribute("aria-label", "Projects by status, phase or state"); before.before(box); }
    box.pmSig = look;
    const button = (cls, at, click, ...kids) => { const b = mk(document, "button"); b.type = "button"; b.className = cls; b.dataset.at = at; b.append(...kids); b.addEventListener("click", click); return b; };
    const top = mk(document, "div"), pick = mk(document, "div"), keys = mk(document, "div"), bar = mk(document, "div");
    top.className = "spm-pm-top"; pick.className = "spm-pm-by"; keys.className = "spm-pm-keys"; bar.className = "spm-pm-bar"; bar.setAttribute("aria-hidden", "true");   // the line above says it all
    pick.setAttribute("role", "group"); pick.setAttribute("aria-label", "Show by");
    for (const x of bys) { const b = button("spm-pm-b", `by ${x.id}`, () => { pmBy = x.id; safely("pmHealth", pmHealth); }, x.label); b.setAttribute("aria-pressed", String(x === by)); pick.append(b); }
    const count = mk(document, "b", tags.length ? `${left} of ${byCount(cards.length, "project")}` : byCount(cards.length, "project")); count.className = "spm-pm-count";
    top.append(mk(document, "span", "Show by"), pick, count);
    for (const t of tags) { const b = button("spm-pm-b spm-pm-tag", `tag ${t.id}`, () => pmPick(t.id, t.key), t.text, mk(document, "span", "✕")); b.setAttribute("aria-label", `Remove ${t.text}`); top.append(b); }
    if (tags.length) top.append(button("spm-pm-b spm-pm-all", "all", () => { pmPicks = {}; safely("pmHealth", pmHealth); }, "Show all"));
    if (sorts.length) {
      const wrap = mk(document, "div"), all = mk(document, "div"); wrap.className = "spm-pm-sort"; all.className = "spm-pm-by";
      all.setAttribute("role", "group"); all.setAttribute("aria-label", "Sort by");
      for (const x of sorts) {
        const dir = pmSort === x.id ? pmDir : 0, next = !dir ? x.first : dir === x.first ? -dir : 0, say = (d) => (d < 0 ? x.down : x.up);
        const b = button("spm-pm-b", `sort ${x.id}`, () => { pmSort = next ? x.id : ""; pmDir = next; pmVersion++; safely("pmCards", pmCards); safely("pmHealth", pmHealth); }, x.label);
        if (dir) { const arrow = mk(document, "span", dir < 0 ? "▼" : "▲"); arrow.setAttribute("aria-hidden", "true"); b.append(arrow); }
        b.setAttribute("aria-pressed", String(!!dir));
        b.setAttribute("aria-label", `Sort by ${x.label.toLowerCase()}${dir ? `, ${say(dir)}` : ""}`);
        b.title = next ? `Sort by ${x.label.toLowerCase()}, ${say(next)}` : "Back to the page's order";
        all.append(b);
      }
      wrap.append(mk(document, "span", "Sort by"), all);
      top.append(wrap);
    }
    const only = list.find((x) => x.key === pmPicks[by.id]);
    for (const x of list) {
      const dot = mk(document, "i"), piece = mk(document, "span", "", `flex:${x.n} 1 0;background:${x.color}`), pct = Math.round(x.n / base.length * 100), click = () => pmPick(by.id, x.key);
      dot.style.background = x.color;
      const key = button("spm-pm-b spm-pm-key", `key ${x.key}`, click, dot, mk(document, "span", x.name), mk(document, "b", !pct ? "<1%" : pct === 100 && list.length > 1 ? ">99%" : `${pct}%`), mk(document, "span", `(${x.n})`));
      piece.addEventListener("click", click);
      key.setAttribute("aria-pressed", String(x === only));
      key.title = piece.title = x === only ? `Show every ${by.label.toLowerCase()}` : `Show only ${x.name}`;
      for (const n of [key, piece]) n.classList.toggle("spm-by-dim", !!only && x !== only);
      keys.append(key);
      bar.append(piece);
    }
    const focus = box.contains(document.activeElement) && document.activeElement.dataset.at;
    box.replaceChildren(top, keys, bar);
    if (focus) { const all = [...box.querySelectorAll("button")]; (all.find((n) => n.dataset.at === focus) || all.find((n) => n.dataset.at === `by ${by.id}`)).focus(); }   // a removed tag leaves it on Show by
  };

  // ---- Project page: compact cards -------------------------------------------------
  // Drawn inside ServiceNow's own card, whose parts are only hidden, so a click still opens the project.
  // Most of it is what the page already holds. Dates of the last reports, costs, priority, tasks and stories
  // are read once for all projects shown; what a hover adds is read when it's asked for
  const PM_AMBER = 14, PM_RED = 28, dayMs = 864e5;
  let pmVersion = 0, pmFor = "", /** @type {{ info: Map<string, any>, off: Set<string>, done: Set<string> }} */ pmData = { info: new Map(), off: new Set(), done: new Set() };
  const pmMoreReads = new Map();   // project and kind -> its hover's read
  const pmStat = (r) => r?.groupby_fields?.[0]?.value;
  const pmLoad = (ids) => {
    const data = pmData = { info: new Map(ids.map((id) => [id, {}])), off: new Set(), done: new Set() };
    pmMoreReads.clear();
    // Only answers about these projects count: ServiceNow ignores a condition it doesn't know
    const read = (part, path, take) => inBatches(ids, 100, (some) => api(path(encodeURIComponent(some.join(","))), true).then((rows) => {
      for (const r of Array.isArray(rows) ? rows : []) { const at = data.info.get(r.sys_id || uvVal(r.project) || pmStat(r)); if (at) take(at, r); }
    })).catch((err) => { data.off.add(part); warnOnce(`pm-${part}`, `The project cards couldn't read ${part} (${err && err.message})`); })
      .then(() => { data.done.add(part); if (data === pmData) { pmVersion++; safely("pmCards", pmCards); if (part === "costs") safely("pmHealth", pmHealth); } });
    const since = new Date(Date.now() - 60 * dayMs).toISOString().slice(0, 10);
    read("costs", (q) => `/api/now/table/pm_project?sysparm_query=sys_idIN${q}&sysparm_fields=sys_id,priority,budget_cost,cost,work_cost,capex_cost,opex_cost,forecast_cost&sysparm_limit=1000`, (at, r) => { at.costs = r; });
    read("reports", (q) => `/api/now/stats/project_status?sysparm_query=projectIN${q}&sysparm_max_fields=as_on&sysparm_group_by=project`, (at, r) => { at.report = String(r.stats?.max?.as_on || "").slice(0, 10); });
    // the newest first, so the first one seen is the last report
    read("ratings", (q) => `/api/now/table/project_status?sysparm_query=${encodeURIComponent(`as_on>=${since}^projectIN`)}${q}${encodeURIComponent("^ORDERBYDESCas_on^ORDERBYDESCsys_created_on")}&sysparm_fields=project,as_on,cost&sysparm_exclude_reference_link=true&sysparm_limit=2000`, (at, r) => { at.rating ??= { on: String(r.as_on || "").slice(0, 10), cost: r.cost || "" }; });
    read("tasks", (q) => `/api/now/stats/pm_project_task?sysparm_query=${encodeURIComponent("active=true^top_taskIN")}${q}&sysparm_count=true&sysparm_group_by=top_task`, (at, r) => { at.tasks = +r.stats?.count || 0; });
    read("stories", (q) => `/api/now/stats/${CFG.table}?sysparm_query=${encodeURIComponent("active=true^projectIN")}${q}&sysparm_count=true&sysparm_group_by=project`, (at, r) => { at.stories = +r.stats?.count || 0; });
    // The latest work note: how many and when first, then the text for the projects that have one, from their own Work
    // notes field, as on the board's cards (journal rows aren't always readable)
    read("work notes", (q) => `/api/now/stats/${CFG.journalTable}?sysparm_query=${encodeURIComponent(`element=${CFG.notesField}^element_idIN`)}${q}&sysparm_count=true&sysparm_group_by=element_id&sysparm_max_fields=sys_created_on`,
      (at, r) => { if (+r.stats?.count) at.note = { last: parseUtc(r.stats.max?.sys_created_on), text: "", by: "" }; })
      .then(() => {
        const some = ids.filter((id) => data.info.get(id).note);
        if (!some.length || data !== pmData) return null;
        return inBatches(some, 50, (part) => api(`/api/now/table/pm_project?sysparm_query=sys_idIN${encodeURIComponent(part.join(","))}&sysparm_fields=sys_id,${CFG.notesField}&sysparm_display_value=true&sysparm_exclude_reference_link=true&sysparm_limit=${part.length}`, true).then((rows) => {
          for (const r of rows || []) { const note = data.info.get(r.sys_id)?.note, e = newestJournalEntry(r[CFG.notesField]); if (note && e) Object.assign(note, { text: e.text, by: e.by }); }
        })).catch((err) => noteOnce("pm-note-texts", `Couldn't read the projects' latest work notes (${err.message}); the cards show their age only`))
          .then(() => { if (data === pmData) { pmVersion++; safely("pmCards", pmCards); } });
      });
  };
  const pmDay = (d) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / dayMs);   // in the user's own time zone
  const pmDaysSince = (ymd) => pmDay(new Date()) - Math.round(Date.parse(`${ymd}T00:00:00Z`) / dayMs);
  const pmDate = (d, year = true) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(year ? { year: "numeric" } : {}) });
  const pmYmd = (ymd) => pmDate(new Date(`${ymd}T12:00:00`));
  // The card has its dates as text, in the user's format; one we can't read is shown as it is
  const pmReadDate = (text) => {
    const fmt = String(W.g_user_date_format || ""), t = String(text || ""), at = {};
    const parts = fmt.match(/yyyy|MM|dd/g) || [], nums = t.match(/\d+/g) || [];
    if (parts.length !== 3 || nums.length !== 3) return null;
    parts.forEach((k, i) => { at[k] = +nums[i]; });
    const d = new Date(at.yyyy, at.MM - 1, at.dd);
    return at.yyyy > 1900 && d.getMonth() === at.MM - 1 && d.getDate() === at.dd ? d : null;
  };
  const pmShownDate = (text) => { const d = pmReadDate(text); return d ? pmDate(d) : String(text || "").trim(); };
  // How long between two days, in the two largest units: "1 yr 4 mo", "5 mo", "12 days"
  const pmSpan = (from, to) => {
    let months = (to.getFullYear() - from.getFullYear()) * 12 + to.getMonth() - from.getMonth();
    if (to.getDate() < from.getDate()) months--;
    const y = Math.floor(months / 12), m = months % 12;
    return months < 1 ? byCount(pmDay(to) - pmDay(from), "day") : [y ? `${y} yr` : "", m ? `${m} mo` : ""].filter(Boolean).join(" ");
  };
  const pmAge = (card) => {
    const day = pmStart(card), now = new Date();
    if (!day) return "No start date";
    const days = pmDay(now) - pmDay(day);
    return days < 0 ? `Starts in ${pmSpan(now, day)}` : `Age ${pmSpan(day, now)}`;
  };
  const pmMoney = (n, sign) => `${sign}${new Intl.NumberFormat("en-US", { notation: "compact", maximumSignificantDigits: 3 }).format(n)}`;
  const pmWord = (v) => { const t = String(v || "").replace(/_/g, " "); return t.slice(0, 1).toUpperCase() + t.slice(1); };
  const pmTone = (rating) => (/^red$/i.test(rating) ? "red" : /^yellow$/i.test(rating) ? "amber" : "");
  const pmEl = (tag, cls, ...kids) => { const n = mk(document, tag); if (cls) n.className = cls; n.append(...kids); return n; };
  const pmPill = (text, tone) => pmEl("span", `spm-pm-pill${tone ? ` spm-pm-${tone}` : ""}`, text);
  // "3 Risks, 0 Issues, 0 Actions, 2 Delayed tasks" as counts, or null when it's worded differently
  const PM_COUNTS = [[/delayed/i, "late task", "late tasks", "amber", "tasks"], [/issue/i, "issue", "issues", "amber", "issues"], [/risk/i, "risk", "risks", "", "risks"], [/action/i, "action", "actions", "", "actions"]];
  // What each count's hover lists: the records ServiceNow counts (every risk; open issues and actions), its fields, how
  // they're ordered, and what's said of each. link: the field that names the project
  const pmRank = (f) => (r) => +uvVal(r[f]) || 99, pmLabel = (x) => uvDisp(x).replace(/^\d+ - /, "");
  const pmDue = (r) => { const d = String(uvVal(r.due_date)).slice(0, 10); return /^\d{4}-\d\d-\d\d$/.test(d) ? `due ${pmYmd(d)}` : ""; };
  /** @type {Record<string, { head: string, table: string, link: string, open: boolean, fields: string, rank: (r: any) => number, say: (r: any) => string[] }>} */
  const PM_LISTS = {
    risks: { head: "Risks", table: "risk", link: "task", open: false, fields: "risk_value,state", rank: pmRank("risk_value"), say: (r) => [pmLabel(r.risk_value), uvDisp(r.state)] },
    issues: { head: "Issues", table: "issue", link: "top_task", open: true, fields: "priority,due_date", rank: pmRank("priority"), say: (r) => [pmLabel(r.priority), pmDue(r)] },
    actions: { head: "Actions", table: "project_action", link: "parent", open: true, fields: "priority,due_date", rank: pmRank("priority"), say: (r) => [pmLabel(r.priority), pmDue(r)] },
    stories: { head: "Active stories", table: CFG.table, link: "project", open: true, fields: "state", rank: () => 0, say: (r) => [uvDisp(r.state)] }
  };
  const pmCounts = (text) => {
    const found = [...String(text || "").matchAll(/(\d+)\s+([^,]+)/g)], out = [];
    for (const [re, one, many, tone, kind] of /** @type {[RegExp, string, string, string, string][]} */ (PM_COUNTS)) {
      const hit = found.find((m) => re.test(m[2]));
      if (!hit) return null;
      if (+hit[1]) { const pill = pmPill(byCount(+hit[1], one, many), tone); pill.dataset.kind = kind; out.push(pill); }
    }
    return out;
  };
  // A hover: rows of a name and a value, and plain lines. read: asked for once per project
  const pmTip = (el, head, make, key = "", read = null) => hoverTip(el, () => {
    const show = (parts) => {
      const tip = openTip(el);
      tip.style.minWidth = "240px";
      tip.replaceChildren(mk(document, "div", head, "font-weight:600;margin-bottom:4px"), ...parts.map((x) => {
        if (!Array.isArray(x)) return pmEl("div", "spm-pm-more", x);
        return pmEl("div", "spm-pm-row", mk(document, "span", x[0]), mk(document, "span", x[1]));
      }));
      placeTip(el);
    };
    if (!read) { show(make()); return; }
    let more = pmMoreReads.get(key);
    if (!more) { more = read(); pmMoreReads.set(key, more); more.catch(() => pmMoreReads.delete(key)); }
    show(["Loading…"]);
    more.then((rows) => { if (noteTipFor === el) show(make(rows || [])); }, () => { if (noteTipFor === el) show(["Couldn't load the details. Point here again to retry"]); });
  });
  const pmPlain = (html) => squash(new DOMParser().parseFromString(String(html || "").replace(/<(br|\/p|\/li|\/div)\b[^>]*>/gi, " $&"), "text/html").body.textContent);
  const pmReportTip = ([r]) => {
    if (!r) return ["No status report yet"];
    const text = pmPlain(r.executive_summary), days = pmDaysSince(String(r.as_on).slice(0, 10)), out = [];
    if (text) out.push(text.length > 320 ? `${text.slice(0, 319).trimEnd()}…` : text);
    for (const [f, name] of [["schedule", "Schedule"], ["scope", "Scope"], ["cost", "Cost"], ["resources", "Resources"]]) if (r[f]) out.push([name, pmWord(r[f])]);
    if (/^\d{4}-\d\d-\d\d/.test(r.u_next_milestone_date || "")) out.push(["Next milestone", pmYmd(r.u_next_milestone_date.slice(0, 10))]);
    if (days > PM_AMBER) out.push(`${byCount(days, "day")} old: more than ${days > PM_RED ? PM_RED : PM_AMBER} days`);
    return out;
  };
  const pmShort = (text, most = 44) => { const x = squash(text) || "No name"; return x.length > most ? `${x.slice(0, most - 1).trimEnd()}…` : x; };
  const pmListTip = (el, kind, id) => {
    const l = PM_LISTS[kind];
    pmTip(el, l.head, (rows) => {
      // ServiceNow ignores a condition it doesn't know, so only this project's count
      const own = rows.filter((r) => uvVal(r[l.link]) === id).sort((a, b) => l.rank(a) - l.rank(b)), out = own.slice(0, 6).map((r) => [pmShort(uvDisp(r.short_description), 100), l.say(r).filter(Boolean).join(" · ")]);
      if (own.length > 6) out.push(`and ${own.length - 6} more`);
      return own.length ? out : ["Nothing here that you can see"];
    }, `${id} ${kind}`, () => api(`/api/now/table/${l.table}?sysparm_query=${encodeURIComponent(`${l.open ? "active=true^" : ""}${l.link}=${id}`)}&sysparm_fields=short_description,${l.link},${l.fields}&sysparm_display_value=all&sysparm_exclude_reference_link=true&sysparm_limit=200`, true));
  };
  const pmTasksTip = (missed) => (rows) => {
    const now = Date.now(), when = (t) => new Date(`${String(t.end_date).replace(" ", "T")}Z`), dated = rows.filter((t) => t.end_date && +when(t)).sort((a, b) => +when(a) - +when(b));
    const late = dated.filter((t) => +when(t) < now), next = dated.filter((t) => +when(t) >= now), out = [];
    const name = (t) => pmShort(t.short_description);
    for (const t of late.slice(0, 5)) out.push([name(t), `${byCount(Math.max(1, pmDay(new Date()) - pmDay(when(t))), "day")} late`]);
    if (late.length > 5) out.push(`and ${late.length - 5} more late`);
    if (!late.length) out.push(rows.length ? "No late tasks" : "No active tasks");
    for (const t of next.slice(0, 2)) out.push([`Next: ${name(t)}`, pmDate(when(t), false)]);
    const last = rows.map((t) => t.sys_updated_on || "").sort().pop();
    if (last) { const d = pmDay(new Date()) - pmDay(new Date(`${last.replace(" ", "T")}Z`)); out.push(`Tasks last updated ${d < 1 ? "today" : `${byCount(d, "day")} ago`}`); }
    if (missed) out.push(`Last missed milestone: ${missed}`);
    return out;
  };
  const pmDraw = (box, card) => {
    const id = card.projectId, head = card.header, at = pmData.info.get(id) || {}, sign = card.usersCurrencySymbol || "$";
    const has = (part) => pmData.done.has(part) && !pmData.off.has(part), wait = (part) => mk(document, "span", pmData.off.has(part) ? "Couldn't load" : "…");
    const [status, phase, state] = PM_BY.map((by) => { const [key, name] = by.read(card); return key ? squash(name || key) : ""; });
    const wip = /^work in progress$/i.test(state), closed = /^closed/i.test(state), costs = at.costs || {}, num = (f) => +costs[f] || 0;
    const line = (name, ...kids) => { const n = pmEl("div", "spm-pm-line", ...(name ? [pmEl("span", "spm-pm-soft", name)] : []), pmEl("span", "", ...kids)); return n; };
    const soft = (text) => pmEl("span", "spm-pm-soft", text);

    // Name, priority when it's Critical or High, project manager
    const who = pmEl("span", `spm-pm-who${head.managerName ? "" : " spm-pm-nobody"}`), face = box.parentElement.querySelector(".header-user-img img, .header-user-img [style*='url(']");
    if (face && face.tagName === "IMG") { const img = mk(document, "img"); img.src = face.src; img.alt = ""; who.append(img); }
    else if (face) { who.style.background = `${getComputedStyle(face).backgroundImage} center/cover`; }
    else who.textContent = head.managerName ? head.initials || "" : "?";
    who.title = head.managerName ? `Project manager: ${head.managerName}` : "No project manager";
    const name = pmEl("h3", "spm-pm-name", head.title || ""), top = pmEl("div", "spm-pm-head", name);
    name.title = head.title || "";
    if (["1", "2"].includes(String(costs.priority))) { const pill = +costs.priority === 1 ? pmPill("Critical", "top1") : pmPill("High", ""); pill.title = `Priority: ${pill.textContent}`; top.append(pill); }
    top.append(who);

    const dates = Array.isArray(head.dates) ? head.dates : [], end = dates[1] && squash(dates[1].value), ended = /\(A\)$/.test(end || "");
    const due = mk(document, "span", end ? `${ended ? "Ended" : "Due"} ${pmShownDate(end.replace(/\s*\(A\)$/, ""))}` : "");
    due.title = dates.filter((d) => d && d.value).map((d) => `${d.displayName}: ${d.value}`).join("\n");
    // While sorted by age or project manager, that takes the due date's place, so the order can be seen
    if (pmSort === "age") { due.replaceChildren(pmEl("b", "", pmAge(card))); due.title = `Age counts from the start date: the actual one, or else the planned one\n${due.title}`; }
    else if (pmSort === "manager") due.replaceChildren(pmEl("b", "", squash(head.managerName || "") || "No project manager"));
    const meta = pmEl("div", "spm-pm-meta", pmEl("span", "", pmEl("b", "", status || "No status"), [phase, wip ? "" : state].filter(Boolean).map((x) => ` · ${x}`).join("")), due);

    const pct = Math.max(0, Math.min(100, parseFloat((card.content || []).find((x) => x && /percent/i.test(x.displayName || ""))?.internalValue) || 0)), fill = mk(document, "i", "", `width:${pct}%`);
    const done = pmEl("div", "spm-pm-done", pmEl("span", "", fill), pmEl("b", "", `${pct > 99 && pct < 100 ? 99 : Math.round(pct)}%`));

    // The last status report
    const days = at.report ? pmDaysSince(at.report) : 0, ago = days < 1 ? "Today" : `${byCount(days, "day")} ago`;
    const report = line("Last report", !has("reports") ? wait("reports")
      : !at.report ? (wip ? pmPill("None yet", "amber") : soft("None yet"))
      : days > PM_AMBER && !closed ? pmPill(ago, days > PM_RED ? "red" : "amber") : mk(document, "span", ago));
    if (at.report) pmTip(report, `Status report, ${pmYmd(at.report)}`, pmReportTip, `${id} report`, () => api(`/api/now/table/project_status?sysparm_query=${encodeURIComponent(`project=${id}^ORDERBYDESCas_on^ORDERBYDESCsys_created_on`)}&sysparm_fields=as_on,executive_summary,schedule,scope,cost,resources,u_next_milestone_date&sysparm_limit=1`, true));

    // Cost: spent of budget when both are known, else what there is and the last report's rating
    const spent = num("work_cost"), budget = num("budget_cost"), planned = num("cost"), rating = at.rating && at.rating.on === at.report ? at.rating.cost : "";
    const cost = line("Cost");
    const say = cost.lastChild, money = (n) => pmMoney(n, sign);
    if (!has("costs")) say.append(wait("costs"));
    else if (!("cost" in costs) && !("budget_cost" in costs) && !("work_cost" in costs)) say.append(soft("Not available"));
    else {
      if (spent && budget) { say.append(mk(document, "span", `${money(spent)} spent of ${money(budget)}`)); if (spent > budget) say.append(pmPill(`${money(spent - budget)} over`, "red")); }
      else {
        say.append(spent ? mk(document, "span", planned ? `${money(spent)} spent, ${money(planned)} planned` : `${money(spent)} spent`) : pmSort === "budget" && budget && planned ? mk(document, "span", `${money(budget)} budget, ${money(planned)} planned`) : planned ? mk(document, "span", `${money(planned)} planned`) : budget ? mk(document, "span", `${money(budget)} budget`) : soft("None entered"));
        if (rating) say.append(pmTone(rating) ? pmPill(pmWord(rating), pmTone(rating)) : soft(`· ${pmWord(rating)}`));
      }
      pmTip(cost, "Cost", () => {
        const rows = [["Budget", budget], ["Planned", planned], ["Planned capital", num("capex_cost")], ["Planned operating", num("opex_cost")], ["Spent to date", spent], ["Forecast at completion", num("forecast_cost")]].filter((x) => x[1]).map(([k, v]) => [k, money(v)]);
        if (spent && budget && spent > budget) rows.push(["Over budget", `${money(spent - budget)} (${Math.max(1, Math.round((spent - budget) / budget * 100))}%)`]);
        if (rating) rows.push(["Rating in the last report", pmWord(rating)]);
        return rows.length ? rows : ["No costs entered in ServiceNow"];
      });
    }

    // What needs attention, only what there is
    const act = card.footer && card.footer.activity || [], updates = squash(act[0] && act[0].value), missed = squash(act[1] && act[1].value), counts = pmCounts(updates);
    const list = counts || (updates ? [soft(updates)] : []);
    if (at.stories) { const pill = pmPill(byCount(at.stories, "story", "stories"), ""); pill.dataset.kind = "stories"; list.push(pill); }
    if (!list.length) list.push(soft(has("tasks") && !at.tasks ? "No active tasks" : "Nothing late or at risk"));
    const tail = line("", ...list);
    tail.classList.add("spm-pm-counts");
    // Each count lists its own. The tasks are behind the late ones, and always behind percent complete
    const tasksTip = (el, head) => pmTip(el, head, pmTasksTip(/^(no |$)/i.test(missed) ? "" : missed), `${id} tasks`, () => api(`/api/now/table/pm_project_task?sysparm_query=${encodeURIComponent(`active=true^top_task=${id}^ORDERBYend_date`)}&sysparm_fields=short_description,end_date,sys_updated_on&sysparm_limit=1000`, true));
    tasksTip(done, `Percent complete: ${pct}%`);
    for (const n of list) if (PM_LISTS[n.dataset.kind]) pmListTip(n, n.dataset.kind, id); else tasksTip(n, "Tasks");
    // The latest work note, as on the board's cards: its age, its text on one line, who wrote it, and the speech bubble to
    // write one. With no note yet, the bubble is at the end of the line above
    const note = at.note, notes = pmEl("div", "spm-pm-notes"), write = pmEl("span", "spm-pm-write", speechPlusIcon());
    write.setAttribute("role", "button"); write.setAttribute("aria-label", `Write a work note on ${head.title || "this project"}`);
    hoverTip(write, () => showListTip(write, "Write a work note", ["Right here on the card"]));
    stopCardEvents(write);
    const compose = (e) => { e.preventDefault(); e.stopPropagation(); openComposer(notes, "", { id, table: "pm_project", name: head.title || "this project", saved: (text) => {
      const now = pmData.info.get(id);
      if (now) now.note = { last: Date.now(), text, by: "You" };
      pmVersion++; safely("pmCards", pmCards);
    } }); };
    write.addEventListener("click", compose);
    write.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") compose(e); });
    if (note) {
      const age = daysSince(note.last), row = pmEl("div", "spm-pm-line spm-pm-note"), text = squash(note.text);
      if (age !== null) row.append(pmPill(age < 1 ? "today" : `${age}d`, ""));
      row.append(pmEl("span", "spm-pm-quote", text ? `“${text}”` : "Latest work note"));
      if (note.by) row.append(pmEl("span", "spm-pm-soft", `– ${initials(note.by)}`));
      pmTip(row, `Work note${note.by ? ` by ${note.by === "You" ? "you" : note.by}` : ""}${note.last ? `, ${pmDate(new Date(note.last))}` : ""}`, () => [text ? (note.text.length > 400 ? `${note.text.slice(0, 399).trimEnd()}…` : note.text) : "Its text couldn't be read"]);
      notes.append(pmEl("div", "spm-pm-noteline", row, write));
    } else tail.append(write);
    box.replaceChildren(top, meta, done, report, cost, tail, notes);
  };
  const pmCardsClear = () => {
    if (noteTipFor?.closest?.(".spm-pm-card")) hideNoteTip();
    document.querySelectorAll(".spm-pm-card").forEach((n) => n.remove());
    document.querySelectorAll(".spm-pm-on").forEach((n) => n.classList.remove("spm-pm-on", "spm-pm-nost"));
    document.querySelectorAll(".spm-pm-tile").forEach((n) => n.classList.remove("spm-pm-tile"));
  };
  CLEANUPS.pmCards = pmCardsClear;
  const pmCards = () => {
    if (!isProjectPage) return;
    const root = document.getElementById("sn-pm-home");
    if (!root || !settings().pmCards) { if (document.querySelector(".spm-pm-card")) pmCardsClear(); return; }
    const tiles = [];
    for (const n of root.querySelectorAll(".pm-home-card-wrpr")) {
      const tile = n.querySelector(".sn-tile"), own = tile && tile.querySelector(".card"), card = own && W.angular?.element(n).scope()?.card;
      if (card && card.projectId && card.header && "title" in card.header) tiles.push([tile, own, card]);
      else if (own) { warnOnce("pm-cards", "The project page's cards aren't built as expected, so they stay as they are"); pmCardsClear(); return; }
    }
    if (!tiles.length) return;
    const ids = [...new Set(tiles.map((x) => x[2].projectId))].filter((id) => /^[0-9a-f]{32}$/i.test(id)), key = ids.slice().sort().join();
    if (key !== pmFor) { pmFor = key; pmVersion++; pmLoad(ids); }
    ensureStyles();
    for (const [tile, own, card] of tiles) {
      let box = own.querySelector(":scope > .spm-pm-card");
      if (box && box.pmCard === card && box.pmAt === pmVersion) continue;
      if (box && box.pmCard.projectId === card.projectId && box.querySelector(".spm-sk-writing")) continue;   // a note is being written: drawn again once it's closed
      if (!box) { box = pmEl("div", "spm-ui spm-pm-card"); own.append(box); }
      if (noteTipFor && box.contains(noteTipFor)) hideNoteTip();
      box.pmCard = card; box.pmAt = pmVersion;
      pmDraw(box, card);
      own.classList.add("spm-pm-on"); own.classList.toggle("spm-pm-nost", pmKey(PM_BY[0], card) === PM_NONE); tile.classList.add("spm-pm-tile");
    }
  };

  // ---- Redraw the board only when something changed ---------------------------------
  // Going over every card twice a second kept the browser busy on a board nobody touched. Now the
  // cards and totals are redrawn when the board's own page changes, one of our requests comes back,
  // someone clicks or types, or a setting or the window's size changes. A full pass every
  // boardPassMs stays as the safety net, and carries the regular re-reads. In a hidden tab: only real changes
  // (so a board opened in the background is ready when you get to it).
  const boardPassMs = 5000;
  // Many cards take long to go over, and on a large board answers and changes keep coming. Those wait until the
  // last pass is four times as long ago as it took (3 s at most), so the page stays free for the user. What the
  // user does (a click, a choice, a setting, a save) shows at once. A pass under 150 ms (a normal board): no wait.
  // Nor while a board of up to 300 cards opens: on a slow computer its cards were filled in seconds later
  let boardTook = 0, boardDone = 0, boardNow = true, boardFirst = 0, boardCount = 0;
  const boardOpening = () => boardCount <= 300 && Date.now() - boardFirst < 15000;
  const boardWait = () => (boardNow || boardTook < 150 || boardOpening() ? 0 : Math.max(0, boardDone + Math.min(4 * boardTook, 3000) - Date.now()));
  let boardDirty = true, boardSettle = false, boardAt = 0, boardSig = "", boardWatch = null, boardKick = 0;
  // our own parts and an open popup don't change the cards; a tooltip of ours on the page neither
  const fromBoard = (m) => {
    const n = m.target.nodeType === 1 ? m.target : m.target.parentElement;
    if (!n || n.closest(".spm-ui, .modal, #sn-spm-controls")) return false;
    return n !== document.body || [...m.addedNodes, ...m.removedNodes].some((x) => x.nodeType === 1 && !x.classList.contains("spm-ui"));
  };
  // soon, so an answer shows at once and what depends on it is asked for right away. canWait: an answer to a read
  function boardChanged(canWait = false) {
    boardDirty = true;
    if (!canWait) boardNow = true;
    if (boardKick && !canWait) { clearTimeout(boardKick); boardKick = 0; }
    if (!boardKick && (isBoardFrame() || agCardsOn())) boardKick = setTimeout(() => { boardKick = 0; boardPass(); }, Math.max(30, boardWait()));
  }
  // While the mouse button is down nothing is drawn: the card being dragged and its gap change with every
  // movement, and drawing then makes the drag stutter and works on the board's copy of the card too
  let boardHeld = false;
  const boardPass = () => {
    if (stopped || !document.body || !(isBoardFrame() || agCardsOn())) return;
    if (!boardWatch) {
      boardWatch = new MutationObserver((list) => { if (list.some(fromBoard)) { boardDirty = true; titleAt = undefined; } });
      for (const ev of ["click", "keydown", "change"]) document.addEventListener(ev, (/** @type {any} */ e) => { boardDirty = true; if (ev !== "keydown" || e.key === "Enter") boardNow = true; }, true);
      document.addEventListener("visibilitychange", () => { if (!document.hidden) boardChanged(); });
      const letGo = () => { if (boardHeld) { boardHeld = false; boardChanged(); } };
      addEventListener("mousedown", (e) => { if (e.button === 0) boardHeld = true; }, true);
      addEventListener("mouseup", letGo, true); addEventListener("blur", letGo);
      for (const ev of ["mousemove", "dragend", "drop"]) addEventListener(ev, (/** @type {MouseEvent} */ e) => { if (ev !== "mousemove" || !(e.buttons & 1)) letGo(); }, true);
    }
    if (boardHeld) return;
    const sig = [localStorage.getItem(KEY_SETTINGS), localStorage.getItem(KEY_DISMISS), isOn(), innerWidth, innerHeight].join("|");
    if (sig !== boardSig) { boardSig = sig; boardDirty = boardNow = true; settingsCache = null; titleAt = undefined; }
    if (!boardDirty && (document.hidden || (!boardSettle && Date.now() - boardAt < boardPassMs))) return;
    if (boardWait()) return;
    boardNow = false;
    boardSettle = boardDirty;   // once more on the next tick: what was drawn can move what is measured
    boardDirty = false; boardAt = Date.now();
    boardWatch.disconnect();              // our own changes now don't count (and being watched makes them slower)
    safely("boardCards", boardCards);     // points badges and missing-field icons are always shown; ⇥ only works when ON
    safely("boardTotals", boardTotals);   // point totals per column, swimlane and cell (visible cards only)
    if (["boardCards", "boardTotals"].some((n) => failures[n] && !partsOff.has(n))) boardDirty = true;   // try again on the next tick, up to safely()'s limit
    boardDone = Date.now(); boardTook = boardDone - boardAt;
    boardWatch.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true,
      attributeFilter: ["class", "style", "id", "hidden", "title", "aria-label", "data-original-title"] });
  };

  let lastMode = null;
  const watchMode = () => {
    const now = isOn();
    if (lastMode !== null && now !== lastMode) {
      log(`mode is now ${now ? "ON" : "OFF"} (stored value: ${localStorage.getItem(KEY_MODE)}, cookie: ${readCookie()})`);
      if (now) formShown = ""; else cleanupUi();
    }
    lastMode = now;
  };
  const tick = () => {
    safely("oldVersions", suppressOldVersions); safely("mode", watchMode); safely("toggle", ensureToggle);
    safely("processForm", processForm); safely("condensed", syncCondensed); safely("enhancementInfo", showEnhancementInfo); safely("enhancementNew", showNewEnhancement);
    if (isOn()) safely("storyWindow", () => { beatDock(); fitFormScroll(); fitWindow(); idleDock(); });
    safely("board", boardPass);           // badges, icons and totals, when something changed
    safely("agStory", agStoryTick);       // the story view's window on the Sprint Planning page
    safely("cardView", cardView);         // the board's card view: key facts, tabs
    safely("plan", planTick);             // the planning queue's button, and the queue while it's open
    safely("byPerson", byPerson);         // the Sprint Planning page: stories by person
    safely("pmCards", pmCards);           // the project page: compact cards
    safely("pmHealth", pmHealth);         // the project page: the projects by status, phase or state
    safely("health", healthBadge);
  };
  if (OFF) {   // turned off in ⚙: only the way back on
    log("turned off in ⚙ (Script on)");
    ensureToggle();
    if (window === window.top) setInterval(ensureToggle, 1000);
    return;
  }
  // Another copy has taken over this frame: draw nothing more here, and take away what was drawn
  const stopHere = () => {
    if (stopped) return;
    for (const f of Object.values(CLEANUPS)) try { f(); } catch {}
    stopped = true;
    boardWatch?.disconnect();
    clearInterval(timer);
    document.querySelectorAll("[id^='sn-spm-']:not(#sn-spm-warn)").forEach((n) => n.remove());   // the other copy uses the same ids
    log(`v${VERSION} stopped: another version runs in this frame`);
  };
  W.__snSprintPlanStop = stopHere;
  tick();
  // Frames with no board and no form (lists, menus, dashboards) are looked at every 2 s after the first 10 s
  let ticks = 0;
  const timer = setInterval(() => {
    const now = W.__snSprintPlanLoaded;
    if (now !== VERSION && noStop(now)) { stopHere(); stepBack(now); return; }
    if (++ticks <= 20 || ticks % 4 === 0 || window === window.top || boardFrame || isAgilePage || isProjectPage || gf()) tick();
  }, 500);
})();
