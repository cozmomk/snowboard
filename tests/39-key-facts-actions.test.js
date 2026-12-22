// The key facts strip can be worked from: the sprint is a list of the team's next sprints (any other
// through the search), the checklist shows its items on hover and a click takes the side panel to it,
// and a story without a checklist gets the cards' add icon, unless ⚙ Checklists is off.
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

    // Sprint: the next ones in order
    await b.click(`${STRIP} .spm-uv-val`);
    await h.until(() => b.evaluate((s) => document.querySelectorAll(`${s} select option`).length > 3, STRIP), 4000, "list").catch(() => {});
    const opts = await b.evaluate((s) => [...document.querySelectorAll(`${s} select option`)].map((o) => o.textContent), STRIP);
    check("the sprint is a list: the story's own, then the team's unfinished sprints, soonest first, then the search",
      opts.join("|") === "BA 2026-10-05|Sprint now|Sprint in two weeks|Sprint in four weeks|Search all sprints…", opts);
    await h.wait(1500);
    check("the open list survives the script's passes", await b.evaluate((s) => !!document.querySelector(`${s} select`), STRIP));
    for (let k = 0; k < 2; k++) if (await b.$(`${STRIP} select`)) { await b.press(`${STRIP} select`, "Escape"); await h.wait(200); }   // the browser's open list takes the first
    check("Esc closes it without saving", h.log.patches.length === 0 && await b.evaluate((s) => !document.querySelector(`${s} select`) && !!document.querySelector(".vtb-card-details-modal .spm-cv-facts"), STRIP));

    await b.click(`${STRIP} .spm-uv-val`);
    await h.until(() => b.evaluate((s) => document.querySelectorAll(`${s} select option`).length > 3, STRIP), 4000, "list").catch(() => {});
    await b.selectOption(`${STRIP} select`, "__search");
    await h.wait(300);
    check("Search all sprints: the search box, with its results not cut off by the strip", await b.evaluate((s) => { const i = document.querySelector(`${s} input[type=search]`); return !!i && document.activeElement === i && getComputedStyle(i.closest(".spm-cv-fact")).overflow === "visible"; }, STRIP));
    await b.press(`${STRIP} input[type=search]`, "Escape");

    await b.click(`${STRIP} .spm-uv-val`);
    await h.until(() => b.evaluate((s) => document.querySelectorAll(`${s} select option`).length > 3, STRIP), 4000, "list").catch(() => {});
    await b.selectOption(`${STRIP} select`, "N2");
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
    await h2.until(() => b.evaluate(() => !!document.activeElement?.closest(".aside-checklist")), 4000, "add item").catch(() => {});
    check("…a click opens the board's checklist panel with the cursor in its new item", await b.evaluate(() => !!document.activeElement?.closest(".aside-checklist")));
    h2.db.STRY0000002.items = [["First item", false]];   // typed in the board's panel, which saves it
    await h2.until(() => b.evaluate((s) => /0 of 1/.test(document.querySelector(`${s} .spm-cv-ck`)?.textContent || "") && /First item/.test(document.querySelector(".spm-uv-cklist")?.textContent || ""), STRIP), 8000, "picked up").catch(() => {});
    check("a checklist started in the board's panel shows in the strip and the side column, without a reload", await b.evaluate((s) => /0 of 1/.test(document.querySelector(`${s} .spm-cv-ck`)?.textContent || "") &&
      /First item/.test(document.querySelector(".spm-uv-cklist")?.textContent || ""), STRIP));
    await h2.wait(5500);   // read again while the board's panel is open
    await b.click(".spm-uv-cklist input");
    const done = () => b.evaluate((s) => [document.querySelector(`${s} .spm-cv-ck`)?.textContent, document.querySelector(".spm-uv-panels [data-grp='checklist'] .spm-uv-count")?.textContent,
      document.querySelector(".spm-uv-cklist input")?.checked, document.activeElement?.matches(".spm-uv-cklist input")].join("|"), STRIP);
    await h2.until(async () => await done() === "1 of 1|1 of 1|true|true", 4000, "ticked").catch(() => {});
    check("ticking it then shows as done in the strip and the side column, and the checkbox keeps the focus", await done() === "1 of 1|1 of 1|true|true", await done());
    await h2.wait(5500);
    check("…and still does after the next read", await done() === "1 of 1|1 of 1|true|true", await done());
  } finally { await h2.close(); }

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
