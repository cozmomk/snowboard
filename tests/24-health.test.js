// Health: one feature crashing doesn't stop the others, and every problem shows on ⚙ (an amber dot
// with the count) and in the settings panel, with "Copy details" for reporting. A story field that
// isn't returned is reported and not treated as empty (no false "missing" icons). A board showing
// several sprints gets no sprint total or capacity rings, with a note saying why.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");
const health = (h) => h.page.evaluate(() => (window.__spmHealth || []).map((x) => `${x.level}: ${x.msg}`));

module.exports = async (check) => {
  // a field the instance doesn't return
  const db = seedDb(); Object.defineProperty(db, "dropFields", { value: ["theme"] });
  const h = await start({ seed: db });
  try {
    const b = h.board();
    await h.until(() => b.evaluate(() => document.querySelectorAll(".spm-card-tools").length >= 2), 8000, "badges");
    await h.wait(800);
    const icons = await b.evaluate(() => [...document.querySelectorAll("li.vtb-card:not(.ng-hide) .spm-miss")].map((m) => m.textContent).join("|"));
    const list = await health(h);
    check("a field that isn't returned is reported, naming the field and what's left off", list.some((x) => /^problem: The story field "theme" isn't returned .*the T icon/.test(x)), list);
    check("…and isn't treated as empty: no T icons appear", !/T/.test(icons), icons);
    const dot = await h.page.evaluate(() => document.querySelector("#sn-spm-gear .spm-health-dot")?.textContent);
    check("⚙ shows an amber dot with the number of problems", dot === "1", dot);
    await h.page.click("#sn-spm-gear");
    const panel = await h.page.evaluate(() => document.querySelector("#sn-spm-settings .spm-health")?.textContent || "");
    check("the panel shows one banner at the top; Details lists the problem, with Copy details", /⚠ 1 problem on this page/.test(panel) && /"theme" isn't returned/.test(panel) && /Copy details/.test(panel), panel);

    // one feature crashing: card badges break, totals keep working
    await b.evaluate(() => { document.createTreeWalker = () => { throw new Error("simulated change"); }; document.querySelectorAll(".spm-total").forEach((n) => n.remove()); });
    await h.until(() => b.evaluate(() => document.querySelectorAll(".spm-total-col").length === 2), 4000, "totals still drawn");
    const after = await health(h);
    check("a crashing feature is reported once, and the others keep running", after.filter((x) => /Board cards .* stopped working: simulated change\. The rest keeps running/.test(x)).length === 1, after);
    check("no uncaught page errors from the crash", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }

  // a board showing several sprints
  const db2 = seedDb(); db2.STRY0000003.sprint = "S2";
  for (const [k, v] of Object.entries({ noSwimlanes: true, boardTitle: "Team board: Sprint planning", peopleChips: [["Kim Kay", "KK"]] })) Object.defineProperty(db2, k, { value: v });
  const h2 = await start({ seed: db2 });
  try {
    const b = h2.board();
    await h2.until(() => b.evaluate(() => document.querySelectorAll(".spm-total-col").length === 2), 8000, "column totals");
    await h2.wait(1000);
    const s = await b.evaluate(() => ({ total: !!document.querySelector(".spm-sprint-total"), rings: document.querySelectorAll(".spm-ring").length }));
    const list = await health(h2);
    check("several sprints on one board: column totals stay, no sprint total or rings, and a note why", !s.total && s.rings === 0 &&
      list.some((x) => /^note: This board shows stories from 2 sprints/.test(x)), { s, list });
    check("a note doesn't light the ⚙ dot", await h2.page.evaluate(() => !document.querySelector("#sn-spm-gear .spm-health-dot")));
  } finally { await h2.close(); }

  // a healthy board: nothing reported
  const h3 = await start();
  try {
    await h3.until(() => h3.board().evaluate(() => document.querySelectorAll(".spm-card-tools").length >= 2), 8000, "badges");
    await h3.wait(800);
    await h3.page.click("#sn-spm-gear");
    const t = await h3.page.evaluate(() => document.querySelector("#sn-spm-settings .spm-health")?.textContent || "");
    check("a healthy board: no dot and no banner", !t && await h3.page.evaluate(() => !document.querySelector(".spm-health-dot")), t);
  } finally { await h3.close(); }
};
