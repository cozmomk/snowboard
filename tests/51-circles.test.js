// Card style Circles: a short card with rings for missing fields, project, checklist, last note and
// points; the line under the title; writing a note from its circle fills the ring; the settings.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");

const seed = () => {
  const db = seedDb();
  Object.assign(db.STRY0000001, { state: "2", desc: "Match   the ledgers\nevery night." });
  Object.assign(db.STRY0000002, { state: "2", desc: "", journal: { count: 1, daysAgo: 7, text: "@Kim Kay can you check this?", by: "Ann Lee" } });
  return db;
};
const read = (b, n) => b.evaluate((n) => {
  const c = document.getElementById(n + "_id"), out = {};
  for (const x of c.querySelectorAll(".spm-cx")) {
    if (x.hidden) continue;
    const rings = [...x.querySelectorAll("circle")];
    out[x.dataset.k] = { mid: (x.querySelector(".spm-n") || x.querySelector(".spm-cx-mid")).textContent, label: x.getAttribute("aria-label") || "", tone: x.dataset.tone,
      dashed: rings[0].style.strokeDasharray !== "none", segs: rings.slice(1).map((r) => `${r.dataset.tone}:${Math.round(parseFloat(r.style.strokeDasharray))}`).join(" ") };
  }
  const line = (s) => { const e = c.querySelector(s); return e && e.offsetParent ? e.textContent : null; };
  return { ...out, desc: line(".spm-desc-sub"), enh: line(".spm-enh-sub") };
}, n);

module.exports = async (check) => {
  const h = await start({ seed: seed(), settings: { cardStyle: "circles", cxSubtitle: "both" } });
  try {
    const b = h.board();
    const one = "[id='STRY0000001_id']", two = "[id='STRY0000002_id']";
    await b.evaluate(() => { window.NOW = { ...(window.NOW || {}), user_display_name: "Kim Kay" }; });
    await h.until(async () => { const c = await read(b, "STRY0000001"); return c.note && c.desc; }, 10000, "circles");
    await h.until(async () => (await read(b, "STRY0000002")).note?.mid === "@", 10000, "tag");
    const c1 = await read(b, "STRY0000001"), c2 = await read(b, "STRY0000002"), c3 = await read(b, "STRY0000003");
    check("points: the number, with the ring as the share of the sprint capacity", c1.points.mid === "5" && c1.points.segs === "plain:6", c1.points);
    check("missing fields: one slice per field, red for the missing one, its letter inside", c1.alert.mid === "T" && c1.alert.segs === "ok:29 crit:29 ok:29", c1.alert);
    check("no missing-fields circle when nothing is missing", !c3.alert && !!c3.points, c3);
    check("project: a full ring in its status colour, the status also in words; none without a project", c1.project.segs === "ok:100" && /Field Tools Rollout, status Green/.test(c1.project.label) && !c2.project, c1.project);
    check("checklist: done of total, and a tick when complete", c1.check.mid === "1/3" && c1.check.segs === "ok:33" && c3.check.mid === "✓" && !c2.check, [c1.check, c3.check]);
    check("last note: past 14 days the ring is empty, dashed and amber", c1.note.mid === "15d" && c1.note.segs === "" && c1.note.dashed && c1.note.tone === "warn", c1.note);
    check("last note: red when it tags you", c2.note.segs === "crit:100" && /Ann Lee tagged you/.test(c2.note.label), c2.note);
    check("a finished story isn't nudged", c3.note.mid === "45d" && !c3.note.dashed && c3.note.tone === "", c3.note);
    const icons = await b.evaluate((c) => [...document.querySelectorAll(`${c} .spm-cx`)].map((x) => `${x.dataset.k}:${x.querySelectorAll(".spm-cx-icon, .spm-cx-mid svg").length}`).join(" "), one);
    check("each circle has one icon", icons === "alert:1 project:1 check:1 note:1 points:1", icons);
    check("under the title: the description on one line, then the Enhancement", c1.desc === "Match the ledgers every night." && c1.enh === "Reliance reconciliation" && c2.desc === null, c1);

    await b.hover(`${one} .spm-cx[data-k='alert']`);
    await h.until(() => b.evaluate(() => /1 of 3 missing/.test(document.querySelector(".spm-note-tip")?.textContent || "")), 3000, "alert tooltip");
    const tip = await b.evaluate(() => [...document.querySelectorAll(".spm-note-tip > div")].map((d) => d.textContent).join("|"));
    check("hover lists each field as filled in or missing", tip === "1 of 3 missing|✓ Enhancement|✕ Theme|✓ Product", tip);
    await b.hover(`${one} .spm-cx[data-k='project']`);
    await h.until(() => b.evaluate(() => /Project manager: Dana Ortiz/.test(document.querySelector(".spm-note-tip")?.textContent || "")), 3000, "project tooltip");
    check("the project's hover has its details, with the status in words", await b.evaluate(() => /Status: Green/.test(document.querySelector(".spm-note-tip").textContent)));

    await b.click(`${one} .spm-cx[data-k='note']`);
    await b.fill(`${one} .spm-sk-composer textarea`, "Ledgers match for March");
    await b.click(`${one} .spm-sk-compsave`);
    await h.until(async () => (await read(b, "STRY0000001")).note.segs === "ok:100", 5000, "ring full");
    const after = (await read(b, "STRY0000001")).note;
    check("writing a note from its circle saves one PATCH and fills the ring", after.mid === "0d" && !after.dashed && h.log.patches.length === 1 && h.log.patches[0].body.work_notes === "Ledgers match for March", { after, p: h.log.patches });

    await b.click(`${one} .spm-cx[data-k='check']`);
    check("the checklist circle opens the drawer on the card", await b.evaluate((c) => !!document.querySelector(`${c} .spm-sk-ckdrawer`) && document.querySelector(`${c} .spm-cx[data-k='check']`).getAttribute("aria-expanded") === "true", one));
    await b.click(`${one} .spm-sk-ckclose`);
    await b.dblclick(`${two} .spm-cx[data-k='points'] .spm-pts`);
    await b.fill(`${two} .spm-cx input`, "8");
    await b.press(`${two} .spm-cx input`, "Enter");
    await h.until(() => h.db.STRY0000002.pts === "8", 4000, "points saved");
    await h.until(async () => (await read(b, "STRY0000002")).points.segs === "plain:10", 4000, "points ring");
    check("double-click edits the points and the ring follows", (await read(b, "STRY0000002")).points.mid === "8");
    check("none of these opened a story", await b.evaluate(() => window.quickViews === 0 && window.formsOpened === 0));

    const spare = await b.evaluate((c) => ["noterow", "prog", "pts", "projicon", "meter"].filter((k) => { const e = document.querySelector(`${c} .spm-sk-${k}`); return e && e.offsetParent; }), one);
    check("the other styles' note line, bar, points and folder aren't there too", spare.length === 0, spare);
    const n = (h.log.cardDescs || []).length;
    await h.wait(6000);
    check("descriptions aren't read over and over", (h.log.cardDescs || []).length === n, h.log.cardDescs);

    await h.page.click("#sn-spm-gear");
    const keys = () => h.page.evaluate(() => [...document.querySelectorAll("#sn-spm-settings [data-key]")].map((e) => e.dataset.key));
    const inCircles = await keys();
    check("⚙ has the Circles options, not those it doesn't use", inCircles.includes("cxSubtitle") && inCircles.includes("cxNote") && !inCircles.includes("enhTitle") && !inCircles.includes("wrapNote"), inCircles);
    await h.page.click("#sn-spm-settings [data-key='cxSubtitle'] label:has-text('Description')");
    await h.until(async () => { const c = await read(b, "STRY0000001"); return c.desc && !c.enh; }, 4000, "description only");
    check("Under the title: Description leaves the Enhancement out", true);
    await h.page.click("#sn-spm-settings [data-key='cxNote']");
    await h.until(async () => !(await read(b, "STRY0000001")).note, 4000, "no note circle");
    check("the last note circle can be switched off", true);
    await h.page.click("#sn-spm-settings [data-key='cardStyle'] label:has-text('Quiet')");
    await h.until(() => b.evaluate(() => !document.querySelector(".spm-cx, .spm-circles, .spm-desc-sub") && !!document.querySelector(".spm-sk-pts")), 5000, "quiet");
    const back = await keys();
    check("back to Quiet: no circles left, and its own options again", back.includes("enhTitle") && !back.includes("cxSubtitle"), back);
    check("no warnings or page errors", h.log.warnings.length === 0 && h.log.errors.length === 0, [h.log.warnings, h.log.errors]);
  } finally { await h.close(); }
};
