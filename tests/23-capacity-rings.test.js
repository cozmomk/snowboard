// Capacity rings on the people filter (single-sprint boards): each person's avatar ring fills with
// their stories' points against their capacity (⚙): done green, doing blue, to do grey, over 100% red
// with a percentage. Details on hover (the board's own name tooltips step aside). The board's own
// person filter sets the totals' capacity: one selected = one person, several = their sum.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");
const board = () => { const db = seedDb(); db.STRY0000004.hidden = false; db.STRY0000002.state = "2";
  db.STRY0000003.assignee = "U2"; db.STRY0000004.assignee = "U2";
  for (const [k, v] of Object.entries({ noSwimlanes: true, boardTitle: "Team board: Current Sprint", peopleChips: [["Ann Lee", "AL"], ["Joe Jones", "JJ"], ["Kim Kay", "KK"]] }))
    Object.defineProperty(db, k, { value: v, enumerable: false });
  return db; };
const rings = (b) => b.evaluate(() => Object.fromEntries([...document.querySelectorAll("div.vtb-filter-pill_user")].map((c) => [c.querySelector(".vtb-filter-pill-label").textContent,
  { bg: c.querySelector(".spm-ring")?.style.background || "", pct: c.querySelector(".spm-ring-pct")?.textContent || "",
    titles: [c.querySelector(".vtb-filter-pill-wrapper").getAttribute("data-original-title"), c.querySelector(".user-pill").getAttribute("title")] }])));

module.exports = async (check) => {
  const h = await start({ seed: board(), settings: { capacity: 10, cardStyle: "quiet" } });
  try {
    const b = h.board();
    await h.until(async () => /150%/.test(JSON.stringify(await rings(b))), 8000, "rings");
    const r = await rings(b);
    // Kim: to do 5 (Draft) + doing 3 (in progress) = 8 of 10. Ann: done 2 + to do 13 = 15 of 10. Joe: none.
    check("Kim's ring: doing blue then to do grey, then free (8 of 10)", /rgb\(21, 101, 192\) 0deg, rgb\(21, 101, 192\) 108deg, rgb\(159, 179, 194\) 108deg, rgb\(159, 179, 194\) 288deg, rgb\(227, 232, 236\) 288deg/.test(r["Kim Kay"].bg) && !r["Kim Kay"].pct, r["Kim Kay"]);
    check("Ann's ring: done green, to do grey, overflow in red, and 150%", /rgb\(198, 40, 40\) 0deg, rgb\(198, 40, 40\) 180deg/.test(r["Ann Lee"].bg) && /rgb\(46, 125, 50\) 0deg, rgb\(46, 125, 50\) 72deg/.test(r["Ann Lee"].bg) && r["Ann Lee"].pct === "150%", r["Ann Lee"]);
    check("someone with no stories: an empty ring", /^conic-gradient\(rgb\(227, 232, 236\) 0deg, rgb\(227, 232, 236\) 360deg\)$/.test(r["Joe Jones"].bg) && !r["Joe Jones"].pct, r["Joe Jones"]);
    check("the board's own name tooltips step aside", Object.values(r).every((x) => x.titles.every((t) => t === "")), r);
    await b.hover("div.vtb-filter-pill_user:nth-child(1)");
    await h.until(() => b.evaluate(() => /Ann Lee · 15 of 10 pts \(150%\)/.test(document.querySelector(".spm-note-tip")?.textContent || "")), 3000, "ring tooltip");
    check("hover: the breakdown", await b.evaluate(() => /Done 2 · Doing 0 · To do 13/.test(document.querySelector(".spm-note-tip").textContent) && document.querySelectorAll(".spm-note-tip").length === 1));
    // the board's person filter: Ann selected (her cards only)
    await b.evaluate(() => { document.querySelector("div.vtb-filter-pill_user:nth-child(1)").classList.add("state-selected");
      ["STRY0000001", "STRY0000002"].forEach((n) => document.getElementById(n + "_id").classList.add("ng-hide")); });
    await h.until(() => b.evaluate(() => /one person/.test(document.querySelector(".spm-sprint-total")?.textContent || "")), 4000, "one selected");
    check("one person selected in the filter: the totals use one person's capacity", await b.evaluate(() => /15 pts\s*150% of 10 \(one person\)/.test(document.querySelector(".spm-sprint-total").textContent)));
    check("the rings don't change with the filter", (await rings(b))["Kim Kay"].bg === r["Kim Kay"].bg);
    await b.evaluate(() => { document.querySelector("div.vtb-filter-pill_user:nth-child(3)").classList.add("state-selected");
      ["STRY0000001", "STRY0000002"].forEach((n) => document.getElementById(n + "_id").classList.remove("ng-hide")); });
    await h.until(() => b.evaluate(() => /2 people/.test(document.querySelector(".spm-sprint-total")?.textContent || "")), 4000, "two selected");
    check("two selected: their capacities added (2 × 10)", await b.evaluate(() => /23 pts\s*115% of 20 \(2 people × 10\)/.test(document.querySelector(".spm-sprint-total").textContent)));
    await h.page.evaluate(() => localStorage.setItem("sn_spm_settings", JSON.stringify({ capacity: 10, cardStyle: "quiet", capacityRings: false })));
    await h.wait(1300);
    const off = await rings(b);
    check("switched off: rings gone, the board's tooltips back", Object.values(off).every((x) => !x.bg && !x.pct) && off["Ann Lee"].titles.join() === "Ann Lee,Ann Lee", off);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
