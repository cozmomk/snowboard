// The project page (My Projects Space): a bar with the share of projects in each status, counted from
// what the page holds. The mock has the live page's structure and its Angular scope's shape.
const { start } = require("./lib/harness");

const HTML = `<!doctype html><body style="margin:0;font:14px Lato,Arial"><div id="sn-pm-home"><div class="home-cards">
<style>body button:not(.x):not(.y){min-height:32px;padding:8px;border:1px solid #888}</style><div class="breadcrumb-container">Active = true</div><div class="home-card-container"></div></div></div><script>
  window.scope = { loaded: false, cards: [] };
  window.angular = { element: (n) => ({ scope: () => (n.id ? window.scope : { card: window.scope.cards[[...n.parentElement.children].indexOf(n)] }) }) };
  window.show = (statuses) => {
    window.scope = { loaded: true, cards: statuses.map((s) => ({ header: { status: s }, content: [{ value: s === "on_hold" ? "On hold" : s.slice(0, 1).toUpperCase() + s.slice(1), internalValue: s }] })) };
    document.querySelector(".home-card-container").innerHTML = statuses.map(() => '<div class="pm-home-card-wrpr"></div>').join("");
  };
</script></body>`;
const many = (o) => Object.entries(o).flatMap(([k, n]) => Array(n).fill(k));

module.exports = async (check) => {
  const h = await start();
  try {
    const p = h.page, asked = [];
    await p.context().route(/pmhome\.do/, (r) => r.fulfill({ contentType: "text/html", body: HTML }));
    const url = (q) => new URL(`/$pmhome.do?${q}`, p.url()).href;
    const keys = () => p.evaluate(() => [...document.querySelectorAll(".spm-pm-count, .spm-pm-key")].map((n) => [...(n.children.length ? n.children : [n])].map((x) => x.textContent).join(" ").trim()));
    const is = async (want) => { await h.until(async () => (await keys()).join("|") === want, 4000, want).catch(() => {}); return (await keys()).join("|") === want; };

    await p.goto(url("sysparm_entity=project&sysparm_sys_class_name=pm_project"));
    p.on("request", (r) => asked.push(r.url()));
    await h.wait(900);
    check("nothing while the page loads its projects", !(await keys()).length);
    await p.evaluate((s) => window.show(s), many({ red: 1, no_status: 15, green: 61, yellow: 12 }));
    check("each status with its share and count, no status included", await is("89 projects|Green 69% (61)|Yellow 13% (12)|Red 1% (1)|No status 17% (15)"), await keys());
    const w = await p.evaluate(() => { const b = document.querySelector(".spm-pm-bar"), all = b.getBoundingClientRect().width; return { n: b.children.length, first: b.children[0].getBoundingClientRect().width / all, above: b.getBoundingClientRect().bottom <= document.querySelector(".home-card-container").getBoundingClientRect().top }; });
    check("the bar is above the cards, with a piece per status as wide as its share", w.n === 4 && Math.abs(w.first - 61 / 89) < 0.01 && w.above, w);

    const visible = () => p.evaluate(() => [...document.querySelectorAll(".pm-home-card-wrpr")].map((n, i) => (n.offsetParent !== null || getComputedStyle(n).display !== "none") && window.scope.cards[i].header.status).filter((x) => x !== false).join());
    const mixed = ["green", "", "red", "yellow", "no_status", "green"], pick = (k) => p.click(`.spm-pm-key[data-at="key ${k}"]`);
    const all = "6 projects|Green 33% (2)|Yellow 17% (1)|Red 17% (1)|No status 33% (2)";
    await p.evaluate((s) => window.show(s), mixed); await is(all);
    const top = () => p.evaluate(() => document.querySelector(".spm-pm-bar").getBoundingClientRect().top), was = await top();
    await pick("green");
    check("the bar stays in place, whatever the page's own buttons look like", (await top()) === was, [was, await top()]);
    check("a click on a status shows only its projects, and the shares stay", (await visible()) === "green,green" && await is(all.replace("6 projects", "2 of 6 projects")), [await visible(), await keys()]);
    await pick("none");
    check("No status too, also those left empty", (await visible()) === ",no_status", await visible());
    await pick("none");
    check("a second click shows all again", (await visible()) === mixed.join() && await is(all), await visible());
    await p.click(".spm-pm-bar > :nth-child(2)");
    check("a piece of the bar does the same", (await visible()) === "yellow", await visible());
    await p.click(".spm-pm-all");
    check("Show all shows all", (await visible()) === mixed.join(), await visible());
    await p.focus("[data-at='key red']"); await p.keyboard.press("Enter");
    check("by keyboard, and the focus stays", (await visible()) === "red" && await p.evaluate(() => document.activeElement.dataset.at === "key red"));
    await p.evaluate(() => window.show(["red", "green", "red"])); await is("2 of 3 projects|Green 33% (1)|Red 67% (2)");
    check("a new page filter keeps the status picked", (await visible()) === "red,red", await visible());
    await p.evaluate(() => window.show(["green", "yellow"]));
    check("...unless none are left: all show", await is("2 projects|Green 50% (1)|Yellow 50% (1)") && (await visible()) === "green,yellow", await visible());

    await p.evaluate(() => window.show(["yellow", "", "on_hold"]));
    check("follows the page's filter; a status of one's own by its name, an empty one as none", await is("3 projects|Yellow 33% (1)|On hold 33% (1)|No status 33% (1)"), await keys());
    await p.evaluate((s) => window.show(s), many({ green: 300, red: 1 }));
    check("a share under half a percent isn't 0%, and the rest not 100%", await is("301 projects|Green >99% (300)|Red <1% (1)"), await keys());
    await p.evaluate(() => window.show([]));
    check("no projects: no bar", await is(""), await keys());
    await p.evaluate(() => window.show(["green"]));
    await is("1 project|Green 100% (1)");
    await p.evaluate(() => window.show(["green", "red"])); await is("2 projects|Green 50% (1)|Red 50% (1)"); await pick("red");
    await p.evaluate(() => localStorage.setItem("sn_spm_settings", '{"pmHealth":false}'));
    check("switched off in ⚙: gone, and every project shows", await is("") && (await visible()) === "green,red", await keys());
    check("asks ServiceNow for nothing", !asked.some((u) => /\/api\/now\/(table|stats)/.test(u)), asked);
    await p.evaluate(() => { localStorage.setItem("sn_spm_settings", "{}"); window.scope = {}; });
    await h.until(() => h.log.warnings.some((x) => /status bar/.test(x)), 4000, "the warning").catch(() => {});
    check("page built differently: no bar, and it says so", !(await keys()).length && h.log.warnings.some((x) => /status bar/.test(x)), h.log.warnings);

    // Show by: status, phase or state, and picks that combine
    const project = (status, phase, state) => ({ header: { status, state }, content: [{ displayName: "Status", value: status[0].toUpperCase() + status.slice(1), internalValue: status }, { displayName: "Percent complete", value: "5", internalValue: "5" }, { displayName: "Phase", value: phase, internalValue: phase.toLowerCase() }] });
    const set = (list) => p.evaluate((c) => { window.show(c.map(() => "")); window.scope.cards = c; }, list);
    const by = (k) => p.click(`[data-at="by ${k}"]`), tags = () => p.evaluate(() => [...document.querySelectorAll(".spm-pm-tag")].map((n) => n.firstChild.textContent).join());
    const shows = () => p.evaluate(() => [...document.querySelectorAll(".pm-home-card-wrpr")].flatMap((n, i) => (getComputedStyle(n).display !== "none" ? [i] : [])).join());
    await set([project("yellow", "Closing", "Open"), project("yellow", "Planning", "Pending"), project("green", "Planning", "Work in Progress"), project("green", "", "Pending"), project("no_status", "Gate 9", "Pending")]);
    await is("5 projects|Green 40% (2)|Yellow 40% (2)|No status 20% (1)");
    await by("phase");
    check("by phase: in the order the work happens, a phase of one's own after, none last", await is("5 projects|Planning 40% (2)|Closing 20% (1)|Gate 9 20% (1)|No phase 20% (1)"), await keys());
    const shades = await p.evaluate(() => [...document.querySelectorAll(".spm-pm-bar > span")].map((n) => n.style.background));
    check("each phase has a shade of its own", new Set(shades).size === 4, shades);
    await by("state");
    check("by state", await is("5 projects|Pending 60% (3)|Open 20% (1)|Work in Progress 20% (1)"), await keys());
    await by("status"); await pick("yellow"); await by("phase");
    check("a pick in one counts in the others", await is("2 of 5 projects|Planning 50% (1)|Closing 50% (1)") && (await tags()) === "Status: Yellow" && (await shows()) === "0,1", [await keys(), await tags()]);
    await pick("planning");
    check("...and two combine, the bar keeping its split", await is("1 of 5 projects|Planning 50% (1)|Closing 50% (1)") && (await tags()) === "Status: Yellow,Phase: Planning" && (await shows()) === "1", [await keys(), await tags()]);
    await by("status");
    check("back to status: its split among that phase", await is("1 of 5 projects|Green 50% (1)|Yellow 50% (1)"), await keys());
    await p.focus("[data-at='tag status']"); await p.keyboard.press("Enter");
    check("a tag removes its pick, and the focus isn't lost", (await tags()) === "Phase: Planning" && (await shows()) === "1,2" && await p.evaluate(() => document.activeElement.dataset.at === "by status"), await tags());
    await p.click(".spm-pm-all");
    check("Show all removes every pick", !(await tags()) && (await shows()) === "0,1,2,3,4" && await is("5 projects|Green 40% (2)|Yellow 40% (2)|No status 20% (1)"), await keys());

    // Sort by percent complete. The page's own list is reordered, and its cards follow, as Angular does it
    const done = (list) => p.evaluate((c) => {
      const draw = () => { document.querySelector(".home-card-container").innerHTML = window.scope.cards.map(() => '<div class="pm-home-card-wrpr"></div>').join(""); };
      window.scope = { loaded: true, $evalAsync: (fn) => { window.sorts = (window.sorts || 0) + 1; fn(); draw(); }, cards: c.map(([name, pct, status]) => ({ name, header: { status, state: "Open" }, content: [{ displayName: "Percent complete", value: `${pct}%`, internalValue: pct }] })) };
      draw();
    }, list);
    const order = () => p.evaluate(() => [...document.querySelectorAll(".pm-home-card-wrpr")].flatMap((n, i) => (getComputedStyle(n).display !== "none" ? [window.scope.cards[i].name] : [])).join(""));
    const sort = "[data-at='sort percent']", arrow = () => p.textContent(sort);
    await done([["a", "5", "green"], ["b", "", "red"], ["c", "100", "green"], ["d", "40.5", "red"], ["e", "5", "green"], ["f", "0", "green"]]);
    await is("6 projects|Green 67% (4)|Red 33% (2)");
    check("not sorted until asked", (await order()) === "abcdef" && (await arrow()) === "Percent complete" && !(await p.evaluate(() => window.sorts)), await order());
    await p.focus(sort); await p.keyboard.press("Enter");
    check("sort by percent complete: most first, as numbers, ties as they were, none known last", (await order()) === "cdaefb" && (await arrow()) === "Percent complete▼", [await order(), await arrow()]);
    check("...the focus stays on it", await p.evaluate(() => document.activeElement.dataset.at === "sort percent"));
    await pick("green");
    check("...with a pick, only those, still sorted", (await order()) === "caef", await order());
    await p.click(".spm-pm-all");
    await p.click(sort);
    check("a second click: least first, none known still last", (await order()) === "faedcb" && (await arrow()) === "Percent complete▲", await order());
    const sorts = await p.evaluate(() => window.sorts); await h.wait(1200);
    check("sorted once, not over and over", (await p.evaluate(() => window.sorts)) === sorts);
    await done([["x", "70", "green"], ["y", "20", "red"], ["z", "30", "red"]]);
    await is("3 projects|Green 33% (1)|Red 67% (2)");
    check("a new page filter stays sorted", (await order()) === "yzx", await order());
    await p.click(sort);
    check("a third click: the page's own order", (await order()) === "xyz" && (await arrow()) === "Percent complete", await order());
    await p.click(sort);
    await p.evaluate(() => localStorage.setItem("sn_spm_settings", '{"pmHealth":false}'));
    await h.until(async () => !(await keys()).length, 4000, "off").catch(() => {});
    check("switched off in ⚙ while sorted: the page's own order is back", (await order()) === "xyz", await order());
    await p.evaluate(() => localStorage.setItem("sn_spm_settings", "{}"));

    // Age, budget and project manager
    const id = (n) => String(n + 1).padStart(32, "0"), by2 = (k) => p.click(`[data-at="sort ${k}"]`), names = () => p.evaluate(() => [...document.querySelectorAll("[data-at^='sort ']")].map((n) => n.textContent).join());
    let refuse = false;
    const money = [["500", "9000"], ["0", "700"], ["", ""], ["1000", "0"], ["0", "20"]];
    await p.context().route(/\/api\/now\/(table|stats)\/(pm_project|project_status|pm_project_task|rm_story)\?/, (r) => {
      if (!/pmhome/.test(r.request().frame().url())) return r.fallback();
      if (!/table\/pm_project\?/.test(r.request().url())) return r.fulfill({ json: { result: [] } });
      return refuse ? r.fulfill({ status: 403, json: { error: {} } }) : r.fulfill({ json: { result: money.map(([b, c], i) => ({ sys_id: id(i), priority: "4", budget_cost: b, cost: c, work_cost: "0" })) } });
    });
    const full = async (list) => { await done(list.map(([n]) => [n, "5", "green"])); await p.evaluate((l) => {
      window.g_user_date_format = "MM-dd-yyyy"; window.g_ck = "t";
      window.scope.cards.forEach((c, i) => { c.projectId = l[i][3]; Object.assign(c.header, { title: c.name, managerName: l[i][1], dates: [{ displayName: l[i][2].includes("A") ? "Actual start date" : "Planned start date", value: l[i][2] }, { displayName: "Planned end date", value: "01-01-2020" }] }); });
      const drawn = window.scope.$evalAsync; window.scope.$evalAsync = (fn) => { drawn(fn); window.fill(); };
      window.fill = () => document.querySelectorAll(".pm-home-card-wrpr").forEach((n) => { n.innerHTML = '<div class="sn-tile"><div class="card"></div></div>'; }); window.fill();
    }, list.map((x, i) => [...x, id(i)])); };
    const five = [["a", "Sam Lee", "03-01-2026 (A)"], ["b", "ana Diaz", "12-15-2025"], ["c", "", "02-10-2027"], ["d", "Sam Lee", ""], ["e", "Émile Roy", "03-01-2026"]];
    const goes = async (want) => { await h.until(async () => (await order()) === want, 4000, want).catch(() => {}); return (await order()) === want; };
    await full(five);
    await h.until(async () => (await names()) === "Percent complete,Age,Budget,Project manager", 4000, "sorts").catch(() => {});
    check("four sorts to choose from", (await names()) === "Percent complete,Age,Budget,Project manager", await names());
    await by2("age");
    check("age: the earliest start first, by date and not as text; not started yet after, no date last", await goes("baecd") && (await names()).includes("Age▼"), await order());
    await by2("age");
    check("...turned around, no date still last", await goes("caebd"), await order());
    await by2("budget");
    check("budget: the largest first, planned cost where there's none, neither last", await goes("dbaec") && (await names()) === "Percent complete,Age,Budget▼,Project manager", [await order(), await names()]);
    await by2("budget"); check("...and the smallest first", await goes("eabdc"), await order());
    await by2("manager");
    check("project manager: A to Z whatever the case or accent, the same one together, none last", await goes("beadc") && (await names()).endsWith("manager▲"), [await order(), await names()]);
    await by2("manager"); check("...and Z to A", await goes("adebc"), await order());
    await by2("manager"); check("...and the page's own order", await goes("abcde"), await order());
    await by2("budget"); await goes("dbaec");
    await full(five.slice(0, 2));
    check("a new page filter: sorted by budget once its costs are read", await goes("ba"), await order());
    await by2("budget"); await by2("budget");
    refuse = true; await full(five.slice(0, 3));
    await h.until(async () => !(await names()).includes("Budget"), 4000, "no budget").catch(() => {});
    check("costs refused: no Budget, the others stay", (await names()) === "Percent complete,Age,Project manager" && (await order()) === "abc", await names());
    refuse = false;

    await p.goto(url("sysparm_entity=program"));
    await p.evaluate(() => window.show(["green"]));
    await h.wait(1200);
    check("not on the page's other uses, such as programs", !(await keys()).length);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
