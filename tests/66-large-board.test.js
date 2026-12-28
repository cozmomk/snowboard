// A board with many cards in many swimlanes: drawing the totals must not make the browser work the
// page out again for every cell, the totals stay right, and a click still shows at once.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");

module.exports = async (check) => {
  const LANES = 60, CARDS = 240, db = seedDb(), base = Object.values(db), cols = ["A", "B", "C", "D"];
  for (const b of base) b.swim = "Sprint 0";
  for (let k = 5; k <= CARDS; k++) {
    db[`STRY${String(k).padStart(7, "0")}`] = { ...base[k % 3], sd: `Story number ${k}`, lane: cols[k % 4], sprint: "S1", swim: `Sprint ${k % LANES}`, points: "2" };
  }
  Object.defineProperty(db, "columns", { value: cols.map((c) => [c, `Column ${c}`]), enumerable: false });
  Object.defineProperty(db, "swimlanes", { value: Array.from({ length: LANES }, (_, k) => `Sprint ${k}`), enumerable: false });
  const h = await start({ seed: db, settings: { cardStyle: "metric" } });
  try {
    await h.until(() => h.board().evaluate((n) => document.querySelectorAll(".spm-total-cell").length === n, LANES * 4), 15000, "a total in every cell");
    await h.wait(3000);
    const wrong = await h.board().evaluate(() => [...document.querySelectorAll("li.vtb-lane")].filter((c) => {
      const sum = [...c.querySelectorAll("li.vtb-card:not(.ng-hide)")].reduce((t, card) => t + (parseFloat(card.querySelector(".spm-rail-pts .spm-n")?.textContent) || 0), 0);
      return Number(c.querySelector(".spm-total-cell .spm-n").textContent) !== sum;
    }).length);
    check("every cell's total is the sum of its cards", wrong === 0, wrong);
    const off = await h.board().evaluate(() => [...document.querySelectorAll("li.vtb-lane")].filter((c) => {
      const rail = c.querySelector(".spm-rail"), box = c.querySelector(".spm-total-cell > span");
      return rail && Math.abs(rail.getBoundingClientRect().right - box.getBoundingClientRect().right) > 2;
    }).length);
    check("the totals sit over the points column", off === 0, off);

    // Every total moved out of place, then one click: how many times the page is worked out again
    const cdp = await h.context.newCDPSession(h.page);
    await cdp.send("Performance.enable");
    const layouts = async () => (await cdp.send("Performance.getMetrics")).metrics.find((m) => m.name === "LayoutCount").value;
    const before = await layouts();
    await h.board().evaluate(() => { document.querySelectorAll(".spm-total-cell").forEach((t) => t.remove()); document.body.click(); });
    await h.until(() => h.board().evaluate((n) => document.querySelectorAll(".spm-total-cell").length === n, LANES * 4), 5000, "drawn again");
    const n = (await layouts()) - before;
    check("drawing 240 totals takes a few layouts, not one per cell", n < 80, n);
    check("no errors", !h.log.errors.length, h.log.errors);
  } finally { await h.close(); }
};
