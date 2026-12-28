// The planning queue (▶ Plan the sprint): the sprint's unfinished stories one at a time, nothing written
// until Submit. Partly done is one card that leaves a completed copy behind: the update goes on the story,
// ServiceNow copies it, the copy is completed, the story moves on; a half-failed save resumes, with no second copy.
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
    STRY0000016: s("Later sprint", "2", "1", { sprint: "S2" }),
    STRY0000017: s("Copy of Worked on", "1", "4")
  });
  // not listed as stories by the board
  Object.defineProperty(db, "sprints", { enumerable: false, writable: true, value: { S3: { sys_id: "S3", short_description: "BA 2026-11-02", start_date: "2026-11-02 08:00:00", assignment_group: "G" },
    S1: { sys_id: "S1", short_description: "BA 2026-10-05", start_date: "2026-10-05 08:00:00", assignment_group: "G", state: "Current" } } });
  for (const k of ["createDenied", "patchDenied", "copyDrop"]) Object.defineProperty(db, k, { enumerable: false, writable: true, value: false });
  return db;
};

module.exports = async (check) => {
  const h = await start({ seed: seed(), settings: { cardStyle: "metric", planMine: false } });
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
    check("the queue: the current sprint's unfinished, visible stories", /0 of 3 done/.test(await text()), await text());
    check("one card for the work done, with points and one comment; State, Points and Sprint for what's left", !(await has("[aria-label='State, work completed'],[aria-label='Sprint, work completed']")) &&
      (await sel("State, this story")) === "Work in progress" && (await sel("Sprint, this story")) === "BA 2026-10-19" && /of 8 planned/.test(await text(".spm-pl-card")) &&
      (await B().evaluate(() => document.querySelectorAll(".spm-pl-title").length + document.querySelectorAll("#sn-spm-plan textarea").length)) === 2);
    check("the copy's points are ready to type over", await B().evaluate(() => document.activeElement.getAttribute("aria-label")) === "Points, work completed");
    check("nothing is written by opening it", writes() === 0);
    const bar = () => B().evaluate(() => { const t = document.querySelector(".spm-pl-track"); return t && `${document.querySelector(".spm-pl-bar").innerText.trim().replace(/\n+/g, "\n")} | ${t.getAttribute("aria-valuenow")} of ${t.getAttribute("aria-valuemax")}`; });
    check("the bar: points still active in this sprint, of all its points shown on the board", (await bar()) === "BA 2026-10-05\n16 pts left\n13 committed\n3 in draft\n2 completed | 16 of 18", await bar());
    check("an unfinished copy isn't queued or counted; the bar's hover says so", /1 unfinished "Copy of" story \(4 points\)/.test(await B().evaluate(() => document.querySelector(".spm-pl-bar").title)), await B().evaluate(() => document.querySelector(".spm-pl-bar").title));
    const say = () => text(".spm-pl-say");
    check("it says what Submit will do", (await say()) === "BA 2026-10-05 gets credit for 8 points, on a new Complete story. This story continues in BA 2026-10-19 with 8 points.", await say());
    const parts = await B().evaluate(() => [...document.querySelectorAll(".spm-pl-parts > *")].map((n) => n.classList.contains("spm-pl-to") ? n.textContent : n.querySelector("b").innerText));
    check("work completed, an arrow, work remaining", parts.join(" | ") === "Work completed in BA 2026-10-05 | → | Work remaining for BA 2026-10-19", parts);
    const chip = (q = ".spm-pl-parts") => B().evaluate((x) => { const c = document.querySelector(`${x} .spm-pl-chip`); return c && `${c.innerText} ${c.className.split("spm-").pop()}`; }, q);
    check("Complete is shown as a sign, with a tick and a word, not only green", (await chip()) === "✓ Complete will" && /when you submit/.test(await B().evaluate(() => document.querySelector(".spm-pl-chip").title)));
    check("the answers say what happens next", (await text(".spm-pl-mode")).replace(/\n/g, "|") === "Delivered part (continue)|No progress (move)|Finished|Cancelled" &&
      (await B().evaluate(() => [...document.querySelectorAll(".spm-pl-mode label")].every((l) => l.offsetHeight < 36))), await text(".spm-pl-mode"));
    const pick = (v) => B().evaluate((x) => document.querySelector(`[name='spm-plan-mode'][value='${x}']`).click(), v);
    await pick("done");
    check("Finished: complete, in this sprint, nothing carried over", !(await has("[aria-label='State, this story'],[aria-label='Sprint, this story']")) && (await val("Points, this story")) === "8" && !(await has(".spm-pl-card")) &&
      (await say()) === "Marks this story Complete in BA 2026-10-05 with 8 points. Nothing carries over.", await say());
    check("Finished gets the same sign", (await chip()) === "✓ Complete will");
    await pick("cancel");
    check("Cancelled and No progress don't", (await chip()) === null);
    check("Cancelled: cancelled where it is", /^Why was it cancelled\?/.test(await text(".spm-pl-note")) && (await say()) === "Marks this story Cancelled in BA 2026-10-05. Nothing carries over.", await say());
    await pick("move");
    check("No progress: only moves", (await sel("State, this story")) === "Work in progress" && (await say()) === "This story moves to BA 2026-10-19 with 8 points.", await say());
    const heights = [];
    for (const m of ["done", "cancel", "move", "split"]) { await pick(m); heights.push(await B().evaluate(() => document.querySelector(".spm-pl-box").offsetHeight)); }
    check("the window keeps its size, so Submit stays under the mouse", Math.max(...heights) - Math.min(...heights) <= 1, heights);
    check("the corner buttons and the status box don't cover it", !(await h.page.isVisible("#sn-spm-controls")) && !(await h.page.isVisible("#sn-spm-dock")));

    await fill("Points, work completed", "3");
    check("the original's points follow the copy's", (await val("Points, this story")) === "3");
    await fill("Points, this story", "5");
    await fill("Points, work completed", "0");
    check("0 points: no tick, and it points to No progress", (await chip()) === "Complete none" && /choose No progress \(move\) instead/.test(await say()), await say());
    await fill("Points, work completed", "4");
    check("until they're changed themselves", (await val("Points, this story")) === "5");
    check("the numbers follow as you type", (await say()) === "BA 2026-10-05 gets credit for 4 points, on a new Complete story. This story continues in BA 2026-10-19 with 5 points.", await say());
    const h2 = await B().evaluate(() => document.querySelector(".spm-pl-box").offsetHeight);
    await B().click(".spm-pl-fieldsbtn");
    const pop = await B().evaluate(() => { const f = document.querySelector(".spm-pl-fields").getBoundingClientRect(), b = document.querySelector(".spm-pl-box").getBoundingClientRect(); return { h: Math.round(b.height), inside: f.bottom <= b.bottom && f.left >= b.left }; });
    check("Fields opens over the story, without pushing it down", pop.h === h2 && pop.inside, pop);
    await h.page.keyboard.press("Escape");
    check("Esc closes Fields first, not the window", !(await has(".spm-pl-fields")) && (await has("#sn-spm-plan")));
    await B().click(".spm-pl-fieldsbtn");
    await B().click("#sn-spm-plan-q", { position: { x: 5, y: 5 } });
    check("so does a click elsewhere", !(await has(".spm-pl-fields")));
    check("the question and the update box have visible labels", /What happened to this story\?/.test(await text()) && /What got done\? \(optional, noted on both stories\)/.test(await text()));
    await fill("Title", "Worked on, renamed");
    await B().fill("#sn-spm-plan textarea", "Half of it is done");
    await h.page.keyboard.press("Escape");
    check("Esc closes it, still nothing written", !(await has("#sn-spm-plan")) && writes() === 0);
    await h.page.click("#sn-spm-plan-btn");
    await onStory("Worked on, renamed");
    check("what was typed is still there", (await val("Points, work completed")) === "4" && (await B().evaluate(() => document.querySelector("#sn-spm-plan textarea").value)) === "Half of it is done");

    // the rare firework: this save draws it, the later ones don't
    await B().evaluate(() => { window.fw = []; new MutationObserver((l) => l.forEach((m) => m.addedNodes.forEach((n) => { if (n.id === "sn-spm-fireworks") window.fw.push(n.childElementCount); }))).observe(document.body, { childList: true });
      window.rnd = Math.random; Math.random = () => 0.01; });
    await B().evaluate(() => {
      window.stages = [];
      new MutationObserver(() => {
        const g = document.querySelector(".spm-pl-ghost"), c = document.querySelector(".spm-pl-card");
        const s = !c ? "next" : c.classList.contains("spm-fly") ? "moves" : g ? (/✓/.test(g.innerText) ? "completed" : "copied") : "";
        if (s && window.stages[window.stages.length - 1] !== s) window.stages.push(s);
      }).observe(document.getElementById("sn-spm-plan"), { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    });
    await B().focus("#sn-spm-plan textarea");
    await h.page.keyboard.press("Control+Enter");
    await onStory("Not started");
    // the copy shows only once it exists, and the story moves only once it's saved
    const seen = await B().evaluate(() => window.stages);
    check("the story leaves its copy behind, then moves on", seen.join() === "copied,completed,moves,next", seen);
    const inWay = await B().evaluate(() => { const f = document.getElementById("sn-spm-fireworks"); return f && getComputedStyle(f).pointerEvents !== "none"; });
    await h.until(() => B().evaluate(() => !document.getElementById("sn-spm-fireworks")), 3000, "firework gone");
    check("a lucky save sets off a firework that cleans up after itself", !inWay && (await B().evaluate(() => window.fw.join())) === "28");
    await B().evaluate(() => { Math.random = () => 0.9; });
    const [first, copy, last] = h.log.patches, cp = (h.log.copies || [])[0] || {};
    check("the update and the title go on the story first, before it's copied", first.n === "STRY0000011" && JSON.stringify(Object.keys(first.body).sort()) === '["short_description","work_notes"]' && first.body.work_notes === "Half of it is done", first);
    check("ServiceNow's own Copy Story makes one copy", h.log.copies.length === 1 && cp.n === "STRY0000011" && cp.action === "sysverb_copy_story" && h.log.creates.length === 1, h.log.copies);
    check("the copy is completed in this sprint, with its points, the update and no \"Copy of\"", copy.n === h.log.creates[0].num && JSON.stringify(copy.body) ===
      JSON.stringify({ short_description: "Worked on, renamed", state: "3", story_points: "4", sprint: "S1", work_notes: "Half of it is done" }), copy);
    check("the story moves last, with only what changed", h.log.patches.length === 3 && last.n === "STRY0000011" && JSON.stringify(last.body) === '{"story_points":"5","sprint":"S2"}', last);
    check("a story not started defaults to No progress, with no completed copy", (await B().evaluate(() => document.querySelector("[name='spm-plan-mode']:checked").value)) === "move" && !(await has(".spm-pl-card")));
    check("the bar moves on: 8 points left the sprint, 4 of them completed", (await bar()) === "BA 2026-10-05\n8 pts left\n5 committed\n3 in draft\n6 completed | 8 of 18", await bar());
    check("the last save is confirmed, with links", /✓ 4 points completed \(STRY0009000\)\. STRY0000011 → BA 2026-10-19/.test(await text(".spm-pl-last")), await text(".spm-pl-last"));

    await B().selectOption("#sn-spm-plan [aria-label='Sprint, this story']", "S3");
    await B().click(".spm-pl-go");
    await onStory("Also worked on");
    check("the other saves don't", (await B().evaluate(() => window.fw.length)) === 1);
    check("moved points leave the bar too", (await bar()) === "BA 2026-10-05\n5 pts left\n5 committed\n6 completed | 5 of 18", await bar());
    check("No progress: further out, and nothing new is made", h.log.creates.length === 1 && h.log.patches[3].n === "STRY0000012" && JSON.stringify(h.log.patches[3].body) === '{"sprint":"S3"}', h.log.patches[3]);

    check("the last story's button says it finishes", (await text(".spm-pl-go")) === "Submit and finish", await text(".spm-pl-go"));

    // changed by someone else in the meantime
    await B().fill("#sn-spm-plan textarea", "Mine");
    h.db.STRY0000013.pts = "6"; h.db.STRY0000013.mod = 7;
    await B().click(".spm-pl-go");
    await h.until(async () => /changed by someone/.test(await text()), 5000, "changed notice");
    check("a story changed meanwhile isn't saved over: latest values, comment kept", h.log.creates.length === 1 && h.log.patches.length === 4 && (await val("Points, this story")) === "6" &&
      (await B().evaluate(() => document.querySelector("#sn-spm-plan textarea").value)) === "Mine");
    const patched = (from) => h.log.patches.slice(from).map((p) => `${p.n}:${Object.keys(p.body).sort().join("+")}`);
    const submit = async (re, what) => { await B().click(".spm-pl-go"); await h.until(async () => re.test(await text()) && !(await has(".spm-pl-go:disabled")), 6000, what); };
    h.db.patchDenied = "STRY0000013";
    await submit(/update couldn't be saved .* so nothing changed/, "refused update");
    check("a refused update stops there: no copy", h.log.copies.length === 1 && h.log.patches.length === 4);
    h.db.patchDenied = false; h.db.createDenied = true;
    await submit(/didn't make a copy.*Your update is saved on this story/, "refused copy");
    check("a refused copy: the update is on the story, nothing else changed, and it says so", patched(4).join() === "STRY0000013:work_notes" && h.log.creates.length === 1, patched(4));
    check("the saved update can't be edited, and the button says what's next", (await B().evaluate(() => document.querySelector("#sn-spm-plan textarea").disabled)) && (await text(".spm-pl-go")) === "Finish this story");
    h.db.createDenied = false; h.db.copyDrop = true; h.db.patchDenied = "copy";
    await submit(/made the copy STRY\d+, but it couldn't be completed/, "copy not completed");
    check("a copy whose answer never came is found, not made again", h.log.copies.length === 3 && h.log.creates.length === 2, h.log.copies.length);
    h.db.copyDrop = false; h.db.patchDenied = "STRY0000013";
    await submit(/is saved as STRY\d+, but this story wasn't changed/, "half saved");
    check("the finished half shows as done", /✓ Complete/.test(await text(".spm-pl-ghost")) && !(await has(".spm-pl-card")));
    await h.page.keyboard.press("Escape");
    await h.page.click("#sn-spm-plan-btn");
    await h.until(async () => /0 of \d done/.test(await text()) && (await has(".spm-pl-title")), 6000, "reopened");
    while ((await title()) !== "Also worked on") { await B().click("#sn-spm-plan .spm-pl-foot button:has-text('Skip')"); await h.page.waitForTimeout(150); }
    check("closing the window doesn't lose where it was", /✓ Complete/.test(await text(".spm-pl-ghost")), await text());
    h.db.patchDenied = false;
    await submit(/All \d planned|\d planned, \d skipped/, "summary");
    check("each retry goes on from there: one copy, the update once on each story", h.log.creates.length === 2 && h.log.copies.length === 3 && patched(4).join() ===
      `STRY0000013:work_notes,${h.log.creates[1].num}:short_description+sprint+state+story_points+work_notes,STRY0000013:sprint`, patched(4));
    await B().click(".spm-pl-go");
    check("Done closes it", !(await has("#sn-spm-plan")));

    // finishing and cancelling write one change to the story, and no new story
    for (const n of ["STRY0000011", "STRY0000012", "STRY0000013"]) Object.assign(h.db[n], { state: "2", sprint: "S1", uv: {} });
    await B().evaluate(() => localStorage.removeItem("sn_spm_copied"));
    await h.page.reload();
    await h.page.waitForSelector("#sn-spm-plan-btn");
    await h.until(() => has(".spm-pts, .spm-sk-pts, .spm-roll"), 8000, "stories read");
    const before = { c: h.log.creates.length, p: h.log.patches.length };
    await h.page.click("#sn-spm-plan-btn");
    await h.until(async () => /0 of \d done/.test(await text()) && (await has(".spm-pl-title")) && !(await has(".spm-pl-go:disabled")), 6000, "queue again");
    await pick("done");
    await B().fill("#sn-spm-plan textarea", "All of it");
    await B().click(".spm-pl-go");
    await h.until(async () => /✓ \d+ points completed \(STRY0000011\)/.test(await text()) && !(await has(".spm-pl-go:disabled")), 6000, "finished");
    await pick("cancel");
    await B().click(".spm-pl-go");
    await h.until(async () => h.log.patches.length === before.p + 2, 6000, "cancelled");
    check("Finished and Cancelled only change the state", h.log.creates.length === before.c && JSON.stringify(h.log.patches.slice(before.p).map((p) => p.body)) === '[{"state":"3","work_notes":"All of it"},{"state":"7"}]', h.log.patches.slice(before.p));
    await h.until(async () => !(await has(".spm-pl-go:disabled")), 6000, "saved");
    await B().click("#sn-spm-plan [aria-label='Close']");

    // the mock's board still lists the finished story, so the queue opens on it again
    await h.page.click("#sn-spm-plan-btn");
    await onStory("Worked on");
    check("a saved story's update isn't offered again", (await B().evaluate(() => document.querySelector("#sn-spm-plan textarea").value)) === "" && (await B().evaluate(() => document.querySelector("[name='spm-plan-mode']:checked").value)) !== "done");
    await B().click("#sn-spm-plan [aria-label='Close']");

    // ⚙ sits in another frame, and each frame keeps its settings for a moment: a switch flipped just before opening still counts
    const fresh = [];
    for (let i = 0; i < 6; i++) {
      await h.page.evaluate(async (on) => {
        await new Promise((r) => setTimeout(r, 130));
        const s = JSON.parse(localStorage.getItem("sn_spm_settings"));
        localStorage.setItem("sn_spm_settings", JSON.stringify({ ...s, plan_state: on }));
        window.__spmPlan.open();
      }, i % 2 === 1);
      fresh.push(await B().evaluate(async (on) => {
        for (let k = 0; k < 400 && !document.querySelector(".spm-pl-part"); k++) await new Promise((r) => requestAnimationFrame(r));
        return !!document.querySelector("#sn-spm-plan [aria-label='State, this story']") === on;
      }, i % 2 === 1));
      await B().click("#sn-spm-plan [aria-label='Close']");
    }
    check("a field switched in ⚙ just before opening is right at the first draw", fresh.every(Boolean), fresh);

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
    check("⚙ Plan: fields and separate comments", (await val("Theme")) === "Admin Time" && !(await has("#sn-spm-plan [aria-label='State, work completed']")) && (await B().evaluate(() => document.querySelectorAll("#sn-spm-plan textarea").length)) === 2);
    check("a linked field shows its name, not its number", (await val("Enhancement")) === "Reliance reconciliation", await val("Enhancement"));
    const keep = writes();
    await fill("Theme", "");
    await B().type("#sn-spm-plan [aria-label='Theme']", "theme o");
    await h.until(() => has(".spm-pl-opts [role=option]:not(.spm-act)"), 4000, "theme matches");
    await h.page.keyboard.press("Enter");
    check("a pick from the search is kept for Submit", (await val("Theme")) === "Theme one" && writes() === keep, { v: await val("Theme"), w: writes() });
    await B().fill("[data-note='copyNote']", "for the copy");
    await B().click(".spm-pl-go");
    await h.until(async () => /All 1 planned, 1 point recorded as completed/.test(await text()), 5000, "summary");
    check("the battery is empty once no points are left active", (await bar()) === "BA 2026-10-19\n✓ No points left active\n1 completed | 0 of 1", await bar());
    const [lc, lo] = h.log.patches.slice(-2);
    check("each comment goes to its own story", lc.body.work_notes === "for the copy" && lc.body.state === "3" && !("work_notes" in lo.body), { lc, lo });
    await B().click(".spm-pl-go");

    // taking the completed points off: the box starts empty and has to be filled in
    Object.assign(h.db.STRY0000016, { state: "2", sprint: "S2", pts: "5", uv: {} });
    await B().evaluate(() => { localStorage.removeItem("sn_spm_copied"); });
    await h.page.reload();
    await h.page.waitForSelector("#sn-spm-plan-btn");
    await h.until(() => has(".spm-pts, .spm-sk-pts, .spm-roll"), 8000, "stories read");
    await h.page.click("#sn-spm-gear");
    await h.page.click("#sn-spm-settings .spm-tab[data-tab='plan']");
    check("it's off for someone who already used the script", !(await h.page.isChecked("#sn-spm-settings [data-key='planSubtract'] input")));
    await h.page.click("#sn-spm-settings [data-key='planSubtract'] input");
    await h.page.click("#sn-spm-gear");
    await h.page.click("#sn-spm-plan-btn");
    await h.until(() => has("#sn-spm-plan [aria-label='Sprint to plan']"), 6000, "picker");
    await B().selectOption("#sn-spm-plan [aria-label='Sprint to plan']", "S2");
    await onStory("Later sprint");
    check("Take completed points off: asks for the points, and keeps the story's until then", (await val("Points, work completed")) === "" && (await val("Points, this story")) === "5");
    const n0 = writes();
    await B().click(".spm-pl-go");
    check("Submit without them asks, and writes nothing", /How many points were completed/.test(await text()) && writes() === n0);
    await fill("Points, work completed", "2");
    check("the rest is what remains", (await val("Points, this story")) === "3" && /gets credit for 2 points.*with 3 points/.test(await say()), await say());
    await fill("Points, work completed", "9");
    check("never below zero", (await val("Points, this story")) === "0");
    await fill("Points, work completed", "2");
    await pick("move");
    check("No progress puts the story's points back", (await val("Points, this story")) === "5");
    // someone new to the script gets it switched on
    await B().click("#sn-spm-plan [aria-label='Close']");
    await h.page.evaluate(() => localStorage.removeItem("sn_spm_settings"));
    await h.page.waitForTimeout(500);
    await h.page.click("#sn-spm-gear");
    check("and on for someone new", await h.page.isChecked("#sn-spm-settings [data-key='planSubtract'] input"));
    await h.page.click("#sn-spm-gear");
    const sizes = await B().evaluate(() => [...new Set([...document.querySelectorAll("#sn-spm-plan *")].filter((n) => n.offsetParent).map((n) => getComputedStyle(n).fontSize))]);
    check("only the script's four text sizes", sizes.every((s) => ["11px", "13px", "14px", "20px"].includes(s)), sizes);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
