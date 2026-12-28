// On a board, Plan the sprint reads your own stories from ServiceNow: the ones without a card (a board
// holds 1,000 at most) and the ones a filter hides are queued too. Everyone's stories still follow the board.
const { start } = require("./lib/harness");
const { planSeed, openPlan, planText } = require("./lib/steps");

const seed = () => {
  const db = planSeed("On the board", "Not on the board", "Hidden by a filter", "Ann's, not on the board", "Mine, another sprint", "Finished, not on the board");
  db.STRY0000012.lane = db.STRY0000014.lane = db.STRY0000015.lane = db.STRY0000016.lane = "Z";   // no such column: no card
  db.STRY0000013.hidden = true;
  db.STRY0000014.assignee = "U2";
  db.STRY0000015.sprint = "S9";   // no card of that sprint on the board
  db.STRY0000016.state = "3";
  return db;
};
const cards = (b) => b.evaluate(() => [...document.querySelectorAll(".spm-rl-card b")].map((n) => n.textContent).join("|"));

module.exports = async (check) => {
  let h = await start({ seed: seed(), settings: { cardStyle: "metric" } });
  try {
    const b = await openPlan(h);
    check("my stories without a card or hidden are queued, after the ones shown", (await cards(b)) === "On the board|Not on the board|Hidden by a filter", await cards(b));
    const bar = await b.evaluate(() => ({ text: document.querySelector(".spm-pl-track").getAttribute("aria-valuetext"), tip: document.querySelector(".spm-pl-bar").title }));
    check("the points bar counts them, finished ones too", bar.text === "24 pts left, 24 committed, 8 completed", bar.text);
    check("its hover says how many the board doesn't show", /2 of the 3 stories in the queue aren't among the cards this board shows/.test(bar.tip), bar.tip);
    check("only the board's sprints and the next one are read, once", (h.log.ownReads || []).join("|") === "S1|S2", h.log.ownReads);
    await b.evaluate(() => document.querySelectorAll(".spm-rl-card")[1].click());
    await h.until(() => b.evaluate(() => (document.querySelector(".spm-pl-title") || {}).value === "Not on the board"), 5000, "the story without a card");
    await b.evaluate(() => document.querySelector("[name='spm-plan-mode'][value='move']").click());
    await b.click(".spm-pl-go");
    await h.until(() => h.log.patches.length === 1, 8000, "submitted");
    check("a story without a card can be submitted", h.log.patches[0].n === "STRY0000012", h.log.patches);
    check("no page errors", !h.log.errors.length, h.log.errors);
  } finally { await h.close(); }

  h = await start({ seed: seed(), settings: { cardStyle: "metric", planMine: false } });
  try {
    const b = await openPlan(h);
    check("everyone's: only what the board shows; just the next sprint is read, for its battery", (await cards(b)) === "On the board" && (h.log.ownReads || []).join("|") === "S2", [await cards(b), h.log.ownReads]);
  } finally { await h.close(); }

  const no = seed();
  Object.defineProperty(no, "planReadFails", { value: true, enumerable: false });
  h = await start({ seed: no, settings: { cardStyle: "metric" } });
  try {
    await h.turnOn();
    await h.until(() => h.board().evaluate(() => !!document.querySelector(".spm-pts, .spm-sk-pts")), 8000, "stories read");
    await h.page.click("#sn-spm-plan-btn");
    await h.until(async () => /Couldn't read the sprint/.test(await planText(h.board())), 8000, "the error");
    check("refused: it says so instead of showing a short list", (await cards(h.board())) === "");
  } finally { await h.close(); }
};
