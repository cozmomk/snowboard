// The Sprint Planning page: a double-click on a story's points edits them, By person and in ServiceNow's own
// lists, the backlog included. The mock's lists are drawn from a scope, as Angular draws the live page's.
const { start } = require("./lib/harness");

const A = "a".repeat(32);
const HTML = `<!doctype html><body style="margin:0;font:14px Lato,Arial"><style>.filters-left{display:flex}</style>
<div class="ag_sprint_planning"><div class="filters-left"></div>
<div class="panel"><div class="panel-heading"><a class="edit-sprint-link" href="/rm_sprint.do?sys_id=${A}">EX 1</a></div><div class="panel-collapse in"><div class="sn-ag-table"><table><thead></thead><tbody id="${A}"></tbody></table></div></div></div>
<div class="panel"><div class="panel-heading">Backlog</div><div class="panel-collapse in"><div class="sn-ag-table"><table><thead></thead><tbody id="backlog"></tbody></table></div></div></div></div></body>`;

module.exports = async (check) => {
  const h = await start({ settings: { spBy: "person" } });
  try {
    const p = h.page, saves = [];
    const story = (n, sprint, who, points) => ({ order: "7", id: String(n).padStart(32, "0"), num: `STRY00900${n}`, sprint, who, points });
    const stories = [story(10, A, "Alex Rivera", "5"), story(11, A, "Alex Rivera", "3"), story(12, A, "Jordan Lee", ""), story(20, "", "Sam Patel", "8")];
    const at = (n) => stories.find((s) => s.num.endsWith(n));
    let mode = "";
    const f = (value, display_value = value) => ({ value, display_value });
    const rec = (s) => ({ sys_id: f(s.id), number: f(s.num), short_description: f(`Story ${s.num}`), state: f("1", "Ready"), assigned_to: f(`id ${s.who}`, s.who), story_points: f(s.points), order: f(s.order), sprint: f(s.sprint) });
    const send = (r, result, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify({ result }) });
    await p.context().route(/agile_board\.do/, (r) => r.fulfill({ contentType: "text/html", body: HTML }));
    await p.context().route(/\/api\/now\/table\/rm_story\?.*sprint%3D/, (r) => send(r, stories.filter((s) => s.sprint === A).map(rec)));
    await p.context().route(/\/api\/now\/table\/rm_story\/\w+/, (r) => {
      const s = stories.find((x) => r.request().url().includes(x.id));
      if (r.request().method() === "PATCH") {
        saves.push([s.num.slice(-2), r.request().postDataJSON()]);
        if (mode === "refuse") return send(r, null, 403);
        const b = r.request().postDataJSON();
        if ("story_points" in b) s.points = b.story_points; else s.order = b.order;
        if (mode === "lose") return r.abort("connectionreset");
      }
      return send(r, { sys_id: s.id, story_points: s.points, order: s.order });
    });
    await p.exposeFunction("mockItems", (id) => stories.filter((s) => (s.sprint || "backlog") === id).map((s) => ({ ...rec(s), sys_id: s.id })));
    await p.goto(new URL("/$agile_board.do", p.url()).href);
    await p.evaluate(async () => {
      const scopes = new Map(), cols = [{ name: "original_task", label: "Number", width: 3 }, { name: "story_points", label: "Points", width: 1 }, { name: "order", label: "Order", width: 1 }];
      window.heads = 0;
      for (const t of document.querySelectorAll(".sn-ag-table")) {
        const body = t.querySelector("tbody");
        t.querySelector("thead").innerHTML = `<tr><th></th>${cols.map((c) => `<th>${c.label}</th>`).join("")}</tr>`;
        [...t.querySelectorAll("th")].slice(1).forEach((th, i) => scopes.set(th, { column: cols[i] }));
        const s = { displayColumns: cols, items: [], query: "ORDERBYglobal_rank", pagination: { totalItems: 1 }, $evalAsync(fn) { fn(); s.draw(); },
          draw() { body.innerHTML = s.items.map((x) => `<tr id="sn_ag_id_${x.sys_id}"><td></td><td><a href="/rm_story.do?sys_id=1">${x.number.value}</a></td><td><span class="badge">${x.story_points.value}</span></td><td>${x.order.value}</td></tr>`).join(""); },
          async getTableData() { s.items = await window.mockItems(body.id); s.draw(); } };
        scopes.set(t, s);
        await s.getTableData();
      }
      window.angular = { element: (e) => ({ isolateScope: () => scopes.get(e), scope: () => scopes.get(e) || { hdr: { getStoryPoints() { window.heads++; } } } }) };
    });
    await p.waitForSelector(".spm-by-who"); await p.click(".spm-by-all");
    const pts = (n) => p.locator(".spm-by-story", { hasText: `STRY00900${n}` }).locator(".spm-by-num:not(.spm-by-wide)"), order = (n) => p.locator(".spm-by-story", { hasText: `STRY00900${n}` }).locator(".spm-by-wide"), box = p.locator(".spm-by-edit");
    const toast = () => p.evaluate(() => [...document.querySelectorAll(".spm-by-toast span")].map((x) => x.textContent).join("; "));
    const said = (re) => h.until(async () => re.test(await toast()), 5000, `${re}`).catch(async (e) => { throw new Error(`${e.message}: ${await toast()}`); });
    const sums = () => p.evaluate(() => [...document.querySelectorAll(".spm-by-sum b")].map((b) => b.textContent).join());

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

    await order(10).dblclick();
    check("Order opens the same way", (await box.inputValue()) === "7");
    await box.fill("2.5"); await box.press("Enter"); await said(/isn't a whole number/);
    await order(10).dblclick(); await box.fill("2"); await box.press("Enter"); await said(/0090010 now has order 2/);
    check("only the order is saved, and shown", JSON.stringify(saves[saves.length - 1]) === JSON.stringify(["10", { order: "2" }]) && (await order(10).textContent()) === "2" && (await pts(10).textContent()) === "5", saves[saves.length - 1]);
    await p.click("#sn-spm-by-toast >> text=Undo"); await said(/back to order 7/);
    check("Undo puts the order back", at(10).order === "7" && (await order(10).textContent()) === "7");

    const cell = (id, i) => p.locator(`#sn_ag_id_${at(id).id} td`).nth(i);
    await cell(20, 1).dispatchEvent("dblclick");
    check("in ServiceNow's list only the Points column is edited", !(await box.count()));
    await cell(20, 2).dblclick(); await box.fill("6"); await box.press("Enter"); await said(/0090020 now has 6 points/);
    check("the backlog's points too", at(20).points === "6" && (await cell(20, 2).textContent()) === "6");
    await p.click("[data-mode=list]");
    await cell(10, 2).dblclick(); await box.fill(""); await box.press("Enter"); await said(/0090010 now has no points/);
    check("and a sprint's, As a list; emptied means no points", at(10).points === "" && (await cell(10, 2).textContent()) === "");
    await cell(20, 3).dblclick(); await box.fill("1"); await box.press("Enter"); await said(/0090020 now has order 1/);
    check("Order in ServiceNow's lists too", at(20).order === "1" && (await cell(20, 3).textContent()) === "1");
    check("no page errors", !h.log.errors.length, h.log.errors);
  } finally { await h.close(); }
};
