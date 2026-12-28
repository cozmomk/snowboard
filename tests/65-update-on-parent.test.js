// Plan the sprint: a box under the update posts the same text on the story's enhancement or epic. It is
// posted before the story changes, so a refusal there leaves the story alone, and a retry never posts it twice.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");

module.exports = async (check) => {
  const db = seedDb();
  for (const k of Object.keys(db)) delete db[k];
  const s = (sd, more) => ({ sd, state: "2", pts: "3", sprint: "S1", theme: "T1", product: "P1", project: "", enhancement: "E1", lane: "A", ...more });
  Object.assign(db, { STRY0000011: s("Under both", { epic: "EP1" }), STRY0000012: s("Under an enhancement"), STRY0000013: s("Under nothing", { enhancement: "" }), STRY0000014: s("In two parts"), STRY0000015: s("Dropped") });
  for (const k of ["parentDenied", "parentDrop", "patchDenied"]) Object.defineProperty(db, k, { enumerable: false, writable: true, value: false });
  const h = await start({ seed: db, settings: { cardStyle: "metric", plan_enhancement: true } });
  try {
    const b = h.board(), parents = () => h.log.parents || [];
    const text = (q = "#sn-spm-plan") => b.evaluate((x) => (document.querySelector(x) || {}).innerText || "", q);
    const boxes = () => b.evaluate(() => [...document.querySelectorAll(".spm-pl-also")].filter((l) => l.offsetParent).map((l) => `${l.querySelector("input").checked ? "x" : "-"} ${l.textContent}`));
    const onStory = (t) => h.until(async () => (await b.evaluate(() => (document.querySelector(".spm-pl-title") || {}).value)) === t && !(await b.evaluate(() => !!document.querySelector(".spm-pl-go:disabled"))), 6000, t);
    const pick = (v) => b.evaluate((x) => document.querySelector(`[name='spm-plan-mode'][value='${x}']`).click(), v);
    const tick = (f) => b.click(`[data-also='${f}']`);
    const write = (t) => b.fill("#sn-spm-plan textarea", t);
    const submit = () => b.click(".spm-pl-go");
    const refused = async (re) => { await submit(); await h.until(async () => re.test(await text(".spm-pl-msg")) && !(await b.evaluate(() => !!document.querySelector(".spm-pl-go:disabled"))), 6000, String(re)); };
    await h.turnOn();
    await h.until(() => b.evaluate(() => !!document.querySelector(".spm-pts, .spm-sk-pts, .spm-roll")), 8000, "stories read");
    await h.page.click("#sn-spm-plan-btn");

    await onStory("Under both");
    // fireworks: 0.3 is lucky enough only for a finished story whose comment is on its parent, 0.01 for any comment
    await b.evaluate(() => { window.fw = 0; window.luck = 0.3; Math.random = () => window.luck; new MutationObserver((l) => l.forEach((m) => m.addedNodes.forEach((n) => { if (n.id === "sn-spm-fireworks") window.fw++; }))).observe(document.body, { childList: true }); });
    const fired = () => b.evaluate(() => { const n = window.fw; window.fw = 0; return n; }), luck = (n) => b.evaluate((x) => { window.luck = x; }, n);
    check("both boxes start unticked while the story isn't finished", (await boxes()).map((x) => x[0]).join("") === "--", await boxes());
    await pick("done");
    check("Finished: a box for the enhancement, ticked, and one for the epic, unticked", (await boxes()).join("|") === "x Also post this on the enhancement: ENHC0001001 Reliance reconciliation|- Also post this on the epic: EPIC0002001 Payments epic", await boxes());
    const tip = async (q) => { await b.hover(q); await h.wait(100); const t = await text(".spm-note-tip"); await h.page.mouse.move(3, 3); await h.wait(100); return t; };
    const gone = () => b.evaluate(() => !document.querySelector(".spm-note-tip"));
    const enh = await tip(".spm-pl-also:has([data-also='enhancement']) a"), away = await gone(), own = await tip(".spm-pl-meta a");
    check("hovering the enhancement shows its details, and leaving hides them", /^Reliance reconciliation\nNumber: ENHC0001001/.test(enh) && away, enh);
    check("the epic too", /^Payments epic\nNumber: EPIC0002001/.test(await tip(".spm-pl-also:has([data-also='epic']) a")));
    check("and the story number: what isn't on screen already as well", /^Under both\nState: Work in progress\nPoints: 3\n/.test(own) && /Enhancement: Reliance reconciliation/.test(own) && /Acceptance criteria: Works/.test(own), own);
    const links = await b.evaluate(() => [...document.querySelectorAll(".spm-pl-also a,.spm-pl-meta a")].map((a) => [new URL(a.href).pathname, a.target, a.title].join()));
    check("each is a link to its record in a new tab, with one tooltip", links.join("|") === "/rm_story.do,_blank,|/rm_enhancement.do,_blank,|/rm_epic.do,_blank,", links);
    await tick("enhancement");
    await pick("cancel"); await pick("done");
    check("unticked by hand, it stays so when the answer changes", (await boxes()).map((x) => x[0]).join("") === "--", await boxes());
    await b.click(".spm-pl-undoall");
    check("Undo changes puts the boxes back", (await boxes()).map((x) => x[0]).join("") === "--", await boxes());
    await pick("done");
    check("so Finished ticks the enhancement's again", (await boxes()).map((x) => x[0]).join("") === "x-", await boxes());
    await write("All done here"); await tick("epic");
    await submit();
    await onStory("Under an enhancement");
    check("finished, with the comment on its parent: fireworks most often", (await fired()) === 1);
    await luck(0.01);
    check("the same text on both, before the story changes", JSON.stringify(parents()) === JSON.stringify([["rm_enhancement", "E1"], ["rm_epic", "EP1"]].map(([table, id]) => ({ table, id, body: { work_notes: "All done here" }, after: 0 }))), parents());
    check("and on the story", JSON.stringify(h.log.patches.map((p) => p.body)) === '[{"state":"3","work_notes":"All done here"}]', h.log.patches);
    check("the confirmation links to them", /Update also on ENHC0001001 and EPIC0002001/.test(await text(".spm-pl-last")) && /rm_epic\.do\?sys_id=EP1/.test(await b.evaluate(() => document.querySelector(".spm-pl-last a:last-child").href)), await text(".spm-pl-last"));

    check("the next story starts unticked, with no box for an epic it doesn't have", (await boxes()).length === 1 && (await boxes())[0][0] === "-", await boxes());
    await pick("move");
    await write("Waiting"); await tick("enhancement");
    db.parentDenied = true;
    await refused(/couldn't be posted on ENHC0001001 \(HTTP 403\)\. This story hasn't changed/);
    check("refused there: the story is left alone, and the tick stays", h.log.patches.length === 1 && (await boxes())[0][0] === "x");
    db.parentDenied = false; db.patchDenied = true;
    await refused(/Not saved .*Your update is on ENHC0001001, and won't be posted there twice/);
    check("then the story is refused: the box shows it's posted, and the text can't change", /^x Posted on the enhancement/.test((await boxes())[0]) && (await b.evaluate(() => document.querySelector("#sn-spm-plan textarea").disabled)), await boxes());
    db.patchDenied = false;
    await submit();
    await onStory("Under nothing");
    check("No progress: never, even with a comment there", (await fired()) === 0);
    check("the retry saves the story without posting twice", parents().length === 3 && h.log.patches.length === 2 && h.log.patches[1].body.work_notes === "Waiting", h.log.patches[1]);

    check("no enhancement or epic, no box", (await boxes()).length === 0, await boxes());
    await b.click("#sn-spm-plan .spm-pl-foot button:has-text('Skip')");
    await onStory("In two parts");
    await tick("enhancement");
    await submit();
    await onStory("Dropped");
    check("no comment: never", (await fired()) === 0);
    await luck(0.3);
    check("ticked without an update: nothing is posted", parents().length === 3 && h.log.creates.length === 1, parents().length);
    await write("Half of it"); await tick("enhancement");
    db.parentDrop = true;
    await refused(/connection dropped while your update was being posted on ENHC0001001/);
    const n = h.log.creates.length;
    await submit();
    await onStory("Under nothing");
    check("partly done with a comment: only the rare one", (await fired()) === 0);
    check("a dropped answer is checked first, so it's there once, and the story is copied after", parents().length === 4 && h.log.creates.length === n + 1, parents().length);
    await pick("cancel"); await luck(0.01);
    await b.evaluate(() => new MutationObserver((l) => l.forEach((m) => m.addedNodes.forEach((n) => { if (n.id === "sn-spm-thumb") window.thumb = n.textContent + getComputedStyle(n).pointerEvents; }))).observe(document.body, { childList: true }));
    await write("Not needed any more");
    await submit();
    await h.until(() => b.evaluate(() => !!window.thumb), 5000, "thumb");
    check("cancelled with a comment: a thumbs up that isn't in the way, no fireworks", (await b.evaluate(() => window.thumb)) === "👍none" && (await fired()) === 0);
    await h.until(() => b.evaluate(() => !document.getElementById("sn-spm-thumb")), 3000, "thumb gone");
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
