// Any mix of off, text, circle and rail has to look planned: nothing overlaps, is cut off or falls outside
// its place, the footer's text is level, the lines start under the title, and the rail and the board's
// number are in the same place on every card. A set of mixes in which every pair of choices meets, on two
// column widths; lib/mixes.js run on its own checks all of them. Then what an update leaves alone.
const { start } = require("./lib/harness");
const { open, inPage, pairs, settingsFor } = require("./lib/mixes");

module.exports = async (check) => {
  const mixes = pairs();
  await Promise.all([["none", "Original"], ["quiet", "Quiet"], ["metric", "Metric rail"]].map(async ([style, name]) => {
    const h = await open(style);
    try {
      for (const width of [316, 270]) {
        const bad = await h.board().evaluate(inPage, { mixes: mixes.map((m) => settingsFor(style, m)), width });
        check(`${name}, columns of ${width} px: ${mixes.length} mixes, nothing overlaps, is cut off or out of place`, mixes.length > 20 && !bad.length, bad.slice(0, 5));
      }
      check(`${name}: no page errors`, !h.log.errors.length, h.log.errors);
    } finally { await h.close(); }
  }));

  // The switches of before v3.89.0 still say what is shown
  const saw = async (settings) => {
    const h = await start({ settings });
    try {
      const b = h.board();
      await h.until(() => b.evaluate(() => !!document.querySelector(".spm-total-col, .spm-total-colbox")), 8000, "board read");
      await h.wait(2500);
      return await b.evaluate(() => { const c = document.getElementById("STRY0000001_id"), on = (q) => [...c.querySelectorAll(q)].some((e) => e.offsetParent);
        return Object.entries({ points: ".spm-sk-pts", rail: ".spm-rail", enh: ".spm-enh-sub", project: ".spm-sk-projicon", check: ".spm-sk-prog", missing: ".spm-sk-misstext, .spm-rail-miss", note: ".spm-sk-noterow", own: ".vtb-checklist-compact" })
          .filter(([, q]) => on(q)).map(([k]) => k).join(); });
    } finally { await h.close(); }
  };
  const got = await Promise.all([{ cardStyle: "quiet" }, { cardStyle: "quiet", points: false, projectOnCards: false, checklists: false }, { cardStyle: "metric", enhTitle: false }, { cardStyle: "metric", points: false }, { cardStyle: "none", og_points: "off", og_check: "off" }].map(saw));
  const want = ["points,enh,project,check,missing,note", "enh,missing,note", "rail,project,check,missing,note", "enh,project,check,missing,note", "own"];
  check("settings saved before this version show the same things", got.join(" / ") === want.join(" / "), got);
};
