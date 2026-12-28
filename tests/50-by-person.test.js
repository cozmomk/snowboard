// The Agile board's Sprint Planning page: the By person switch groups each open sprint's stories by
// assignee with their points against the capacity per person. ServiceNow's list stays underneath: it
// decides what a search shows, and opens the stories. The mock has the live page's structure.
const { start } = require("./lib/harness");

const A = "a".repeat(32), B = "b".repeat(32), E = "e".repeat(32);
const story = (n, sprint, who, state, points, title = `Story ${n}`) => ({ id: String(n).padStart(32, "0"), num: `STRY00900${n}`, sprint, who, state, points, title });
const seed = () => [
  story(10, A, "Alex Rivera", "Work in progress", "50"), story(11, A, "Alex Rivera", "Complete", "36.5"),
  story(12, A, "Jordan Lee", "Ready", "20"), story(13, A, "Jordan Lee", "Draft", ""), story(14, A, "", "Draft", "3"),
  story(15, A, "Sam Patel", "Cancelled", "40"), story(16, A, "Casey Brooks", "Ready", "0"), story(20, B, "Sam Patel", "Ready", "8")
];
const STATES = { Draft: "-6", Ready: "1", "Work in progress": "2", Complete: "3", Cancelled: "4" };
const HTML = `<!doctype html><body style="margin:0;font:14px Lato,Arial"><script>
  window.opened = [];
  function toggle(b) { b.closest(".panel").querySelector(".panel-collapse").classList.toggle("in"); }
  function editRecord(e) { e.preventDefault(); window.opened.push(e.currentTarget.textContent); }
</script><style>.panel-collapse{display:none}.panel-collapse.in{display:block}.normal-filters{display:flex;justify-content:space-between}.filters-left{display:flex;padding:6px}.panel-heading,.panel-right-wrapper,.panel-info{display:flex;align-items:center}.panel-right-wrapper{flex:1 0 auto;justify-content:space-between}.panel-info{flex:1 0 auto}.panel-right-content{flex:0 1 auto;white-space:nowrap}.dates{flex:1 0 auto;margin-left:8px;white-space:nowrap}.panel-heading{padding:8px;background:#e4ecef;border:1px solid #ccd8dd}</style>
<div class="ag_sprint_planning"><div class="filters-container"><div class="normal-filters"><div class="filters-left"><label>Group</label></div><div class="filters-right"><input></div></div></div>
${[[A, "EX 1"], [B, "EX 2"], [E, "EX 3"]].map(([id, name]) => `<div class="panel"><div class="panel-heading"><button class="toggle-icon" onclick="toggle(this)">▸</button><div class="panel-right-wrapper"><div class="panel-info"><a class="edit-sprint-link" href="/rm_sprint.do?sysparm_view=scrum&sys_id=${id}">${name}</a><span class="dates">12-14-2026 - 12-27-2026</span></div><div class="panel-right-content">256 in total | 84 done | 172 left</div></div></div>
  <div class="panel-collapse collapse"><div class="panel-body"><div class="sn-ag-table"><table class="table"><tbody id="${id}"></tbody></table><p>No stories</p></div></div></div></div>`).join("")}
<div class="panel"><div class="panel-heading">Backlog</div><div class="panel-collapse in"><div class="sn-ag-table">Backlog list</div></div></div></div></body>`;

module.exports = async (check) => {
  const h = await start();
  try {
    const p = h.page, stories = seed(), reads = [];
    await p.evaluate(() => localStorage.setItem("sn_spm_settings", '{"spStory":false}'));   // stories open in ServiceNow's form
    let deny = false;
    const f = (value, display_value = value) => ({ value, display_value });
    await p.context().route(/agile_board\.do/, (r) => r.fulfill({ contentType: "text/html", body: HTML }));
    await p.context().route(/\/api\/now\/table\/rm_story\?.*sprint%3D/, (r) => {
      const id = /sprint=(\w+)/.exec(new URL(r.request().url()).searchParams.get("sysparm_query"))[1];
      reads.push(id);
      if (deny) return r.fulfill({ status: 403, body: "{}" });
      return r.fulfill({ contentType: "application/json", body: JSON.stringify({ result: stories.filter((s) => s.sprint === id).map((s) => ({ sys_id: f(s.id), number: f(s.num), short_description: f(s.title),
        state: f(STATES[s.state], s.state), assigned_to: f(s.who && `id ${s.who}`, s.who), story_points: f(s.points), sprint: f(s.sprint) })) }) });
    });
    const list = (match = () => true) => p.evaluate((all) => document.querySelectorAll("tbody").forEach((t) => {
      t.innerHTML = all.filter((s) => s.sprint === t.id).map((s) => `<tr id="sn_ag_id_${s.id}"><td><a href="/rm_story.do?sys_id=${s.id}" onclick="editRecord(event)">${s.num}</a></td><td>${s.points}</td></tr>`).join("");
    }), stories.filter(match));
    const people = (n = 0) => p.evaluate((i) => [...document.querySelectorAll(".panel")[i].querySelectorAll(".spm-by-who")].map((b) =>
      [".spm-by-name", "span:nth-child(4)", ".spm-by-sum", ".spm-by-flag"].map((s) => b.querySelector(s).textContent).join("|")), n);
    const seen = (sel, n = 0) => p.evaluate(([s, i]) => { const e = document.querySelectorAll(".panel")[i].querySelector(s); return !!e && e.getClientRects().length > 0; }, [sel, n]);
    const nums = () => p.evaluate(() => [...document.querySelectorAll(".spm-by-story a")].map((a) => a.textContent.slice(-2)).join());
    const open = async () => { await p.goto(new URL("/$agile_board.do", p.url()).href); await list(); await p.waitForSelector(".spm-by-switch"); };
    const toggleSprint = (n) => p.click(`.panel >> nth=${n} >> .toggle-icon`);

    await open();
    await toggleSprint(0);
    await h.wait(900);
    check("starts as ServiceNow's own list, and reads nothing", await seen(".sn-ag-table") && !(await seen(".spm-by")) && !reads.length, reads);

    await p.click("[data-mode=person]");
    await p.waitForSelector(".spm-by-who");
    const t = await people();
    check("each person with stories, points, most first, unassigned last; cancelled ones left out", JSON.stringify(t) === JSON.stringify([
      "Alex Rivera|2 stories|86.5 / 80|6.5 over", "Jordan Lee|2 stories|20 / 80|1 story without points", "Casey Brooks|1 story|0 / 80|", "Unassigned|1 story|3|"]), t);
    check("says how many cancelled stories were left out", (await p.textContent(".spm-by-note")) === "1 cancelled story left out");
    check("ServiceNow's list is hidden in that sprint only", !(await seen(".sn-ag-table")) && await seen(".sn-ag-table", 3));
    check("only the open sprint is read", reads.length === 1 && reads[0] === A, reads);

    const bar = (sel) => p.evaluate((q) => [...document.querySelector(q).querySelectorAll(".spm-by-piece")].map((n) => `${n.dataset.state} ${n.textContent}`).join(), sel);
    check("a person's bar is split by state, finished first, with a line at the capacity once it's passed", (await bar(".spm-by-who")) === "Complete 36.5,Work in progress 50" &&
      await p.evaluate(() => { const [a, b] = document.querySelectorAll(".spm-by-who"), box = a.querySelector(".spm-by-bar").getBoundingClientRect(), line = a.querySelector(".spm-by-cap").getBoundingClientRect();
        return Math.abs((line.left + 1 - box.left) / box.width - 80 / 86.5) < .01 && !b.querySelector(".spm-by-cap"); }), await bar(".spm-by-who"));
    check("the whole sprint adds everyone up, against their capacity together", (await bar(".spm-by-top")) === "Complete 36.5,Work in progress 50,Ready 20,Draft 3" && (await p.textContent(".spm-by-top .spm-by-of")) === "109.5 / 240", await bar(".spm-by-top"));
    const fits = async (width) => { await p.setViewportSize({ width, height: 900 }); return p.evaluate(() => { const head = document.querySelector(".panel-heading"), top = head.querySelector(".spm-by-top"), other = [...document.querySelectorAll(".panel-heading")][1], b = top.querySelector(".spm-by-bar").getBoundingClientRect();
      return { bar: Math.round(b.width), clear: b.left >= head.querySelector(".dates").getBoundingClientRect().right - 1 && b.right <= head.querySelector(".panel-right-content").getBoundingClientRect().left, same: head.scrollWidth === other.scrollWidth && head.offsetHeight === other.offsetHeight }; }); };
    const wide = await fits(1600), mid = await fits(800), small = await fits(480);
    check("the sprint's bar takes the free space in its row, shrinks with it, then goes, and never makes the row wider or higher", wide.bar > 900 && mid.bar > 60 && mid.bar < 300 && small.bar === 0 && wide.clear && mid.clear && wide.same && mid.same && small.same, { wide, mid, small });
    await p.setViewportSize({ width: 1600, height: 900 });
    await p.hover(".spm-by-who .spm-by-piece");
    check("pointing at a piece names every state in the bar, with its points and stories", await p.evaluate(() => /Complete36.5 points, 1 storyWork in progress50 points, 1 storyClick to show only Complete/.test(document.body.textContent)));
    await p.click(".spm-by-who .spm-by-piece");
    check("clicking a piece shows that person's stories in that state only", (await nums()) === "11", await nums());
    await p.click(".spm-by-who .spm-by-piece");
    check("...and again, all of them", (await nums()) === "10,11", await nums());
    await p.click(".spm-by-who .spm-by-name");
    const states = (on) => p.evaluate((v) => localStorage.setItem("sn_spm_settings", JSON.stringify({ ...JSON.parse(localStorage.getItem("sn_spm_settings")), spStates: v })), on);
    await states(false);
    await h.until(() => p.evaluate(() => !document.querySelector(".spm-by-piece")), 6000, "plain bars");
    check("Points by state off in ⚙: one plain bar each, with how full it is, and no states to click", (await p.evaluate(() => [...document.querySelectorAll(".spm-by-bar")].map((b) => b.textContent + (b.querySelector(".spm-over") ? " over" : "")).join())) === "46%,108% over,25%,0%,",
      await p.evaluate(() => [...document.querySelectorAll(".spm-by-bar")].map((b) => b.textContent).join()));
    await states(true);
    await p.waitForSelector(".spm-by-piece");
    await p.focus(".spm-by-top [data-state=Draft]"); await p.keyboard.press("Enter");
    check("a piece of the sprint's bar shows that state for everyone, by keyboard too, and the totals stay", (await nums()) === "13,14" && (await people())[0].startsWith("Alex Rivera|2 stories|86.5") && await p.evaluate(() => document.activeElement.getAttribute("aria-pressed") === "true"), await nums());
    await p.click(".spm-by-clear");
    check("Show every state brings the rest back", (await nums()) === "12,13,14", await nums());
    for (const who of ["Jordan Lee", "Unassigned"]) await p.click(`.spm-by-group[data-name="${who}"] .spm-by-name`);

    await p.focus(".spm-by-who"); await p.keyboard.press("Enter");
    check("a person opens to their stories, and keeps the focus", (await nums()) === "10,11" && await p.evaluate(() => document.activeElement.getAttribute("aria-expanded") === "true"), await nums());
    await p.click(".spm-by-story a");
    check("a story opens through ServiceNow's own link", (await p.evaluate(() => window.opened.join())) === "STRY0090010" && p.context().pages().length === 1);

    await p.click(".spm-by-all");
    check("Open all shows everyone's stories, one without points says so", (await nums()) === "10,11,12,13,16,14" && (await p.textContent(".spm-by-none")) === "no points", await nums());
    await p.click(".spm-by-who .spm-by-name");
    check("one person can still be closed", (await nums()) === "12,13,16,14", await nums());
    await p.click(".spm-by-all");
    check("Close all: no stories, the column headings stay", (await nums()) === "" && await seen(".spm-by-head"));

    await p.click(".spm-by-all");
    const sort = (n) => p.click(`.spm-by-head button >> nth=${n}`);
    await sort(3);
    const down = await nums(); await sort(3);
    const up = await nums();
    check("sorted by points within each person, highest first, then lowest; without points stays last", down === "10,11,12,13,16,14" && up === "11,10,12,13,16,14", [down, up]);
    await sort(3); await sort(2);
    check("sorted by state, in ServiceNow's order of states", (await nums()) === "10,11,13,12,16,14", await nums());
    await sort(2);
    check("the sort is saved, keeps the focus and says which way", await p.evaluate(() => JSON.parse(localStorage.getItem("sn_spm_settings")).spBySort === "state:-1" && document.activeElement.getAttribute("aria-label") === "Sort by state, now descending"));
    await sort(2);
    check("a third click brings ServiceNow's order back", (await nums()) === "10,11,12,13,16,14", await nums());

    // the page's own tooltips: closing one hides the element it was on
    await p.evaluate(() => {
      document.addEventListener("mouseover", (e) => { const t = e.target.closest("[title]"); if (t) t.addEventListener("mouseleave", () => { t.style.display = "none"; }, { once: true }); });
    });
    stories[0].title = "A long title ".repeat(40); stories[1].title = "";
    await list((s) => s.num !== "STRY0090016"); await h.until(async () => (await people()).length === 3, 4000, "a search"); await list();
    await h.until(async () => (await people()).length === 4 && (await p.textContent(".spm-by-story >> nth=0 >> .spm-by-title")).startsWith("A long"), 4000, "the long title");
    await p.hover(".spm-by-story >> nth=0 >> .spm-by-title"); await p.hover(".spm-by-sum >> nth=0"); await p.hover(".spm-by-story >> nth=1 >> .spm-by-title");
    const columns = await p.evaluate(() => [...document.querySelectorAll(".spm-by-story")].slice(0, 2).map((l) => [...l.children].map((c) => Math.round(c.getBoundingClientRect().left)).join()));
    check("pointing at a cut-short title doesn't hide it, and a story without one keeps its columns", await seen(".spm-by-title") && await seen(".spm-by-sum") && columns[0] === columns[1] &&
      (await p.getAttribute(".spm-by-title", "title")).startsWith("A long") && (await p.textContent(".spm-by-untitled")) === "No title", columns);
    await p.click(".spm-by-all");

    await list((s) => s.who === "Jordan Lee");
    await h.until(async () => (await people()).length === 1, 4000, "the search");
    check("a search on the page counts here too, and says so", /Showing 2 of the sprint's 7 stories/.test(await p.textContent(".spm-by-note")), await people());
    await list(() => false);
    await h.until(() => seen(".sn-ag-table"), 4000, "the empty list");
    check("nothing matches: ServiceNow's own message shows", !(await seen(".spm-by")));

    stories[2].points = "25"; await list();
    await h.until(async () => /^25 /.test((await people())[1]?.split("|")[2] || ""), 4000, "new points");
    check("a change in the list is read again", true);

    await toggleSprint(1); await toggleSprint(2);
    await h.until(async () => (await people(1)).length === 1, 4000, "second sprint");
    check("a second sprint has its own totals; an empty one stays as it is", (await people(1))[0] === "Sam Patel|1 story|8 / 80|" && await seen(".sn-ag-table", 2) && !reads.includes(E), reads);

    await open(); await toggleSprint(0);
    await p.waitForSelector(".spm-by-who");
    check("the choice is remembered", (await p.getAttribute("[data-mode=person]", "aria-pressed")) === "true");
    await p.click("[data-mode=list]");
    check("As a list brings ServiceNow's list back", await seen(".sn-ag-table") && !(await seen(".spm-by")));

    deny = true;
    await open(); await toggleSprint(0); await p.click("[data-mode=person]");
    await h.until(() => h.log.warnings.some((w) => /stays a list/.test(w)), 4000, "a warning");
    check("stories that can't be read: the list stays, with a warning", await seen(".sn-ag-table"));

    await p.evaluate(() => { const s = JSON.parse(localStorage.getItem("sn_spm_settings")); localStorage.setItem("sn_spm_settings", JSON.stringify({ ...s, spPeople: false })); });
    await h.until(() => p.evaluate(() => !document.querySelector(".spm-by-switch, .spm-by")), 4000, "the switch to go");
    check("switched off in ⚙: nothing is added", await seen(".sn-ag-table"));
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
  await pages(check);
  await dragging(check);
  await columns(check);
};

// Dragging a story saves its person, its sprint or both; Undo puts it back
async function dragging(check) {
  const h = await start({ settings: { spBy: "person" }, viewport: { width: 1600, height: 1200 } });
  try {
    const p = h.page, stories = seed(), saves = [];
    let refuse = false, slow = 0, keepWho = false, lose = false, clearWho = false, hideWho = false;
    const f = (value, display_value = value) => ({ value, display_value }), names = (id) => (id || "").replace("id ", "");
    const rec = (s) => ({ sys_id: f(s.id), number: f(s.num), short_description: f(s.title), state: f(STATES[s.state], s.state), assigned_to: f(s.who && `id ${s.who}`, s.who), story_points: f(s.points), sprint: f(s.sprint) });
    const flat = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.value]));
    const send = (r, result, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify({ result }) });
    await p.context().route(/agile_board\.do/, (r) => r.fulfill({ contentType: "text/html", body: HTML }));
    await p.context().route(/\/api\/now\/table\/rm_story\?.*sprint%3D/, (r) => {
      const id = /sprint=(\w+)/.exec(new URL(r.request().url()).searchParams.get("sysparm_query"))[1];
      return send(r, stories.filter((s) => s.sprint === id).map(rec));
    });
    await p.context().route(/\/api\/now\/table\/rm_story\/\w+/, async (r) => {
      const s = stories.find((x) => r.request().url().includes(x.id));
      if (r.request().method() !== "PATCH") { const now = rec(s); if (hideWho) delete now.assigned_to; return send(r, now); }
      const body = r.request().postDataJSON();
      saves.push({ num: s.num, ...body });
      if (slow) await h.wait(slow);
      if (refuse) return send(r, null, 403);
      if ("sprint" in body) { s.sprint = body.sprint; if (clearWho) s.who = ""; }
      if ("assigned_to" in body && !keepWho) s.who = names(body.assigned_to);
      if (lose) return r.abort("connectionreset");
      return send(r, flat(rec(s)));
    });
    await p.exposeFunction("mockRows", (id) => stories.filter((s) => s.sprint === id).map((s) => `<tr id="sn_ag_id_${s.id}"><td><a href="/rm_story.do?sys_id=${s.id}">${s.num}</a></td><td>${s.points} ${s.who}</td></tr>`).join(""));
    await p.goto(new URL("/$agile_board.do", p.url()).href);
    await p.evaluate(() => {   // the page's own lists and totals, as far as the script asks them to load again
      window.heads = [];
      const load = async (t) => { t.innerHTML = await window.mockRows(t.id); };
      window.angular = { element: (e) => ({ isolateScope: () => ({ $evalAsync(fn) { fn(); }, getTableData() { load(e.querySelector("tbody")); } }), scope: () => ({ hdr: { getStoryPoints() { window.heads.push(e.textContent); } } }) }) };
      return Promise.all([...document.querySelectorAll("tbody")].map(load));
    });
    await p.evaluate(() => document.querySelectorAll(".panel-heading").forEach((n) => { for (const ev of ["dragenter", "dragover", "drop"]) n.addEventListener(ev, (e) => e.stopPropagation()); }));
    await p.waitForSelector(".spm-by-switch");
    await p.click(".panel >> nth=0 >> .toggle-icon"); await p.click(".panel >> nth=1 >> .toggle-icon");
    await p.waitForSelector(".panel >> nth=1 >> .spm-by-who");
    await p.click(".spm-by-all");
    const totals = (n) => p.evaluate((i) => [...document.querySelectorAll(".panel")[i].querySelectorAll(".spm-by-group")].map((g) => `${g.dataset.name} ${g.querySelector(".spm-by-sum b").textContent}`).join(), n);
    const toast = () => p.evaluate(() => document.querySelector("#sn-spm-by-toast span")?.textContent || "");
    const line = (num) => p.locator(".spm-by-story", { hasText: num }), group = (n, name) => p.locator(".panel").nth(n).locator(`.spm-by-group[data-name="${name}"] .spm-by-who`);
    const said = (re) => h.until(async () => re.test(await toast()), 4000, `${re}`);

    await line("STRY0090012").dragTo(group(0, "Casey Brooks"));
    await said(/assigned to/);
    check("dropped on a person: only the assignee is saved", JSON.stringify(saves) === JSON.stringify([{ num: "STRY0090012", assigned_to: "id Casey Brooks" }]) && (await toast()) === "STRY0090012 assigned to Casey Brooks", saves);
    check("...and both people's points follow", (await totals(0)) === "Alex Rivera 86.5,Casey Brooks 20,Jordan Lee 0,Unassigned 3", await totals(0));
    await p.click("#sn-spm-by-toast >> text=Undo");
    await said(/back where it was/);
    check("Undo puts it back", saves[1].assigned_to === "id Jordan Lee" && (await totals(0)) === "Alex Rivera 86.5,Jordan Lee 20,Casey Brooks 0,Unassigned 3", [saves, await totals(0)]);

    await line("STRY0090011").dragTo(p.locator(".panel-heading").nth(1));
    await said(/moved to/);
    check("dropped on a sprint: only the sprint is saved, the person stays", JSON.stringify(saves[2]) === JSON.stringify({ num: "STRY0090011", sprint: B }) && (await totals(1)) === "Alex Rivera 36.5,Sam Patel 8", [saves[2], await totals(1)]);
    check("ServiceNow's lists and totals of both sprints load again", (await p.evaluate(() => window.heads.slice(-2).join())) === "EX 1,EX 2");
    await line("STRY0090014").dragTo(group(1, "Sam Patel"));
    await said(/moved to EX 2 and assigned to Sam Patel/);
    check("dropped on a person in another sprint: both, in one save", JSON.stringify(saves[3]) === JSON.stringify({ num: "STRY0090014", sprint: B, assigned_to: "id Sam Patel" }), saves[3]);
    await line("STRY0090016").dragTo(p.locator(".panel-heading").nth(2));
    await said(/0090016 moved to EX 3/);
    check("a closed or empty sprint takes a story too", saves[4].sprint === E);

    const n = saves.length;
    await line("STRY0090012").dragTo(group(0, "Jordan Lee"));
    await line("STRY0090012").dragTo(p.locator(".panel-heading").nth(3));
    await h.wait(400);
    check("dropped where it was, or off the sprints: nothing is saved", saves.length === n, saves.slice(n));

    stories.find((s) => s.num === "STRY0090012").who = "Sam Patel";   // a teammate, meanwhile
    await line("STRY0090012").dragTo(group(0, "Alex Rivera"));
    await said(/changed by someone else/);
    await h.until(async () => /Sam Patel 20/.test(await totals(0)), 4000, "the latest");
    check("changed by someone else meanwhile: not saved, and the latest shows", saves.length === n, saves.slice(n));

    refuse = true;
    await line("STRY0090012").dragTo(group(0, "Alex Rivera"));
    await said(/wasn't moved: HTTP 403/);
    check("a refused save goes back, and says so", /Alex Rivera 50/.test(await totals(0)) && /Sam Patel 20/.test(await totals(0)) && !(await p.isVisible("#sn-spm-by-toast >> text=Undo")), await totals(0));
    refuse = false; slow = 700;
    const drop = line("STRY0090012").dragTo(group(0, "Alex Rivera"));
    await said(/Moving/);
    check("it shows in its new place while it's being saved", /Alex Rivera 70/.test(await totals(0)) && (await line("STRY0090012").getAttribute("draggable")) === "false", await totals(0));
    await drop; await said(/assigned to Alex/);

    slow = 0; keepWho = true;   // ServiceNow saves the sprint, and a rule keeps the assignee
    await line("STRY0090010").dragTo(group(1, "Sam Patel"));
    await said(/0090010 was/);
    check("saved in part: it says what was saved and what wasn't, and shows it there", /was moved to EX 2, but not assigned to Sam Patel/.test(await toast()) && /Alex Rivera 86.5/.test(await totals(1)), [await toast(), await totals(1)]);
    keepWho = false; lose = true;   // the save goes through, and its answer is lost
    await line("STRY0090012").dragTo(group(0, "Unassigned").or(p.locator(".panel-heading").nth(1)).first());
    await h.until(() => p.evaluate(() => /0090012 (moved|assigned|unassigned)/.test(document.querySelector("#sn-spm-by-toasts").textContent)), 4000, "the second move");
    check("a lost answer: the story is looked up, and it counts as moved", await p.isVisible("#sn-spm-by-toast >> text=Undo") && !/wasn't/.test(await toast()), await toast());
    lose = false;
    check("another story's problem stays on show meanwhile", await p.evaluate(() => [...document.querySelectorAll(".spm-by-toast.spm-bad")].map((n) => n.textContent).join().includes("STRY0090010")));
    await p.click(".spm-by-toast.spm-bad >> text=Undo");
    await said(/0090010 is back/);
    check("Undo of a move saved in part puts back only that part", JSON.stringify(saves.at(-1)) === JSON.stringify({ num: "STRY0090010", sprint: A }) && !(await p.isVisible(".spm-by-toast.spm-bad")), saves.at(-1));

    clearWho = true;
    await line("STRY0090010").dragTo(p.locator(".panel-heading").nth(1));
    await said(/0090010 was moved/);
    check("a rule in ServiceNow clears the assignee with the sprint: it says so", /was moved to EX 2 and unassigned\. ServiceNow or someone else changed the assignee/.test(await toast()), await toast());
    clearWho = false;
    await p.click("#sn-spm-by-toast >> text=Undo");
    await said(/is back/);
    check("...and Undo puts both back", JSON.stringify(saves.at(-1)) === JSON.stringify({ num: "STRY0090010", sprint: A, assigned_to: "id Alex Rivera" }), saves.at(-1));
    hideWho = true;
    const kept = saves.length;
    await line("STRY0090010").dragTo(p.locator(".panel-heading").nth(1));
    await said(/can't be read/);
    check("an assignee that can't be read: nothing is saved, so Undo can't clear it", saves.length === kept && /wasn't moved/.test(await toast()), await toast());
    hideWho = false;

    // two at once: the first one's answer comes after the second's
    let release; const wait = new Promise((r) => { release = r; });
    await p.context().route(/rm_story\/0+10/, async (r) => { if (r.request().method() === "PATCH") await wait; return r.fallback(); });
    await line("STRY0090010").dragTo(p.locator(".panel-heading").nth(1));
    await said(/Moving STRY0090010/);
    await line("STRY0090020").dragTo(p.locator(".panel-heading").nth(0));
    await said(/0090020 moved/);
    release();
    await h.until(() => stories.find((s) => s.num === "STRY0090010").sprint === B && p.evaluate(() => !document.querySelector(".spm-by-saving")), 4000, "the first save");
    check("the later move keeps its Undo when the earlier one is answered after it", (await toast()) === "STRY0090020 moved to EX 1" && await p.isVisible("#sn-spm-by-toast >> text=Undo"), await toast());
    check("dragging: no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
}


// Each person's own list columns, reordering one person's stories, and sorting ServiceNow's own lists
async function columns(check) {
  const h = await start({ settings: { spBy: "person", spBySort: "points:-1" } });   // the sort as 3.92 saved it
  try {
    const p = h.page, moves = [], reads = [];
    let stories = [["Work in progress", "5", "3"], ["Draft", "8", "1"], ["Ready", "2", "2"], ["Ready", "1", "4"]].map(([state, points, priority], i) => ({ ...story(30 + i, A, i === 1 ? "Jordan Lee" : "Alex Rivera", state, points), priority }));
    stories.push({ ...story(40, B, "Sam Patel", "Ready", "8"), priority: "2" });
    let refuse = false, lose = false;
    const f = (value, display_value = value) => ({ value, display_value });
    const rec = (s) => ({ sys_id: f(s.id), number: f(s.num), short_description: f(s.title), state: f(STATES[s.state], s.state), assigned_to: f(`id ${s.who}`, s.who), story_points: f(s.points), sprint: f(s.sprint),
      original_task: f(s.id, s.num), "original_task.short_description": f(s.title), priority: f(s.priority, `${s.priority} - Level`), work_notes: f("", `notes on ${s.num}`), global_rank: f(String(stories.indexOf(s))) });
    await p.context().route(/agile_board\.do/, (r) => r.fulfill({ contentType: "text/html", body: HTML }));
    await p.context().route(/\/api\/now\/table\/rm_story\?.*sprint%3D/, (r) => {
      const url = new URL(r.request().url()).searchParams; reads.push(url.get("sysparm_fields"));
      const id = /sprint=(\w+)/.exec(url.get("sysparm_query"))[1];
      return r.fulfill({ contentType: "application/json", body: JSON.stringify({ result: stories.filter((s) => s.sprint === id).map(rec) }) });
    });
    await p.context().route(/\/api\/now\/table\/rm_story\/\w+/, (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify({ result: { sprint: stories.find((x) => r.request().url().includes(x.id)).sprint } }) }));
    await p.context().route(/\/api\/now\/rm_story\/move/, (r) => {
      const b = r.request().postDataJSON(); moves.push(b);
      if (refuse) return r.fulfill({ status: 403, body: "{}" });
      const s = stories.find((x) => x.id === b.sysparm_sys_ids), rest = stories.filter((x) => x !== s);
      const at = b.sysparm_move_before_story ? rest.findIndex((x) => x.id === b.sysparm_move_before_story) : rest.findIndex((x) => x.id === b.sysparm_move_after_story) + 1;
      stories = [...rest.slice(0, at), s, ...rest.slice(at)];
      if (lose) return r.abort("connectionreset");
      return r.fulfill({ contentType: "application/json", body: JSON.stringify({ result: JSON.stringify([{ valid: true, sysId: s.id, global_rank: 1 }]) }) });
    });
    await p.exposeFunction("mockItems", (id, query) => {
      const list = stories.filter((s) => s.sprint === id).map(rec), by = /ORDERBY(DESC)?([\w.]+)/.exec(query);
      return list.sort((a, b) => (by[1] ? -1 : 1) * a[by[2]].value.localeCompare(b[by[2]].value, undefined, { numeric: true }));
    });
    await p.goto(new URL("/$agile_board.do", p.url()).href);
    await p.evaluate(async () => {
      const col = (name, label, width) => ({ name, label, width });
      window.cols = [col("priority", "Priority", 2), col("original_task", "Number", 3), col("original_task.short_description", "Short description", 8), col("story_points", "Points", 1), col("work_notes", "Work notes", 2)];
      window.queries = []; window.drops = []; window.cogs = 0;
      const scopes = new Map();
      for (const t of document.querySelectorAll(".sn-ag-table")) {
        const body = t.querySelector("tbody"); if (!body) continue;
        const head = document.createElement("thead"); t.querySelector("table").prepend(head);
        const s = {
          displayColumns: window.cols, items: [], query: `^ORDERBYglobal_rank^sprint=${body.id}`, pagination: { totalItems: 2 }, $evalAsync: (fn) => fn(), $apply: (fn) => { fn(); s.draw(); },
          draw() {
            head.innerHTML = `<tr><th><i ng-click="handleColumnConfiguration()" onclick="window.cogs++">c</i></th>${s.displayColumns.map((c) => `<th>${c.label}</th>`).join("")}</tr>`;
            [...head.querySelectorAll("th")].slice(1).forEach((th, i) => scopes.set(th, { column: s.displayColumns[i] }));
            body.innerHTML = s.items.map((x) => `<tr id="sn_ag_id_${x.sys_id.value}"><td><a href="/rm_story.do?sys_id=1">${x.number.value}</a></td><td>${x.story_points.value}</td></tr>`).join("");
          },
          async getTableData() { window.queries.push(s.query); s.items = await window.mockItems(body.id, s.query); s.draw(); },
          sameListDrop() { window.drops.push("same"); }, onBulkMove(m) { window.drops.push(m.$data.prevTableId === m.$data.currentTableId ? "bulk same" : "bulk other"); }
        };
        scopes.set(t, s);
        await s.getTableData();
      }
      window.scopeOf = (id) => scopes.get(document.getElementById(id).closest(".sn-ag-table"));
      window.angular = { element: (e) => ({ isolateScope: () => scopes.get(e), scope: () => scopes.get(e) || { hdr: { getStoryPoints() {} } } }) };
    });
    await p.waitForSelector(".spm-by-switch");
    await p.click(".panel >> nth=0 >> .toggle-icon"); await p.waitForSelector(".spm-by-who"); await p.click(".spm-by-all");
    const head = () => p.evaluate(() => [...document.querySelectorAll(".spm-by-head")[0].children].map((c) => c.textContent).join("|"));
    const nums = () => p.evaluate(() => [...document.querySelectorAll(".spm-by-story a")].map((a) => a.textContent.slice(-2)).join());
    const toast = () => p.evaluate(() => [...document.querySelectorAll("[id^='sn-spm-by-toast'] span")].map((x) => x.textContent).join() || "");
    const said = (re) => h.until(async () => re.test(await toast()), 4000, `${re}`).catch(async (e) => { throw new Error(`${e.message}: ${await toast()}`); });
    const line = (num) => p.locator(".spm-by-story", { hasText: num }), sort = (name) => p.locator(".spm-by-head button", { hasText: name }).first().click();

    check("the columns are the ones set up in ServiceNow's list, in that order", (await head()) === "⚙|Priority|Number|Short description|Points ▼|Work notes", await head());
    check("...with their values", (await line("STRY0090030").evaluate((l) => [...l.children].map((c) => c.textContent).join("|"))) === "≡|3 - Level|STRY0090030|Story 30|5|notes on STRY0090030");
    check("a sort saved by 3.92 still counts", (await nums()) === "31,30,32,33" || (await nums()) === "30,32,33,31", await nums());
    await sort("Priority");
    check("sorted by one of those columns", (await nums()) === "31,32,30,33" || (await nums()) === "32,30,33,31", await nums());
    await p.click(".spm-by-head button >> nth=0");
    check("⚙ above the stories opens ServiceNow's own column settings", (await p.evaluate(() => window.cogs)) === 1);
    await line("STRY0090033").dragTo(line("STRY0090032"));
    await said(/sorted by Priority/);
    check("sorted: a drop beside another story says why the order stays", !moves.length);

    await p.evaluate(() => { const s = window.scopeOf("a".repeat(32)); s.displayColumns = [window.cols[1], { name: "state", label: "State", width: 2 }]; s.draw(); });
    await h.until(async () => (await head()) === "⚙|Number|State", 4000, "the new columns");
    check("columns changed in ServiceNow show at once; a sort by one that's gone rests", (await nums()) === "30,32,33,31" && /state/.test(reads[reads.length - 1]) && !/priority/.test(reads[reads.length - 1]), [await nums(), reads[reads.length - 1]]);

    await line("STRY0090033").dragTo(line("STRY0090030"), { targetPosition: { x: 300, y: 4 } });
    await said(/right above STRY0090030/);
    const id = (n) => String(n).padStart(32, "0");
    check("dropped above another of the person's stories: right above it in the sprint", JSON.stringify(moves[0]) === JSON.stringify({ sysparm_sys_ids: id(33), sysparm_old_sprint_id: A, sysparm_new_sprint_id: A, sysparm_move_after_story: null, sysparm_move_before_story: id(30) }) && (await nums()) === "33,30,32,31", [moves[0], await nums()]);
    await p.locator("[id^='sn-spm-by-toast'] >> text=Undo").first().click();
    await said(/back where it was/);
    check("Undo puts the order back", moves[1].sysparm_move_after_story === id(32) && stories.map((s) => s.num.slice(-2)).join() === "30,31,32,33,40" && (await nums()) === "30,32,33,31", [moves[1], await nums()]);
    await line("STRY0090033").dragTo(line("STRY0090030"), { targetPosition: { x: 300, y: 28 } });
    await said(/right below STRY0090030/);
    check("dropped below: other people's stories keep their places", stories.map((s) => s.num.slice(-2)).join() === "30,33,31,32,40", stories.map((s) => s.num.slice(-2)));
    const n = moves.length;
    await line("STRY0090033").dragTo(line("STRY0090030"), { targetPosition: { x: 300, y: 28 } });
    await h.wait(300);
    check("dropped where it already is: nothing is saved", moves.length === n);
    refuse = true;
    await line("STRY0090032").dragTo(line("STRY0090030"), { targetPosition: { x: 300, y: 4 } });
    await said(/wasn't moved: HTTP 403/);
    await h.until(async () => (await nums()) === "30,33,32,31", 4000, "the old order");
    check("a refused order goes back, and says so", true);
    refuse = false; lose = true;
    await line("STRY0090032").dragTo(line("STRY0090030"), { targetPosition: { x: 300, y: 4 } });
    await said(/right above STRY0090030/);
    check("a new order whose answer is lost is looked up, and counts", (await nums()) === "32,30,33,31" && !/wasn't/.test(await toast()), [await nums(), await toast()]);
    lose = false;
    await p.locator("[id^='sn-spm-by-toast'] >> text=Undo").first().click();
    await said(/back where it was/);

    await p.click("[data-mode=list]");
    const rows = (sprint) => p.evaluate((x) => [...document.getElementById(x).rows].map((r) => r.textContent.slice(9, 11)).join(), sprint);
    const th = (name) => p.locator(".panel >> nth=0 >> .sn-ag-table th", { hasText: name });
    await p.waitForSelector(".panel >> nth=0 >> th[aria-sort]");
    await th("State").click();
    await h.until(async () => (await rows(A)) === "31,33,32,30" || (await rows(A)) === "31,32,33,30", 4000, "the sorted list");
    await h.until(async () => (await th("State").getAttribute("aria-sort")) === "ascending", 4000, "the arrow");   // the mock draws new headings
    check("As a list: a click on a heading has the server sort that list only", (await th("State").getAttribute("aria-sort")) === "ascending" && /^\^ORDERBYstate\^ORDERBYglobal_rank\^sprint=/.test(await p.evaluate(() => window.queries[window.queries.length - 1])));
    check("...and leaves the list's own query alone", (await p.evaluate((x) => window.scopeOf(x).query, A)) === `^ORDERBYglobal_rank^sprint=${A}`);
    await p.evaluate((x) => window.scopeOf(x).getTableData(), A);
    await h.until(async () => (await rows(A)).startsWith("31"), 4000, "the sort again");
    check("loaded again by the page: it's sorted again", true);
    await p.evaluate((x) => { const s = window.scopeOf(x); s.sameListDrop({}); s.onBulkMove({ $data: { prevTableId: x, currentTableId: x } }); s.onBulkMove({ $data: { prevTableId: x, currentTableId: "other" } }); }, A);
    check("sorted: a drop inside the list isn't saved, one into another list is", (await p.evaluate(() => window.drops.join())) === "bulk other" && /sorted by State/.test(await toast()), await toast());
    await p.click(".panel >> nth=1 >> .toggle-icon");
    await h.wait(700);
    const box = await p.locator(".panel >> nth=1 >> tbody tr").boundingBox();
    await p.mouse.move(box.x + 20, box.y + 5); await p.mouse.down(); await p.mouse.move(box.x + 30, box.y + 9); await p.mouse.up();
    check("a drag that begins in another list puts this one back in order first", (await rows(A)) === "30,33,31,32" && (await th("State").getAttribute("aria-sort")) === "none", await rows(A));
    await th("Number").focus(); await p.keyboard.press("Enter"); await h.wait(300); await th("Number").click(); await h.wait(300);
    const desc = await th("Number").getAttribute("aria-sort"); await th("Number").click(); await h.wait(300);
    check("by keyboard too; a third time is ServiceNow's order", desc === "descending" && (await rows(A)) === "30,33,31,32" && (await th("Number").getAttribute("aria-sort")) === "none", [desc, await rows(A)]);
    await p.evaluate(() => { const s = JSON.parse(localStorage.getItem("sn_spm_settings")); localStorage.setItem("sn_spm_settings", JSON.stringify({ ...s, spPeople: false })); });
    await h.until(() => p.evaluate(() => !document.querySelector("th[aria-sort], .spm-by-switch")), 4000, "the headings");
    check("switched off in ⚙: the headings are ServiceNow's again; no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
}

// More stories than one page of ServiceNow's list: a search counts all it found, on whichever page they are
async function pages(check) {
  const h = await start({ settings: { spBy: "person" } });
  try {
    const p = h.page, asked = [], f = (value, display_value = value) => ({ value, display_value });
    const all = Array.from({ length: 260 }, (_, i) => story(100 + i, A, i % 2 ? "Alex Rivera" : "Jordan Lee", "Ready", "1", i < 150 ? "Report" : "Other"));
    await p.context().route(/agile_board\.do/, (r) => r.fulfill({ contentType: "text/html", body: HTML }));
    let deny = false;
    await p.context().route(/\/api\/now\/table\/rm_story\?.*sprint%3D/, (r) => {
      const url = new URL(r.request().url()).searchParams, search = url.get("sysparm_query").includes("LIKEReport");
      if (search) { asked.push(url.get("sysparm_fields")); if (deny) return r.fulfill({ status: 403, body: "{}" }); }
      return r.fulfill({ contentType: "application/json", body: JSON.stringify({ result: all.filter((s) => !search || s.title === "Report").map((s) => ({ sys_id: f(s.id), number: f(s.num), short_description: f(s.title),
        state: f("1", s.state), assigned_to: f(`id ${s.who}`, s.who), story_points: f(s.points), sprint: f(s.sprint) })) }) });
    });
    await p.goto(new URL("/$agile_board.do", p.url()).href);
    const list = (search, from) => p.evaluate(([ids, q, total]) => {
      const body = document.querySelector("tbody"), s = { query: q, pagination: { totalItems: total }, items: [], displayColumns: [] };
      window.angular = { element: (e) => ({ isolateScope: () => (e.contains(body) ? s : undefined), scope: () => ({}) }) };
      body.innerHTML = ids.map((id) => `<tr id="sn_ag_id_${id}"><td>${id}</td></tr>`).join("");
    }, [all.filter((s) => !search || s.title === "Report").slice(from, from + 100).map((s) => s.id), `^ORDERBYglobal_rank^sprint=${A}${search ? "^short_descriptionLIKEReport" : ""}`, search ? 150 : 260]);
    const totals = () => p.evaluate(() => [...document.querySelectorAll(".spm-by-who .spm-by-sum b")].map((n) => n.textContent).join());
    const is = async (want, what) => { await h.until(async () => (await totals()) === want, 4000, what).catch(() => {}); return (await totals()) === want; };
    await list(false, 0);
    await p.waitForSelector(".spm-by-switch"); await p.click(".panel >> nth=0 >> .toggle-icon"); await p.waitForSelector(".spm-by-who");
    check("a sprint of several pages counts in full, without asking twice", await is("130,130", "all") && !asked.length, [await totals(), asked]);
    await list(false, 200);
    await h.wait(900);
    check("...also with the list on its last, shorter page", await is("130,130", "the last page"), await totals());
    await list(true, 0);
    check("a search that finds more than a page counts all it found, not the whole sprint", await is("75,75", "the search") && /Showing 150 of the sprint's 260 stories/.test(await p.textContent(".spm-by-note")), await totals());
    await list(true, 100);
    await h.wait(900);
    check("...on its second page too", await is("75,75", "the second page"), await totals());
    deny = true; await list(true, 1);
    await h.until(() => p.evaluate(() => !document.querySelector(".spm-by")), 4000, "the list");
    check("what it found can't be read: ServiceNow's list shows, not a wrong total", h.log.warnings.some((w) => /stays a list/.test(w)));
    check("pages: no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
}
