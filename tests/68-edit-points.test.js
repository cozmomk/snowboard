// The Sprint Planning page: a double-click on a story's points, title, state, priority or person edits them, By person and in ServiceNow's own
// lists, the backlog included. The mock's lists are drawn from a scope, as Angular draws the live page's.
const { start } = require("./lib/harness");

const A = "a".repeat(32);
const HTML = `<!doctype html><body style="margin:0;font:14px Lato,Arial"><style>.filters-left{display:flex}.sn-ag-table table tbody tr td div{display:flex;max-width:100%}.sn-ag-table table tbody tr td span{display:block;max-width:100%;overflow:hidden}</style>
<div class="ag_sprint_planning"><div class="filters-left"></div>
<div class="panel"><div class="panel-heading"><a class="edit-sprint-link" href="/rm_sprint.do?sys_id=${A}">EX 1</a></div><div class="panel-collapse in"><div class="sn-ag-table"><table><thead></thead><tbody id="${A}"></tbody></table></div></div></div>
<div class="panel"><div class="panel-heading">Backlog</div><div class="panel-collapse in"><div class="sn-ag-table"><table><thead></thead><tbody id="backlog"></tbody></table></div></div></div></div></body>`;

const STATES = { 1: "Ready", 2: "Work in progress", 3: "Complete" }, PRIOS = { 1: "1 - Critical", 4: "4 - Low" };
const IDS = { "Alex Rivera": "u1", "Jordan Lee": "u2", "Sam Patel": "c".repeat(32) };

module.exports = async (check) => {
  const h = await start({ settings: { spBy: "person" } });
  try {
    const p = h.page, saves = [];
    const story = (n, sprint, who, points) => ({ title: `Story ${n}`, state: "1", priority: "4", id: String(n).padStart(32, "0"), num: `STRY00900${n}`, sprint, who, points });
    const stories = [story(10, A, "Alex Rivera", "5"), story(11, A, "Alex Rivera", "3"), story(12, A, "Jordan Lee", ""), story(20, "", "Sam Patel", "8")];
    const at = (n) => stories.find((s) => s.num.endsWith(n));
    let mode = "";
    const f = (value, display_value = value) => ({ value, display_value });
    const rec = (s) => ({ sys_id: f(s.id), number: f(s.num), short_description: f(s.title), state: f(s.state, STATES[s.state]), priority: f(s.priority, PRIOS[s.priority]), assigned_to: f(IDS[s.who], s.who), story_points: f(s.points), order: f("7"), work_notes: f("", s.notes || ""), enhancement: f(s.enhancement || "", s.enhancement ? "ENHC0001" : ""), epic: f(s.epic || "", s.epic ? "EPIC0002" : ""), "enhancement.number": f("ENHC0001"), "enhancement.short_description": f("Better reports"), "epic.number": f("EPIC0002"), "epic.short_description": f("Reporting"), sprint: f(s.sprint), assignment_group: f("g".repeat(8), "Team") });
    const send = (r, result, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify({ result }) });
    await p.context().route(/agile_board\.do/, (r) => r.fulfill({ contentType: "text/html", body: HTML }));
    await p.context().route(/\/api\/now\/table\/rm_story\?.*sprint%3D/, (r) => send(r, stories.filter((s) => s.sprint === A).map(rec)));
    await p.context().route(/\/api\/now\/table\/rm_story\/\w+/, async (r) => {
      const s = stories.find((x) => r.request().url().includes(x.id));
      if (r.request().method() === "PATCH") {
        saves.push([s.num.slice(-2), r.request().postDataJSON()]);
        if (mode === "slow") await new Promise((ok) => setTimeout(ok, 1200));
        if (mode === "refuse") return send(r, null, 403);
        if (mode === "policy") return r.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ error: { message: "Operation Failed", detail: "Acceptance criteria is mandatory" }, status: "failure" }) });
        for (const [k, v] of Object.entries(r.request().postDataJSON())) s[{ story_points: "points", short_description: "title", assigned_to: "who", work_notes: "notes" }[k] || k] = k === "assigned_to" ? Object.keys(IDS).find((n) => IDS[n] === v) : v;
        if (mode === "lose") return r.abort("connectionreset");
      }
      return send(r, r.request().method() === "PATCH" ? Object.fromEntries(Object.entries(rec(s)).map(([k, v]) => [k, v.value])) : rec(s));
    });
    await p.context().route(/\/api\/now\/ui\/meta\//, (r) => send(r, { columns: Object.fromEntries([["state", STATES], ["priority", PRIOS]].map(([k, o]) => [k, { choices: Object.entries(o).map(([value, label]) => ({ value, label })) }])) }));
    await p.context().route(/sys_user_grmember/, (r) => send(r, Object.entries(IDS).map(([n, id]) => ({ user: id, "user.name": n }))));
    await p.exposeFunction("mockItems", (id) => stories.filter((s) => (s.sprint || "backlog") === id).map((s) => ({ ...rec(s), sys_id: s.id, assigned_to: { display_value: s.who, link: `https://x/api/now/table/sys_user/${IDS[s.who]}` } })));
    await p.goto(new URL("/$agile_board.do", p.url()).href);
    await p.evaluate(async () => {
      const scopes = new Map(), cols = [{ name: "original_task", label: "Number", width: 3 }, { name: "story_points", label: "Points", width: 1 }, ...["short_description:Title", "state:State", "priority:Priority", "assigned_to:Assigned to", "order:Order", "work_notes:Work notes"].map((x) => ({ name: x.split(":")[0], label: x.split(":")[1], width: 2 }))];
      window.heads = 0;
      for (const t of document.querySelectorAll(".sn-ag-table")) {
        const body = t.querySelector("tbody");
        t.querySelector("thead").innerHTML = `<tr><th></th>${cols.map((c) => `<th>${c.label}</th>`).join("")}</tr>`;
        [...t.querySelectorAll("th")].slice(1).forEach((th, i) => scopes.set(th, { column: cols[i] }));
        const s = { displayColumns: cols, items: [], query: "ORDERBYglobal_rank", pagination: { totalItems: 1 }, $evalAsync(fn) { fn(); s.draw(); },
          draw() { body.innerHTML = s.items.map((x) => `<tr id="sn_ag_id_${x.sys_id}"><td></td><td><a href="/rm_story.do?sys_id=1">${x.number.value}</a></td><td><span class="badge">${x.story_points.value}</span></td>${["short_description", "state", "priority", "assigned_to", "order", "work_notes"].map((k) => `<td>${x[k].display_value}</td>`).join("")}</tr>`).join(""); },
          async getTableData() { s.items = await window.mockItems(body.id); s.draw(); } };
        scopes.set(t, s);
        await s.getTableData();
      }
      window.angular = { element: (e) => ({ isolateScope: () => scopes.get(e), scope: () => scopes.get(e) || { hdr: { getStoryPoints() { window.heads++; } } } }) };
    });
    await p.waitForSelector(".spm-by-who"); await p.click(".spm-by-all");
    const pts = (n) => p.locator(".spm-by-story", { hasText: `STRY00900${n}` }).locator(".spm-by-num"), box = p.locator(".spm-by-edit");
    const toast = () => p.evaluate(() => [...document.querySelectorAll(".spm-by-toast span")].map((x) => x.textContent).join("; "));
    const said = (re) => h.until(async () => re.test(await toast()), 5000, `${re}`).catch(async (e) => { throw new Error(`${e.message}: ${await toast()}`); });
    const sums = () => p.evaluate(() => [...document.querySelectorAll(".spm-by-who .spm-by-sum b")].map((b) => b.textContent).join());

    await pts(10).dblclick();
    check("a double-click opens a box with the points in it", (await box.inputValue()) === "5" && await box.evaluate((i) => document.activeElement === i));
    await box.fill("13"); await box.press("Escape");
    check("Escape leaves them as they were", !(await box.count()) && !saves.length && (await pts(10).textContent()) === "5");
    await pts(10).dblclick(); await box.fill("13"); await box.press("Enter");
    await said(/STRY0090010 now has 13 points/);
    check("Enter saves the points, and only those", JSON.stringify(saves) === JSON.stringify([["10", { story_points: "13" }]]), saves);
    check("...the person's total follows, ServiceNow's too, and the focus stays", (await sums()) === "16,0" && (await p.evaluate(() => window.heads)) > 0 && await pts(10).evaluate((c) => document.activeElement === c), await sums());
    await p.click("#sn-spm-by-toast >> text=Undo"); await said(/back to 5 points/);
    check("Undo puts them back", at(10).points === "5" && (await sums()) === "8,0", await sums());

    await pts(12).dblclick(); await box.fill("2"); await pts(11).dblclick();
    await said(/0090012 now has 2 points/);
    check("double-clicking the next story saves the first, and the second stays open", (await box.count()) === 1 && (await box.getAttribute("aria-label")).endsWith("11") && (await pts(12).textContent()) === "2");
    await box.press("Escape");
    await pts(11).press("Enter"); await box.fill("-4"); await box.press("Enter");
    check("Enter opens it too; what isn't a number of points isn't saved", /isn't a number/.test(await toast()) && at(11).points === "3");
    await pts(11).dblclick(); await box.press("Enter"); await h.wait(200);
    const n = saves.length;
    check("the same number again: nothing is saved", n === 3, saves);

    at(11).points = "4";
    await pts(11).dblclick(); await box.fill("9"); await box.press("Enter"); await said(/someone else changed it to 4 points/);
    await h.until(async () => (await pts(11).textContent()) === "4", 4000, "the latest");
    check("changed by someone else meanwhile: not saved, and theirs shows", saves.length === n);
    mode = "refuse";
    await pts(11).dblclick(); await box.fill("9"); await box.press("Enter"); await said(/weren't saved: HTTP 403/);
    check("a refused save goes back, and says so", (await pts(11).textContent()) === "4");
    mode = "lose";
    await pts(11).dblclick(); await box.fill("9"); await box.press("Enter"); await said(/0090011 now has 9 points/);
    check("a lost answer is looked up, and counts", (await pts(11).textContent()) === "9");
    mode = "";

    const of = (n, i) => p.locator(".spm-by-story", { hasText: `STRY00900${n}` }).locator(".spm-by-can").nth(i);
    const last = () => JSON.stringify(saves[saves.length - 1]);
    await of(10, 0).dblclick();
    check("the title opens in a box", (await box.inputValue()) === "Story 10");
    await box.fill(""); await box.press("Enter"); await said(/A story needs a title/);
    await of(10, 0).dblclick(); await box.fill("New title"); await box.press("Enter"); await said(/0090010 is now called “New title”/);
    check("a title is saved, an empty one isn't", last() === '["10",{"short_description":"New title"}]' && (await of(10, 0).textContent()) === "New title", last());
    await of(10, 1).dblclick();
    await p.locator(".spm-by-edit select").selectOption("2"); await said(/0090010 is now Work in progress/);
    check("a state is saved once picked", last() === '["10",{"state":"2"}]' && (await of(10, 1).textContent()) === "Work in progress", last());
    await p.click("#sn-spm-by-toast >> text=Undo"); await said(/back to Ready/);
    check("Undo puts the state back", last() === '["10",{"state":"1"}]' && (await of(10, 1).textContent()) === "Ready", last());
    await of(10, 2).dblclick(); await p.locator(".spm-by-edit select").press("Escape"); await h.wait(300);
    check("Escape leaves the priority alone", !(await box.count()) && /"state"/.test(last()));
    await of(10, 2).dblclick(); await p.locator(".spm-by-edit select").selectOption("1"); await said(/now has priority 1 - Critical/);
    check("a priority too", last() === '["10",{"priority":"1"}]');
    await of(11, 3).dblclick();
    await p.locator(".spm-uv-opt", { hasText: "Jordan Lee" }).click(); await said(/0090011 is now assigned to Jordan Lee/);
    check("the team's people are offered, and the story goes to the one picked", last() === '["11",{"assigned_to":"u2"}]' && (await p.locator(".spm-by-group[data-name='Jordan Lee'] .spm-by-story", { hasText: "0090011" }).count()) === 1, last());
    await p.click("#sn-spm-by-toast >> text=Undo"); await said(/back to assigned to Alex Rivera/);
    mode = "policy";
    await of(10, 1).dblclick(); await p.locator(".spm-by-edit select").selectOption("3"); await said(/wasn't saved: Acceptance criteria is mandatory \(HTTP 403\)/);
    check("a refused change says ServiceNow's reason, and goes back", (await of(10, 1).textContent()) === "Ready");
    mode = "";

    // a second and a third edit on the same story while the first is still being saved
    mode = "slow";
    const from = saves.length;
    await of(10, 0).dblclick(); await box.fill("Renamed"); await pts(10).dblclick();
    await h.until(() => saves.length > from, 4000, "the first save");
    await p.locator(".spm-by-num .spm-by-edit").fill("21"); await p.locator(".spm-by-num .spm-by-edit").press("Enter");
    await of(10, 1).dblclick(); await p.locator(".spm-by-edit select").selectOption("2");
    await h.until(() => saves.length === from + 3, 8000, "all three saves").catch(() => {});
    await said(/0090010 is now Work in progress/);
    check("edits made while one is being saved wait their turn, none is dropped", JSON.stringify(saves.slice(from)) === JSON.stringify([["10", { short_description: "Renamed" }], ["10", { story_points: "21" }], ["10", { state: "2" }]]) &&
      (await pts(10).textContent()) === "21", saves.slice(from));
    mode = "";

    const cell = (id, i) => p.locator(`#sn_ag_id_${at(id).id} td`).nth(i);
    await cell(20, 1).dispatchEvent("dblclick");
    check("in ServiceNow's list the number isn't edited", !(await box.count()));
    await cell(20, 2).dblclick(); await box.fill("6"); await box.press("Enter"); await said(/0090020 now has 6 points/);
    check("the backlog's points too", at(20).points === "6" && (await cell(20, 2).textContent()) === "6");
    await p.click("[data-mode=list]");
    await cell(10, 2).dblclick(); await box.fill(""); await box.press("Enter"); await said(/0090010 now has no points/);
    check("and a sprint's, As a list; emptied means no points", at(10).points === "" && (await cell(10, 2).textContent()) === "");
    await cell(20, 4).dblclick(); await p.locator(".spm-by-edit select").selectOption("2"); await said(/0090020 is now Work in progress/);
    check("the state in ServiceNow's lists too", at(20).state === "2" && (await cell(20, 4).textContent()) === "Work in progress");
    await cell(20, 6).dblclick(); await p.waitForSelector(".spm-uv-opt >> text=Alex Rivera");
    const look = await p.evaluate(() => { const at = (n) => n.getBoundingClientRect(), o = [...document.querySelectorAll(".spm-uv-opt")].map(at), i = at(document.querySelector(".spm-by-edit input")), l = at(document.querySelector(".spm-uv-opts")); return [o[1].top >= o[0].bottom - 1, o[0].width > 200, l.top >= i.bottom - 1 || l.bottom <= i.top + 1, l.right <= innerWidth]; });
    check("the people are one below the other, clear of the box, on the page", look.every(Boolean), look);
    await p.locator(".spm-uv-opt", { hasText: "Alex Rivera" }).click(); await said(/0090020 is now assigned to Alex Rivera/);
    check("and the person, whom that list knows by address", last() === '["20",{"assigned_to":"u1"}]' && (await cell(20, 6).textContent()) === "Alex Rivera", last());
    await cell(20, 7).dblclick();
    check("Order isn't edited: ServiceNow may replace it", !(await box.count()));

    // Work notes: a new one is added, and only by Post
    const note = p.locator("#sn-spm-by-note"), area = note.locator("textarea"), count = saves.length;
    await cell(20, 8).dblclick();
    check("double-clicking Work notes opens a box for a new note", (await area.inputValue()) === "" && await area.evaluate((i) => document.activeElement === i) && /STRY0090020/.test(await note.textContent()));
    const where = await note.evaluate((x) => { const b = x.getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight; });
    check("...on the page", where);
    await p.mouse.click(5, 5);
    check("a click elsewhere closes an empty one", !(await note.count()));
    await cell(20, 8).dblclick(); await area.fill("Waiting for the vendor"); await p.mouse.click(5, 5); await h.wait(700);
    check("one with text stays, and isn't posted", (await area.inputValue()) === "Waiting for the vendor" && saves.length === count);
    await cell(10, 8).dispatchEvent("dblclick");
    check("another story's waits for it", /Post or cancel this note first/.test(await note.textContent()) && /0090020/.test(await note.textContent()));
    mode = "policy"; await note.locator("text=Post").last().click(); await h.until(async () => /Not posted: Acceptance/.test(await note.textContent()), 4000, "the refusal");
    check("a refused note keeps its text, with the reason", (await area.inputValue()) === "Waiting for the vendor");
    mode = "lose"; await area.press("Control+Enter"); await h.until(async () => /Not posted: (?!Acc)/.test(await note.textContent()), 4000, "the lost answer");
    mode = ""; const sent = saves.length;
    await p.context().route(/sys_journal_field/, (r) => send(r, [{ value: at(20).notes, sys_created_on: new Date().toISOString().slice(0, 19).replace("T", " "), sys_created_by: "me" }]));
    await area.press("Control+Enter"); await said(/Work note added to STRY0090020/);
    check("after a lost answer it isn't posted twice", saves.length === sent && last() === '["20",{"work_notes":"Waiting for the vendor"}]' && !(await note.count()), last());
    check("no Undo, and the list shows it", !(await p.locator("#sn-spm-by-toast >> text=Undo").count()) && await h.until(async () => (await cell(20, 8).textContent()) === "Waiting for the vendor", 4000, "the note").then(() => true));
    await p.click("[data-mode=person]"); await p.waitForSelector(".spm-by-story");
    await of(10, 4).dblclick(); await area.fill("Second"); await note.locator(".spm-sk-compsave").click(); await said(/Work note added to STRY0090010/);
    await h.until(async () => (await of(10, 4).textContent()) === "Second", 4000, "By person's note");
    check("By person too", last() === '["10",{"work_notes":"Second"}]', last());
    await of(10, 4).dblclick(); await area.fill("No"); await area.press("Escape");
    check("Escape closes it without posting", !(await note.count()) && last() === '["10",{"work_notes":"Second"}]');

    // The same note on the enhancement and epic, where ticked
    const upper = [], ups = note.locator(".spm-by-also"); let deny = false;
    await p.context().route(/\/api\/now\/table\/rm_(enhancement|epic)\/\w+/, (r) => { upper.push([r.request().url().match(/rm_\w+\/\w+/)[0], r.request().postDataJSON()]); return deny ? r.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ error: { message: "Operation Failed", detail: "Closed enhancement" } }) }) : send(r, { sys_id: "e1", work_notes: "" }); });
    Object.assign(at(10), { enhancement: "e1", epic: "p1" });
    await of(10, 4).dblclick(); await ups.nth(1).waitFor();
    const lines = await ups.evaluateAll((all) => all.map((l) => `${l.querySelector("input").checked ? "x" : "-"} ${l.textContent}`));
    check("a box for the enhancement and one for the epic, both unticked", lines.join("|") === "- Also post this on the enhancement: ENHC0001 Better reports|- Also post this on the epic: EPIC0002 Reporting", lines);
    check("each links to its record", (await ups.locator("a").evaluateAll((all) => all.map((x) => new URL(x.href).pathname + x.target).join())) === "/rm_enhancement.do_blank,/rm_epic.do_blank");
    const inside = await note.evaluate((x) => { const b = x.getBoundingClientRect(); return x.scrollWidth <= x.clientWidth && b.bottom <= innerHeight; });
    check("the box still fits", inside);
    await area.fill("Only here"); await note.locator(".spm-sk-compsave").click(); await said(/Work note added to STRY0090010$/);
    check("unticked: only on the story", !upper.length && last() === '["10",{"work_notes":"Only here"}]');
    await of(10, 4).dblclick(); await ups.nth(1).waitFor(); await area.fill("On all three"); await ups.nth(0).locator("input").check(); await ups.nth(1).locator("input").check();
    deny = true; const before = saves.length;
    await note.locator(".spm-sk-compsave").click(); await h.until(async () => /The note is on STRY0090010, but not on ENHC0001: Closed enhancement \(HTTP 403\)/.test(await note.textContent()), 4000, "the enhancement's refusal");
    check("refused there: it says so, and the text can't change any more", saves.length === before + 1 && upper.length === 1 && !(await area.isEditable()) && /Close/.test(await note.textContent()));
    deny = false; await note.locator(".spm-sk-compsave").click(); await said(/Work note added to STRY0090010, ENHC0001 and EPIC0002/);
    check("Post again: only where it's missing, the same text", saves.length === before + 1 && JSON.stringify(upper.slice(1)) === '[["rm_enhancement/e1",{"work_notes":"On all three"}],["rm_epic/p1",{"work_notes":"On all three"}]]', upper);
    check("no page errors", !h.log.errors.length, h.log.errors);
  } finally { await h.close(); }
};
