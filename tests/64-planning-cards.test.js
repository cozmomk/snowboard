// The Agile board's Sprint Planning page: As cards shows each open sprint's stories as cards in the card style
// picked in ⚙, and Plan the sprint goes through the stories of the sprints listed there.
const { start } = require("./lib/harness");

const A = "a".repeat(32), B = "b".repeat(32), PEOPLE = { u1: "Alex Rivera", u2: "Jordan Lee" };
const STATES = { "-6": "Draft", 1: "Ready", 2: "Work in progress", 3: "Complete", 4: "Cancelled" };
const SPRINTS = [[A, "EX 1", "2026-10-05 08:00:00", "Current"], [B, "EX 2", "2026-10-19 08:00:00", "Planning"]];
const story = (n, sprint, who, state, points, title = `Story ${n}`) => ({ id: String(n).padStart(32, "0"), num: `STRY00900${n}`, sprint, who, state, points, title, mod: "1" });
const seed = () => [story(10, A, "u1", "2", "50", "First story"), story(11, A, "u2", "1", "8"), story(12, A, "u1", "3", "5"), story(13, A, "", "4", "3"), story(20, B, "u2", "1", "2")];
const HTML = `<!doctype html><meta charset="utf-8"><body style="margin:0;font:14px Lato,Arial"><script>
  window.opened = [];
  for (const k of ["animate", "scrollTo"]) HTMLElement.prototype[k] = () => { throw new Error("the page's own " + k); };   // as this page has them
  function toggle(b) { b.closest(".panel").querySelector(".panel-collapse").classList.toggle("in"); }
</script><style>.panel-collapse{display:none}.panel-collapse.in{display:block}.filters-left{display:flex;padding:6px}.panel-heading{padding:8px;background:#e4ecef}</style>
<div class="ag_sprint_planning"><div class="filters-left"><label>Group</label></div>
${SPRINTS.map(([id, name]) => `<div class="panel"><div class="panel-heading"><button class="toggle-icon" onclick="toggle(this)">▸</button><a class="edit-sprint-link" href="/rm_sprint.do?sys_id=${id}">${name}</a></div>
  <div class="panel-collapse"><div class="sn-ag-table"><table><tbody id="${id}"></tbody></table></div></div></div>`).join("")}</div></body>`;

async function page(h, stories) {
  const p = h.page, saves = [];
  const f = (value, display_value = value) => ({ value, display_value });
  const rec = (s) => ({ sys_id: f(s.id), number: f(s.num), short_description: f(s.title), state: f(s.state, STATES[s.state]), assigned_to: f(s.who, PEOPLE[s.who] || ""), story_points: f(s.points),
    sprint: f(s.sprint, (SPRINTS.find((x) => x[0] === s.sprint) || [])[1] || ""), theme: f("t", "Theme"), product: f("p", "Product"), enhancement: f(""), project: f(""), sys_mod_count: f(s.mod),
    sys_created_on: f("2026-09-01 08:00:00"), sys_updated_on: f("2026-09-20 08:00:00") });
  const rows = (id) => stories.filter((s) => s.sprint === id).map((s) => `<tr id="sn_ag_id_${s.id}"><td><a href="/rm_story.do?sys_id=${s.id}" onclick="event.preventDefault();window.opened.push(this.textContent)">${s.num}</a></td><td>${s.points}</td></tr>`).join("");
  await p.context().route(/agile_board\.do/, (r) => r.fulfill({ contentType: "text/html", body: HTML }));
  await p.context().route(/\/api\/now\//, (r) => {
    const url = new URL(r.request().url()), q = url.searchParams.get("sysparm_query") || "", method = r.request().method();
    const send = (result, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify({ result }) });
    if (/\/ui\/meta\//.test(url.pathname)) return send({ columns: { state: { choices: Object.entries(STATES).map(([value, label]) => ({ value, label })) } } });
    if (/rm_story\/move$/.test(url.pathname)) { const b = r.request().postDataJSON(); saves.push(b); return send([{ sysId: b.sysparm_sys_ids }]); }
    const one = /\/table\/rm_story\/(\w+)/.exec(url.pathname);
    if (one) {
      const s = stories.find((x) => x.id === one[1]);
      if (method === "PATCH") {
        const b = r.request().postDataJSON(); saves.push({ num: s.num, ...b }); s.mod = String(Number(s.mod) + 1);
        for (const [k, v] of Object.entries(b)) s[{ story_points: "points", assigned_to: "who" }[k] || k] = v;
        return send(Object.fromEntries(Object.entries(rec(s)).map(([k, v]) => [k, v.value])));
      }
      return send(rec(s));
    }
    if (/\/table\/rm_story$/.test(url.pathname)) {
      const nums = /numberIN([^^]+)/.exec(q), sprints = /sprint(?:IN|=)([^^]+)/.exec(q);
      return send(stories.filter((s) => (nums ? nums[1].split(",").includes(s.num) : sprints && sprints[1].split(",").includes(s.sprint))).map(rec));
    }
    if (/\/table\/rm_sprint$/.test(url.pathname)) {
      const plain = !/display_value/.test(url.search), of = ([id, name, at, state]) => ({ sys_id: f(id), short_description: f(name), start_date: f(at), state: f(state), assignment_group: f("G") });
      const found = SPRINTS.filter((s) => (/sys_idIN/.test(q) ? q.includes(s[0]) : s[2] > (/start_date>([^^]+)/.exec(q) || [])[1])).map(of);
      return send(plain ? found.map((x) => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, v.value]))) : found);
    }
    if (/checklist_item$/.test(url.pathname)) return send([["Write", "true"], ["Review", "false"], ["Sign", "false"]].map(([name, complete], i) => ({ sys_id: `c${i}`, checklist: "k1", "checklist.document": stories[0].id, name, complete, order: String(i) })));
    return send([]);
  });
  await p.exposeFunction("mockRows", rows);
  await p.goto(new URL("/$agile_board.do", p.url()).href);
  await p.evaluate(() => {
    const load = async (t) => { t.innerHTML = await window.mockRows(t.id); };
    window.reloads = 0;
    window.angular = { element: (e) => ({ isolateScope: () => ({ $evalAsync(fn) { fn(); }, getTableData() { window.reloads++; (window.reloaded = window.reloaded || []).push(e.querySelector("tbody").id); load(e.querySelector("tbody")); } }), scope: () => ({ hdr: { getStoryPoints() {} } }) }) };
    return Promise.all([...document.querySelectorAll("tbody")].map(load));
  });
  await p.waitForSelector(".spm-by-switch");
  return saves;
}

const errors = (h) => [...h.log.errors, ...h.log.warnings.filter((w) => /isn't|not found|Couldn't/.test(w))];

async function cards(check) {
  const h = await start({ settings: { cardStyle: "metric", spStory: false } });
  try {
    const p = h.page, stories = seed(), saves = await page(h, stories);
    const nums = (n = 0) => p.evaluate((i) => [...document.querySelectorAll(".panel")[i].querySelectorAll(".spm-ag-card")].map((c) => c.querySelector("a.open-record-button").textContent.slice(-2)).join(), n);
    const card = (n) => p.locator(".spm-ag-card", { has: p.locator("a.open-record-button", { hasText: `STRY00900${n}` }) });
    const set = (more) => p.evaluate((m) => localStorage.setItem("sn_spm_settings", JSON.stringify({ ...JSON.parse(localStorage.getItem("sn_spm_settings")), ...m })), more);
    await p.click("[data-mode=cards]");
    await p.click(".toggle-icon >> nth=0");
    await p.waitForSelector(".spm-ag-card .spm-rail-pts");
    check("a card per story in ServiceNow's order, in place of its list; cancelled ones left out", (await nums()) === "10,11,12" && !(await p.isVisible(".sn-ag-table >> nth=0")) &&
      (await p.textContent(".spm-ag-box .spm-by-note")) === "1 cancelled story left out", await nums());
    await h.wait(2500);
    const passes = await p.evaluate(async () => {
      let n = 0; const was = document.querySelectorAll;
      document.querySelectorAll = function (q) { if (q === ".spm-ag-card") n++; return was.call(this, q); };
      await new Promise((ok) => setTimeout(ok, 3500));
      document.querySelectorAll = was;
      return n;
    });
    check("on a page nobody touches, the cards aren't gone over again and again", passes <= 2, passes);
    check("only the button for cards is pressed, and Open all is for people", (await p.evaluate(() => [...document.querySelectorAll(".spm-by-switch [aria-pressed=true]")].map((b) => b.textContent).join())) === "As cards" && !(await p.isVisible(".spm-by-all")));
    check("Metric rail: the points in the rail, the short number and the state on top", /^50/.test(await card(10).locator(".spm-rail-pts").textContent()) && (await card(10).locator(".spm-sk-num").textContent()) === "#90010" &&
      /Work in progress/.test(await card(10).locator(".spm-sk-top").textContent()), await card(10).innerText());
    await h.until(async () => /1\/3/.test(await card(10).innerText()), 5000, "the checklist");
    check("the checklist's count, only where there is one", !/\d\/\d/.test(await card(11).innerText()));

    await set({ cardStyle: "none", og_points: "circle", og_check: "text" });
    await p.waitForSelector(".spm-ag-card .spm-cx-row .spm-cx[data-k=points]:not([hidden])");
    check("another style in ⚙ shows here too: Original with a circle and the board's kind of checklist", await p.evaluate(() => !document.querySelector(".spm-ag-card.spm-sketch, .spm-ag-card .spm-rail")) && /1 of 3/.test(await card(10).innerText()), await card(10).innerText());
    await set({ og_points: "off" });
    await h.until(() => p.evaluate(() => !document.querySelector(".spm-ag-card .spm-cx-row")), 4000, "plain cards");
    check("plain Original: title, person, checklist, number", /First story\s+AR\s+1 of 3\s+STRY0090010/.test(await card(10).innerText()), await card(10).innerText());
    await set({ cardStyle: "quiet" });
    await p.waitForSelector(".spm-ag-card .spm-sk-pts");

    await card(10).locator(".sn-card-component_headline").click();
    await card(11).locator(".spm-sk-num").click();
    check("a click on a card opens the story in ServiceNow's own window", (await p.evaluate(() => window.opened.join())) === "STRY0090010,STRY0090011" && p.context().pages().length === 1, await p.evaluate(() => window.opened));

    await card(11).locator(".spm-sk-pts").dblclick();
    await card(11).locator("input[type=number]").fill("13");
    await p.evaluate(() => { document.querySelector("tbody").insertAdjacentHTML("beforeend", "<tr><td>x</td></tr>"); });
    await h.wait(900);
    check("the page's list loading again doesn't take away what's being typed", (await card(11).locator("input[type=number]").inputValue()) === "13");
    await card(11).locator("input[type=number]").press("Enter");
    await h.until(async () => /13 pts/.test(await card(11).locator(".spm-sk-pts").textContent()) && await p.evaluate(() => window.reloads > 0), 4000, "the points");
    check("points are edited on the card, and ServiceNow's list and total load again", JSON.stringify(saves) === JSON.stringify([{ num: "STRY0090011", story_points: "13" }]), saves);

    const toast = (re) => h.until(async () => re.test(await p.evaluate(() => document.querySelector("#sn-spm-by-toast span")?.textContent || "")), 4000, `${re}`);
    await card(12).dragTo(card(10), { targetPosition: { x: 10, y: 20 } });
    await toast(/right before STRY0090010/);
    check("dragged beside another card: its place in the sprint", saves[1].sysparm_sys_ids === stories[2].id && saves[1].sysparm_move_before_story === stories[0].id, saves[1]);
    await card(10).locator(".spm-sk-top").dragTo(p.locator(".panel-heading").nth(1));
    await toast(/STRY0090010 moved to EX 2/);
    check("dragged by a part of ours onto a sprint: it moves there, the person stays", JSON.stringify(saves[2]) === JSON.stringify({ num: "STRY0090010", sprint: B }) && !/10/.test(await nums()), saves[2]);

    await p.click(".toggle-icon >> nth=1");
    await p.waitForSelector(".panel >> nth=1 >> .spm-ag-card .spm-sk-num");
    await card(20).dragTo(p.locator(".panel-heading").nth(0));
    await toast(/STRY0090020 moved to EX 1/);
    await h.wait(700);   // the mouse stays where it is
    check("a card that moved has its style at once", await card(20).locator(".spm-sk-num").isVisible());
    await card(11).hover();
    check("nothing leads to the board's card view, which isn't on this page", !(await card(11).locator(".spm-sk-addck").isVisible()));

    await p.click("[data-mode=person]");
    await p.waitForSelector(".spm-by-who");
    check("By person takes the cards away", !(await p.$(".spm-ag-box")));
    await p.click("[data-mode=cards]"); await p.waitForSelector(".spm-ag-card");
    check("and back", !(await p.$(".spm-by")));
    await p.click("[data-mode=list]");
    check("As a list brings ServiceNow's list back", !(await p.$(".spm-ag-box")) && await p.isVisible(".sn-ag-table >> nth=0"));
    check("no errors", !errors(h).length, errors(h));
  } finally { await h.close(); }
}

async function planning(check) {
  const h = await start({ settings: { cardStyle: "metric", spBy: "cards", planSubtract: false, planMine: false } });
  try {
    const p = h.page, stories = seed(), saves = await page(h, stories);
    check("no ▶ and no ⇥ while Sprint planning is off", !(await p.$("#sn-spm-plan-btn")));
    await h.turnOn();
    await p.click(".toggle-icon >> nth=0");
    await p.waitForSelector(".spm-ag-card .spm-roll:not([hidden])");
    check("⇥ on the unfinished cards only", (await p.evaluate(() => [...document.querySelectorAll(".spm-ag-card")].map((c) => !c.querySelector(".spm-roll").hidden).join())) === "true,true,false");
    await p.hover(".spm-ag-card >> nth=0");
    await p.click(".spm-ag-card >> nth=0 >> .spm-roll");
    await h.until(() => p.evaluate(() => !!document.querySelector(".spm-rl-card.spm-cur") && !document.querySelector(".spm-pl-go:disabled")), 8000, "the planning window");
    check("⇥ opens the planning window at that story, not the story's form", !(await p.evaluate(() => window.opened.length)) && (await p.textContent(".spm-pl-meta a")) === "STRY0090010");
    await p.click("#sn-spm-plan [aria-label=Close]");

    await p.click("[data-mode=list]");
    await p.click("#sn-spm-plan-btn");
    await p.waitForSelector(".spm-pl-title");
    const plan = () => p.evaluate(() => document.querySelector("#sn-spm-plan").innerText);
    check("▶ Plan the sprint, from the list too: the current sprint's unfinished stories", (await p.inputValue(".spm-pl-title")) === "First story" && /0 of 2 done/.test(await plan()), await plan());
    check("the bar has the sprint's finished points", (await p.getAttribute(".spm-pl-track", "aria-valuetext")) === "58 pts left, 58 committed, 5 completed", await p.getAttribute(".spm-pl-track", "aria-valuetext"));
    await p.click("#sn-spm-plan >> text=No progress (move)");
    await p.click(".spm-pl-go");
    await h.until(async () => (await p.inputValue(".spm-pl-title")) === "Story 11", 6000, "the next story");
    await p.waitForTimeout(200);
    check("the next story opens without a problem, though the page has its own animate and scrollTo", !(await p.$(".spm-pl-msg")) && h.log.errors.length === 0, [await plan(), h.log.errors]);
    check("moved to the next sprint", saves.length === 1 && saves[0].num === "STRY0090010" && saves[0].sprint === B, saves);
    const covered = await p.evaluate(() => {
      const go = document.querySelector(".spm-pl-go").getBoundingClientRect(), stack = document.createElement("div");
      stack.id = "sn-spm-by-toasts"; stack.className = "spm-ui"; stack.style.cssText = `left:${go.x}px;top:${go.y}px;bottom:auto;transform:none`;
      stack.innerHTML = '<div class="spm-by-toast">A row was saved</div>'; document.body.append(stack);
      const hit = document.elementFromPoint(go.x + 10, go.y + 10); stack.remove();
      return !hit.closest(".spm-pl-go");
    });
    check("a message about a row doesn't cover Submit", !covered);
    const C = "c".repeat(32);
    const before = await p.evaluate((id) => {
      document.querySelector(".ag_sprint_planning").insertAdjacentHTML("beforeend", `<div class="panel"><a class="edit-sprint-link" href="/rm_sprint.do?sys_id=${id}">EX 3</a><div class="sn-ag-table"><table><tbody id="${id}"></tbody></table></div></div>`);
      window.reloaded = [];
      return window.reloads;
    }, C);
    await p.keyboard.press("Escape");
    await h.until(() => p.evaluate((n) => window.reloads > n && !document.querySelector("#sn-spm-plan"), before), 4000, "the lists");
    check("closing it loads ServiceNow's lists again", await p.evaluate((b) => document.getElementById(b).textContent.includes("STRY0090010"), B));
    const reloaded = await p.evaluate((id) => { document.getElementById(id).closest(".panel").remove(); return window.reloaded; }, C);
    check("only the sprints the story left and went to, not every sprint on the page", [...new Set(reloaded)].sort().join() === [A, B].join(), reloaded);
    const at = () => p.evaluate(() => document.querySelector(".spm-pl-meta a")?.textContent), ready = () => h.until(() => p.evaluate(() => !!document.querySelector(".spm-rl-card.spm-cur") && !document.querySelector(".spm-pl-go:disabled")), 8000, "the window");
    await p.click("[data-mode=person]"); await p.waitForSelector(".spm-by-who"); await p.click(".spm-by-all");
    check("By person: ⇥ on the rows of unfinished stories", (await p.evaluate(() => [...document.querySelectorAll(".spm-by-story")].map((l) => l.querySelector("a").textContent.slice(-2) + !!l.querySelector(".spm-by-go")).sort().join())) === "11true,12false");
    const row = p.locator(".spm-by-story", { hasText: "STRY0090011" }), shown = (l) => l.evaluate((n) => getComputedStyle(n).opacity);
    await p.mouse.move(0, 0); await h.wait(200);
    const before2 = await shown(row.locator(".spm-by-go"));
    await row.hover(); await h.wait(250);
    check("...showing only on the row pointed at", before2 === "0" && (await shown(row.locator(".spm-by-go"))) === "1");
    await row.locator(".spm-by-go").click(); await ready();
    check("...it opens the planning window at that story", (await at()) === "STRY0090011" && !(await p.evaluate(() => window.opened.length)), await at());
    await p.keyboard.press("Escape");
    await p.evaluate((items) => { const was = window.angular.element; window.angular.element = (e) => { const x = was(e); return { ...x, isolateScope: () => ({ ...x.isolateScope(), items }) }; }; },
      stories.map((s) => ({ sys_id: s.id, short_description: { value: s.title, display_value: s.title }, state: { value: s.state, display_value: STATES[s.state] } })));
    await p.click("[data-mode=list]");
    const tr = (n) => p.locator(`#sn_ag_id_${stories.find((s) => s.num.endsWith(n)).id}`);
    await tr(12).hover();
    check("As a list: none on a finished story", !(await p.$(".spm-by-go")));
    await tr(11).hover(); await tr(11).locator(".spm-by-go").click(); await ready();
    check("...and ⇥ on the row pointed at opens it", (await at()) === "STRY0090011", await at());
    await p.keyboard.press("Escape");
    // someone who has one story in the current sprint, with the default: only their own
    await p.evaluate(() => { window.NOW = { user_id: "u2" }; localStorage.setItem("sn_spm_settings", JSON.stringify({ ...JSON.parse(localStorage.getItem("sn_spm_settings")), planMine: true })); });
    await p.click("#sn-spm-plan-btn");
    await p.waitForSelector(".spm-pl-title");
    check("only my own stories are queued", (await p.evaluate(() => [...document.querySelectorAll(".spm-rl-card b")].map((n) => n.textContent).join("|"))) === "Story 11", await plan());
    check("no errors", !errors(h).length, errors(h));
  } finally { await h.close(); }
}

// More than 1,000 stories in the sprints listed, and more than 100 sprints: ServiceNow's answers hold no more than that
async function many(check, mine) {
  const h = await start({ settings: { cardStyle: "metric", planMine: mine } });
  try {
    const p = h.page, stories = seed(); await page(h, stories);
    const old = Array.from({ length: 120 }, (_, k) => ({ id: `${k}`.padStart(32, "e"), name: `Old ${k}`, at: `2020-01-01 08:${String(k % 60).padStart(2, "0")}:00` }));
    const f = (value, display_value = value) => ({ value, display_value }), all = [...old.flatMap((s, k) => Array.from({ length: 10 }, (_, i) => ({ id: `${k * 10 + i}`.padStart(32, "d"), num: `STRY01${String(k * 10 + i).padStart(5, "0")}`, sprint: s.id, who: i ? "u2" : "u1", title: `Old story ${k}.${i}` }))),
      { id: "9".repeat(32), num: "STRY0099999", sprint: A, who: "u1", title: "The current one" }];
    const send = (r, rows) => r.fulfill({ contentType: "application/json", body: JSON.stringify({ result: rows.slice(0, Number(new URL(r.request().url()).searchParams.get("sysparm_limit"))) }) });
    await p.context().route(/table\/rm_story\?.*sprintIN/, (r) => {
      const q = new URL(r.request().url()).searchParams.get("sysparm_query"), ids = /sprintIN([^^]+)/.exec(q)[1].split(","), who = (/assigned_to=(\w+)/.exec(q) || [])[1];
      return send(r, all.filter((s) => ids.includes(s.sprint) && (!who || s.who === who)).map((s) => ({ sys_id: f(s.id), number: f(s.num), short_description: f(s.title), state: f("1", "Ready"), assigned_to: f(s.who, PEOPLE[s.who]), story_points: f("1"), sprint: f(s.sprint) })));
    });
    await p.context().route(/table\/rm_sprint\?.*sys_idIN/, (r) => {
      const ids = new URL(r.request().url()).searchParams.get("sysparm_query").slice(8).split("^")[0].split(",");
      return send(r, [...old.map((s) => [s.id, s.name, s.at, "Closed"]), SPRINTS[0]].filter((s) => ids.includes(s[0])).map(([id, name, at, state]) => ({ sys_id: f(id), short_description: f(name), start_date: f(at), state: f(state), assignment_group: f("G") })));
    });
    await p.context().route(/table\/rm_story\/9+\?/, (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify({ result: { number: f("STRY0099999"), short_description: f("The current one"), state: f("1", "Ready"), sprint: f(A, "EX 1"), assigned_to: f("u1", "Alex Rivera"), story_points: f("1"), sys_mod_count: f("1") } }) }));
    await p.evaluate((list) => { window.NOW = { user_id: "u1" }; for (const s of list) document.querySelector(".ag_sprint_planning").insertAdjacentHTML("beforeend", `<div class="panel"><a class="edit-sprint-link" href="/rm_sprint.do?sys_id=${s.id}">${s.name}</a></div>`); }, old);
    await h.turnOn();
    await p.click("#sn-spm-plan-btn");
    await h.until(() => p.evaluate(() => (document.querySelector(".spm-pl-title") || {}).value === "The current one"), 8000, "the current sprint").catch(() => {});
    const got = await p.evaluate(() => ({ title: (document.querySelector(".spm-pl-title") || {}).value, sprints: (document.querySelector("[aria-label='Sprint to plan']") || { length: 0 }).length, text: document.querySelector("#sn-spm-plan").innerText.slice(-200) }));
    check(`1,201 stories in 121 sprints, ${mine ? "mine" : "everyone's"}: the current sprint opens, and all are listed`, got.title === "The current one" && got.sprints === 121, got);
  } finally { await h.close(); }
}

module.exports = async (check) => { await cards(check); await planning(check); await Promise.all([many(check, true), many(check, false)]); };
