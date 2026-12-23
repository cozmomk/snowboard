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
const HTML = `<!doctype html><body style="margin:0;font:14px Lato,Arial"><script>
  window.opened = [];
  function toggle(b) { b.closest(".panel").querySelector(".panel-collapse").classList.toggle("in"); }
  function editRecord(e) { e.preventDefault(); window.opened.push(e.currentTarget.textContent); }
</script><style>.panel-collapse{display:none}.panel-collapse.in{display:block}.normal-filters{display:flex;justify-content:space-between}.filters-left{display:flex;padding:6px}.panel-heading{padding:8px;background:#e4ecef;border:1px solid #ccd8dd}</style>
<div class="ag_sprint_planning"><div class="filters-container"><div class="normal-filters"><div class="filters-left"><label>Group</label></div><div class="filters-right"><input></div></div></div>
${[[A, "EX 1"], [B, "EX 2"], [E, "EX 3"]].map(([id, name]) => `<div class="panel"><div class="panel-heading"><button class="toggle-icon" onclick="toggle(this)">▸</button><a class="edit-sprint-link" href="/rm_sprint.do?sysparm_view=scrum&sys_id=${id}">${name}</a></div>
  <div class="panel-collapse collapse"><div class="panel-body"><div class="sn-ag-table"><table class="table"><tbody id="${id}"></tbody></table><p>No stories</p></div></div></div></div>`).join("")}
<div class="panel"><div class="panel-heading">Backlog</div><div class="panel-collapse in"><div class="sn-ag-table">Backlog list</div></div></div></div></body>`;

module.exports = async (check) => {
  const h = await start();
  try {
    const p = h.page, stories = seed(), reads = [];
    let deny = false;
    const f = (value, display_value = value) => ({ value, display_value });
    await p.context().route(/agile_board\.do/, (r) => r.fulfill({ contentType: "text/html", body: HTML }));
    await p.context().route(/\/api\/now\/table\/rm_story\?.*sprint%3D/, (r) => {
      const id = /sprint=(\w+)/.exec(new URL(r.request().url()).searchParams.get("sysparm_query"))[1];
      reads.push(id);
      if (deny) return r.fulfill({ status: 403, body: "{}" });
      return r.fulfill({ contentType: "application/json", body: JSON.stringify({ result: stories.filter((s) => s.sprint === id).map((s) => ({ sys_id: f(s.id), number: f(s.num), short_description: f(s.title),
        state: f("1", s.state), assigned_to: f(s.who && `id ${s.who}`, s.who), story_points: f(s.points), sprint: f(s.sprint) })) }) });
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

    await p.focus(".spm-by-who"); await p.keyboard.press("Enter");
    check("a person opens to their stories, and keeps the focus", (await nums()) === "10,11" && await p.evaluate(() => document.activeElement.getAttribute("aria-expanded") === "true"), await nums());
    await p.click(".spm-by-story a");
    check("a story opens through ServiceNow's own link", (await p.evaluate(() => window.opened.join())) === "STRY0090010" && p.context().pages().length === 1);

    await p.click(".spm-by-all");
    check("Open all shows everyone's stories, one without points says so", (await nums()) === "10,11,12,13,16,14" && (await p.textContent(".spm-by-none")) === "no points", await nums());
    await p.click(".spm-by-who");
    check("one person can still be closed", (await nums()) === "12,13,16,14", await nums());
    await p.click(".spm-by-all");
    check("Close all", (await nums()) === "");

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
};
