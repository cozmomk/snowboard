// Capacity for the totals on a single-sprint board: the group's pooled capacity, from the sprint
// record's capacity field, or estimated as ⚙ × people with stories; one person's ⚙ capacity once the
// filter leaves only that person's stories; a filter showing several people keeps the pool. Cards
// stay measured against the ⚙ capacity.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");
const board = (cap) => { const db = seedDb(); db.STRY0000004.hidden = false; db.STRY0000003.assignee = "U2"; db.STRY0000004.assignee = "U2";
  for (const [k, v] of Object.entries({ noSwimlanes: true, boardTitle: "Team board: Current Sprint", ...(cap ? { sprintCapacity: cap } : {}) }))
    Object.defineProperty(db, k, { value: v, enumerable: false });
  return db; };
const total = (b) => b.evaluate(() => { const t = document.querySelector(".spm-sprint-total"); return t ? { text: t.textContent.replace(/\s+/g, " "), tip: t.title } : null; });

module.exports = async (check) => {
  const h = await start({ seed: board(20), settings: { cardStyle: "metric" } });
  try {
    const b = h.board();
    await h.until(async () => /team capacity/.test((await total(b))?.text || ""), 8000, "sprint capacity");
    const t = await total(b);
    // all four stories visible: 5 + 3 + 2 + 13 = 23 of 20
    check("all users: the sprint total uses the team's capacity from the sprint", /4 stories 23 pts\s*115% of 20 \(team capacity\)/.test(t.text), t.text);
    check("the tooltip names the sprint and the field", /the team's capacity, 20 points, from the sprint \(BA 2026-10-05, field capacity\)/.test(t.tip), t.tip);
    await h.wait(700);
    const col = await b.evaluate(() => document.querySelector("li.v-lane-header-item .spm-total-colbox")?.title || "");
    check("the column boxes measure against the same capacity", /: 18 pts, 90% of a 20-point sprint$/.test(col), col);
    const bar = await b.evaluate(() => document.querySelector("[id='STRY0000004_id'] .spm-rail")?.dataset.share);
    check("cards stay measured against one person's capacity in ⚙ (13 of 80)", bar === "16.3", bar);
    // a filter that still shows both people (e.g. a label): the pool stays
    await b.evaluate(() => document.getElementById("STRY0000002_id").classList.add("ng-hide"));
    await h.until(async () => /3 stories 20 pts/.test((await total(b))?.text || ""), 4000, "label-style filter");
    check("a filter showing several people keeps the team capacity", /100% of 20 \(team capacity\)/.test((await total(b)).text), (await total(b)).text);
    // a person filter: only Ann's stories (3 and 4) left
    await b.evaluate(() => document.getElementById("STRY0000001_id").classList.add("ng-hide"));
    await h.until(async () => /one person/.test((await total(b))?.text || ""), 4000, "person filter");
    const f = await total(b);
    check("one person selected: that person's ⚙ capacity", /2 stories 15 pts\s*19% of 80 \(one person\)\s*\(filtered: 2 hidden\)/.test(f.text), f.text);
    await h.wait(700);
    const colOne = await b.evaluate(() => document.querySelector("li.v-lane-header-item .spm-total-colbox")?.title || "");
    check("…and the column boxes follow", /: 13 pts, 16% of a 80-point sprint$/.test(colOne), colOne);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }

  const h2 = await start({ seed: board(0), settings: { cardStyle: "metric" } });
  try {
    const b = h2.board();
    await h2.until(async () => /23 pts/.test((await total(b))?.text || ""), 8000, "total");
    await h2.wait(800);
    const t = await total(b);
    check("no capacity field on the sprint: team estimated as people × ⚙ (2 × 80)", /4 stories 23 pts\s*14% of 160 \(team: 2 × 80\)$/.test(t.text.trim()) && /2 people with stories × 80/.test(t.tip), t);
  } finally { await h2.close(); }
};
