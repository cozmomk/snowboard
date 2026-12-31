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

    await p.goto(url("sysparm_entity=program"));
    await p.evaluate(() => window.show(["green"]));
    await h.wait(1200);
    check("not on the page's other uses, such as programs", !(await keys()).length);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
