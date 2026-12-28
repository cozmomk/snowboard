// An enhancement that a search doesn't find can be made on the spot: "+ New enhancement" opens
// ServiceNow's own form over the page, and once saved the field has it. Every linked field's list
// ends with ServiceNow's own search window.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");

module.exports = async (check) => {
  const db = seedDb();
  Object.defineProperty(db, "enhRefuse", { value: 0, writable: true });
  const h = await start({ seed: db, settings: { cardStyle: "quiet", plan_enhancement: true, plan_sprint: true } });
  try {
    const b = h.board();
    const cell = ".spm-uv-side [data-field='enhancement']";
    const frame = () => h.page.frames().find((f) => f.parentFrame() && /\/rm_enhancement\.do/.test(f.url()));
    const dialog = (doc) => doc.evaluate(() => !!document.getElementById("sn-spm-new"));
    const sdOf = () => frame().evaluate(() => document.getElementById("rm_enhancement.short_description").value);
    const formReady = (text) => h.until(async () => (await sdOf()) === text, 5000, "the new form");
    const submit = () => frame().click("#sysverb_insert");

    // ---- story view
    await h.until(() => b.evaluate(() => !!document.querySelector("[id='STRY0000001_id'] .spm-sk-num")), 8000, "card");
    await b.evaluate(() => { window.cardDetailsOn = true; window.__opened = []; window.open = (u) => { window.__opened.push(u); return { close: () => { window.__shut = true; } }; }; });
    await b.click("[id='STRY0000001_id'] .spm-sk-num");
    await h.until(() => b.evaluate((c) => !!document.querySelector(`${c} .spm-uv-val`), cell), 5000, "details");
    await h.wait(400);
    const lines = () => b.evaluate((c) => [...document.querySelectorAll(`${c} .spm-uv-opts > div`)].map((e) => e.textContent), cell);
    await b.click(`${cell} .spm-uv-val`);
    await h.until(async () => (await lines()).some((l) => /Search in/.test(l)), 4000, "list");
    check("before a search: ServiceNow's search is offered, a new one isn't", !(await lines()).some((l) => /New enh/.test(l)), await lines());
    await b.type(`${cell} input`, "Zebra portal");
    await h.until(async () => (await lines()).includes("No matches"), 4000, "no matches");
    check("nothing found: No matches, then a new one, then ServiceNow's search", (await lines()).join("|") === "No matches|+ New enhancement…|Search in ServiceNow…", await lines());
    await b.press(`${cell} input`, "Enter");
    check("Enter alone doesn't open the form", !(await dialog(b)));
    await b.press(`${cell} input`, "ArrowDown");
    await b.press(`${cell} input`, "Enter");
    await formReady("Zebra portal");
    check("the form opens with what was typed as its short description", await dialog(b));
    db.enhRefuse = 1;
    await submit();
    await h.wait(1200);
    check("a save the server refuses: the form stays, nothing is filled in", (await dialog(b)) && !h.log.patches.length && !(h.log.created || []).length);
    await frame().fill("[id='rm_enhancement.short_description']", "Zebra portal v2");
    await submit();
    await h.until(async () => !(await dialog(b)) && h.log.patches.length, 6000, "saved");
    const made = Object.keys(db.enhMade)[0];
    check("once saved, the dialog closes and the story gets that enhancement, once", h.log.created.length === 1 && h.log.patches.length === 1 && JSON.stringify(h.log.patches[0].body) === JSON.stringify({ enhancement: made }), h.log.patches);
    await h.wait(600);

    await b.click(`${cell} .spm-uv-val`);
    await b.type(`${cell} input`, "Yak");
    await h.until(async () => (await lines()).includes("No matches"), 4000, "no matches");
    await b.click(`${cell} .spm-act`);
    await formReady("Yak");
    await frame().type("[id='rm_enhancement.short_description']", "s");
    const cancel = () => b.evaluate(() => { const x = document.querySelector("#sn-spm-new .spm-btn"); x.click(); return x.textContent; });
    check("Cancel after typing asks first", (await cancel()) === "Discard and close" && await dialog(b));
    await cancel();
    check("…then goes back to the search, with nothing made", !(await dialog(b)) && h.log.created.length === 1 && h.log.patches.length === 1 && await b.evaluate((c) => { const i = document.querySelector(`${c} input`); return i.value === "Yak" && document.activeElement === i; }, cell));
    await b.click(`${cell} .spm-act`);
    await formReady("Yak");
    await frame().click("#back");
    await h.until(async () => !(await dialog(b)), 4000, "closed").catch(() => {});
    check("leaving the form by its Back button closes the dialog, nothing filled in", !(await dialog(b)) && h.log.patches.length === 1);
    await b.click(`${cell} .spm-act:last-child`);
    check("Search in ServiceNow opens its lookup window", /^\/rm_enhancement_list\.do\?sysparm_target=spm_lookup/.test(await b.evaluate(() => window.__opened[0] || "")));
    await b.press(`${cell} input`, "Escape");
    await b.evaluate(() => { document.querySelector("[ng-click*=lose], .card-detail-close, .modal .close")?.click(); });
    check("no page errors in the story view", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }

  // ---- planning window
  const db2 = seedDb();
  const p = await start({ seed: db2, settings: { cardStyle: "metric", plan_enhancement: true, plan_theme: true, plan_sprint: true } });
  try {
    const b = p.board(), box = "#sn-spm-plan input[aria-label='Enhancement']";
    const frame = () => p.page.frames().find((f) => f.parentFrame() && /\/rm_enhancement\.do/.test(f.url()));
    const lines = () => b.evaluate(() => [...document.querySelectorAll(".spm-pl-opts > div")].map((e) => e.textContent));
    await p.turnOn();
    await p.until(() => b.evaluate(() => !!document.querySelector(".spm-pts, .spm-sk-pts, .spm-roll")), 8000, "stories read");
    await b.evaluate(() => { window.__opened = []; window.open = (u) => { window.__opened.push(u); return { close: () => { window.__shut = true; } }; }; });
    await p.page.click("#sn-spm-plan-btn");
    await p.until(() => b.evaluate((q) => !!document.querySelector(q), box), 6000, "step");
    await b.click(box);
    await p.page.keyboard.type("Zebra portal");
    await p.until(async () => (await lines()).includes("No matches"), 4000, "no matches");
    check("planning: No matches, then a new one, then ServiceNow's search", (await lines()).join("|") === "No matches|+ New enhancement…|Search in ServiceNow…", await lines());
    await b.click(".spm-pl-opts .spm-act");
    await p.until(() => frame() && frame().evaluate(() => document.getElementById("rm_enhancement.short_description").value === "Zebra portal"), 5000, "form");
    check("planning: the form is on top of the window", await b.evaluate(() => { const f = document.getElementById("sn-spm-new-frame"), r = f.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === f; }));
    await frame().click("#sysverb_insert");
    await p.until(() => b.evaluate(() => !document.getElementById("sn-spm-new")), 6000, "closed");
    check("planning: the field has the new one, as a draft that can be undone", await b.evaluate((q) => document.querySelector(q).value === "Zebra portal" && !!document.querySelector("[aria-label='Undo Enhancement']"), box) && !p.log.patches.length, p.log.patches);
    check("planning: the corner buttons stay out of the way behind the window", await p.page.evaluate(() => document.documentElement.classList.contains("spm-planning")));

    await b.click("#sn-spm-plan input[aria-label='Theme']");
    await p.until(async () => (await lines()).includes("Search in ServiceNow…"), 4000, "list");
    await b.click(".spm-pl-opts .spm-act");
    const url = await b.evaluate(() => window.__opened[0] || "");
    await b.evaluate((t) => window.reflistPick(t, "T7", "Picked theme"), new URLSearchParams(url.split("?")[1]).get("sysparm_target"));
    await p.until(() => b.evaluate(() => document.querySelector("#sn-spm-plan input[aria-label='Theme']").value === "Picked theme"), 3000, "pick").catch(() => {});
    check("planning: a pick in ServiceNow's search window fills the field and closes the window", (await b.evaluate(() => window.__shut)) && /^\/scrum_theme_list\.do/.test(url) && await b.evaluate(() => document.querySelector("#sn-spm-plan input[aria-label='Theme']").value) === "Picked theme");
    const sprint = await b.$$eval("#sn-spm-plan select[aria-label^='Sprint']", (l) => l.map((s) => [...s.options].pop().textContent));
    check("planning: the sprint lists offer it too", sprint.filter((x) => x === "Search in ServiceNow…").length > 0, sprint);
    check("planning: no page errors", p.log.errors.length === 0, p.log.errors);
  } finally { await p.close(); }

  // ---- story form
  const db3 = seedDb();
  db3.STRY0000001.enhancement = "";
  const f = await start({ seed: db3 });
  try {
    await f.turnOn();
    await f.board().evaluate(() => openStory("STRY0000001"));
    await f.until(() => f.main() && f.main().evaluate(() => !!document.getElementById("sn-spm-enh-new")), 10000, "+ New enhancement on the form");
    const m = f.main();
    await m.evaluate(() => { document.getElementById("sys_display.rm_story.enhancement").value = "Zebra form"; document.getElementById("sn-spm-enh-new").click(); });
    const frame = () => f.page.frames().find((x) => /\/rm_enhancement\.do/.test(x.url()));
    await f.until(() => frame() && frame().evaluate(() => document.getElementById("rm_enhancement.short_description").value === "Zebra form"), 5000, "form");
    await frame().click("#sysverb_insert");
    await f.until(() => m.evaluate(() => /^NEW/.test(g_form.getValue("enhancement"))), 6000, "filled").catch(() => {});
    check("story form: an empty Enhancement has the link, and the new one is filled in, unsaved", await m.evaluate(() => /^NEW/.test(g_form.getValue("enhancement")) && document.getElementById("sys_display.rm_story.enhancement").value === "ENHC0009001"));
    await f.until(() => m.evaluate(() => !document.getElementById("sn-spm-enh-new")), 4000, "link gone").catch(() => {});
    check("story form: the link goes once the field is filled", await m.evaluate(() => !document.getElementById("sn-spm-enh-new")));
    check("story form: no page errors", f.log.errors.length === 0, f.log.errors);
  } finally { await f.close(); }
};
