// The key facts strip can be worked from: the sprint is a list of the team's next sprints (any other
// through the search), the checklist shows its items on hover and a click takes the side panel to it,
// and a story without a checklist gets the cards' add icon, which starts one right there, unless ⚙ Checklists is off.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");

const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 19).replace("T", " ");
const seed = () => {
  const db = seedDb();
  Object.defineProperty(db, "sprints", { value: Object.fromEntries([
    { sys_id: "N3", short_description: "Sprint in four weeks", start_date: day(28), end_date: day(42) },
    { sys_id: "OLD", short_description: "Finished sprint", start_date: day(-30), end_date: day(-16) },
    { sys_id: "N1", short_description: "Sprint now", start_date: day(-3), end_date: day(11) },
    { sys_id: "N2", short_description: "Sprint in two weeks", start_date: day(12), end_date: day(26) }].map((x) => [x.sys_id, { ...x, assignment_group: "G" }])) });
  return db;
};
const STRIP = ".vtb-card-details-modal .spm-cv-facts";
const facts = (b) => b.evaluate((s) => Object.fromEntries([...document.querySelectorAll(`${s} .spm-cv-fact`)].map((f) =>
  [f.querySelector(".spm-cv-fl").textContent, f.querySelector(".spm-cv-fv").textContent.replace("✎", "").trim()])), STRIP);
const open = async (h, num, settled) => {
  const b = h.board();
  await h.until(() => b.evaluate((n) => !!document.querySelector(`[id='${n}_id'] .spm-sk-num`), num), 8000, "card");
  await b.evaluate(() => { window.cardDetailsOn = true; });
  await b.evaluate((n) => document.querySelector(`[id='${n}_id'] .sn-card-component_headline`).click(), num);
  await h.until(() => b.evaluate(settled, STRIP), 6000, "strip").catch(() => {});
  await h.wait(500);
  return b;
};
const tipText = (b) => b.evaluate(() => [...document.querySelectorAll("body *")].filter((e) => /^Checklist: |^Add a checklist$/.test(e.textContent) && !e.children.length && e.getClientRects().length)
  .map((e) => [...e.parentElement.children].map((c) => c.textContent).join("|")).join());

module.exports = async (check) => {
  const h = await start({ seed: seed(), settings: { cardStyle: "quiet" } });
  try {
    const b = await open(h, "STRY0000001", (s) => !!document.querySelector(`${s} .spm-cv-ck`) && !!document.querySelector("[data-grp='checklist'] input"));

    // Checklist: hover, then click
    await b.hover(`${STRIP} .spm-cv-ck`);
    await h.wait(200);
    const tip = await tipText(b);
    check("hovering the checklist lists its items, ticked or not, as on the card", tip === "Checklist: 1 of 3 done|☐ Write the spec|✓ Review with the team|☐ Sign-off", tip);
    await b.evaluate(() => { const a = document.querySelector(".vtb-card-details-modal .sn-aside-wrapper"); a.style.height = a.style.maxHeight = "220px"; a.scrollTop = 0; });
    const place = () => b.evaluate(() => { const a = document.querySelector(".vtb-card-details-modal .sn-aside-wrapper").getBoundingClientRect(), g = document.querySelector("[data-grp='checklist']").getBoundingClientRect();
      return { top: Math.round(g.top - a.top), h: Math.round(a.height) }; });
    const p0 = await place();
    await b.click(`${STRIP} .spm-cv-ck`);
    await h.wait(900);
    const p1 = await place();
    check("clicking it moves the side panel to the Checklist", p0.top >= p0.h && p1.top >= 0 && p1.top < 30, { p0, p1 });

    // Sprint: the next ones in order, in the same list as the side column's
    const openList = async () => {
      await b.click(`${STRIP} .spm-uv-val`);
      await h.until(() => b.evaluate((s) => document.querySelectorAll(`${s} .spm-uv-opt`).length > 2, STRIP), 4000, "list").catch(() => {});
    };
    await openList();
    const opts = await b.evaluate((s) => [...document.querySelectorAll(`${s} .spm-uv-opts > div:not(.spm-act)`)].map((o) => o.textContent), STRIP);
    check("the sprint is a list: the team's unfinished sprints, soonest first, without typing", opts.join("|") === "Current and next|Sprint now|Sprint in two weeks|Sprint in four weeks|Clear sprint", opts);
    check("…not cut off by the strip", await b.evaluate((s) => { const l = document.querySelector(`${s} .spm-uv-opts`), o = l.lastElementChild.getBoundingClientRect(); return l.contains(document.elementFromPoint(o.left + 20, o.top + 8)); }, STRIP));
    await h.wait(1500);
    check("the open list survives the script's passes", await b.evaluate((s) => !!document.querySelector(`${s} .spm-uv-opt`), STRIP));
    await b.press(`${STRIP} input[type=search]`, "Escape");
    await h.wait(200);
    check("Esc closes it without saving", h.log.patches.length === 0 && await b.evaluate((s) => !document.querySelector(`${s} .spm-uv-editor`) && !!document.querySelector(".vtb-card-details-modal .spm-cv-facts"), STRIP));

    await openList();
    await b.press(`${STRIP} input[type=search]`, "ArrowDown");
    await b.press(`${STRIP} input[type=search]`, "ArrowDown");
    await b.press(`${STRIP} input[type=search]`, "Enter");
    await h.until(async () => (await facts(b)).Sprint === "N2", 5000, "saved").catch(() => {});   // the mock names a patched sprint by its id
    check("choosing one saves just the sprint, and the strip shows it", JSON.stringify(h.log.patches.map((p) => p.body)) === '[{"sprint":"N2"}]' && (await facts(b)).Sprint === "N2", { patches: h.log.patches, f: await facts(b) });
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }

  // No checklist on the story: the add icon
  const h2 = await start({ seed: seed(), settings: { cardStyle: "quiet" } });
  try {
    const b = await open(h2, "STRY0000002", (s) => !!document.querySelector(`${s} .spm-cv-addck`));
    await b.hover(`${STRIP} .spm-cv-addck`);
    await h2.wait(200);
    const tip = await tipText(b);
    check("no checklist: the cards' add icon in the strip, with its tooltip", /^Add a checklist\|/.test(tip), tip);
    await b.click(`${STRIP} .spm-cv-addck`);
    const typing = () => b.evaluate(() => !!document.activeElement?.closest(".spm-uv-ckadd") && !document.querySelector(".vtb-card-details-modal").classList.contains("spm-uv-native"));
    await h2.until(typing, 4000, "add item").catch(() => {});
    check("…a click puts the cursor in the side column's Checklist, without the board's panel", await typing() && !h2.log.checkStarts);
    const box = ".spm-uv-ckadd input", add = async (name, n) => { await b.fill(box, name); await b.press(box, "Enter");
      await h2.until(() => b.evaluate((n) => document.querySelectorAll(".spm-uv-cklist .spm-sk-ckrow").length === n, n), 4000, name).catch(() => {}); };
    h2.db.checklistWriteDenied = true;
    await add("First item", 0);
    await h2.until(() => b.evaluate(() => /Not added/.test(document.querySelector(".spm-uv-ckadd").textContent)), 4000, "refused").catch(() => {});
    check("a refusal says so and keeps the text", await b.evaluate((q) => /Not added \(HTTP 403\)/.test(document.querySelector(".spm-uv-ckadd").textContent) && document.querySelector(q).value === "First item", box));
    delete h2.db.checklistWriteDenied; h2.log.checkStarts = [];
    await add("First item", 1);
    await add("Second item", 2);
    check("the first item starts the checklist, the next one goes on it", JSON.stringify(h2.log.checkStarts) === '[{"table":"rm_story","document":"STRY0000002_id"}]' &&
      h2.log.checkAdds.map((a) => `${a.checklist} ${a.name}`).join("|") === "CL_STRY0000002 First item|CL_STRY0000002 Second item" && await typing(), { s: h2.log.checkStarts, a: h2.log.checkAdds });
    await h2.until(() => b.evaluate((s) => /0 of 2/.test(document.querySelector(`${s} .spm-cv-ck`)?.textContent || ""), STRIP), 4000, "strip").catch(() => {});
    check("…and the strip counts them", await b.evaluate((s) => /0 of 2/.test(document.querySelector(`${s} .spm-cv-ck`)?.textContent || ""), STRIP));
    const reorder = () => b.evaluate(() => [...document.querySelectorAll(".spm-uv-native-bar .spm-uv-link")].some((x) => x.textContent === "Reorder checklist") && getComputedStyle(document.querySelector("#checklist-view")).display !== "none");
    const before = await reorder();
    await b.evaluate(() => document.querySelector(".vtb-card-details-modal").remove());   // closed, and opened again
    await h2.wait(1500);
    await open(h2, "STRY0000002", (s) => !!document.querySelector(`${s} .spm-cv-ck`));
    check("the board's panel, which doesn't know the new checklist yet, can't start a second one until the story is opened again", !before && await reorder(), { before, after: await reorder() });
    h2.db.STRY0000002.items.pop();
    await b.evaluate(() => [...document.querySelectorAll(".spm-uv-native-bar .spm-uv-link")].filter((x) => x.textContent === "Reorder checklist").forEach((x) => { x.focus(); x.click(); }));   // the item is removed in the board's panel
    await h2.wait(300);
    const labels = () => b.evaluate(() => document.querySelector("[data-grp='labels']").textContent);
    check("the board's panel has the column to itself", await b.evaluate(() => { const m = document.querySelector(".vtb-card-details-modal");
      return !!m.querySelector(".aside-checklist").getClientRects().length && ![...m.querySelectorAll(".spm-uv-panels .spm-uv-grp")].some((g) => g.getClientRects().length); }));
    await h2.until(() => b.evaluate((s) => /0 of 1/.test(document.querySelector(`${s} .spm-cv-ck`)?.textContent || ""), STRIP), 8000, "picked up").catch(() => {});
    check("what changes in the board's panel shows in the strip and the side column, without a reload", await b.evaluate((s) => /0 of 1/.test(document.querySelector(`${s} .spm-cv-ck`)?.textContent || "") &&
      document.querySelector(".spm-uv-cklist").textContent === "First item", STRIP));
    await h2.wait(5500);   // read again while the board's panel is open
    await b.click(`${STRIP} .spm-cv-ck`);   // the strip's checklist: back to the side column's own
    await h2.until(() => b.evaluate(() => !!document.querySelector(".spm-uv-cklist input")?.getClientRects().length), 3000, "back").catch(() => {});
    await b.click(".spm-uv-cklist input");
    const done = () => b.evaluate((s) => [document.querySelector(`${s} .spm-cv-ck`)?.textContent, document.querySelector(".spm-uv-panels [data-grp='checklist'] .spm-uv-count")?.textContent,
      document.querySelector(".spm-uv-cklist input")?.checked, document.activeElement?.matches(".spm-uv-cklist input")].join("|"), STRIP);
    await h2.until(async () => await done() === "1 of 1|1 of 1|true|true", 4000, "ticked").catch(() => {});
    check("ticking it then shows as done in the strip and the side column, and the checkbox keeps the focus", await done() === "1 of 1|1 of 1|true|true", await done());
    await h2.wait(5500);
    check("…and still does after the next read", await done() === "1 of 1|1 of 1|true|true", await done());
    await h2.until(async () => /of 3/.test(await labels()), 4000, "labels").catch(() => {});
    check("the labels don't stay on Loading… after the board's panel", /of 3/.test(await labels()), await labels());
  } finally { await h2.close(); }

  // A checklist that was started and left empty is used, not doubled
  const h5 = await start({ seed: Object.assign(seed(), {}), settings: { cardStyle: "quiet" } });
  try {
    h5.db.STRY0000002.items = [];
    const b = await open(h5, "STRY0000002", () => !!document.querySelector(".spm-uv-ckadd input"));
    await b.fill(".spm-uv-ckadd input", "Only item"); await b.press(".spm-uv-ckadd input", "Enter");
    await h5.until(() => (h5.log.checkAdds || []).length === 1, 4000, "added").catch(() => {});
    check("an empty checklist already there is used, not a second one made", !h5.log.checkStarts && h5.log.checkAdds?.[0].checklist === "CL_STRY0000002", h5.log.checkStarts);
  } finally { await h5.close(); }

  // Story details off: the strip still works, through the board's own panel
  const h3 = await start({ seed: seed(), settings: { cardStyle: "quiet", cvDetails: false } });
  try {
    const b = await open(h3, "STRY0000001", (s) => !!document.querySelector(`${s} .spm-cv-ck`));
    await b.click(`${STRIP} .spm-cv-ck`);
    await h3.until(() => b.evaluate(() => !!document.querySelector(".aside-checklist")), 4000, "tab").catch(() => {});
    check("Story details off: a click opens the board's own Checklist tab", await b.evaluate(() => !!document.querySelector(".aside-checklist")));
  } finally { await h3.close(); }

  // Checklists off: neither, and nothing read
  const h4 = await start({ seed: seed(), settings: { cardStyle: "quiet", checklists: false } });
  try {
    for (const n of ["STRY0000002", "STRY0000001"]) {
      const b = await open(h4, n, (s) => !!document.querySelector(`${s} .spm-uv-val`));
      const f = await facts(b);
      check(`⚙ Checklists off: no checklist or add icon in the strip (${n})`, !!f.Sprint && !("Checklist" in f) && h4.log.checklists.length === 0, f);
    }
  } finally { await h4.close(); }
};
