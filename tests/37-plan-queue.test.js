// The planning queue (▶ Plan the sprint): the sprint's unfinished stories one at a time, the copy and
// the original side by side, nothing written until Submit, no copy at all with Only move, one comment
// for both, the fields chosen in ⚙, and no second copy after a half-failed save.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");

const seed = () => {
  const s = (sd, state, pts, more) => ({ sd, state, pts, sprint: "S1", theme: "T1", product: "P1", project: "", enhancement: "E1", lane: "A", ...more });
  const db = seedDb();
  for (const k of Object.keys(db)) delete db[k];
  Object.assign(db, {
    STRY0000011: s("Worked on", "2", "8"),
    STRY0000012: s("Not started", "1", "3"),
    STRY0000013: s("Also worked on", "2", "5", { lane: "B" }),
    STRY0000014: s("Finished", "3", "2", { lane: "B" }),
    STRY0000015: s("Filtered out", "2", "2", { hidden: true }),
    STRY0000016: s("Later sprint", "2", "1", { sprint: "S2" })
  });
  // not listed as stories by the board
  Object.defineProperty(db, "sprints", { enumerable: false, writable: true, value: { S3: { sys_id: "S3", short_description: "BA 2026-11-02", start_date: "2026-11-02 08:00:00", assignment_group: "G" },
    S1: { sys_id: "S1", short_description: "BA 2026-10-05", start_date: "2026-10-05 08:00:00", assignment_group: "G", state: "Current" } } });
  for (const k of ["createDenied", "patchDenied"]) Object.defineProperty(db, k, { enumerable: false, writable: true, value: false });
  return db;
};

module.exports = async (check) => {
  const h = await start({ seed: seed(), settings: { cardStyle: "metric" } });
  try {
    const B = () => h.board();
    const has = (q) => B().evaluate((x) => !!document.querySelector(x), q);
    const text = (q = "#sn-spm-plan") => B().evaluate((x) => (document.querySelector(x) || {}).innerText || "", q);
    const title = () => B().evaluate(() => (document.querySelector(".spm-pl-title") || {}).value);
    const onStory = (t) => h.until(async () => (await title()) === t && !(await has(".spm-pl-go:disabled")), 6000, `step "${t}"`);
    const val = (label) => B().evaluate((l) => (document.querySelector(`#sn-spm-plan [aria-label='${l}']`) || {}).value, label);
    const sel = (label) => B().evaluate((l) => { const s = document.querySelector(`#sn-spm-plan [aria-label='${l}']`); return s && s.selectedOptions[0].textContent; }, label);
    const fill = (label, v) => B().fill(`#sn-spm-plan [aria-label='${label}']`, v);
    const writes = () => (h.log.creates || []).length + h.log.patches.length;

    check("no button while the mode is off", !(await h.page.$("#sn-spm-plan-btn")));
    await h.turnOn();
    await h.page.waitForSelector("#sn-spm-plan-btn");
    await h.until(() => has(".spm-pts, .spm-sk-pts, .spm-roll"), 8000, "stories read");
    await h.page.click("#sn-spm-plan-btn");
    await onStory("Worked on");
    check("the queue: the current sprint's unfinished, visible stories", /1 of 3/.test(await text()), await text());
    check("State, Points and Sprint side by side, one title, one comment", (await sel("State, copy")) === "Complete" && (await sel("State, original")) === "Work in progress" &&
      (await sel("Sprint, copy")) === "BA 2026-10-05 (this sprint)" && (await sel("Sprint, original")) === "BA 2026-10-19 (next)" &&
      (await B().evaluate(() => document.querySelectorAll(".spm-pl-title").length + document.querySelectorAll("#sn-spm-plan textarea").length)) === 2);
    check("the copy's points are ready to type over", await B().evaluate(() => document.activeElement.getAttribute("aria-label")) === "Points, copy");
    check("nothing is written by opening it", writes() === 0);
    check("the corner buttons and the status box don't cover it", !(await h.page.isVisible("#sn-spm-controls")) && !(await h.page.isVisible("#sn-spm-dock")));

    await fill("Points, copy", "3");
    check("the original's points follow the copy's", (await val("Points, original")) === "3");
    await fill("Points, original", "5");
    await fill("Points, copy", "4");
    check("until they're changed themselves", (await val("Points, original")) === "5");
    await fill("Title of the copy and the original", "Worked on, renamed");
    await B().fill("#sn-spm-plan textarea", "Half of it is done");
    await h.page.keyboard.press("Escape");
    check("Esc closes it, still nothing written", !(await has("#sn-spm-plan")) && writes() === 0);
    await h.page.click("#sn-spm-plan-btn");
    await onStory("Worked on, renamed");
    check("what was typed is still there", (await val("Points, copy")) === "4" && (await B().evaluate(() => document.querySelector("#sn-spm-plan textarea").value)) === "Half of it is done");

    // the rare firework: this save draws it, the later ones don't
    await B().evaluate(() => { window.fw = []; new MutationObserver((l) => l.forEach((m) => m.addedNodes.forEach((n) => { if (n.id === "sn-spm-fireworks") window.fw.push(n.childElementCount); }))).observe(document.body, { childList: true });
      window.rnd = Math.random; Math.random = () => 0.01; });
    await B().focus("#sn-spm-plan textarea");
    await h.page.keyboard.press("Control+Enter");
    await onStory("Not started");
    const inWay = await B().evaluate(() => { const f = document.getElementById("sn-spm-fireworks"); return f && getComputedStyle(f).pointerEvents !== "none"; });
    await h.until(() => B().evaluate(() => !document.getElementById("sn-spm-fireworks")), 3000, "firework gone");
    check("a lucky save sets off a firework that cleans up after itself", !inWay && (await B().evaluate(() => window.fw.join())) === "28");
    await B().evaluate(() => { Math.random = () => 0.9; });
    const c = (h.log.creates || [])[0] || {}, o = h.log.patches[0] || {};
    check("Submit creates one copy, complete, in this sprint", h.log.creates.length === 1 && c.state === "3" && c.sprint === "S1" && c.story_points === "4" && c.short_description === "Worked on, renamed", c);
    check("the copy carries the story's other fields, not its system ones", c.theme === "T1" && c.enhancement === "E1" && c.description === "details" && c.u_team === "BA" &&
      !Object.keys(c).some((k) => /^sys_|number|top_task/.test(k)), c);
    check("the original moves, with only what changed", o.n === "STRY0000011" && JSON.stringify(Object.keys(o.body).sort()) === JSON.stringify(["short_description", "sprint", "story_points", "work_notes"]) &&
      o.body.sprint === "S2" && o.body.story_points === "5", o);
    check("the comment goes on both", c.work_notes === "Half of it is done" && o.body.work_notes === "Half of it is done");
    check("a story not started defaults to Only move, with no copy column", (await B().evaluate(() => document.querySelector("[name='spm-plan-mode']:checked").dataset.copy)) === "false" && !(await has(".spm-pl-col.spm-copy")));
    check("the last save is confirmed, with links", /Saved STRY0000011 → BA 2026-10-19, copy STRY0009000/.test(await text(".spm-pl-last")), await text(".spm-pl-last"));

    await B().selectOption("#sn-spm-plan [aria-label='Sprint, original']", "S3");
    await B().click(".spm-pl-go");
    await onStory("Also worked on");
    check("the other saves don't", (await B().evaluate(() => window.fw.length)) === 1);
    check("Only move: further out, and no copy", h.log.creates.length === 1 && h.log.patches[1].n === "STRY0000012" && JSON.stringify(h.log.patches[1].body) === '{"sprint":"S3"}', h.log.patches[1]);

    // changed by someone else in the meantime
    await B().fill("#sn-spm-plan textarea", "Mine");
    h.db.STRY0000013.pts = "6"; h.db.STRY0000013.mod = 7;
    await B().click(".spm-pl-go");
    await h.until(async () => /changed by someone/.test(await text()), 5000, "changed notice");
    check("a story changed meanwhile isn't saved over: latest values, comment kept", h.log.creates.length === 1 && h.log.patches.length === 2 && (await val("Points, original")) === "6" &&
      (await B().evaluate(() => document.querySelector("#sn-spm-plan textarea").value)) === "Mine");
    h.db.createDenied = true;
    await B().click(".spm-pl-go");
    await h.until(async () => /copy wasn't created/.test(await text()), 5000, "refused copy");
    check("a refused copy leaves the original alone", h.log.patches.length === 2);
    h.db.createDenied = false; h.db.patchDenied = true;
    await B().click(".spm-pl-go");
    await h.until(async () => /was created, but the original wasn't/.test(await text()), 5000, "half saved");
    h.db.patchDenied = false;
    const made = h.log.creates.length;
    await B().click(".spm-pl-go");
    await h.until(async () => /All 3 planned/.test(await text()), 5000, "summary");
    check("a retry after a half save makes no second copy", h.log.creates.length === made && h.log.patches[2].n === "STRY0000013" && h.log.patches[2].body.sprint === "S2", h.log.patches[2]);
    await B().click(".spm-pl-go");
    check("Done closes it", !(await has("#sn-spm-plan")));

    // the later sprint, two comments, one more field
    h.db.STRY0000016.sprint = "S2";
    await h.page.click("#sn-spm-gear");
    await h.page.click("#sn-spm-settings .spm-tab[data-tab='plan']");
    await h.page.click("#sn-spm-settings [data-key='planOneNote'] input");
    await h.page.click("#sn-spm-settings [data-key='plan_theme'] input");
    await h.page.click("#sn-spm-settings [data-key='plan_state'] input");
    await h.page.click("#sn-spm-settings [data-key='plan_enhancement'] input");
    await h.page.click("#sn-spm-gear");
    await h.page.click("#sn-spm-plan-btn");
    await h.until(() => has("#sn-spm-plan [aria-label='Sprint to plan']"), 6000, "picker");
    await B().selectOption("#sn-spm-plan [aria-label='Sprint to plan']", "S2");
    await onStory("Later sprint");
    check("⚙ Plan: fields and separate comments", (await val("Theme")) === "Admin Time" && !(await has("#sn-spm-plan [aria-label='State, copy']")) && (await B().evaluate(() => document.querySelectorAll("#sn-spm-plan textarea").length)) === 2);
    check("a linked field shows its name, not its number", (await val("Enhancement")) === "Reliance reconciliation", await val("Enhancement"));
    await fill("Theme", "");
    await B().type("#sn-spm-plan [aria-label='Theme']", "theme o");
    await h.until(() => has(".spm-pl-opts [role=option]"), 4000, "theme matches");
    await h.page.keyboard.press("ArrowDown");
    await h.page.keyboard.press("Enter");
    check("a pick from the search is kept for Submit", (await val("Theme")) === "Theme one" && writes() === 6, { v: await val("Theme"), w: writes() });
    await B().fill("[data-note='copyNote']", "for the copy");
    await B().click(".spm-pl-go");
    await h.until(async () => /planned/.test(await text()), 5000, "summary");
    const lc = h.log.creates[h.log.creates.length - 1], lo = h.log.patches[h.log.patches.length - 1];
    check("each comment goes to its own story; a hidden State still closes the copy", lc.work_notes === "for the copy" && lc.state === "3" && !("work_notes" in lo.body), { lc, lo });
    const sizes = await B().evaluate(() => [...new Set([...document.querySelectorAll("#sn-spm-plan *")].filter((n) => n.offsetParent).map((n) => getComputedStyle(n).fontSize))]);
    check("only the script's four text sizes", sizes.every((s) => ["11px", "13px", "14px", "20px"].includes(s)), sizes);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
