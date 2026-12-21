// Point totals on a board without swimlanes (e.g. the Agile board's sprint tracking): each column
// header gets the total of the visible cards under it, whether the columns carry ids (lane_<id>)
// or not (matched by position). Hidden cards don't count; no "swimlanes missing" warning.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");

const seeded = (opts) => { const db = seedDb(); for (const [k, v] of Object.entries(opts)) Object.defineProperty(db, k, { value: v, enumerable: false }); return db; };
const totals = (b) => b.evaluate(() => [...document.querySelectorAll("li.v-lane-header-item")].map((h) => `${h.querySelector("label").textContent}=${h.querySelector(".spm-total-col")?.textContent || "none"}`).join(" "));

module.exports = async (check) => {
  for (const [name, opts] of [["columns with ids", { noSwimlanes: true }], ["columns without ids (by position)", { noSwimlanes: true, noLaneIds: true }]]) {
    const h = await start({ seed: seeded(opts) });
    try {
      const b = h.board();
      await h.until(() => b.evaluate(() => document.querySelectorAll(".spm-total-col").length === 2), 8000, "column totals");
      await h.wait(400);
      const t = await totals(b);
      // Draft: STRY0000001 (5; STRY0000004 is hidden, 13). Ready: STRY0000002 (3) + STRY0000003 (2).
      check(`no swimlanes, ${name}: each column shows its visible cards' points`, t === "Draft=Σ 5 pts Ready=Σ 5 pts", t);
      check(`no swimlanes, ${name}: no warning about missing swimlanes`, !h.log.warnings.some((w) => /Swimlanes/.test(w)), h.log.warnings);
    } finally { await h.close(); }
  }
};
