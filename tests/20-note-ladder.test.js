// Runs in the pill style: since v3.29.0 Quiet and Metric rail show the note as its own line (test 26).
// Work-note ladder (Quiet / Metric rail): fresh notes (≤ 7 days) are green; 8–30 days neutral;
// over 30 days amber; no notes yet on a story in progress is a dashed "+ Add first note" slot that
// opens the story form; no notes where none are expected (Draft, Ready, finished) is quiet text.
// The sprint total counts the stories in progress with no notes.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");

module.exports = async (check) => {
  const db = seedDb();
  db.STRY0000001.journal = { count: 4, daysAgo: 3 };               // fresh
  db.STRY0000002.state = "2";                                         // Work in progress, no notes
  Object.defineProperty(db, "noSwimlanes", { value: true });
  Object.defineProperty(db, "boardTitle", { value: "Team board: Current Sprint" });
  const h = await start({ seed: db, settings: { cardStyle: "pills" } });
  try {
    const b = h.board();
    await h.until(() => b.evaluate(() => { const a = document.querySelector("[id='STRY0000002_id'] .spm-sk-addnote"); return a && a.offsetParent !== null; }), 8000, "add-note slot");
    await h.wait(500);
    const s = await b.evaluate(() => {
      const k = (n) => document.getElementById(n + "_id"), vis = (e) => !!e && e.offsetParent !== null && getComputedStyle(e).display !== "none";
      const a1 = k("STRY0000001").querySelector(".spm-sk-activity"), a3 = k("STRY0000003").querySelector(".spm-sk-activity");
      return { freshCls: a1.classList.contains("spm-sk-fresh"), freshColor: getComputedStyle(a1).color, dot: getComputedStyle(a1, "::before").width,
        stale: a3.classList.contains("spm-sk-stale") && !a3.classList.contains("spm-sk-fresh"),
        add: vis(k("STRY0000002").querySelector(".spm-sk-addnote")) && k("STRY0000002").querySelector(".spm-sk-addnote").textContent,
        addBorder: getComputedStyle(k("STRY0000002").querySelector(".spm-sk-addnote")).borderTopStyle,
        noSlotElsewhere: !vis(k("STRY0000001").querySelector(".spm-sk-addnote")) && !vis(k("STRY0000003").querySelector(".spm-sk-addnote")),
        total: document.querySelector(".spm-sprint-total")?.textContent || "" };
    });
    check("fresh notes (3 days) are green, with a dot", s.freshCls && s.freshColor === "rgb(46, 125, 50)" && s.dot !== "auto", s);
    check("stale notes (45 days) stay amber, not green", s.stale, s);
    check("no notes on a story in progress: a dashed '+ Add first note' slot", s.add === "+ Add first note" && s.addBorder === "dashed" && s.noSlotElsewhere, s);
    check("the sprint total counts stories in progress with no notes", /· 1 in progress with no notes/.test(s.total), s.total);
    const overlap = await b.evaluate(() => { const parts = [...document.querySelectorAll("[id='STRY0000002_id'] .vtb-card-assignees-meta, [id='STRY0000002_id'] .spm-sk-foot > *")]
      .filter((e) => e.offsetParent !== null && getComputedStyle(e).display !== "none").map((e) => ({ c: e.className, r: e.getBoundingClientRect() }));
      const bad = []; for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) { const a = parts[i].r, z = parts[j].r;
        if (a.left < z.right - 0.5 && z.left < a.right - 0.5 && a.top < z.bottom && z.top < a.bottom) bad.push(`${parts[i].c} × ${parts[j].c}`); }
      const m = document.querySelector("[id='STRY0000002_id'] .spm-sk-misstext"), k = document.getElementById("STRY0000002_id").getBoundingClientRect();
      return { bad, inside: m.getBoundingClientRect().right <= k.right + 0.5 }; });
    check("a crowded footer doesn't overlap: points, slot and missing-fields text side by side, inside the card", overlap.bad.length === 0 && overlap.inside, overlap);
    await b.click("[id='STRY0000002_id'] .spm-sk-addnote");
    await h.until(() => b.evaluate(() => window.formsOpened === 1), 4000, "form");
    check("clicking the slot opens the story form (to write the note), not the quick view", await b.evaluate(() => window.formsOpened === 1 && window.quickViews === 0));
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }

  // Draft story with no notes: quiet text, no slot
  const h2 = await start({ settings: { cardStyle: "pills" } });
  try {
    const b = h2.board();
    await h2.until(() => b.evaluate(() => { const n = document.querySelector("[id='STRY0000002_id'] .spm-sk-nonote"); return n && n.offsetParent !== null; }), 8000, "no-notes text");
    const d = await b.evaluate(() => ({ text: document.querySelector("[id='STRY0000002_id'] .spm-sk-nonote").textContent,
      slot: document.querySelector("[id='STRY0000002_id'] .spm-sk-addnote").offsetParent !== null }));
    check("no notes on a Draft story: quiet 'no notes', no slot", d.text === "no notes" && !d.slot, d);
  } finally { await h2.close(); }
};
