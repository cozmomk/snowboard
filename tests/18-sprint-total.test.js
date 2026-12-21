// Sprint total (option A): on a single-sprint board (no swimlanes), the visible stories, their
// points and the share of the sprint capacity, beside the board's title (or on a thin line above the
// columns if no title is found). Follows the filter; not shown on boards with swimlanes, where it
// would add up several sprints.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");
const seeded = (opts) => { const db = seedDb(); for (const [k, v] of Object.entries(opts)) Object.defineProperty(db, k, { value: v, enumerable: false }); return db; };
const read = (b) => b.evaluate(() => { const t = document.querySelector(".spm-sprint-total"); if (!t) return null;
  const title = document.querySelector(".board-title"), cols = document.querySelector(".v-lane-headers");
  return { text: t.textContent.replace(/\s+/g, " ").trim(), inTitle: !!title && title.contains(t), aboveCols: t.nextElementSibling === cols,
    sameLine: !!title && Math.abs(t.getBoundingClientRect().top - title.getBoundingClientRect().top) < 12, tip: t.title,
    bar: t.querySelector("span[style*='7em'] > span")?.style.width, count: document.querySelectorAll(".spm-sprint-total").length }; });

module.exports = async (check) => {
  const h = await start({ seed: seeded({ noSwimlanes: true, boardTitle: "Team board: Current Sprint" }), settings: { capacity: 8 } });
  try {
    const b = h.board();
    await h.until(() => b.evaluate(() => !!document.querySelector(".spm-sprint-total")), 8000, "sprint total");
    await h.wait(600);
    const t = await read(b);
    // visible stories: 1 (5) + 2 (3) + 3 (2) = 10 pts; STRY0000004 is hidden by the filter
    check("beside the board title, on the same line", t.inTitle && t.sameLine, t);
    check("visible stories and points, and the share of the capacity (10 of 8 = 125%)", /^3 stories 10 pts\s*125% of 8 \(one person\)\s*\(filtered: 1 hidden\)$/.test(t.text) && t.bar === "100%", t);
    check("the tooltip explains what's counted and what's hidden", /10 pts on 3 visible stories: 125% of one person's capacity, 8 points/.test(t.tip) && /1 card is hidden by the board's filter/.test(t.tip), t.tip);
    await h.wait(1200);
    const places = [];
    for (let i = 0; i < 6; i++) { const r = await read(b); places.push(`${r.count}:${r.inTitle}`); await h.wait(260); }
    check("one sprint total, staying beside the title over time", places.every((p) => p === "1:true"), places);
    await h.page.evaluate(() => localStorage.setItem("sn_spm_settings", JSON.stringify({ capacity: 8, sprintTotal: false })));
    await h.wait(1200);
    check("switch it off in ⚙ and it goes", (await read(b)) === null);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }

  const h2 = await start({ seed: seeded({ noSwimlanes: true }) });
  try {
    const b = h2.board();
    await h2.until(() => b.evaluate(() => /10 pts/.test(document.querySelector(".spm-sprint-total")?.textContent || "")), 8000, "sprint total");
    const t = await read(b);
    check("no title found: a thin line right above the column headers", t.aboveCols && !t.inTitle && /3 stories 10 pts\s*13% of 80/.test(t.text), t);
  } finally { await h2.close(); }

  const h3 = await start();
  try {
    await h3.until(() => h3.board().evaluate(() => document.querySelectorAll(".spm-total-col").length === 2), 8000, "column totals");
    await h3.wait(600);
    check("board with swimlanes (several sprints): no single sprint total", (await read(h3.board())) === null);
  } finally { await h3.close(); }
};
