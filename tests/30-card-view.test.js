// The board's card view (its default view, opened by a card click): a key facts strip under the
// header (state and time in this step, points and share, assignee, sprint, checklist, project),
// and tabs (Description, Work notes, Field changes, Related), the description first. The board's own elements stay
// where they are. ⚙ > Card view switches each off.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");

module.exports = async (check) => {
  const db = seedDb();
  db.STRY0000001.state = "2"; db.STRY0000001.stepDays = 20; db.STRY0000001.journal = { count: 2, daysAgo: 4, text: "Met with stakeholders, got sign-off" };
  const h = await start({ seed: db, settings: { cardStyle: "quiet", cvDetails: false } });   // the strip as it is without the details column
  try {
    const b = h.board();
    await h.until(() => b.evaluate(() => /20d/.test(document.querySelector("[id='STRY0000001_id'] .spm-sk-step")?.textContent || "") &&
      /1\/3/.test(document.querySelector("[id='STRY0000001_id'] .spm-sk-prog")?.textContent || "")), 8000, "card ready");
    await b.evaluate(() => { window.cardDetailsOn = true; });
    await b.click("[id='STRY0000001_id'] .sn-card-component_headline");
    await h.until(() => b.evaluate(() => !!document.querySelector(".vtb-card-details-modal .spm-cv-facts .spm-cv-fact")), 4000, "facts").catch(() => {});
    await h.wait(300);
    const f = await b.evaluate(() => { const m = document.querySelector(".vtb-card-details-modal"), fx = m.querySelector(".spm-cv-facts");
      return { afterHeader: !!fx && fx.previousElementSibling === m.querySelector(".modal-header"),
        facts: fx ? [...fx.querySelectorAll(".spm-cv-fact")].map((e) => `${e.querySelector(".spm-cv-fl").textContent}: ${e.querySelector(".spm-cv-fv").textContent}`) : [],
        clock: !!fx && !!fx.querySelector(".spm-sk-step svg"), due: !!fx && fx.querySelector(".spm-sk-step").classList.contains("spm-sk-due"),
        dueBg: fx && getComputedStyle(fx.querySelector(".spm-sk-step")).backgroundColor, projColor: fx && getComputedStyle(fx.querySelector(".spm-cv-proj")).color }; });
    check("a key facts strip right under the card view's header", f.afterHeader, f);
    check("state with the time in this step (clock, amber after 14 days)", f.facts[0] === "State: Work in progress20d in this step" && f.clock && f.due, f.facts);
    check("points with the share of the sprint, assignee, sprint", f.facts.includes("Points: 5 pts6% of the sprint") && f.facts.some((x) => /^Assigned to: /.test(x)) && f.facts.some((x) => /^Sprint: /.test(x)), f.facts);
    check("the theme colours apply inside the card view too (amber clock, blue project)", /^(rgba|color)/.test(f.dueBg || "") && f.dueBg !== "rgba(0, 0, 0, 0)" && f.projColor === "rgb(21, 101, 192)", f);
    check("the checklist's progress, and the project", f.facts.includes("Checklist: 1 of 3") && f.facts.includes("Project: Field Tools Rollout"), f.facts);

    const look = () => b.evaluate(() => { const m = document.querySelector(".vtb-card-details-modal"), s = m.querySelector(".sn-stream"), vis = (e) => e.getClientRects().length > 0;
      return { desc: vis(m.querySelector(".vtb-card-details-description")), tabs: [...m.querySelectorAll(".spm-cv-tab")].map((t) => `${t.firstChild.textContent} ${t.querySelector(".spm-cv-count").textContent}${t.getAttribute("aria-pressed") === "true" ? "*" : ""}`),
        shown: [...s.querySelectorAll("li.h-card")].filter(vis).map((e) => e.querySelector(".sn-card-component_records") ? "change" : "note"),
        first: m.querySelector(".vtb-card-details-description").previousElementSibling?.classList.contains("spm-cv-tabs"), inputShown: vis(s.querySelector(".record-inputs")) }; });
    const d0 = await look();
    check("opens on the description's tab: the description, no activity and no note box", d0.tabs.join() === "Description *,Work notes 2,Field changes 3,Related " && d0.first && d0.desc && !d0.shown.length && !d0.inputShown, d0);
    await b.click(".spm-cv-tab[data-k='notes']");
    await h.wait(200);
    const n = await look();
    check("Work notes: its count, and the description is put away", n.tabs.join() === "Description ,Work notes 2*,Field changes 3,Related " && !n.desc, n);
    check("only the work notes show; the box to write a note stays", n.shown.join() === "note,note" && n.inputShown, n);
    await b.click(".spm-cv-tab[data-k='changes']");
    await h.wait(200);
    const c = await look();
    check("Field changes: only the changes, and no box to write a note", c.tabs.join() === "Description ,Work notes 2,Field changes 3*,Related " && c.shown.join() === "change,change,change" && !c.inputShown, c);
    check("the board's own entries are all still there (only hidden)", await b.evaluate(() => document.querySelectorAll(".vtb-card-details-modal li.h-card").length === 5));
    await b.click(".spm-cv-tab[data-k='notes']");   // (the note box shows on Work notes)
    await h.wait(200);
    const style = await b.evaluate(() => { const t = document.querySelector(".spm-cv-tabs"), on = t.querySelector('[aria-pressed="true"]'), off = t.querySelector('[aria-pressed="false"]');   // on: Work notes
      const box = document.querySelector(".vtb-card-details-modal .sn-stream-textarea-container, .vtb-card-details-modal #activity-stream-textarea").getBoundingClientRect(), tr = t.getBoundingClientRect();
      return { underline: getComputedStyle(on).borderBottomStyle === "solid" && getComputedStyle(on).borderBottomWidth === "2px", offLine: getComputedStyle(off).borderBottomColor,
        radius: getComputedStyle(on).borderTopLeftRadius, bg: getComputedStyle(on).backgroundColor, aligned: Math.abs(tr.left - box.left) <= 1, oneLine: Math.abs(on.getBoundingClientRect().top - off.getBoundingClientRect().top) < 1 && on.getBoundingClientRect().height < 40 }; });
    check("tabs underline the chosen one (no pills), on one line, lined up with the note box", style.underline && style.radius === "0px" && style.bg === "rgba(0, 0, 0, 0)" && style.aligned && style.oneLine, style);

    // No work notes: the message under the note box, the tabs not squeezed
    await b.evaluate(() => { document.querySelectorAll(".vtb-card-details-modal li.h-card").forEach((li) => { if (!li.querySelector(".sn-card-component_records")) li.remove(); }); });
    await b.click(".spm-cv-tab[data-k='notes']");
    await h.wait(700);
    const e = await b.evaluate(() => { const t = document.querySelector(".spm-cv-tabs"), em = document.querySelector(".vtb-card-details-modal .spm-cv-empty"), box = document.querySelector(".record-inputs"), tb = [...t.querySelectorAll(".spm-cv-tab")];
      return { shown: !em.hidden, text: em.textContent, below: em.getBoundingClientRect().top >= box.getBoundingClientRect().bottom - 1,
        oneLine: tb.every((x) => x.getBoundingClientRect().height < 40), counts: tb.map((x) => x.querySelector(".spm-cv-count").textContent).join() }; });
    check("no work notes: the message sits under the box it points to; the tabs stay on one line", e.shown && /No work notes yet/.test(e.text) && e.below && e.oneLine && e.counts === ",0,3,", e);
    await b.click(".spm-cv-tab[data-k='changes']");
    await h.wait(200);

    // Double-click the points in the strip to edit them, as on the card
    await b.dblclick(".spm-cv-facts .spm-cv-pts");
    await h.until(() => b.evaluate(() => !!document.querySelector(".spm-cv-facts input")), 3000, "editing").catch(() => {});
    await b.fill(".spm-cv-facts input", "8");
    await b.press(".spm-cv-facts input", "Enter");
    await h.until(() => h.log.patches.some((p) => p.n === "STRY0000001" && p.body.story_points === "8"), 4000, "saved").catch(() => {});
    await h.wait(900);
    const pv = await b.evaluate(() => ({ strip: document.querySelector(".spm-cv-facts .spm-cv-pts .spm-n")?.textContent, card: document.querySelector("[id='STRY0000001_id'] .spm-rail-pts .spm-n, [id='STRY0000001_id'] .spm-sk-pts .spm-n")?.textContent }));
    check("double-clicking the points in the strip edits them: one PATCH, the strip and the card show the new value",
      h.log.patches.filter((p) => p.n === "STRY0000001").length === 1 && h.log.patches.find((p) => p.n === "STRY0000001").body.story_points === "8" && pv.strip === "8" && pv.card === "8", { patches: h.log.patches, pv });

    // ⚙ > Card view, both off: the board's own card view as it was
    await h.page.click("#sn-spm-gear");
    await h.page.click("#sn-spm-settings .spm-tab[data-tab='view']");
    await h.page.click("#sn-spm-settings [data-key='cvFacts']");
    await h.page.click("#sn-spm-settings [data-key='cvSplit']");
    await h.page.click("#sn-spm-gear");
    await h.until(() => b.evaluate(() => !document.querySelector(".spm-cv-facts, .spm-cv-tabs, .spm-cv-empty")), 4000, "off").catch(() => {});
    const off = await b.evaluate(() => ({ ours: !!document.querySelector(".spm-cv-facts, .spm-cv-tabs, .spm-cv-empty"),
      shown: [...document.querySelectorAll(".vtb-card-details-modal li.h-card")].filter((e) => getComputedStyle(e).display !== "none").length }));
    check("both off: no strip, no switch, every entry shows", !off.ours && off.shown === 3, off);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
