// The project page's compact cards: drawn inside ServiceNow's own, from the page's data and a few reads.
const { start } = require("./lib/harness");

const HTML = `<!doctype html><body style="margin:0;font:13px Lato,Arial"><style>.home-card-container{display:flex;flex-wrap:wrap}.pm-home-card-wrpr{width:360px}.sn-tile{margin:0 12px 20px;height:332px}#sn-pm-home .home-cards .card{height:330px;border:1px solid #ddd;border-top:4px solid #71e279}</style>
<div id="sn-pm-home"><div class="home-cards"><div class="home-card-container"></div></div></div><script>
  window.g_ck = "t"; window.g_user_date_format = "MM-dd-yyyy"; window.opened = [];
  window.scope = { loaded: false, cards: [] };
  window.angular = { element: (n) => ({ scope: () => (n.id ? window.scope : { card: window.scope.cards[[...n.parentElement.children].indexOf(n)] }) }) };
  window.show = (cards) => {
    window.scope = { loaded: true, cards };
    document.querySelector(".home-card-container").innerHTML = cards.map((c, i) => '<div class="pm-home-card-wrpr"><div class="sn-tile"><div class="card" role="button" tabindex="0"><div class="card-block native"><div class="header-user-img">' + (i === 5 ? '<span style="background:url(face.iix) center no-repeat"></span>' : "<span>AB</span>") + '</div></div><div class="footer card-block native">x</div></div></div></div>').join("");
    document.querySelectorAll(".card").forEach((n, i) => n.addEventListener("click", () => window.opened.push(i)));
  };
</script></body>`;
const id = (n) => String(n).padStart(32, "0");
const ymd = (ago) => { const d = new Date(); d.setDate(d.getDate() - ago); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const ago = (days) => new Date(Date.now() - days * 864e5).toISOString().slice(0, 19).replace("T", " ");
const card = (n, o = {}) => ({ projectId: id(n), className: "pm_project", usersCurrencySymbol: "$",
  header: { title: `Project ${n}`, status: "green", state: "Work in Progress", managerName: "Pat Doe", initials: "PD", avtar: "", dates: [{ value: "02-02-2026 (A)", displayName: "Actual start date" }, { value: "03-27-2027", displayName: "Planned end date" }], ...o.header },
  content: [{ displayName: "Status", value: "Green", internalValue: "green" }, { displayName: "Percent complete", value: "61.93%", internalValue: "61.93" }, { displayName: "Phase", value: "Executing", internalValue: "executing" }],
  footer: { activity: [{ displayName: "Updates", value: o.updates || "0 Risks, 0 Issues, 0 Actions, 0 Delayed tasks" }, { displayName: "Last missed milestone", value: o.missed || "No last missed milestone" }] } });

module.exports = async (check) => {
  const h = await start();
  try {
    const p = h.page, saves = [], noted = [], asked = [], refuse = new Set();
    const costs = { 1: ["3", 480000, 500000, 310000], 2: ["2", 0, 1234000, 0], 3: ["1", 480000, 495000, 524000], 4: ["4", 0, 0, 0], 5: ["4", 0, 75000, 0], 6: ["4", 90000, 0, 0], 7: ["4", 0, 100000, 40000] };
    const reports = { 1: [14, "green"], 2: [15, "yellow"], 3: [29, "red"], 5: [100, ""], 6: [0, "green"], 7: [40, "green"] };
    const answer = (u) => {
      const q = u.searchParams.get("sysparm_query") || "", table = u.pathname.split("/").pop(), stats = u.pathname.includes("/stats/");
      const group = (o) => Object.entries(o).map(([k, s]) => ({ stats: s, groupby_fields: [{ field: "x", value: id(k) }] }));
      if (table === "sys_journal_field") return group({ 1: { count: "2", max: { sys_created_on: ago(6.5) } }, 2: { count: "1", max: { sys_created_on: ago(40.5) } }, 99: { count: "1", max: {} } });
      if (table === "pm_project" && /work_notes/.test(u.search)) { noted.push(q); return [{ sys_id: id(1), work_notes: "12-25-2026 10:34:54 - Ana Lopez (Work Notes (Internal Only))\nVendor <b>signed</b> the contract, and the second delivery is planned for the middle of January\n\n11-05-2026 13:49:45 - Bo Li (Work Notes (Internal Only))\nOlder one\n\n" }]; }
      if (table === "pm_project") return Object.entries(costs).map(([k, [priority, b, c, w]]) => ({ sys_id: id(k), priority, budget_cost: String(b), cost: String(c), work_cost: String(w), capex_cost: "0", opex_cost: "0", forecast_cost: "0" }));
      if (table === "project_status" && stats) return group({ ...Object.fromEntries(Object.entries(reports).map(([k, [d]]) => [k, { max: { as_on: `${ymd(d)} 00:00:00` } }])), 99: { max: { as_on: ymd(1) } } });
      if (table === "project_status" && /^project=/.test(q)) return [{ as_on: ymd(15), executive_summary: "<p>Two rooms are done.</p><p>The third <b>waits</b>.</p><img src=x onerror='window.bad=1'>", schedule: "yellow", scope: "green", cost: "yellow", resources: "green", u_next_milestone_date: "2027-01-22" }];
      if (table === "project_status") return Object.entries(reports).filter(([, [d]]) => d < 60).flatMap(([k, [d, cost]]) => [{ project: id(k), as_on: ymd(d), cost }, { project: id(k), as_on: ymd(d + 14), cost: "red" }]);
      if (table === "pm_project_task" && stats) return group({ 1: { count: "3" }, 2: { count: "9" }, 3: { count: "9" }, 5: { count: "1" }, 6: { count: "1" }, 7: { count: "1" } });
      if (table === "pm_project_task") return [...[12, 8, 5, 3, 2, 1].map((d) => ({ short_description: `Late ${d}`, end_date: `${ymd(d)} 12:00:00`, sys_updated_on: `${ymd(3)} 12:00:00` })), { short_description: "Coming up", end_date: `${ymd(-20)} 12:00:00`, sys_updated_on: `${ymd(2)} 12:00:00` }, { short_description: "No date", end_date: "", sys_updated_on: `${ymd(9)} 12:00:00` }];
      const v = (value, display_value = value) => ({ value, display_value }), rec = (link, to, name, o) => ({ short_description: v(name), [link]: v(id(to)), ...o });
      if (table === "risk") return [rec("task", 1, "Slow vendor", { risk_value: v("3", "3 - Low"), state: v("accept", "Accept") }), rec("task", 1, "Key person leaves", { risk_value: v("2", "2 - Medium"), state: v("mitigate", "Mitigate") }), rec("task", 9, "Another project's", { risk_value: v("1", "1 - High"), state: v("x") })];
      if (table === "issue") return [rec("top_task", 2, "Login fails", { priority: v("2", "2 - High"), due_date: v("2027-01-05") })];
      if (table === "project_action") return Array.from({ length: 8 }, (_, i) => rec("parent", 2, `Action ${i}`, { priority: v("4", "4 - Low"), due_date: v("") }));
      if (table === "rm_story" && !stats) return [rec("project", 2, "Build the form", { state: v("2", "Work in progress") })];
      return group({ 1: { count: "3" }, 2: { count: "1" } });
    };
    await p.context().route(/pmhome\.do/, (r) => r.fulfill({ contentType: "text/html", body: HTML }));
    await p.context().route(/\/api\/now\/(table|stats)\/(pm_project|project_status|pm_project_task|rm_story|risk|issue|project_action|sys_journal_field)\?/, (r) => {
      const u = new URL(r.request().url()); if (!/pmhome/.test(r.request().frame().url())) return r.fallback();
      const name = u.pathname.replace("/api/now/", ""); asked.push(name);
      return refuse.has(name) ? r.fulfill({ status: 403, json: { error: {} } }) : r.fulfill({ json: { result: answer(u) } });
    });
    const url = (q) => new URL(`/$pmhome.do?${q}`, p.url()).href;
    const text = (i) => p.evaluate((k) => { const n = document.querySelectorAll(".pm-home-card-wrpr")[k]?.querySelector(".spm-pm-card"); return n ? [...n.children].filter((x) => x.childNodes.length).map((x) => x.innerText.replace(/\s+/g, " ").trim()) : []; }, i);
    const tone = (i, t) => p.evaluate(([k, t]) => [...document.querySelectorAll(".pm-home-card-wrpr")[k].querySelectorAll(".spm-pm-pill")].find((n) => n.textContent === t)?.className.replace(/spm-pm-pill ?/, ""), [i, t]);
    const tip = async (i, nth, want) => { await p.mouse.move(2, 700); await p.locator(".pm-home-card-wrpr").nth(i).locator(".spm-pm-line").nth(nth).hover(); const get = () => p.evaluate(() => document.querySelector(".spm-note-tip")?.innerText.replace(/\s+/g, " ")); await h.until(async () => want.test(await get()), 4000, "tip").catch(() => {}); return (await get()) || ""; };
    const show = (cards) => p.evaluate((c) => window.show(c), cards);
    const all = [card(1, { updates: "1 Risks, 0 Issues, 0 Actions, 0 Delayed tasks" }), card(2, { updates: "0 Risks, 1 Issues, 2 Actions, 2 Delayed tasks", missed: "Vendor sign-off" }), card(3, { header: { title: "<b>A long name</b> that needs more than one line to be read in full" } }),
      card(4, { header: { status: "no_status", managerName: "", initials: "" } }), card(5, { header: { state: "Pending" } }), card(6), card(7, { header: { state: "Closed Complete", dates: [{ value: "x" }, { value: "12-01-2026 (A)", displayName: "Actual end date" }] } }), card(8, { header: { state: "Pending" }, updates: "Something else" })];
    await p.goto(url("sysparm_entity=project"));
    await show(all);
    await h.until(async () => (await text(0))[5]?.includes("stories") && (await text(1)).join().includes("Yellow") && (await text(3)).join().includes("No active"), 6000, "cards").catch(() => {});
    const is = async (i, want) => JSON.stringify(await text(i)) === JSON.stringify(want);
    check("a healthy project: spent of budget, 14 days isn't late, counts only when there are any", await is(0, ["Project 1 PD", "Green · Executing Due Mar 27, 2027", "62%", "Last report 14 days ago", "Cost $310K spent of $480K", "1 risk 3 stories", "6d “Vendor signed the contract, and the second delivery is planned for the middle of January” – AL"]) && await tone(0, "14 days ago") === undefined, await text(0));
    check("15 days is amber, High priority, planned cost with the last report's rating", await is(1, ["Project 2 High PD", "Green · Executing Due Mar 27, 2027", "62%", "Last report 15 days ago", "Cost $1.23M planned Yellow", "2 late tasks 1 issue 2 actions 1 story", "40d Latest work note"]) && await tone(1, "15 days ago") === "spm-pm-amber" && await tone(1, "Yellow") === "spm-pm-amber", await text(1));
    check("over budget and past 28 days are red, Critical priority, a name is only text", (await text(2))[4] === "Cost $524K spent of $480K $44K over" && await tone(2, "$44K over") === "spm-pm-red" && await tone(2, "29 days ago") === "spm-pm-red" && (await text(2))[0].startsWith("<b>A long name</b>") && (await text(2))[0].endsWith("Critical PD"), await text(2));
    check("a lot missing: said plainly", await is(3, ["Project 4 ?", "No status · Executing Due Mar 27, 2027", "62%", "Last report None yet", "Cost None entered", "No active tasks"]) && await tone(3, "None yet") === "spm-pm-amber", await text(3));
    check("no rating from a report too old to have been read, and another state is named", (await text(4))[1].startsWith("Green · Executing · Pending") && (await text(4))[4] === "Cost $75K planned", await text(4));
    check("a report from today, only a budget", (await text(5))[3] === "Last report Today" && (await text(5))[4] === "Cost $90K budget · Green", await text(5));
    check("a manager's photo in place of the initials", (await text(5))[0] === "Project 6" && await p.evaluate(() => /face\.iix/.test(document.querySelectorAll(".spm-pm-who")[5].style.background)), await text(5));
    check("a closed project isn't marked late", (await text(6))[1].endsWith("Ended Dec 1, 2026") && (await text(6))[3] === "Last report 40 days ago" && await tone(6, "40 days ago") === undefined && (await text(6))[4] === "Cost $40K spent, $100K planned · Green", await text(6));
    check("no report on a pending project is only grey; updates worded otherwise stay as they are", await tone(7, "None yet") === undefined && (await text(7))[5] === "Something else", await text(7));
    const size = await p.evaluate(() => ({ native: [...document.querySelectorAll(".native")].filter((n) => n.offsetParent).length, h: [...document.querySelectorAll(".card")].map((n) => n.offsetHeight), tiles: [...document.querySelectorAll(".sn-tile")].map((n) => n.offsetHeight) }));
    check("ServiceNow's parts are hidden and the card is shorter, as tall as its neighbours", !size.native && size.h[0] < 230 && size.h.slice(0, 2).every((x) => x === size.h[0]), size);
    check("read once for all projects: seven reads, notes only where there are any", asked.length === 7 && noted.length === 1 && !noted[0].includes(id(3)) && noted[0].includes(id(2)), asked);

    const t1 = await tip(1, 0, /Schedule/);
    check("hover: the report's text without its markup, its ratings and the next milestone", /Two rooms are done\. The third waits\. ?Schedule ?Yellow/.test(t1) && /Next milestone ?Jan 22, 2027/.test(t1) && /15 days old/.test(t1) && !(await p.evaluate(() => window.bad)), t1);
    const t2 = await tip(2, 1, /Over budget/);
    check("hover: every cost there is, with the last report's rating", /Budget ?\$480K ?Planned ?\$495K ?Spent to date ?\$524K ?Over budget ?\$44K \(9%\) ?Rating in the last report ?Red/.test(t2), t2);
    const over = async (i, sel, want) => { await p.mouse.move(2, 700); await p.locator(".pm-home-card-wrpr").nth(i).locator(sel).hover(); const get = () => p.evaluate(() => document.querySelector(".spm-note-tip")?.innerText.replace(/\s+/g, " ")); await h.until(async () => want.test(await get()), 4000, "tip").catch(() => {}); return (await get()) || ""; };
    const risks = await over(0, "[data-kind=risks]", /Medium/), issues = await over(1, "[data-kind=issues]", /Login/), actions = await over(1, "[data-kind=actions]", /Action 5/), stories = await over(1, "[data-kind=stories]", /Build/);
    check("hover on the risks: this project's risks, highest first, not its tasks", /^Risks ?Key person leaves ?Medium · Mitigate ?Slow vendor ?Low · Accept$/.test(risks), risks);
    check("hover on the issues, actions and stories: each its own", /^Issues ?Login fails ?High · due Jan 5, 2027$/.test(issues) && /^Actions ?Action 0 ?Low.*Action 5 ?Low ?and 2 more$/.test(actions) && /^Active stories ?Build the form ?Work in progress$/.test(stories), [issues, actions, stories]);
    const bar = await over(0, ".spm-pm-done", /Coming up/);
    check("hover on percent complete: the tasks, late or not", /^Percent complete: 61\.93% ?Late 12/.test(bar), bar);
    const wn = await over(0, ".spm-pm-note", /Vendor/), one = await p.evaluate(() => { const q = document.querySelector(".spm-pm-quote"), c = q.closest(".spm-pm-card"); return q.offsetHeight < 25 && q.scrollWidth > q.clientWidth && c.scrollWidth <= c.clientWidth; });
    check("the latest work note: one line on the card, the whole on hover with who and when", one && /^Work note by Ana Lopez, \w+ \d+, \d{4} ?Vendor signed the contract.*January$/.test(wn), [one, wn]);
    const t3 = await over(1, "[data-kind=tasks]", /Late 12/);
    check("hover: late tasks, oldest first, the next one, last update, missed milestone", /Late 12 ?12 days late.*Late 2 ?2 days late and 1 more late ?Next: Coming up.*Tasks last updated 2 days ago ?Last missed milestone: Vendor sign-off/.test(t3), t3);
    // Writing a work note on the card
    let mode = "ok", stored = [];
    await p.context().route(/\/api\/now\/table\/(pm_project\/|sys_journal_field)/, (r) => {
      const q = r.request();
      if (q.method() === "PATCH") {
        const text = q.postDataJSON().work_notes; saves.push([new URL(q.url()).pathname.split("/").slice(-2).join("/"), Object.keys(q.postDataJSON()).join(), text]);
        if (mode === "refused") return r.fulfill({ status: 403, json: { error: { message: "No" } } });
        if (mode !== "ignored") stored.unshift(text);
        return mode === "lost" ? r.abort() : r.fulfill({ json: { result: { sys_id: "x", work_notes: "" } } });
      }
      return /sys_journal_field/.test(q.url()) ? r.fulfill({ json: { result: stored.map((value) => ({ value, sys_created_on: ago(0) })) } }) : r.fulfill({ json: { result: { work_notes: "" } } });
    });
    const at = (i, sel) => p.locator(".pm-home-card-wrpr").nth(i).locator(sel), msg = (i) => at(i, ".spm-sk-compmsg").textContent({ timeout: 500 }).catch(() => "");
    const lineOf = (i) => at(i, ".spm-pm-noteline").innerText({ timeout: 500 }).then((x) => x.replace(/\s+/g, " ").trim(), () => "");
    const openedWas = await p.evaluate(() => window.opened.length);
    check("the speech bubble is on every card, with a note or without", await p.locator(".spm-pm-write").count() === 8 && await at(0, ".spm-pm-noteline .spm-pm-write").count() === 1 && await at(3, ".spm-pm-counts .spm-pm-write").count() === 1);
    await at(3, ".spm-pm-write").click(); await p.keyboard.type("First note, with spaces"); await at(0, ".spm-pm-write").focus(); await p.keyboard.press("Enter"); await p.keyboard.type("Half a note");
    await p.evaluate(() => { const c = window.scope.cards; c[3] = { ...c[3] }; }); await h.wait(900);
    check("a redraw keeps what's being typed", await at(3, "textarea").inputValue() === "First note, with spaces" && await at(0, "textarea").inputValue() === "Half a note" && !saves.length);
    await p.keyboard.press("Escape");
    check("Esc closes it and saves nothing", !(await at(0, "textarea").count()) && !saves.length);
    mode = "refused"; await at(3, ".spm-sk-compsave").click(); await h.until(async () => /403/.test(await msg(3)), 3000, "refused").catch(() => {});
    check("refused: it says so and keeps the text", /Not saved.*403/.test(await msg(3)) && await at(3, "textarea").inputValue() === "First note, with spaces", await msg(3));
    mode = "ignored"; await at(3, ".spm-sk-compsave").click(); await h.until(async () => /doesn't show/.test(await msg(3)), 3000, "ignored").catch(() => {});
    check("ServiceNow says OK but keeps no note: not shown as saved", /doesn't show/.test(await msg(3)), await msg(3));
    mode = "lost"; await at(3, ".spm-sk-compsave").click(); await h.until(async () => /Not saved/.test(await msg(3)) && !(await at(3, ".spm-sk-compsave").isDisabled()) && stored.length, 3000, "lost").catch(() => {});
    mode = "ok"; const before = saves.length; await at(3, ".spm-sk-compsave").click(); await h.until(async () => /First note/.test(await lineOf(3)), 3000, "saved").catch(() => {});
    check("after a lost answer, a retry finds the note and doesn't post it twice", saves.length === before && stored.length === 1 && await lineOf(3) === "today “First note, with spaces” – you", [saves, await lineOf(3)]);
    await at(0, ".spm-pm-write").click(); await p.keyboard.type("All good"); await p.keyboard.press("Control+Enter"); await h.until(async () => /All good/.test(await lineOf(0)), 3000, "saved").catch(() => {});
    check("Ctrl+Enter saves only the work note, to that project, and the card shows it", JSON.stringify(saves.at(-1)) === JSON.stringify([`pm_project/${id(1)}`, "work_notes", "All good"]) && await lineOf(0) === "today “All good” – you", [saves.at(-1), await lineOf(0)]);
    check("none of it opened a project", await p.evaluate(() => window.opened.length) === openedWas);
    const n = asked.length; await tip(1, 0, /Schedule/);
    check("a second hover asks nothing", asked.length === n, asked);
    await p.locator(".spm-pm-line").first().click();
    check("a click still opens the project", (await p.evaluate(() => window.opened.join())) === "0");

    // Sorted by age, manager or budget: the cards say so. Made to stay in place here: only the text matters
    await p.evaluate(() => { window.scope.$evalAsync = () => {}; });
    const by = (k) => p.click(`[data-at="sort ${k}"]`), meta = async () => { const out = []; for (let i = 0; i < 8; i++) out.push((await text(i))[1].replace(/^.*(Executing|Pending|Complete) /, "")); return out; };
    const back = (y, mo, d) => { const n = new Date(), x = new Date(n.getFullYear() - y, n.getMonth() - mo, Math.min(n.getDate(), 28) - d); return `${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}-${x.getFullYear()}`; };
    const start0 = (value, displayName) => ({ value, displayName });
    await p.evaluate((d) => d.forEach((x, i) => { window.scope.cards[i].header.dates[0] = x; }), [start0(`${back(1, 4, 0)} (A)`, "Actual start date"), start0(back(0, 2, 0), "Planned start date"), start0(ymd(-10).replace(/^(\d+)-(.*)$/, "$2-$1"), "Planned start date"), start0("", "Planned start date"), start0(`${back(2, 0, 0)} (A)`, "Actual start date")]);
    await by("age");
    const ages = await meta();
    check("sorted by age: each card says its age, from the actual or planned start, in place of the due date", ages[0] === "Age 1 yr 4 mo" && ages[1] === "Age 2 mo" && ages[2] === "Starts in 10 days" && ages[3] === "No start date" && ages[4] === "Age 2 yr", ages);
    await by("manager");
    const named = await meta();
    check("sorted by project manager: the name", named[0] === "Pat Doe" && named[3] === "No project manager", named);
    await by("budget");
    check("another sort: the due date again", (await meta())[0] === "Due Mar 27, 2027", await meta());
    await by("budget"); await by("budget");

    const m = asked.length;
    await show([all[2], all[0]]);
    await h.until(async () => (await text(1))[5]?.includes("stories"), 4000, "new filter").catch(() => {});
    check("a new filter: its own cards", (await text(0))[0].includes("A long name") && (await text(1))[0] === "Project 1 PD" && asked.length === m + 7, [await text(1), asked.length]);
    refuse.add("table/pm_project"); refuse.add("stats/project_status");
    await show([all[0]]);
    await h.until(async () => (await text(0))[4]?.includes("Couldn't"), 4000, "refused").catch(() => {});
    const got = await text(0), was = asked.length; await h.wait(1500);
    check("a refused read is said on the card, the rest shows, and it isn't asked again", got[3] === "Last report Couldn't load" && got[4] === "Cost Couldn't load" && got[5] === "1 risk 3 stories" && asked.length === was, got);
    await p.evaluate(() => localStorage.setItem("sn_spm_settings", '{"pmCards":false}'));
    await h.until(async () => !(await text(0)).length, 4000, "off").catch(() => {});
    check("switched off in ⚙: ServiceNow's cards are back", await p.evaluate(() => !document.querySelector(".spm-pm-card, .spm-pm-on, .spm-pm-tile") && document.querySelector(".native").offsetParent !== null));
    await p.evaluate(() => { localStorage.setItem("sn_spm_settings", "{}"); window.show([{ header: {} }]); });
    await h.wait(900);
    check("cards built differently stay as they are", !(await text(0)).length && h.log.warnings.some((x) => /cards aren't built/.test(x)), h.log.warnings);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
