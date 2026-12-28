// Plan the sprint goes through the signed-in user's own stories only, unless ⚙ > Plan says everyone's.
const { start } = require("./lib/harness");
const { planSeed, openPlan, planText } = require("./lib/steps");

const seed = () => {
  const db = planSeed("Mine", "Ann's", "Mine too", "Ann's, finished");
  db.STRY0000012.assignee = db.STRY0000014.assignee = "U2";
  db.STRY0000014.state = "3";
  return db;
};
const cards = (b) => b.evaluate(() => [...document.querySelectorAll(".spm-rl-card b")].map((n) => n.textContent).join("|"));
const active = (b) => b.evaluate(() => document.querySelector(".spm-pl-track").getAttribute("aria-valuetext"));

module.exports = async (check) => {
  let h = await start({ seed: seed(), settings: { cardStyle: "metric" } });
  try {
    const b = await openPlan(h), writes = () => h.log.patches.length + (h.log.creates || []).length;
    check("only my own stories are queued", (await cards(b)) === "Mine|Mine too", await cards(b));
    check("the points bar counts only mine", (await active(b)) === "16 points still active, 0 completed", await active(b));
    check("the window says so", /^Planning my stories/.test(await planText(b)), (await planText(b)).slice(0, 40));

    // given to someone else while the window is open
    h.db.STRY0000013.assignee = "U2";
    await b.evaluate(() => { document.querySelector("[name='spm-plan-mode'][value='move']").click(); });
    await b.click(".spm-pl-go");
    await h.until(async () => h.log.patches.length === 1 && (await b.evaluate(() => (document.querySelector(".spm-pl-title") || {}).value)) === "Mine too", 8000, "the next story");
    check("my story moved", h.log.patches[0].n === "STRY0000011", h.log.patches);
    await h.page.keyboard.press("Escape");
    await h.page.click("#sn-spm-plan-btn");
    await h.until(() => b.evaluate(() => !!document.querySelector(".spm-pl-go:not(:disabled), .spm-pl-body")), 8000, "open again");
    await h.until(async () => /now assigned to Ann Lee|None of the unfinished/.test(await planText(b)), 8000, "the reassignment is noticed");
    check("a story given to someone else isn't moved unasked", writes() === 1, h.log.patches);
  } finally { await h.close(); }

  h = await start({ seed: seed(), settings: { cardStyle: "metric", planMine: false } });
  try {
    const b = await openPlan(h);
    check("switched off: everyone's", (await cards(b)) === "Mine|Ann's|Mine too" && (await active(b)) === "24 points still active, 8 completed", [await cards(b), await active(b)]);
  } finally { await h.close(); }

  // the page doesn't name the user: ServiceNow is asked, and without an answer nobody's stories are offered
  for (const known of [true, false]) {
    h = await start({ seed: seed(), settings: { cardStyle: "metric" } });
    try {
      const b = h.board();
      await b.evaluate((ok) => {
        window.NOW = {};
        const real = window.fetch;
        window.fetch = (u, ...a) => (/sys_user\?.*getUserID/.test(decodeURIComponent(String(u))) ? Promise.resolve(new Response(JSON.stringify({ result: ok ? [{ sys_id: "U2" }] : [] }), { headers: { "Content-Type": "application/json" } })) : real(u, ...a));
      }, known);
      if (known) {
        await openPlan(h);
        check("the user is read from ServiceNow when the page doesn't say", (await cards(b)) === "Ann's", await cards(b));
      } else {
        await h.turnOn();
        await h.page.waitForSelector("#sn-spm-plan-btn");
        await h.until(() => b.evaluate(() => !!document.querySelector(".spm-pts, .spm-sk-pts")), 8000, "stories read");
        await h.page.click("#sn-spm-plan-btn");
        await h.until(async () => /didn't say who is signed in/.test(await planText(b)), 8000, "the notice");
        check("unknown user: no story is offered, and it says why", (await cards(b)) === "");
      }
    } finally { await h.close(); }
  }

  const none = planSeed("Ann's");
  none.STRY0000011.assignee = "U2";
  h = await start({ seed: none, settings: { cardStyle: "metric" } });
  try {
    await h.turnOn();
    await h.page.waitForSelector("#sn-spm-plan-btn");
    await h.until(() => h.board().evaluate(() => !!document.querySelector(".spm-pts, .spm-sk-pts")), 8000, "stories read");
    await h.page.click("#sn-spm-plan-btn");
    await h.until(async () => /None of the unfinished stories on this board are assigned to you/.test(await planText(h.board())), 8000, "the empty queue");
    check("none are mine: it says so, and how to plan everyone's", /turn off ⚙ > Plan > Only my own stories/.test(await planText(h.board())));
  } finally { await h.close(); }
};
