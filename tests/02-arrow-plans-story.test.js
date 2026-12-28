// ⇥ on a card opens Plan the sprint at that story: the same window, with the rest of the queue beside it.
// Someone else's story can be planned that way too, without joining your points. Nothing is written before Submit.
const { start } = require("./lib/harness");
const { planSeed, planText, submitPlan } = require("./lib/steps");

const title = (b) => b.evaluate(() => (document.querySelector(".spm-pl-title") || {}).value || "");
const cards = (b) => b.evaluate(() => [...document.querySelectorAll(".spm-rl-card b")].map((n) => n.textContent).join("|"));
const open = async (h, num, want) => {
  await h.clickArrow(num);
  await h.until(async () => (await title(h.board())) === want && await h.board().evaluate(() => !document.querySelector(".spm-pl-go:disabled")), 8000, want);
};
const close = (b) => b.click("#sn-spm-plan [aria-label=Close]");

module.exports = async (check) => {
  const seed = planSeed("First", "Second", "Ann's", "Unassigned sprint", "Third");
  seed.STRY0000013.assignee = "U2";
  seed.STRY0000014.sprint = "";
  let h = await start({ seed, settings: { cardStyle: "metric" } });
  try {
    const b = h.board();
    await h.turnOn();
    await open(h, "STRY0000012", "Second");
    check("the window opens at the story whose ⇥ was clicked", (await b.evaluate(() => document.querySelector(".spm-rl-card.spm-cur b").textContent)) === "Second");
    check("with all of my stories beside it, in their order", (await cards(b)) === "First|Second|Third", await cards(b));
    check("no form opened, no copy, nothing saved", !h.main() && !h.log.copies.length && !h.log.patches.length && await b.evaluate(() => window.formsOpened === 0 && window.quickViews === 0));
    await b.evaluate(() => document.querySelector("[name='spm-plan-mode'][value='move']").click());
    await submitPlan(h);
    await h.until(async () => (await title(b)) === "Third", 8000, "the next story");
    check("Submit moves that story and goes on to the next", h.log.patches.length === 1 && h.log.patches[0].n === "STRY0000012" && h.log.patches[0].body.sprint === "S2", h.log.patches);
    await close(b);

    await open(h, "STRY0000013", "Ann's");
    check("someone else's story opens too, before mine", (await cards(b)) === "Ann's|First|Third", await cards(b));
    const bar = await b.evaluate(() => document.querySelector(".spm-pl-track").getAttribute("aria-valuetext"));
    check("its points aren't counted as mine", bar === "0 pts completed, 16 pts committed", bar);
    check("and nothing warns about its assignee", !/assigned to/.test(await planText(b, ".spm-pl-msg")), await planText(b, ".spm-pl-msg"));
    await b.evaluate(() => document.querySelector("[name='spm-plan-mode'][value='split']").click());
    await b.fill("[aria-label='Points, work completed']", "5");
    await submitPlan(h);
    await h.until(async () => (await title(b)) === "First", 8000, "my first story");
    check("a delivered part of it makes one completed copy", h.log.copies.length === 1 && h.log.copies[0].n === "STRY0000013", h.log.copies);
    await close(b);
    await h.page.click("#sn-spm-plan-btn");
    await h.until(async () => (await title(b)) === "First", 8000, "the whole queue");
    check("▶ Plan the sprint afterwards has only mine again", (await cards(b)) === "First|Third", await cards(b));
    await close(b);

    check("no ⇥ on a story without a sprint", await b.evaluate(() => document.querySelector("[id='STRY0000014_id'] .spm-roll").hidden));
    h.db.STRY0000015.state = "3";   // finished by someone, and the board doesn't know yet
    await b.evaluate(() => document.querySelector("[id='STRY0000015_id'] .spm-roll").click());
    await h.until(async () => /STRY0000015 can't be planned any more/.test(await planText(b)), 8000, "the notice").catch(() => {});
    check("finished meanwhile: it says so", /STRY0000015 can't be planned any more/.test(await planText(b)), await planText(b));
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }

  h = await start({ seed: planSeed("First", "Second"), settings: { cardStyle: "metric", planMine: false } });
  try {
    await h.turnOn();
    await open(h, "STRY0000012", "Second");
    check("everyone's stories: opens at that story too", (await cards(h.board())) === "First|Second", await cards(h.board()));
  } finally { await h.close(); }
};
