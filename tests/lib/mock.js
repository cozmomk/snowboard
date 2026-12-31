// A small ServiceNow mock for testing the script in a real browser (Playwright, Chromium).
//
// It reproduces the structures the script depends on, as captured from a live instance:
//   top page > board frame ($vtb.do) > story popup layer (div.modal, position:fixed, z-index 1060)
//   > div.modal-dialog > iframe#classic_iframe (the story form)
//   board cards li.vtb-card (aria-label = title, .vtb-card-header-wrapper, meta section with
//   a.sn-card-component-detail.open-record-button opening the form through its own handler,
//   while a click on the card opens a "quick view"); column headers li.v-lane-header-item;
//   swimlanes li.swim-lane-li with cells li.vtb-lane; story forms with g_form, element.<table>.<field>
//   containers, Save/Update/Delete buttons, a Copy Story related link, and Work notes that load late.
// Plus a Table API backed by an in-memory database (GET, PATCH), Copy Story and Delete.

const HOST = "https://test.service-now.com";

const SPRINTS = {
  S1: { sys_id: "S1", short_description: "BA 2026-10-05", start_date: "2026-10-05 08:00:00", assignment_group: "G" },
  S2: { sys_id: "S2", short_description: "BA 2026-10-19", start_date: "2026-10-19 08:00:00", assignment_group: "G" }
};
const ENHANCEMENTS = { E1: { number: "ENHC0001001", short_description: "Reliance reconciliation" } };
const EPICS = { EP1: { number: "EPIC0002001", short_description: "Payments epic" } };
const THEMES = { T1: "Admin Time", T2: "Ops Improvements" };
const PRODUCTS = { P1: "HRMS" };
const USERS = { U1: "Kim Kay", U2: "Ann Lee" };
const PROJECTS = { PR1: { number: "PRJ0001001", short_description: "Field Tools Rollout", phase: "Executing", manager: "Dana Ortiz", work_start: "2026-03-02 08:00:00", created: "2026-01-15 10:00:00",
  state: "Work in Progress", status: "Green", end_date: "2026-12-31 16:00:00" } };

function seedDb() {
  return {
    STRY0000001: { sd: "Fake story", state: "1", pts: "5", sprint: "S1", theme: "", product: "P1", project: "PR1", enhancement: "E1", lane: "A",
      checklist: [1, 3], journal: { count: 12, daysAgo: 15 },
      items: [["Write the spec", false], ["Review with the team", true], ["Sign-off", false]] },
    STRY0000002: { sd: "Second story", state: "1", pts: "3", sprint: "S1", theme: "T1", product: "", project: "", enhancement: "", lane: "B" },
    STRY0000003: { sd: "Done story", state: "3", pts: "2", sprint: "S1", theme: "T1", product: "P1", project: "", enhancement: "E1", lane: "B",
      checklist: [2, 2], items: [["Build", true], ["Test", true]], journal: { count: 2, daysAgo: 45 }, photo: true,
      labels: [["Urgent", "rgb(39, 142, 252)", "rgb(31, 113, 201)"], ["Ops review", "rgb(113, 226, 121)", "rgb(90, 180, 96)"]] },
    STRY0000004: { sd: "Hidden by filter", state: "1", pts: "13", sprint: "S1", theme: "T1", product: "P1", project: "", enhancement: "", lane: "A", hidden: true }
  };
}

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const STATES = [["1", "Draft"], ["2", "Work in progress"], ["3", "Complete"]];
const displayOf = (field, v) => field === "sprint" ? (SPRINTS[v] || {}).short_description || ""
  : field === "theme" ? THEMES[v] || "" : field === "product" ? PRODUCTS[v] || ""
  : field === "enhancement" ? (ENHANCEMENTS[v] || {}).number || ""
  : field === "project" ? (PROJECTS[v] || {}).number || "" : "";

// ---- story form ---------------------------------------------------------------------
function storyPage(num, r, opts = {}) {
  const ref = (f, label) => `<div id="element.rm_story.${f}" class="form-group"><label>${label}</label>
    <input type="hidden" id="rm_story.${f}" value="${esc(r[f] || "")}"><input id="sys_display.rm_story.${f}" value="${esc(displayOf(f, r[f]))}"></div>`;
  return `<!doctype html><html><head><title>${num}</title>${opts.css ? `<style>${opts.css}</style>` : ""}</head><body style="margin:0;font:13px Arial">
<div class="form-header" style="display:flex;justify-content:space-between;padding:6px;background:#eef">
  ${opts.css ? `<div class="form-title"><b>Story</b><span><b>${esc(r.sd)}</b> View: Scrum</span></div>` : `<b>Story ${esc(r.sd)}</b>`}
  <span><button type="button" id="sysverb_update_and_stay">Save</button>
  <button type="button" id="sysverb_update">Update</button>
  <button type="button" id="sysverb_delete">Delete</button></span></div>
<input type="hidden" id="sysparm_view" value="scrum">
<div id="sec1" style="padding:6px">
  <div id="element.rm_story.number" class="form-group"><label>Number</label><input id="rm_story.number" value="${num}" readonly></div>
  <div id="element.rm_story.state" class="form-group"><label>State</label><select id="rm_story.state">${STATES.map(([v, l]) => `<option value="${v}"${v === r.state ? " selected" : ""}>${l}</option>`).join("")}</select></div>
  <div id="element.rm_story.story_points" class="form-group"><label>Points</label><input id="rm_story.story_points" value="${esc(r.pts)}"></div>
  ${ref("sprint", "Sprint")}${ref("theme", "Theme")}${ref("product", "Product")}${ref("project", "Project")}
  <div id="element.rm_story.short_description" class="form-group"><label>Short description</label><input id="rm_story.short_description" value="${esc(r.sd)}"></div>
  <div id="element.rm_story.description" class="form-group"><label>Description</label><textarea id="rm_story.description">${esc(r.desc !== undefined ? r.desc : "details")}</textarea></div>
  ${opts.fields || ""}
  <div id="element.rm_story.acceptance_criteria" class="form-group" style="height:160px"><label>Acceptance criteria</label></div>
</div>
<div class="tabs"><span>Notes</span> | <span>Related Records</span></div>
<div id="notes_section" style="display:none;padding:6px"></div>
<div id="tab2" style="display:none">${ref("enhancement", "Enhancement")}</div>
<div class="related_links"><a href="#" class="navigation_link action_context" onclick="location.href='/copy/${num}';return false;">Copy Story</a></div>
<script>
  // Work notes live in the activity area of the Notes tab and load after the form
  setTimeout(() => { document.getElementById('notes_section').innerHTML =
    '<div class="sn-stream"><div class="form-group"><label><span>Work notes (Internal Only)</span></label>' +
    '<div><textarea id="rm_story.work_notes"></textarea><button type="button">Post</button></div></div><div class="activities">Activities</div></div>'; },
    ${opts.noWorkNotes ? 999999 : 700});
  const id = (f) => document.getElementById(f);
  const plain = { state: 'rm_story.state', story_points: 'rm_story.story_points', short_description: 'rm_story.short_description', number: 'rm_story.number', work_notes: 'rm_story.work_notes' };
  const refs = ['sprint', 'theme', 'product', 'project', 'enhancement'];
  window.g_ck = 'token';
  window.g_form = {
    getTableName: () => 'rm_story', getUniqueValue: () => '${num}_id', getViewName: () => 'scrum',
    getLabelOf: (f) => ({ theme: 'Theme', product: 'Product', project: 'Project', enhancement: 'Enhancement', work_notes: 'Work notes', description: 'Description' })[f] || f,
    getControl: (f) => plain[f] ? id(plain[f]) : (refs.includes(f) ? id('sys_display.rm_story.' + f) : null),
    getDisplayBox: (f) => refs.includes(f) ? id('sys_display.rm_story.' + f) : null,
    getValue: (f) => plain[f] ? (id(plain[f]) ? id(plain[f]).value : '') : (refs.includes(f) ? id('rm_story.' + f).value : ''),
    setValue: (f, v, d) => {
      if (plain[f]) { if (id(plain[f])) id(plain[f]).value = v; return; }
      if (refs.includes(f)) { id('rm_story.' + f).value = v; id('sys_display.rm_story.' + f).value = d || v; }
    }
  };
  const values = () => ({ state: g_form.getValue('state'), pts: g_form.getValue('story_points'), sprint: g_form.getValue('sprint'),
    theme: g_form.getValue('theme'), product: g_form.getValue('product'), project: g_form.getValue('project'),
    enhancement: g_form.getValue('enhancement'), work_notes: g_form.getValue('work_notes') });
  const save = () => fetch('/save/${num}', { method: 'POST', body: JSON.stringify(values()) });
  id('sysverb_update_and_stay').onclick = () => save().then(() => location.reload());
  id('sysverb_update').onclick = () => save().then(() => { ${opts.afterUpdate || "closePopup()"}; });
  id('sysverb_delete').onclick = () => { if (confirm('Delete this record?')) fetch('/delete/${num}').then(() => closePopup()); };
  function closePopup() { const m = window.parent.document.querySelector('.modal'); if (m) m.remove(); }
</script></body></html>`;
}

// ---- board --------------------------------------------------------------------------
function boardPage(db) {
  const card = (n, r) => `<li id="${n}_id" class="h-card vtb-card card-wrapper${r.hidden ? " ng-hide" : ""}" aria-label="${esc(r.sd)}"
    style="${r.hidden ? "display:none;" : ""}list-style:none;background:#fff;color:#333;margin:6px;padding:8px;font:14px Arial;overflow:hidden">
    <h3 class="sr-only" style="position:absolute;width:1px;height:1px;overflow:hidden">Card: ${esc(r.sd)}</h3>
    <div class="vtb-card-component-wrapper clearfix" style="float:left;width:100%">
      <div class="vtb-card-header-wrapper"><div class="sn-card-component sn-card-component_headline" style="font-weight:bold" title="${esc(r.sd)}" data-original-title="${esc(r.sd)}">${esc(r.sd)}</div></div>
      ${r.labels ? `<div class="sn-card-component sn-card-component_labels" style="display:flex;align-items:center">${r.labels.map(([n, bg, bd]) =>
        `<div class="sn-card-component-label sn-tooltip-basic" aria-label="${esc(n)}" data-original-title="${esc(n)}" style="width:10px;height:10px;border-radius:50%;margin-right:3px;border:1px solid;background-color: ${bg}; border-color: ${bd};"></div>`).join("")}</div>` : ""}
      <div class="sn-card-component sn-card-component_summary">${esc(r.desc !== undefined ? r.desc : `Description of ${r.sd}`)}</div>${r.checklist ? `
      <div class="sn-card-component sn-card-component_checklist"><div class="checklist-progress-indicator-row"><div class="checklist-text-value"><span class="icon icon-checkbox-checked"></span><span class="checklist-title">Checklist</span><span class="checklist-text-value ng-binding">${r.checklist[0]} of ${r.checklist[1]}</span></div><div class="progress"><div class="progress-bar" style="width:${Math.round(100 * r.checklist[0] / r.checklist[1])}%"></div></div></div></div>` : ""}
      <div class="sn-card-component sn-card-component_records"><div class="sn-widget"><ul class="sn-widget-list sn-widget-list-table" style="padding:0;margin:0">
        <li style="list-style:none"><span class="sn-widget-list-table-cell">Assigned to</span> <span class="sn-widget-list-table-cell">${r.assignee ? esc(USERS[r.assignee]) : "Kim K"}</span></li></ul></div></div>
      <div class="vtb-card-component-meta-wrapper" style="color:rgb(110,118,128);font-size:12px">
        <div class="sn-card-component sn-card-component_meta vtb-card-assignees-meta"><div class="avatar-xs avatar-container sn-card-component-avatar"><div class="avatar soloAvatar">${r.photo
          ? `<div class="sub-avatar" style="background-image:linear-gradient(135deg,#c96,#753)"></div>` : `<div class="sub-avatar"><span>${r.assignee ? USERS[r.assignee].split(" ").map((w) => w[0]).join("") : "KK"}</span></div>`}</div></div></div>
        <div class="sn-card-component sn-card-component_meta vtb-compact-sla-checklist">${r.checklist ? `<div class="vtb-checklist-compact"><span class="icon-checkbox-checked"></span><span class="ng-binding">${r.checklist[0]} of ${r.checklist[1]}</span></div>` : ""}</div>
        <div class="sn-card-component sn-card-component_meta vtb-card-component_meta_last" style="text-align:right">
          <a class="sn-card-component-detail open-record-button" style="display:block;width:100%;color:inherit" href="rm_story.do?sys_id=${n}_id">${n}</a>
          <sn-time-ago class="sn-card-component-time" style="display:block"><time><span>2mo ago</span></time></sn-time-ago>
        </div></div></div></li>`;
  const cell = (lane, swim) => `<li${db.noLaneIds ? "" : ` id="lane_${lane}"`} class="vtb-lane" style="list-style:none;width:320px;background:#9cc">
    <div class="card-draggable-area"><div class="lane-body-wrapper"><ul class="vtb-lane-body" style="padding:0;margin:0">
    ${Object.entries(db).filter(([, r]) => r.lane === lane && (!swim || r.swim === swim) && !r.deleted && !r.copyOf).map(([n, r]) => card(n, r)).join("")}</ul></div></div></li>`;
  // db.columns, db.swimlanes, db.boardCss, db.boardTools, db.formCss, db.formFields, db.asideInfo, db.activity, db.storyDesc, db.group: set by showcase/shoot.js (the README's
  // pictures); left out, the board is the plain one the tests use
  const columns = db.columns || [["A", "Draft"], ["B", "Ready"]];
  const inLane = (l) => Object.values(db).filter((r) => r && r.lane === l && !r.hidden && !r.deleted && !r.copyOf).length;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  /* avatar sizes as the board sets them: a fixed-size container around a fixed-size avatar */
  .sn-card-component_headline{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .avatar-xs.avatar-container{display:inline-block;width:30px;height:30px;padding:3px;box-sizing:border-box;vertical-align:middle}
  .avatar-xs .avatar{width:24px;height:24px;border-radius:50%;background:#456;color:#fff;display:flex;align-items:center;justify-content:center;overflow:hidden}
  .avatar-xs .sub-avatar{width:24px;height:24px;display:flex;align-items:center;justify-content:center;background-size:24px 24px;border-radius:50%}
  ${db.boardCss || ""}
</style></head><body style="margin:0;background:#2b4a55;font:14px Arial">
<div class="sn-vtb" style="position:absolute;inset:0">
  ${db.peopleChips ? `<div class="vtb-quick-panel-content">${db.peopleChips.map(([name, initials]) =>
    `<div class="vtb-filter-pill vtb-filter-pill_user" tabindex="0" style="display:inline-flex;align-items:center;gap:6px;margin:4px;padding:2px 10px 2px 3px;border:1px solid #c9d1d8;border-radius:16px;background:#fff">` +
    `<div data-original-title="${name}" class="vtb-filter-pill-wrapper sn-tooltip-basic" style="display:flex;align-items:center;gap:6px"><div class="vtb-filter-pill-decoration user-pill avatar-xs avatar-container" title="${name}">` +
    `<div class="avatar soloAvatar"><div class="sub-avatar"><span>${initials}</span></div></div></div><div class="vtb-filter-pill-label">${name}</div></div></div>`).join("")}</div>` : ""}
  ${db.boardTitle ? `<div class="board-header" style="background:#fff;padding:8px 10px"><h2 class="board-title" style="margin:0;font:400 19px Arial">${db.boardTitle}</h2><div class="sub" style="font-size:12px;color:#678">Guided Board</div>${db.boardTools || ""}</div>` : ""}
  <div class="v-lane-headers"><ul style="display:flex;gap:8px;padding:0;margin:6px 0">${columns.map(([l, t]) =>
    `<li id="lane_${l}" class="v-lane-header-item" style="list-style:none;width:320px"><header class="vtb-lane-header" style="background:#6aa;color:#fff;padding:10px;display:flex;gap:8px">
    <div class="vtb-lane-header-title"><label>${t}</label></div><span class="lane-count">${db.columns ? inLane(l) : 2}</span><span style="margin-left:auto">⋮</span></header></li>`).join("")}</ul></div>
  ${db.noSwimlanes ? `<ul class="vtb-lanes-sortable" style="display:flex;gap:8px;padding:0;margin:0">${columns.map(([l]) => cell(l)).join("")}</ul>` : `<ul class="swim-lanes" style="padding:0;margin:0">
    ${(db.swimlanes || ["BA 2026-10-05"]).map((name, k) => `<li id="swim_lane_${k + 1}" class="swim-lane-li" style="list-style:none"><div class="vtb-swim-lane-container">
      <div class="swim-lane-header" style="background:#bdd;padding:6px"><div class="title" style="display:flex;gap:8px"><div class="vtb-swimlane-header-title"><label>${name}</label></div><span>4</span></div></div>
      <div class="swim-lane-body"><ul class="vtb-lanes-sortable" style="display:flex;gap:8px;padding:0;margin:0">${columns.map(([l]) => cell(l, db.swimlanes && name)).join("")}</ul></div></div></li>`).join("")}
  </ul>`}
</div>
<script>
  window.NOW = { user_id: "U1" };   // signed in as Kim Kay
  // A minimal jQuery: handlers bound with .on() are kept per element, as jQuery does, so
  // $._data(el, 'events') and .triggerHandler() work like on the live board
  (function () { const store = new WeakMap();
    function $(el) { return {
      on(type, fn) { const ev = store.get(el) || {}; (ev[type] = ev[type] || []).push(fn); store.set(el, ev);
        el.addEventListener(type, (e) => fn({ type, target: e.target, currentTarget: el, originalEvent: e, preventDefault() { e.preventDefault(); }, stopPropagation() { e.stopPropagation(); } })); return this; },
      triggerHandler(type) { ((store.get(el) || {})[type] || []).forEach((fn) => fn({ type, target: el, currentTarget: el, preventDefault() {}, stopPropagation() {} })); } }; }
    $._data = (el) => store.get(el); $.Event = (type) => ({ type, preventDefault() {}, stopPropagation() {} });
    window.jQuery = $; })();
  window.quickViews = 0; window.formsOpened = 0;
  function openStory(n) {
    if (document.querySelector('.modal')) return;
    window.formsOpened++;
    const d = document.createElement('div');
    d.innerHTML = '<div class="sn-dialog-classic-form vtb-classic-form-modal modal in" tabindex="-1" style="position:fixed;inset:0;z-index:1060">' +
      '<div class="modal-dialog modal-lg" style="position:relative;width:900px;margin:30px auto 0"><div class="modal-content" style="background:#fff">' +
      '<div class="modal-body"><div id="classic_form_container"><iframe id="classic_iframe" src="/story/' + n + '" style="width:100%;height:560px;border:0"></iframe></div></div></div></div></div>';
    document.querySelector('.sn-vtb').appendChild(d.firstChild);
    // focus trap, as ServiceNow's popup has
    const m = document.querySelector('.modal');
    document.addEventListener('focusin', (e) => { if (document.querySelector('.modal') && !m.contains(e.target)) m.focus(); });
  }
  // The board's own card view (its "default view"), as captured from the live board: header with the
  // STRY link, title, description, the activity stream (work notes and field changes mixed) and the
  // side panel. Opened on a card click only when a test sets window.cardDetailsOn.
  function openCardDetails(n, title) {
    if (document.querySelector('.vtb-card-details-modal')) return;
    const note = (who, when, text) => '<li class="h-card h-card_md h-card_comments"><div role="group" aria-label="Stream Entry ' + who + ' ' + when + '">' +
      '<div class="sn-card-component sn-card-component_first sn-card-component_meta"><span class="sn-card-component-createdby">' + who + '</span></div>' +
      '<div class="sn-card-component sn-card-component_first sn-card-component_meta"><span class="sn-card-component-time"><span>Work notes</span><div class="date-calendar">' + when + '</div></span></div>' +
      '<div class="sn-card-component sn-card-component_summary"><span class="sn-widget-textblock-body">' + text + '</span></div><div class="sn-card-component_accent-bar"></div></div></li>';
    const change = (who, when, rows) => '<li class="h-card h-card_md h-card_comments"><div role="group" aria-label="Stream Entry ' + who + ' ' + when + '">' +
      '<div class="sn-card-component sn-card-component_first sn-card-component_meta"><span class="sn-card-component-createdby">' + who + '</span></div>' +
      '<div class="sn-card-component sn-card-component_first sn-card-component_meta"><span class="sn-card-component-time"><span>Field changes</span><div class="date-calendar">' + when + '</div></span></div>' +
      '<div class="sn-card-component sn-card-component_records"><div class="sn-widget"><ul class="sn-widget-list sn-widget-list-table">' +
      rows.map(([f, v]) => '<li><span class="sn-widget-list-table-cell">' + f + '</span><span class="sn-widget-list-table-cell"><span class="sn-stream-bound-value">' + v + '</span></span></li>').join('') +
      '</ul></div></div><div class="sn-card-component_accent-bar"></div></div></li>';
    const d = document.createElement('div');
    d.innerHTML = '<div class="vtb-card-details-modal modal in" role="dialog" name="vtb_card_details" aria-label="Card details: ' + title + '" style="position:fixed;inset:0;z-index:1050;overflow:auto">' +
      '<div class="vtb-card-details modal-dialog modal-lg card-modal card-details" style="width:900px;margin:30px auto"><div class="modal-content" style="background:#fff;display:block">' +
      '<header class="modal-header" style="padding:12px 16px;border-bottom:1px solid #ddd"><button class="btn btn-icon close icon-cross" style="float:right" aria-label="Close">×</button>' +
      '<div class="btn-group vtb-card-details-swap-btn-group" style="float:right"><button class="btn btn-default icon-chevron-up"></button><button class="btn btn-default icon-chevron-down"></button></div>' +
      '<h4 class="modal-title"><a>' + n + '</a></h4></header>' +
      '<div class="modal-body clearfix" style="display:flex"><div class="sn-stream-wrapper" style="flex:1;padding:12px 16px">' +
      '<div class="vtb-card-details-title"><form><label>' + title + '</label></form></div>' +
      '<div class="vtb-card-details-description"><div class="sn-focus-textarea-value"><span>${db.descCut ? db.storyDesc.slice(0, db.descCut) + "..." : db.storyDesc || "What this story is for."}</span></div>${db.descCut ? '<div class="sn-focus-textarea-toggle"><a class="btn-link" onclick="this.closest(&quot;.vtb-card-details-description&quot;).querySelector(&quot;.sn-focus-textarea-value > span&quot;).innerHTML = window.descWhole; this.textContent = &quot;Show less&quot;">Show more...</a></div>' : ""}</div>' +
      '<div class="vtb-card-details-stream"><div class="sn-stream"><div class="record-inputs"><form><div class="comment-box container-fluid">' +
      '<div class="form-group"><div><div class="sn-stream-textarea-container"><textarea id="activity-stream-textarea" aria-label="Work notes (Internal Only)" style="width:100%"></textarea></div></div></div>' +
      '<div class="sn-controls"><div><span class="pull-right" style="float:right"><button class="btn btn-default activity-submit">Post</button></span></div></div></div></form></div><div class="record-inputs-pad"></div>' +
      '<div><div><ul class="h-card-wrapper activities-form">' +
      (${JSON.stringify(db.activity || null)} || [
      ['note', 'Kim Kay', '12-17-2026 14:30:04', 'Met with stakeholders, got sign-off'],
      ['change', 'Kim Kay', '12-14-2026 09:00:00', [['Sprint', 'BA 2026-12-14'], ['State', 'Work in progress']]],
      ['note', 'Ann Lee', '12-01-2026 10:00:00', 'Waiting on the vendor quote'],
      ['change', 'Kim Kay', '11-30-2026 08:00:00', [['Sprint', 'BA 2026-11-30']]],
      ['change', 'Kim Kay', '11-02-2026 08:00:00', [['Assigned to', 'Kim Kay'], ['State', 'Ready'], ['Short description', title]]]
      ]).map(([k, ...e]) => (k === 'note' ? note : change)(...e)).join('') +
      '</ul><div></div></div></div></div></div></div>' +
      '<div class="sn-aside-wrapper" style="width:320px;border-left:1px solid #ddd"><div class="sn-navhub">' +
      '<button id="info-view" class="btn btn-icon icon-info sn-navhub-btn state-active" aria-label="Details">i</button>' +
      '<button id="assignees-view" class="btn btn-icon icon-user sn-navhub-btn" aria-label="Assignees">👤</button>' +
      '<button id="labels-view" class="btn btn-icon icon-label sn-navhub-btn" aria-label="Labels">🏷</button>' +
      '<button id="attachments-view" class="btn btn-icon icon-paperclip sn-navhub-btn" aria-label="Attachments">📎</button>' +
      '<button id="checklist-view" class="btn btn-icon icon-checkbox-checked sn-navhub-btn" aria-label="Checklist">☑</button></div><div class="aside-content"><div class="aside-info">${db.asideInfo || "Details"}</div></div></div>' +
      '</div></div></div></div>';
    document.querySelector('.sn-vtb').appendChild(d.firstChild);
    // the side panel's tabs, as on the live board: the Checklist tab shows "Add Item", which turns
    // into an input when clicked
    const m = document.querySelector('.vtb-card-details-modal');
    m.querySelectorAll('.sn-navhub-btn').forEach((b) => b.addEventListener('click', () => {
      m.querySelectorAll('.sn-navhub-btn').forEach((x) => x.classList.toggle('state-active', x === b));
      window.asideViews = (window.asideViews || []).concat(b.id);
      if (b.id === 'labels-view') {
        // the board's labels panel, as captured: one row per board label with its switch
        const card = document.getElementById(n + '_id');
        const on = new Set([...(card ? card.querySelectorAll('.sn-card-component-label') : [])].map((e) => (e.getAttribute('aria-label') || '').trim()));
        const all = [['Urgent', 'rgb(39, 142, 252)'], ['Ops review', 'rgb(76, 175, 80)'], ['Idea', 'rgb(255, 152, 0)']];
        m.querySelector('.aside-content').innerHTML = '<div class="aside-labels"><ul class="vtb-card-label-list">' + all.map(([nm, c], i) =>
          '<li id="vtb-label-L' + i + '" role="group"><div class="sn-widget-list-content"><div class="vtb-filter-pill-decoration label-pill" style="background-color:' + c + '"></div></div>' +
          '<div class="sn-widget-list-content vtb-label-text"><form><label>' + nm + '</label></form></div>' +
          '<div class="sn-widget-list-content"><span class="input-switch"><input type="checkbox" aria-label="' + nm + ' label active"' + (on.has(nm) ? ' checked' : '') + '><label class="switch"></label></span></div></li>').join('') + '</ul></div>';
        m.querySelectorAll('.aside-labels input[type=checkbox]').forEach((cb) => cb.addEventListener('change', () => {
          window.labelUpdates = (window.labelUpdates || []).concat({ name: cb.getAttribute('aria-label').replace(' label active', ''), active: cb.checked }); }));
        return;
      }
      if (b.id === 'attachments-view') {   // the board's own upload: a hidden file input
        m.querySelector('.aside-content').innerHTML = '<div class="aside-attachments"><div class="btn" id="details-add-attachment">Add attachment</div><input class="attach-file" type="file" multiple style="display:none"></div>';
        m.querySelector('input.attach-file').addEventListener('change', (e) => fetch('/mock_upload/' + n, { method: 'POST', body: JSON.stringify([...e.target.files].map((f) => [f.name, f.size])) }));
        return;
      }
      m.querySelector('.aside-content').innerHTML = b.id === 'checklist-view' ?
        '<div class="aside-checklist"><div class="sn-aside-body"><section class="checklist"><div class="checklist-item add-item"><div class="text-contain add-item-input-container" style="display:none">' +
        '<input class="form-control checklist_item_name" aria-label="Add Item Input"></div><div class="text-contain add-item-placeholder"><span class="checkbox-label checklist-item-span" role="button">Add Item</span></div></div></section></div></div>' :
        '<div class="aside-info">Details</div>';
      const ph = m.querySelector('.add-item-placeholder');
      if (ph) ph.addEventListener('click', () => { ph.style.display = 'none'; m.querySelector('.add-item-input-container').style.display = ''; m.querySelector('input.checklist_item_name').focus(); });
    }));
  }
  window.openCardDetails = openCardDetails;
  document.querySelectorAll('li.vtb-card').forEach((c) => jQuery(c).on('click', () => { window.quickViews++;
    if (window.cardDetailsOn) openCardDetails(c.id.replace('_id', ''), c.getAttribute('aria-label') || ''); }));
  document.querySelectorAll('a.open-record-button').forEach((a) => jQuery(a).on('click', (e) => {
    if (e.originalEvent && !e.originalEvent.isTrusted) return;   // a simulated click doesn't open the form
    e.preventDefault(); e.stopPropagation(); openStory(a.textContent.trim()); }));
</script></body></html>`;
}

const topPage = `<!doctype html><html><body style="margin:0;background:#032d42">
<div style="height:50px;color:#fff;padding:14px;font:18px Arial">ServiceNow (mock)</div>
<iframe id="gsft_main" src="/$vtb.do" style="width:100%;height:calc(100vh - 50px);border:0"></iframe></body></html>`;

// ServiceNow's attachments page. On its own it has no story; its saveAttachment opens the window, with the same ids
const attachmentPage = `<!doctype html><html><body style="background:#fff"><div id="attachment_list">There are no attachments</div><script>
  function saveAttachment(table, id) {
    setTimeout(async () => {
      const m = document.createElement("div"); m.id = "attachment"; m.className = "modal in"; m.dataset.target = table + "/" + id;
      m.style.cssText = "position:fixed;top:20px;left:30%;width:500px;background:#fff";
      m.innerHTML = '<button id="attachment_closemodal">Close</button><div id="attachment_list"></div><input type="file" id="attachFile" multiple>';
      document.body.append(m);
      const list = async () => { document.getElementById("attachment_list").textContent = (await (await fetch("/mock_files?id=" + id)).json()).result.join(); };
      m.querySelector("#attachment_closemodal").onclick = () => m.remove();
      m.querySelector("#attachment_closemodal").focus();
      document.onkeydown = (e) => { if (e.key === "Escape") m.remove(); };
      m.querySelector("#attachFile").onchange = async (e) => { await fetch("/mock_upload/" + id.replace("_id", ""), { method: "POST", body: JSON.stringify([...e.target.files].map((f) => [f.name, f.size])) }); list(); };
      list();
    }, 200);
  }
</script></body></html>`;

// ---- API + routes ---------------------------------------------------------------------
function attach(page, db, log) {
  let next = 9000;
  const allField = (v, d) => ({ value: v ?? "", display_value: d ?? v ?? "" });
  // fields saved here are kept in uv, and read back as saved
  const saved = (r) => (r.uv ? { ...r, ...Object.fromEntries(["theme", "product", "enhancement"].filter((f) => f in r.uv).map((f) => [f, r.uv[f].v])) } : r);
  const row = (n, r0, r = saved(r0)) => ({
    sys_id: allField(`${n}_id`), number: allField(n), story_points: allField(r.pts),
    state: allField(r.state, ([...STATES, ["7", "Cancelled"]].find(([v]) => v === r.state) || [])[1]),
    theme: allField(r.theme, THEMES[r.theme]), product: allField(r.product, PRODUCTS[r.product]), project: allField(r.project, (PROJECTS[r.project] || {}).number),
    "project.short_description": allField((PROJECTS[r.project] || {}).short_description || ""), "project.sys_class_name": allField(r.project ? "pm_project" : ""),
    "project.status": allField((PROJECTS[r.project] || {}).status ? "green" : "", (PROJECTS[r.project] || {}).status || ""),
    enhancement: allField(r.enhancement, (ENHANCEMENTS[r.enhancement] || {}).number),
    "enhancement.short_description": allField((ENHANCEMENTS[r.enhancement] || {}).short_description || ""),
    sprint: r.uv && r.uv.sprint ? allField(r.uv.sprint.v, r.uv.sprint.d) : allField(r.sprint || "", (SPRINTS[r.sprint] || {}).short_description || ""),   // as saved, like the real one
    sys_created_on: allField(new Date(Date.now() - (r.createdDays || 30) * 864e5).toISOString().slice(0, 19).replace("T", " ")),
    sys_updated_on: allField(new Date(Date.now() - (r.updatedDays || 1) * 864e5).toISOString().slice(0, 19).replace("T", " ")),
    assigned_to: allField(r.assignee || "U1", USERS[r.assignee] || "Kim Kay"),
    blocked: allField(String(!!r.blocked)), blocked_reason: allField(typeof r.blocked === "string" ? r.blocked : ""),
    epic: allField(r.epic || "", r.epic ? "Payments epic" : ""), "epic.number": allField((EPICS[r.epic] || {}).number)
  });
  const flat = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.value]));
  return page.context().route(`${HOST}/**`, async (route) => {
    const req = route.request(), u = new URL(req.url()), p = decodeURIComponent(u.pathname);
    const json = (result, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(status === 200 ? { result } : { error: { message: "No Record found" } }) });
    const html = (body) => route.fulfill({ contentType: "text/html", body });
    if (p === "/top" || p.startsWith("/now/nav/ui/classic/params/target/")) return html(topPage);
    if (p === "/$vtb.do") return html(boardPage(db));
    if (p === "/attachment.do") return html(attachmentPage);
    if (p === "/mock_files") { const n = u.searchParams.get("id").replace("_id", ""); return json(((db[n] || {}).files || []).map(([name]) => name)); }
    if (p.startsWith("/story/")) { const n = p.split("/").pop(); return html(storyPage(n, db[n], { css: db.formCss, fields: db.formFields, afterUpdate: db[n].copyOf ? `location.href='/story/${db[n].copyOf}'` : "closePopup()" })); }
    if (p === "/rm_story.do" && req.method() === "GET") { const n = u.searchParams.get("sys_id").replace("_id", ""); return html(storyPage(n, db[n], { css: db.formCss, fields: db.formFields })); }
    if (p.startsWith("/copy/")) {
      const orig = p.split("/").pop(), num = `STRY000${next++}`;
      db[num] = { ...db[orig], sd: `Copy of ${db[orig].sd}`, copyOf: orig };
      log.copies.push(num);
      return html(storyPage(num, db[num], { css: db.formCss, fields: db.formFields, afterUpdate: `location.href='/story/${orig}'` }));
    }
    if (p.startsWith("/save/")) {
      const n = p.split("/").pop(), v = JSON.parse(req.postData() || "{}");
      Object.assign(db[n], { state: v.state, pts: v.pts, sprint: v.sprint, theme: v.theme, product: v.product, project: v.project, enhancement: v.enhancement });
      if (v.work_notes) (db[n].notes = db[n].notes || []).push(v.work_notes);
      return route.fulfill({ body: "ok" });
    }
    if (p.startsWith("/delete/")) { db[p.split("/").pop()].deleted = true; return route.fulfill({ body: "ok" }); }
    // Table API
    const ago = (d) => new Date(Date.now() - d * 864e5).toISOString().slice(0, 19).replace("T", " ");
    if (p.startsWith("/mock_upload/")) { const n = p.split("/").pop(); (db[n].files = db[n].files || []).push(...JSON.parse(req.postData())); return json({}); }
    // The form's reference field service: with nothing typed, the user's recent selections
    if (p === "/xmlhttp.do") {
      const f = new URLSearchParams(req.postData()).get("sysparm_name").replace("rm_story.", "");
      (log.recents = log.recents || []).push(f);
      return route.fulfill({ status: 200, contentType: "text/xml", body: `<xml>${((db.recents || {})[f] || []).map((id) => `<recent label="x" name="${id}"/>`).join("")}</xml>` });
    }
    if (p === "/api/now/table/sys_user_grmember") {
      (log.members = log.members || []).push(u.searchParams.get("sysparm_query"));
      return json((db.members || []).map(([user, name]) => ({ user, "user.name": name })));
    }
    if (db.rows && /^sys_idIN/.test(u.searchParams.get("sysparm_query") || "") && db.rows[p.split("/").pop()]) {
      const ids = u.searchParams.get("sysparm_query").slice(8).split(",");
      return json(db.rows[p.split("/").pop()].filter((x) => ids.includes(x.sys_id)));
    }
    if (p === "/api/now/table/rm_story" && /^assignment_group=\w+\^\w+ISNOTEMPTY/.test(u.searchParams.get("sysparm_query") || "")) {
      const f = u.searchParams.get("sysparm_fields");
      return json(((db.used || {})[f] || []).map((id) => ({ [f]: id })));
    }
    // Plan the sprint: one person's stories (or everyone's) of these sprints, also those with no card (lane "Z").
    // db.planReadFails: refused; db.aheadFails: only for the next sprint
    const own = p === "/api/now/table/rm_story" && req.method() === "GET" && /^sprintIN([^^]*)(?:\^assigned_to=(\w+))?\^ORDERBYglobal_rank$/.exec(u.searchParams.get("sysparm_query") || "");
    if (own) {
      (log.ownReads = log.ownReads || []).push(own[1]);
      if (db.planReadFails || (db.aheadFails && own[1] === "S2")) return json(null, 403);
      return json(Object.entries(db).filter(([, r]) => !r.deleted).map(([n, r]) => ({ ...row(n, r), short_description: allField(r.sd) }))
        .filter((r) => own[1].split(",").includes(r.sprint.value) && (!own[2] || r.assigned_to.value === own[2])));
    }
    if (p === "/api/now/table/rm_story" && req.method() === "GET" && /^sys_idIN/.test(u.searchParams.get("sysparm_query") || "")) {
      if (u.searchParams.get("sysparm_fields") === "sys_id,description") {   // the description line (Circles)
        const want = u.searchParams.get("sysparm_query").replace("sys_idIN", "").split(",");
        (log.cardDescs = log.cardDescs || []).push(want.join(","));
        return json(want.map((id) => ({ sys_id: id, description: (db[id.replace("_id", "")] || {}).desc || "" })));
      }
      // the latest work notes for the cards: each story's Work notes field, as its display value
      const ids = u.searchParams.get("sysparm_query").replace("sys_idIN", "").split(",");
      log.noteTexts.push(ids.join(","));
      return json(ids.map((id) => { const r = db[id.replace("_id", "")]; if (!r) return null;
        const j = r.journal, who = (j && j.by) || (USERS[r.assignee] || "Kim Kay");
        return { sys_id: id, work_notes: j ? `${ago(j.daysAgo)} - ${who} (Work notes (Internal Only))\n${j.text || "Met with stakeholders, got sign-off"}\n\n${ago(j.daysAgo + 3)} - ${who} (Work notes (Internal Only))\nAn older note\n\n` : "" }; }).filter(Boolean));
    }
    // The card view's story details: the state's choices, the reference fields' tables, people search
    if (p === "/api/now/ui/meta/rm_story") {
      (log.choices = log.choices || []).push(p);
      return json({ columns: { state: { choices: [...STATES, ["7", "Cancelled"]].map(([value, label], i) => ({ value, label, sequence: i })) } } });
    }
    // sys_choice can't be queried by ordinary users: refused, and ServiceNow then shows messages on the next page
    if (p === "/api/now/table/sys_choice") {
      (log.sysChoice = log.sysChoice || []).push(u.searchParams.get("sysparm_query"));
      return route.fulfill({ status: 403, contentType: "application/json", body: '{"error":{"message":"Insufficient rights to query records"}}' });
    }
    // The story form's related lists: scrum tasks, prerequisite / dependent stories, tests
    // (db.<n>.tasks / prereqs / dependents / tests: [number, short description, state, assignee]);
    // db.testsDenied: the tests list refused
    if (["/api/now/table/rm_scrum_task", "/api/now/table/m2m_story_dependencies", "/api/now/table/sn_test_management_m2m_task_test"].includes(p)) {
      const table = p.split("/").pop(), q = u.searchParams.get("sysparm_query") || "";
      (log.relLists = log.relLists || []).push({ table, q, fields: u.searchParams.get("sysparm_fields") });
      if (table === "sn_test_management_m2m_task_test" && db.testsDenied) return route.fulfill({ status: 403, contentType: "application/json", body: '{"error":{"message":"denied"}}' });
      const [, link, id] = /^(\w+)=(\w+)/.exec(q) || [];
      const r = db[(id || "").replace("_id", "")] || {};
      const src = table === "rm_scrum_task" ? r.tasks : table === "sn_test_management_m2m_task_test" ? r.tests : link === "dependent_story" ? r.prereqs : r.dependents;
      const ref = table === "rm_scrum_task" ? "" : table === "sn_test_management_m2m_task_test" ? "test" : link === "dependent_story" ? "prerequisite_story" : "dependent_story";
      const pre = ref ? ref + "." : "";
      return json((src || []).map(([num, sd, state, who], i) => ({ ...(ref ? { [ref]: allField(`${num}_id`, num) } : { sys_id: allField(`${num}_id`) }),
        [pre + "number"]: allField(num), [pre + "short_description"]: allField(sd), [pre + "state"]: allField("x", state), [pre + "assigned_to"]: allField(who ? "U" : "", who),
        [pre + "sys_created_on"]: allField(ago(10 + i)) })));
    }
    if (p === "/api/now/table/sys_dictionary") {
      (log.dictionary = log.dictionary || []).push(u.searchParams.get("sysparm_query"));
      if (db.dictionaryDenied) return route.fulfill({ status: 403, contentType: "application/json", body: '{"error":{"message":"denied"}}' });
      return json([{ name: "task", element: "assigned_to", reference: "sys_user" }, { name: "rm_story", element: "theme", reference: "scrum_theme_x" }]);
    }
    if (p === "/api/now/table/sys_user") {
      const q = u.searchParams.get("sysparm_query") || ""; (log.searches = log.searches || []).push({ table: "sys_user", q });
      const t = ((/nameLIKE([^^]*)/.exec(q)) || [])[1] || "";
      return json([["U1", "Kim Kay"], ["U2", "Ann Lee"], ["U7", "Rob Briggs"]].filter(([, nm]) => nm.toLowerCase().includes(t.toLowerCase())).map(([sys_id, name]) => ({ sys_id, name })));
    }
    if (["/api/now/table/pm_project_task", "/api/now/table/cmdb_model"].includes(p)) {
      const table = p.split("/").pop(); (log.searches = log.searches || []).push({ table, q: u.searchParams.get("sysparm_query") || "", fields: u.searchParams.get("sysparm_fields") });
      // db.likeBlocked: "contains" conditions match nothing (query ACLs), keyword search still works
      if (db.likeBlocked && /LIKE/.test(u.searchParams.get("sysparm_query") || "")) return json([]);
      const cls = (/sys_class_name(!?=)cmdb_application_product_model/.exec(u.searchParams.get("sysparm_query") || "") || [])[1];
      if (db.models && cls) return json(db.models[cls === "=" ? 0 : 1]);
      return json(table === "cmdb_model" ? [{ sys_id: "M1", name: "Facilities app" }] : [{ sys_id: "PH1", number: "PRJTASK0001", short_description: "Executing" }]);
    }
    // Enhancements and epics: number, short description, whole number or keyword (whole words only)
    if (["/api/now/table/rm_enhancement", "/api/now/table/rm_epic"].includes(p)) {
      const table = p.split("/").pop(), q = u.searchParams.get("sysparm_query") || "";
      (log.searches = log.searches || []).push({ table, q });
      const rows = Object.entries(table === "rm_epic" ? EPICS : ENHANCEMENTS).map(([sys_id, r]) => ({ sys_id, ...r }));
      const like = (/numberLIKE([^^]*)/.exec(q) || [])[1], eq = (/number=([^^]*)/.exec(q) || [])[1], kw = (/123TEXTQUERY321=([^^]*)/.exec(q) || [])[1];
      if (like !== undefined) return json(db.likeBlocked ? [] : rows.filter((r) => `${r.number} ${r.short_description}`.toLowerCase().includes(like.toLowerCase())));
      if (eq !== undefined) return json(rows.filter((r) => r.number === eq));
      if (kw !== undefined) return json(rows.filter((r) => `${r.number} ${r.short_description}`.toLowerCase().split(" ").includes(kw.toLowerCase())));
      return json(rows.slice(0, 1));
    }
    if (p === "/api/now/table/scrum_theme") {
      (log.searches = log.searches || []).push({ table: "scrum_theme", q: u.searchParams.get("sysparm_query") || "" });
      return json([{ sys_id: "T1", number: "THM001", short_description: "Theme one" }]);
    }
    if (p === "/api/now/table/scrum_theme_x") {
      (log.searches = log.searches || []).push({ table: "scrum_theme_x", q: u.searchParams.get("sysparm_query") });
      return json([{ sys_id: "T1", number: "THM001", short_description: "Theme one" }]);
    }
    if (p === "/api/now/table/sys_audit") {   // state changes (days in this step); refused when db.auditDenied
      log.audit.push(u.searchParams.get("sysparm_query") || "");
      if (db.auditDenied) return route.fulfill({ status: 403, contentType: "application/json", body: '{"error":{"message":"denied"}}' });
      const ids = (((/documentkeyIN([^^]*)/.exec(u.searchParams.get("sysparm_query") || "")) || [])[1] || "").split(",");
      return json(ids.flatMap((id) => { const r = db[id.replace("_id", "")]; return r && r.stepDays !== undefined ? [{ documentkey: id, sys_created_on: ago(r.stepDays) }, { documentkey: id, sys_created_on: ago(r.stepDays + 9) }] : []; }));
    }
    // The record history (what the form's activity stream shows): one set per story with history
    // (db.<n>.noHistory: none kept yet), and its state lines; refused when db.historyDenied
    if (p === "/api/now/table/sys_history_set" || p === "/api/now/table/sys_history_line") {
      const q = u.searchParams.get("sysparm_query") || "";
      (log.history = log.history || []).push(p.split("/").pop() + ":" + q);
      if (db.historyDenied) return route.fulfill({ status: 403, contentType: "application/json", body: '{"error":{"message":"denied"}}' });
      if (p.endsWith("sys_history_set")) {
        const ids = (((/idIN([^^]*)/.exec(q)) || [])[1] || "").split(",");
        // as the live instance does: the story's id comes back as a link object unless links are excluded
        const linked = u.searchParams.get("sysparm_exclude_reference_link") !== "true";
        return json(ids.filter((id) => { const r = db[id.replace("_id", "")]; return r && !r.noHistory; })
          .map((id) => ({ sys_id: "set_" + id.replace("_id", ""), id: linked ? { link: "https://x/api/now/table/rm_story/" + id, value: id } : id })));
      }
      const sets = (((/setIN([^^]*)/.exec(q)) || [])[1] || "").split(",");
      if (/field=sprint/.test(q)) return json(sets.flatMap((sid) => ((db[sid.replace("set_", "")] || {}).sprints || []).map((x) => ({ new: x }))));   // the sprints it was planned in
      return json(sets.flatMap((sid) => { const r = db[sid.replace("set_", "")]; return r && r.stepDays !== undefined && /field=state/.test(q) ?
        [{ set: sid, update_time: ago(r.stepDays) }, { set: sid, update_time: ago(r.stepDays + 9) }] : []; }));
    }
    // The Summary tab's progress: points and stories by state (db.progress: query -> [state, stories,
    // points]) and the open stories' sprints and points (db.openStories: query -> rows); db.progressDenied
    if (p === "/api/now/stats/rm_story") {
      const q = u.searchParams.get("sysparm_query"); (log.progress = log.progress || []).push(q);
      if (db.progressDenied) return route.fulfill({ status: 403, contentType: "application/json", body: '{"error":{"message":"denied"}}' });
      return json(((db.progress || {})[q] || []).map(([state, n, pts]) => ({ stats: { count: String(n), sum: { story_points: String(pts) } }, groupby_fields: [{ field: "state", value: "x", display_value: state }] })));
    }
    if (p === "/api/now/table/rm_story" && /\^active=true$/.test(u.searchParams.get("sysparm_query") || "")) {
      return json(((db.openStories || {})[u.searchParams.get("sysparm_query").replace("^active=true", "")] || []).map(([sprint, pts]) => ({ sprint, story_points: pts,
        "sprint.short_description": (SPRINTS[sprint] || {}).short_description || "", "sprint.end_date": (SPRINTS[sprint] || {}).start_date || "" })));
    }
    // Related stories (the card view's Related tab): other stories under the same enhancement or
    // epic, newest first, with the total in X-Total-Count
    if (p === "/api/now/table/rm_story" && req.method() === "GET" && /(^|\^)(enhancement|epic)=/.test(u.searchParams.get("sysparm_query") || "")) {
      const q = u.searchParams.get("sysparm_query");
      (log.related = log.related || []).push({ query: q, fields: u.searchParams.get("sysparm_fields"), limit: u.searchParams.get("sysparm_limit") });
      const self = ((/sys_id!=(\w+)/.exec(q)) || [])[1];
      const all = [
        ...Object.entries(db).filter(([n, r]) => r.enhancement === "E1" && `${n}_id` !== self).map(([n, r], i) => ({ n, sd: r.sd, state: (STATES.find(([v]) => v === r.state) || [])[1], who: USERS[r.assignee] || "Kim Kay", days: 3 + i })),
        ...Array.from({ length: 12 }, (_, i) => ({ n: `STRY00009${String(i).padStart(2, "0")}`, sd: `Earlier story ${i + 1}`, state: i % 3 ? "Complete" : "Draft", who: i % 2 ? "" : "Ann Lee", days: 40 + i * 9 }))
      ].sort((a, b) => a.days - b.days);
      const lim = Number(u.searchParams.get("sysparm_limit")) || 10;
      return route.fulfill({ status: 200, contentType: "application/json", headers: { "X-Total-Count": String(all.length) },
        body: JSON.stringify({ result: all.slice(0, lim).map((s) => ({ sys_id: allField(s.n + "_id"), number: allField(s.n), short_description: allField(s.sd),
          state: allField("x", s.state), assigned_to: allField(s.who ? "U" : "", s.who), sys_created_on: allField(ago(s.days), "display " + s.days) })) }) });
    }
    // The planning queue runs Copy Story itself: a form POST whose answer is a page either way. The copy is a
    // Draft without the work notes, and is only seen in the list of the user's own new stories.
    // db.createDenied: no copy; db.copyDrop: the copy is made, but the connection drops
    if (p === "/rm_story.do" && req.method() === "POST") {
      const f = new URLSearchParams(req.postData() || ""), n = (f.get("sys_uniqueValue") || "").replace("_id", "");
      (log.copies = log.copies || []).push({ n, action: f.get("sys_action"), ck: f.get("sysparm_ck") });
      if (!db.createDenied && db[n]) {
        const num = `STRY000${next++}`, was = db[n];
        db[num] = { ...was, sd: `Copy of ${(was.uv && was.uv.short_description && was.uv.short_description.v) || was.sd}`, state: STATES[0][0], uv: {}, notes: [], mod: 0, hidden: true, copyOf: n };
        (log.creates = log.creates || []).push({ num, n });
      }
      if (db.copyDrop) return route.abort();
      return route.fulfill({ status: 200, contentType: "text/html", body: "<html></html>" });
    }
    if (p === "/api/now/table/rm_story" && req.method() === "GET" && /^sys_created_by=/.test(u.searchParams.get("sysparm_query") || ""))
      return json((log.creates || []).map(({ num }) => ({ sys_id: `${num}_id`, number: num, short_description: db[num].sd })).reverse());
    if (p === "/api/now/table/rm_story" && req.method() === "GET") {
      const nums = (u.searchParams.get("sysparm_query") || "").replace("numberIN", "").split(",");
      // db.dropFields: fields the instance doesn't return (renamed, removed, or no access); db.moreFields: empty ones it does
      return json(nums.filter((n) => db[n] && !db[n].deleted).map((n) => { const r = row(n, db[n]); for (const f of db.moreFields || []) r[f] = allField(((db[n].uv || {})[f] || {}).v || ""); for (const f of db.dropFields || []) delete r[f]; return r; }));
    }
    if (p.startsWith("/api/now/table/rm_story/")) {
      const n = p.split("/").pop().replace("_id", "");
      if (!db[n] || db[n].deleted) return json(null, 404);
      if (req.method() === "PATCH") {
        const body = JSON.parse(req.postData() || "{}");
        if (db.patchDenied === true || db.patchDenied === n || (db.patchDenied === "copy" && db[n].copyOf)) return route.fulfill({ status: 403, contentType: "application/json", body: '{"error":{"message":"denied"}}' });
        log.patches.push({ n, body });
        // db.patchDrop: saved, but the connection drops (once); db.keeps: fields a rule quietly leaves as they were
        const drop = db.patchDrop; if (drop) db.patchDrop = false;
        for (const f of db.keeps || []) delete body[f];
        db[n].mod = (db[n].mod || 0) + 1;
        if (body.story_points !== undefined) db[n].pts = body.story_points;
        const names = { U1: "Kim Kay", U2: "Ann Lee", U7: "Rob Briggs" };
        for (const [k, v] of Object.entries(body)) if (!["story_points", "work_notes"].includes(k))
          (db[n].uv = db[n].uv || {})[k] = { v, d: k === "state" ? ((STATES.find(([x]) => x === v) || [])[1] || v) : k === "assigned_to" ? names[v] || "" : v };
        if (body.work_notes) {
          (db[n].notes = db[n].notes || []).push(body.work_notes);
          db[n].journal = { count: ((db[n].journal || {}).count || 0) + 1, daysAgo: 0, text: body.work_notes, by: "Kim Kay" };
        }
        if (drop) return route.abort();
        // the answer is the whole story, as it is now
        const now = db[n], uv = Object.fromEntries(Object.entries(now.uv || {}).map(([k, w]) => [k, w.v]));
        return json({ ...flat(row(n, now)), short_description: now.sd, acceptance_criteria: now.ac || "", assigned_to: now.assignee || "U1", work_notes: "", ...uv });
      }
      if (/(^|,)acceptance_criteria(,|$)/.test(u.searchParams.get("sysparm_fields") || "")) {   // the card view's story details
        (log.details = log.details || []).push(n);
        const r = db[n], uv = r.uv || {}, e = ENHANCEMENTS[r.enhancement], pr = PROJECTS[r.project];
        const pick = (f, v, dsp) => (f in uv ? allField(uv[f].v, uv[f].d) : allField(v, dsp));
        const users = USERS, who = r.assignee || "U1";
        const ep = EPICS[(uv.epic || {}).v || r.epic], en = ENHANCEMENTS[(uv.enhancement || {}).v || r.enhancement];
        const linked = (f, x, more = {}) => (x ? Object.fromEntries(Object.entries({ number: x.number, short_description: x.short_description, ...more }).map(([k, v]) => [`${f}.${k}`, allField(v)])) : {});
        return json({ ...linked("enhancement", en, { state: "Work in Progress", assigned_to: "Dana Ortiz", description: "Match the ledgers every night" }),
          ...linked("epic", ep, { state: "Draft" }), ...linked("project", pr, { state: pr && pr.state, project_manager: pr && pr.manager }),
          ...(r.epic !== undefined ? { epic: pick("epic", r.epic, ep && ep.short_description) } : {}), state: pick("state", r.state, (STATES.find(([v]) => v === (uv.state ? uv.state.v : r.state)) || [])[1]), story_points: pick("story_points", r.pts, r.pts),
          sprint: pick("sprint", r.sprint, (SPRINTS[r.sprint] || {}).short_description), release: pick("release", "", ""),
          assigned_to: pick("assigned_to", who, users[who]), assignment_group: pick("assignment_group", "G1", db.group || "Business Applications"), opened_by: allField("U2", "Ann Lee"),
          enhancement: pick("enhancement", r.enhancement, e && e.number), project: pick("project", r.project, pr && pr.short_description), project_phase: pick("project_phase", r.phase ? "PH1" : "", r.phase || ""),
          blocked: pick("blocked", "false", "false"), blocked_reason: pick("blocked_reason", "", ""), demand: pick("demand", "", ""), defect: pick("defect", "", ""), original_task: allField("", ""),
          theme: pick("theme", r.theme, THEMES[r.theme]), product: pick("product", r.product, PRODUCTS[r.product]),
          acceptance_criteria: pick("acceptance_criteria", r.ac || "", r.ac || ""), short_description: pick("short_description", r.sd, r.sd), sys_created_on: allField(ago(r.createdDays || 30)) });   // (no epic field on this instance, unless the test gives the story one)
      }
      if (/^enhancement,epic(,|$)/.test(u.searchParams.get("sysparm_fields") || "")) {   // the Related tab: what this story belongs to, with its details
        (log.related = log.related || []).push({ story: n, fields: u.searchParams.get("sysparm_fields") });
        const e = ENHANCEMENTS[db[n].enhancement];
        return json({ enhancement: allField(db[n].enhancement || "", e ? e.number : ""), epic: allField(db[n].epic || ""),
          "enhancement.number": allField(e ? e.number : ""), "enhancement.short_description": allField(e ? e.short_description : ""),
          "enhancement.state": allField(e ? "2" : "", e ? "Work in Progress" : ""), "enhancement.assigned_to": allField(e ? "U3" : "", e ? "Dana Ortiz" : ""),
          "enhancement.sys_created_on": allField(e ? ago(400) : ""), "enhancement.sys_class_name": allField(e ? "rm_enhancement" : "") });
      }
      if (/^project\./.test(u.searchParams.get("sysparm_fields") || "")) {   // the Project folder's hover, through the story's Project field
        log.projects = (log.projects || []).concat(n);
        const pr = PROJECTS[db[n].project] || {};
        return json({ "project.state": allField(pr.state ? "2" : "", pr.state), "project.status": allField(pr.status ? "green" : "", pr.status),
          "project.end_date": allField(pr.end_date || ""), "project.phase": allField(pr.phase ? "3" : "", pr.phase), "project.project_manager": allField(pr.manager ? "U9" : "", pr.manager),
          "project.work_start": allField(pr.work_start || ""), "project.percent_complete": allField(pr.percent || ""), "project.start_date": allField(""), "project.sys_created_on": allField(pr.created || "") });
      }
      if ((u.searchParams.get("sysparm_fields") || "") === "description") {   // the title tooltip's Description
        log.descriptions.push(n);
        return json({ description: db[n].desc !== undefined ? db[n].desc : `Description of ${db[n].sd}.\nSecond paragraph of the description.` });
      }
      if ((u.searchParams.get("sysparm_fields") || "") === "work_notes") {   // journal history, as the Table API shows it
        log.journal.push({ path: p, query: "", fields: "work_notes" });
        return json({ work_notes: db[n].journal ? "2026-02-02 09:15:00 - Kim Kay (Work notes (Internal Only))\nVendor confirmed the date.\nSecond line.\n\n2026-01-20 11:00:00 - Ann Lee (Work notes (Internal Only))\nOlder note\n\n" : "" });
      }
      const r = row(n, db[n]);
      if (!u.searchParams.get("sysparm_fields")) {   // the whole record (the planning queue)
        const x = db[n], uv = x.uv || {};
        Object.assign(r, { short_description: allField(x.sd), description: allField(x.desc !== undefined ? x.desc : "details"), acceptance_criteria: allField(x.ac || "<p>Works</p>"),
          assignment_group: allField("G", "Business Applications"), release: allField(""), blocked: allField("false"), sys_mod_count: allField(String(x.mod || 0)), work_notes: allField(""), top_task: allField(`${n}_id`), u_team: allField("BA") });
        for (const [k, w] of Object.entries(uv)) r[k] = allField(w.v, w.d);
      }
      else for (const [k, w] of Object.entries(db[n].uv || {})) if (k in r) r[k] = allField(w.v, w.d);
      return json(u.searchParams.get("sysparm_display_value") === "all" ? r : flat(r));
    }
    // Work-note counts: the Aggregate API, or the Table API when that's refused (db.statsDenied)
    if (p === "/api/now/stats/sys_journal_field" || p === "/api/now/table/sys_journal_field") {
      const q = u.searchParams.get("sysparm_query") || "", ids = ((/element_idIN([^^]*)/.exec(q) || [])[1] || "").split(",");
      log.journal.push({ path: p, query: q, fields: u.searchParams.get("sysparm_fields") || "" });
      if (p.includes("/stats/") && db.statsDenied) return route.fulfill({ status: 403, contentType: "application/json", body: '{"error":{"message":"denied"}}' });
      const stamp = (d) => new Date(Date.now() - d * 864e5).toISOString().slice(0, 19).replace("T", " ");
      const hits = ids.map((id) => [id, db[id.replace("_id", "")]]).filter(([, r]) => r && r.journal);
      if (p.includes("/stats/")) return json(hits.map(([id, r]) => ({ groupby_fields: [{ field: "element_id", value: id }],
        stats: { count: String(r.journal.count), max: { sys_created_on: stamp(r.journal.daysAgo) } } })));
      if (/\bvalue\b/.test(u.searchParams.get("sysparm_fields") || "")) {   // the last note, for the tooltip
        const one = /element_id=(\w+)/.exec(q), r = one && db[one[1].replace("_id", "")];
        const up = one && (log.parents || []).filter((x) => x.id === one[1]).pop();
        if (up) return json([{ value: up.body.work_notes, sys_created_on: stamp(0), sys_created_by: "kim.k" }]);
        if (db.journalRowsHidden) return json([]);   // a role that can count journal rows but not read them
        return json(r && r.journal ? [{ value: r.journal.text || "<p>Waiting on the vendor &amp; legal</p>", sys_created_on: stamp(r.journal.daysAgo), sys_created_by: "kim.k" }] : []);
      }
      return json(hits.flatMap(([id, r]) => Array.from({ length: r.journal.count }, (_, i) => ({ element_id: id, sys_created_on: stamp(r.journal.daysAgo + i) }))));
    }
    // Checklist items (sketch layout tooltips); refused when db.checklistDenied
    if (p === "/api/now/table/checklist_item" && req.method() === "GET") {
      const q = u.searchParams.get("sysparm_query") || "", ids = ((/checklist\.documentIN([^^]*)/.exec(q) || [])[1] || "").split(",");
      log.checklists.push({ query: q, fields: u.searchParams.get("sysparm_fields") || "" });
      if (db.checklistDenied) return route.fulfill({ status: 403, contentType: "application/json", body: '{"error":{"message":"denied"}}' });
      return json(ids.flatMap((id) => ((db[id.replace("_id", "")] || {}).items || []).map(([name, done], i) =>
        ({ sys_id: `ck_${id.replace("_id", "")}_${i}`, checklist: `CL_${id.replace("_id", "")}`, "checklist.document": id, name, complete: String(done), order: String(i * 100) }))));
    }
    // Finding a story's checklist, and starting one, as the board's own panel does; an empty one is db[n].items = []
    if (p === "/api/now/table/checklist") {
      const n = ((/document=(\w+)/.exec(u.searchParams.get("sysparm_query") || "") || [])[1] || "").replace("_id", "");
      return json(db[n] && db[n].items ? [{ sys_id: `CL_${n}` }] : []);
    }
    if (p === "/api/now/checklist" && req.method() === "POST") {
      const body = JSON.parse(req.postData() || "{}"); (log.checkStarts = log.checkStarts || []).push(body);
      if (db.checklistWriteDenied) return route.fulfill({ status: 403, contentType: "application/json", body: '{"error":{"message":"denied"}}' });
      const n = String(body.document || "").replace("_id", ""); db[n].items = [];
      return route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ result: { id: `CL_${n}`, items: [] } }) });
    }
    // Adding an item to a story's checklist (the story view's side column)
    if (p === "/api/now/table/checklist_item" && req.method() === "POST") {
      const body = JSON.parse(req.postData() || "{}"); (log.checkAdds = log.checkAdds || []).push(body);
      const n = String(body.checklist || "").replace("CL_", ""), r = db[n];
      if (!r || !r.items) return json(null, 404);
      r.items.push([body.name, false]);
      return route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ result: { sys_id: `ck_${n}_${r.items.length - 1}` } }) });
    }
    if (p === "/api/now/table/sys_attachment") {
      const q = u.searchParams.get("sysparm_query") || ""; (log.attachments = log.attachments || []).push(q);
      const n = (((/table_sys_id=(\w+)/.exec(q)) || [])[1] || "").replace("_id", "");
      return json(((db[n] || {}).files || []).map(([file_name, size], i) => ({ sys_id: `att_${n}_${i}`, file_name, size_bytes: String(size), sys_created_on: ago(i + 1) })));
    }
    // Ticking one item (the card's checklist drawer); refused when db.checklistWriteDenied
    if (p.startsWith("/api/now/table/checklist_item/") && req.method() === "PATCH") {
      const itemId = p.split("/").pop(), body = JSON.parse(req.postData() || "{}");
      (log.checkWrites = log.checkWrites || []).push({ itemId, body });
      if (db.checklistWriteDenied) return route.fulfill({ status: 403, contentType: "application/json", body: '{"error":{"message":"denied"}}' });
      const [, n, i] = /^ck_(\w+?)_(\d+)$/.exec(itemId) || [];
      const it = n && db[n] && db[n].items && db[n].items[Number(i)];
      if (!it) return json(null, 404);
      if (!db.checklistKept) it[1] = body.complete === "true";   // db.checklistKept: a rule quietly leaves the item as it was
      return json({ sys_id: itemId, complete: String(it[1]) });
    }
    if (p === "/api/now/table/rm_sprint/S1") return json(db.sprintCapacity ? { ...SPRINTS.S1, number: "SPRNT0010001", capacity: String(db.sprintCapacity) } : SPRINTS.S1);
    // the board's own sprints, by id (the planning queue); db.sprints: more or other sprints
    if (p === "/api/now/table/rm_sprint" && /^sys_idIN/.test(u.searchParams.get("sysparm_query") || "")) {
      const ids = u.searchParams.get("sysparm_query").slice(8).split("^")[0].split(",");
      return json(Object.values({ ...SPRINTS, ...db.sprints }).filter((s) => ids.includes(s.sys_id)).sort((a, b) => a.start_date < b.start_date ? -1 : 1)
        .map((s) => ({ state: allField("x", ""), ...Object.fromEntries(Object.entries(s).map(([k, v]) => [k, allField(v)])) })));
    }
    if (p === "/api/now/table/rm_sprint" && u.searchParams.get("sysparm_limit") === "12") {
      const after = (/start_date>([^^]+)/.exec(u.searchParams.get("sysparm_query") || "") || [])[1] || "";
      return json(Object.values({ ...SPRINTS, ...db.sprints }).filter((s) => s.start_date > after).sort((a, b) => a.start_date < b.start_date ? -1 : 1));
    }
    if (p === "/api/now/table/rm_sprint") return json([SPRINTS.S2]);
    // ServiceNow's form for a new enhancement: it knows its sys_id before it is saved; after a save it
    // shows another page. db.enhRefuse: how many saves the server refuses (the form comes back)
    if (p === "/rm_enhancement.do") {
      if (u.searchParams.get("save")) {
        if (db.enhRefuse) db.enhRefuse--; else {
          log.created = log.created || []; log.created.push(u.searchParams.get("sd"));
          Object.defineProperty(db, "enhMade", { value: { ...db.enhMade, [u.searchParams.get("save")]: { sys_id: u.searchParams.get("save"), number: "ENHC0009001", short_description: u.searchParams.get("sd") } }, configurable: true });
        }
      }
      const id = `NEW${next++}`;
      return html(`<body style="font:14px Arial"><h3>Enhancement: New record</h3><label>Short description <input id="rm_enhancement.short_description" size="60"></label> <button id="sysverb_insert">Submit</button><a id="back" href="/home.do">Back</a><script>
        const sd = document.getElementById('rm_enhancement.short_description');
        window.g_form = { getTableName: () => 'rm_enhancement', getUniqueValue: () => '${id}', isNewRecord: () => true, getValue: () => sd.value, setValue: (f, v) => { sd.value = v; } };
        document.getElementById('sysverb_insert').onclick = () => { location.href = '/rm_enhancement.do?save=${id}&sd=' + encodeURIComponent(sd.value); };</script></body>`);
    }
    // A work note on an enhancement or epic. db.parentDenied: refused; db.parentDrop: saved, but the connection drops (once)
    const parent = /^\/api\/now\/table\/(rm_enhancement|rm_epic)\/(\w+)$/.exec(p);
    if (parent && req.method() === "PATCH") {
      if (db.parentDenied) return route.fulfill({ status: 403, contentType: "application/json", body: '{"error":{"message":"denied"}}' });
      const body = JSON.parse(req.postData() || "{}"), drop = db.parentDrop;
      (log.parents = log.parents || []).push({ table: parent[1], id: parent[2], body, after: log.patches.length });
      db.parentDrop = false;
      return drop ? route.abort() : json({ sys_id: parent[2], work_notes: "" });
    }
    if (p === "/home.do") return html("<body>Home</body>");
    const made = p.startsWith("/api/now/table/rm_enhancement/") && ((db.enhMade || {})[p.split("/").pop()] || (/\/NEW\d+$/.test(p) ? "none" : null));
    if (made) return made === "none" ? json(null, 404) : json(made);
    if (p.startsWith("/api/now/table/rm_enhancement/")) return json(ENHANCEMENTS[p.split("/").pop()] || {});
    return route.fulfill({ status: 404, body: "not mocked: " + p });
  });
}

module.exports = { HOST, seedDb, attach, SPRINTS, ENHANCEMENTS, THEMES, PRODUCTS, PROJECTS, USERS, STATES };
