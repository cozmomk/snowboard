// Card style Original: nothing added until it's picked; then each extra as text, as a circle or in the rail (missing
// fields, project, checklist, last comment, points), the lines under the title, writing a note from
// its circle, the ⚙ choices, and what carries over from before v3.77.0.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");

const seed = () => {
  const db = seedDb();
  Object.assign(db.STRY0000001, { state: "2", stepDays: 7, desc: "Match   the ledgers\nevery night." });
  Object.assign(db.STRY0000003, { blocked: "Left over" });
  Object.assign(db.STRY0000002, { state: "2", stepDays: 20, blocked: "Waiting for the vendor", desc: "", journal: { count: 1, daysAgo: 7, text: "@Kim Kay can you check this?", by: "Ann Lee" } });
  return db;
};
const read = (b, n) => b.evaluate((n) => {
  const c = document.getElementById(n + "_id"), out = {};
  for (const x of c.querySelectorAll(".spm-cx")) {
    if (x.hidden) continue;
    const rings = [...x.querySelectorAll("circle")];
    out[x.dataset.k] = { mid: (x.querySelector(".spm-n") || x.querySelector(".spm-cx-mid")).textContent, label: x.getAttribute("aria-label") || "", tone: x.dataset.tone,
      dashed: rings[0].style.strokeDasharray !== "none", segs: rings.slice(1).map((r) => `${r.dataset.tone || r.style.stroke}:${Math.round(parseFloat(r.style.strokeDasharray))}`).join(" ") };
  }
  const line = (s) => { const e = c.querySelector(s); return e && e.offsetParent ? e.textContent : null; };
  return { ...out, desc: line(".spm-desc-sub"), enh: line(".spm-enh-sub"), stop: line(".spm-blocked-sub"), chip: line(".vtb-card-component-meta-wrapper > .spm-card-tools .spm-sk-step"), count: line(".spm-ck-text"), own: line(".vtb-checklist-compact"), dots: line(".sn-card-component_labels"), names: line(".spm-lab-line") && [...c.querySelectorAll(".spm-lab-line > *")].map((e) => e.textContent).join("|") };
}, n);

const pick = (as) => Object.fromEntries(["points", "note", "step", "check", "labels", "project", "alert", "blocked"].map((k) => [`og_${k}`, as]));
module.exports = async (check) => {
  const h = await start({ seed: seed(), settings: { cardStyle: "none", ...pick("circle"), og_desc: "text", og_enh: "text" } });
  try {
    const b = h.board();
    const one = "[id='STRY0000001_id']", two = "[id='STRY0000002_id']";
    await b.evaluate(() => { window.NOW = { ...(window.NOW || {}), user_display_name: "Kim Kay" }; });
    await h.until(async () => { const c = await read(b, "STRY0000001"); return c.note && c.step && c.desc; }, 10000, "circles");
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
    check("time in step: the ring fills over 14 days, then full and amber; no ring once finished", c1.step.mid === "7d" && c1.step.segs === "plain:50" && c1.step.tone === "" &&
      c2.step.mid === "20d" && c2.step.segs === "warn:100" && c2.step.tone === "warn" && /Work in progress for 20 days/.test(c2.step.label) && c3.step.segs === "", [c1.step, c2.step, c3.step]);
    check("blocked: only on a blocked story that isn't finished, with the reason", c2.blocked && c2.blocked.segs === "crit:100" && /Blocked: Waiting for the vendor/.test(c2.blocked.label) && !c1.blocked && !c3.blocked, [c1.blocked, c2.blocked, c3.blocked]);
    check("labels: how many, a slice in each one's colour, the board's dots away; none without labels", c3.labels && c3.labels.mid === "2" && c3.labels.segs === "rgb(39, 142, 252):46 rgb(113, 226, 121):46" &&
      /Urgent, Ops review/.test(c3.labels.label) && c3.dots === null && !c1.labels, [c3.labels, c3.dots, c1.labels]);
    const icons = await b.evaluate((c) => [...document.querySelectorAll(`${c} .spm-cx`)].map((x) => `${x.dataset.k}:${x.querySelectorAll(".spm-cx-icon, .spm-cx-mid svg").length}`).join(" "), one);
    check("each circle has one icon", icons === "blocked:0 alert:1 labels:1 project:1 check:1 step:1 note:1 points:1", icons);
    check("under the title: the description on one line, then the Enhancement", c1.desc === "Match the ledgers every night." && c1.enh === "Reliance reconciliation" && c2.desc === null, c1);

    await b.hover(`${one} .spm-cx[data-k='alert']`);
    await h.until(() => b.evaluate(() => /1 of 3 missing/.test(document.querySelector(".spm-note-tip")?.textContent || "")), 3000, "alert tooltip");
    const tip = await b.evaluate(() => [...document.querySelectorAll(".spm-note-tip > div")].map((d) => d.textContent).join("|"));
    check("hover lists each field as filled in or missing", tip === "1 of 3 missing|✓ Enhancement|✕ Theme|✓ Product|Click to fill in", tip);
    await b.hover(`${one} .spm-cx[data-k='project']`);
    await h.until(() => b.evaluate(() => /Project manager: Dana Ortiz/.test(document.querySelector(".spm-note-tip")?.textContent || "")), 3000, "project tooltip");
    check("the project's hover has its details, with the status in words", await b.evaluate(() => /Status: Green/.test(document.querySelector(".spm-note-tip").textContent)));

    await b.hover(`${two} .spm-cx[data-k='blocked']`);
    await h.until(() => b.evaluate(() => /Blocked.*Waiting for the vendor/.test(document.querySelector(".spm-note-tip")?.textContent || "")), 3000, "blocked tooltip");
    check("blocked: hover gives the reason", true);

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

    const own = await b.evaluate((c) => { const x = document.querySelector(c), on = (q) => !!x.querySelector(q)?.offsetParent;
      return { number: on(".open-record-button"), avatar: on(".avatar"), badge: on(".spm-card-tools"), line: on(".spm-sk-noterow"), projLine: on(".spm-proj-sub"), count: on(".vtb-checklist-compact") }; }, one);
    check("the board's own card stays; nothing is shown twice", own.number && own.avatar && !own.badge && !own.line && !own.projLine && !own.count, own);
    const n = (h.log.cardDescs || []).length;
    await h.wait(6000);
    check("descriptions aren't read over and over", (h.log.cardDescs || []).length === n, h.log.cardDescs);

    await h.page.click("#sn-spm-gear");
    const keys = () => h.page.evaluate(() => [...document.querySelectorAll("#sn-spm-settings [data-key]")].map((e) => e.dataset.key));
    const orig = await keys();
    check("⚙: a choice for each thing", ["points", "note", "step", "check", "labels", "project", "enh", "desc", "blocked", "alert"].every((k) => orig.includes(`pick_${k}`)), orig);
    const choose = (k, as) => h.page.click(`#sn-spm-settings [data-key='pick_${k.replace("og_", "")}'] label:has-text('${as}')`);
    await choose("og_note", "Text");
    await h.until(async () => !(await read(b, "STRY0000001")).note && await b.evaluate((c) => /Ledgers match/.test(document.querySelector(`${c} .spm-sk-noterow`)?.textContent || "") && !!document.querySelector(`${c} .spm-sk-noterow`).offsetParent, one), 5000, "comment as text");
    check("Last comment: Text shows the note's line instead of the circle", true);
    await choose("og_points", "Text");
    await h.until(async () => !(await read(b, "STRY0000001")).points && await b.evaluate((c) => !!document.querySelector(`${c} .spm-card-tools .spm-pts`)?.offsetParent, one), 5000, "points as text");
    check("Points: Text shows the badge after the avatar instead", true);
    await choose("og_step", "Text"); await choose("og_blocked", "Text");
    await h.until(async () => { const c = await read(b, "STRY0000002"); return c.chip === "20d" && c.stop === "Blocked: Waiting for the vendor" && !c.step && !c.blocked; }, 5000, "step and blocked as text");
    check("Time in step: Text is a chip in the footer, after the points; Blocked: Text is a line under the title", (await read(b, "STRY0000001")).stop === null);
    await choose("og_labels", "Text");
    await h.until(async () => { const c = await read(b, "STRY0000003"); return c.names === "Urgent|Ops review" && c.dots === null && !c.labels; }, 5000, "labels as text");
    check("Labels: Text shows their names", (await read(b, "STRY0000001")).names === null);
    await choose("og_check", "Text");
    await h.until(async () => { const c = await read(b, "STRY0000001"); return c.count === "1 of 3" && c.own === null && !c.check; }, 5000, "checklist as text");
    await b.click(`${one} .spm-ck-text`);
    check("Checklist: Text is the board's own words, and opens the list on the card", await b.evaluate((c) => document.querySelectorAll(`${c} .spm-sk-ckdrawer .spm-sk-ckrow`).length === 3, one));
    await b.click(`${one} .spm-sk-ckclose`);
    const order = await b.evaluate((c) => [...document.querySelector(`${c} .spm-card-tools`).children].map((e) => e.className.split(" ")[0]).join(), one);
    check("the footer's text has a fixed order", order === "spm-pts,spm-ck-text,spm-sk-step", order);
    await choose("og_check", "Rail"); await choose("og_step", "Rail");
    await h.until(() => b.evaluate((c) => [...document.querySelectorAll(`${c} > .spm-rail .spm-rc`)].filter((e) => !e.hidden).map((e) => e.textContent).join("|") === "1/3|7d", one), 5000, "in the rail");
    check("Rail: a column at the right on every card, each thing as an icon and a number", await b.evaluate(() => [...document.querySelectorAll("li.vtb-card:not(.ng-hide)")].every((c) => c.querySelector(":scope > .spm-rail"))));
    for (const k of ["points", "note", "step", "check", "labels", "project", "alert", "blocked", "enh", "desc"]) await choose(`og_${k}`, "Off");
    const added = () => b.evaluate(() => [...document.querySelectorAll("li.vtb-card .spm-ui")].filter((e) => e.offsetParent && !e.closest(".spm-roll")).map((e) => e.className));
    await h.until(async () => !(await added()).length, 5000, "plain").catch(() => {});
    check("Labels off: the board's own dots are back", (await read(b, "STRY0000003")).dots !== null);
    check("Checklist off: the board's own count is away too", (await read(b, "STRY0000001")).own === null);
    await h.page.click("#sn-spm-settings .spm-preset-reset");
    await h.until(async () => (await read(b, "STRY0000001")).own === "1 of 3", 5000, "own count back");
    check("Reset to Original: the board's own card, its own count included", !(await added()).length && !(await h.page.$("#sn-spm-settings .spm-preset-reset")));
    check("everything off: the board's own card, nothing added", !(await added()).length, await added());
    await h.page.click("#sn-spm-settings [data-key='cardStyle'] label:has-text('Quiet')");
    await h.until(() => b.evaluate(() => !!document.querySelector(".spm-sk-pts")?.offsetParent && !!document.querySelector(".spm-enh-sub")), 5000, "quiet");
    check("Quiet fills in its own choices, whatever Original has", await h.page.evaluate(() => ["points", "note", "enh"].every((k) => document.querySelector(`#sn-spm-settings [data-key='pick_${k}'] input:checked`).value === "text")));
    await choose("points", "Circle"); await choose("note", "Rail");
    await h.until(() => b.evaluate((c) => { const x = document.querySelector(c); return x.classList.contains("spm-quiet") && !!x.querySelector(".spm-cx[data-k='points']")?.offsetParent && !!x.querySelector(".spm-rail .spm-rc[data-k='note']")?.offsetParent && !x.querySelector(".spm-sk-noterow").offsetParent; }, one), 5000, "quiet, changed");
    check("Quiet with a circle and a rail of your own", true);
    await h.page.click("#sn-spm-settings [data-key='cardStyle'] label:has-text('Original')");
    await h.page.click("#sn-spm-settings [data-key='cardStyle'] label:has-text('Quiet')");
    check("your changes to a style are there when you come back to it", await h.page.evaluate(() => document.querySelector("#sn-spm-settings [data-key='pick_points'] input:checked").value === "circle"));
    check("no warnings or page errors", h.log.warnings.length === 0 && h.log.errors.length === 0, [h.log.warnings, h.log.errors]);
  } finally { await h.close(); }

  // No state history to read: no circle rather than a wrong one, and the text says it's the age
  const nd = seed(); Object.defineProperties(nd, { auditDenied: { value: true }, historyDenied: { value: true } });
  const x = await start({ seed: nd, settings: { cardStyle: "none", ...pick("off"), og_points: "text", og_step: "text" } });
  try {
    await x.until(async () => /30d old/.test((await read(x.board(), "STRY0000001")).chip || ""), 10000, "age");
    check("time in step without a readable history: the story's age, said as such", true);
    await x.page.evaluate(() => { const s = JSON.parse(localStorage.getItem("sn_spm_settings")); localStorage.setItem("sn_spm_settings", JSON.stringify({ ...s, og_step: "circle", og_points: "circle" })); });
    await x.until(async () => !!(await read(x.board(), "STRY0000001")).points, 8000, "circles");
    check("…and no circle", !(await read(x.board(), "STRY0000001")).step);
    const built = await x.board().evaluate(() => [...document.querySelectorAll("#STRY0000001_id .spm-cx")].map((c) => c.dataset.k).join());
    check("only the picked circles are built", built === "step,points", built);
  } finally { await x.close(); }

  // What someone sees after the update, by what they had saved
  const saw = async (settings, change) => {
    const x = await start({ seed: seed(), settings });
    try {
      const b = x.board();
      await x.until(() => b.evaluate(() => !!document.querySelector(".spm-total-col, .spm-rail")), 8000, "board read");
      if (change) { await x.page.click("#sn-spm-gear"); await x.page.click("#sn-spm-settings [data-key='cardStyle'] label:has-text('Original')"); }
      await x.wait(2500);
      return await b.evaluate(() => { const c = document.getElementById("STRY0000001_id"), on = (q) => !!c.querySelector(q)?.offsetParent;
        return [on(".spm-card-tools .spm-pts") && "badge", on(".spm-enh-sub") && "enh", on(".spm-cx-row") && "circles", on(".spm-rail") && "rail"].filter(Boolean).join(); });
    } finally { await x.close(); }
  };
  const [was, off, v375, from] = await Promise.all([saw({ rollover: true }), saw({ cardStyle: "none", points: false, enhTitle: false }), saw({ cardStyle: "circles", cxSubtitle: "desc" }), saw({ cardStyle: "metric" }, true)]);
  check("already on the board's own cards: the badge and Enhancement stay", was === "badge,enh", was);
  check("…and what was switched off stays off", off === "", off);
  check("the Circles style of v3.75.0 becomes Original with circles", v375 === "circles", v375);
  check("choosing Original from another style starts with nothing added", from === "", from);
};
