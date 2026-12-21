// Metric rail style: each column's total is a box at the header's right end (big number, unit,
// sprint-share bar), lined up with the cards' points column below; the board's ⋮ menu moves to
// its left. Other styles keep the pill; switching back restores the header.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");

const measure = (b) => b.evaluate(() => [...document.querySelectorAll("li.v-lane-header-item")].map((li) => {
  const h = li.querySelector("header"), box = h.querySelector(".spm-total-colbox"), menu = [...h.children].find((c) => c.style.marginLeft === "auto");
  const hr = h.getBoundingClientRect(), card = [...document.querySelectorAll("li.vtb-card")].find((c) => { const r = c.getBoundingClientRect(), x = (r.left + r.right) / 2; return r.width && x >= hr.left && x <= hr.right; });
  const rail = card && card.querySelector(":scope > .spm-rail"), br = box && box.getBoundingClientRect(), rr = rail && rail.getBoundingClientRect(), mr = menu.getBoundingClientRect();
  return { box: !!box, pill: !!h.querySelector(".spm-total-col"), n: box && box.querySelector(".spm-n").textContent, u: box && box.querySelector(".spm-u").textContent,
    aligned: !!(br && rr) && Math.abs(br.left - rr.left) <= 1.5 && Math.abs(br.right - rr.right) <= 1.5, fullHeight: !!br && Math.abs(br.height - hr.height) <= 1,
    menuLeft: !!br && mr.right <= br.left + 0.5, pad: getComputedStyle(h).paddingRight, tip: box && box.title };
}));

module.exports = async (check) => {
  const h = await start({ settings: { cardStyle: "metric" } });
  try {
    const b = h.board();
    await h.until(() => b.evaluate(() => document.querySelectorAll(".spm-total-colbox").length === 2 && !!document.querySelector(".spm-rail")), 8000, "boxes");
    await h.wait(700);
    const m = await measure(b);
    check("column totals are boxes (number over unit), not pills", m.every((x) => x.box && !x.pill) && m.map((x) => `${x.n} ${x.u}`).join("|") === "5 pts|5 pts", m);
    check("each box lines up with the cards' points column below it, full header height", m.every((x) => x.aligned && x.fullHeight), m);
    check("the board's ⋮ menu sits to the left of the box, not under it", m.every((x) => x.menuLeft), m);
    check("the tooltip gives the total and the share of the sprint", /: 5 pts, 6% of a 80-point sprint$/.test(m[0].tip), m[0].tip);
    // Swimlane totals too: each column's total in a lane is a square box over the cards' points
    // column (same width, right edges lined up); the lane's own total is a square Σ box
    const sw = await b.evaluate(() => {
      const cells = [...document.querySelectorAll("li.vtb-lane")].map((cell) => { const p = cell.querySelector(".spm-total-cell > span"), card = cell.querySelector("li.vtb-card"), rail = card && card.querySelector(":scope > .spm-rail");
        if (!p) return null; const pr = p.getBoundingClientRect(), rr = rail && rail.getBoundingClientRect();
        return { n: p.querySelector(".spm-n")?.textContent, u: p.querySelector(".spm-u")?.textContent, radius: getComputedStyle(p).borderTopLeftRadius,
          aligned: !rr || (Math.abs(pr.right - rr.right) <= 1.5 && Math.abs(pr.width - rr.width) <= 1.5) }; }).filter(Boolean);
      const lane = document.querySelector(".spm-total-lane");
      return { cells, lane: lane && { text: lane.textContent, radius: getComputedStyle(lane).borderTopLeftRadius } };
    });
    check("swimlane cell totals: square boxes (number over PTS), lined up over the cards' points column", sw.cells.length > 0 && sw.cells.every((c) => c.radius === "3px" && /^\d+(\.\d)?$/.test(c.n || "") && /^PTS?$/.test(c.u || "") && c.aligned), sw.cells);
    check("swimlane total: a square Σ box", !!sw.lane && sw.lane.radius === "3px" && /^Σ\d+(\.\d)?PTS?$/.test(sw.lane.text), sw.lane);
    await h.page.evaluate(() => localStorage.setItem("sn_spm_settings", JSON.stringify({ cardStyle: "quiet" })));
    await h.wait(1300);
    const q = await measure(b);
    check("Quiet style: back to the pill, and the header's own padding returns", q.every((x) => !x.box && x.pill && x.pad === "10px"), q);
    const qs = await b.evaluate(() => ({ cell: document.querySelector(".spm-total-cell > span")?.textContent, lane: document.querySelector(".spm-total-lane")?.textContent,
      radius: getComputedStyle(document.querySelector(".spm-total-lane")).borderTopLeftRadius }));
    check("Quiet style: swimlane totals back to round pills ('5 pts', 'Σ 10 pts')", /^\d+(\.\d)? pts?$/.test(qs.cell || "") && /^Σ /.test(qs.lane || "") && qs.radius !== "3px", qs);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }

  // A card hidden by a filter first in its column measured 0 wide and pushed the column's total a
  // whole column to the left (seen on a live board). The total lines up with the shown cards.
  const base = seedDb(), seed = { STRY0000004: base.STRY0000004 };
  for (const [k, v] of Object.entries(base)) if (k !== "STRY0000004") seed[k] = v;
  const h2 = await start({ seed, settings: { cardStyle: "metric" } });
  try {
    const b = h2.board();
    await h2.until(() => b.evaluate(() => !!document.querySelector("li.vtb-lane .spm-total-cell > span .spm-n") && !!document.querySelector(".spm-rail")), 8000, "totals");
    await h2.wait(800);
    const a = await b.evaluate(() => { const cell = document.querySelector("li.vtb-lane"), first = cell.querySelector("li.vtb-card");
      const box = cell.querySelector(".spm-total-cell > span").getBoundingClientRect(), rail = document.getElementById("STRY0000001_id").querySelector(":scope > .spm-rail").getBoundingClientRect();
      return { firstHidden: getComputedStyle(first).display === "none" || first.classList.contains("ng-hide"), dRight: Math.round(box.right - rail.right), dWidth: Math.round(box.width - rail.width),
        n: cell.querySelector(".spm-total-cell .spm-n").textContent }; });
    check("a filtered-out card first in the column doesn't move the total: it stays over the shown cards' points", a.firstHidden && Math.abs(a.dRight) <= 1 && Math.abs(a.dWidth) <= 1 && a.n === "5", a);
  } finally { await h2.close(); }
};
