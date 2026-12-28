// What goes wrong in the middle: signed out and reloaded halfway through a save, a late answer to a window
// already closed, a note that landed though its answer was lost, later sprints that can't be read, and a
// second edit on a row while the first is being saved.
const { start } = require("./lib/harness");
const { planSeed, openPlan, planText } = require("./lib/steps");

const S = { cardStyle: "metric" };
const json = (r, result, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(status === 200 ? { result } : { error: { message: "no" } }) });
const message = (b) => b.evaluate(() => [...document.querySelectorAll(".spm-pl-msg")].map((n) => n.textContent).join(" | "));
const title = (b) => b.evaluate(() => (document.querySelector(".spm-pl-title") || {}).value);

async function reloaded(check) {
  const h = await start({ seed: planSeed("One", "Two"), settings: S });
  try {
    let b = await openPlan(h, "split"), out = false;
    await h.context.route(/\/api\/now\//, (r) => (out && r.request().method() === "PATCH" ? json(r, null, 401) : r.fallback()));
    await b.fill("[data-points=copy]", "3"); await b.fill("[data-note]", "Half of it works");
    h.page.on("request", (r) => { if (r.method() === "POST" && /rm_story\.do/.test(r.url())) out = true; });   // signed out once the copy is made
    await b.click(".spm-pl-go");
    await h.until(async () => /couldn't be completed/.test(await message(b)), 8000, "the refusal");
    out = false;
    await h.page.reload();
    await h.until(() => h.board() && h.board().evaluate(() => !!document.querySelector(".spm-roll")), 10000, "the board");
    await h.page.waitForSelector("#sn-spm-plan-btn"); await h.page.click("#sn-spm-plan-btn");
    b = h.board();
    await h.until(async () => (await title(b)) === "One", 8000, "the story");
    await h.until(async () => /Saving STRY0000011 was interrupted/.test(await message(b)), 4000, "the notice").catch(() => {});
    check("after a reload the half-finished story is opened, and it says why", /interrupted/.test(await message(b)) && (await b.textContent(".spm-pl-go")) === "Finish this story", await planText(b));
    await b.click(".spm-pl-go");
    await h.until(async () => (await title(b)) === "Two", 8000, "the next story");
    const copy = h.db[h.log.creates[0].num], own = h.db.STRY0000011;
    check("finished with one copy, completed with the points typed before", h.log.creates.length === 1 && copy.uv.state.v === "3" && copy.pts === "3", { creates: h.log.creates, copy });
    check("the story moved on, with the comment once", own.uv.sprint.v === "S2" && own.notes.join() === "Half of it works", own);
    check("nothing is kept once it's done", (await b.evaluate(() => sessionStorage.getItem("sn_spm_half"))) === null);
    check("no page errors", !h.log.errors.length, h.log.errors);
  } finally { await h.close(); }
}

async function late(check) {
  const h = await start({ seed: planSeed("One", "Two", "Three"), settings: S });
  try {
    await h.turnOn();
    const b = h.board(); let n = 0;
    await h.context.route(/table\/rm_sprint/, async (r) => { if (n++ === 0) await new Promise((ok) => setTimeout(ok, 2500)); return r.fallback(); });
    await h.clickArrow("STRY0000011"); await h.until(() => n > 0, 5000, "the sprints asked for");
    await h.page.keyboard.press("Escape");
    check("Esc closes the window while it loads", !(await b.$("#sn-spm-plan")));
    await h.clickArrow("STRY0000013");
    await h.until(async () => (await title(b)) === "Three", 6000, "the second story");
    await h.wait(3000);
    check("the closed window's late answer doesn't change the story shown", (await title(b)) === "Three", await title(b));
  } finally { await h.close(); }
}

async function notes(check) {
  const h = await start({ seed: planSeed("One", "Two"), settings: S });
  try {
    const b = await openPlan(h, "move"), at = (ago) => new Date(Date.now() - ago).toISOString().slice(0, 19).replace("T", " ");
    await b.fill("[data-note=note]", "My update");
    h.db.patchDrop = true;
    await b.click(".spm-pl-go");
    await h.until(async () => /connection dropped/.test(await message(b)), 6000, "the lost answer");
    await h.context.route(/table\/sys_journal_field/, (r) => json(r, [{ value: "A colleague's note", sys_created_on: at(0) }, { value: "My update", sys_created_on: at(2000) }]));
    h.db.STRY0000011.mod++;
    for (let k = 0; k < 2; k++) { await b.click(".spm-pl-go"); await h.wait(1000); }
    check("a note that landed isn't posted again, though a colleague's came after it", h.db.STRY0000011.notes.join() === "My update", h.db.STRY0000011.notes);
  } finally { await h.close(); }
}

async function sprints(check) {
  const h = await start({ seed: planSeed("One", "Two"), settings: S });
  try {
    let down = true;
    await h.context.route(/table\/rm_sprint/, (r) => (down && /start_date%3E/.test(r.request().url()) ? json(r, null, 500) : r.fallback()));
    const b = await openPlan(h, "split"), to = () => b.evaluate(() => document.querySelector("select[aria-label='Sprint, this story']").selectedOptions[0].textContent);
    check("later sprints that can't be read: it stays on screen", /later sprints couldn't be read \(HTTP 500/.test(await message(b)), await message(b));
    check("...and the story stays in its sprint instead of leaving it", (await to()) === "BA 2026-10-05", await to());
    await b.click(".spm-pl-msg >> text=Retry"); await h.wait(500);
    down = false;
    await b.click(".spm-pl-msg >> text=Retry");
    await h.until(async () => (await to()) === "BA 2026-10-19", 4000, "the next sprint").catch(() => {});
    check("Retry reads them at once, and the story goes to the next sprint", (await to()) === "BA 2026-10-19" && !(await message(b)), [await to(), await message(b)]);
  } finally { await h.close(); }
}

module.exports = async (check) => { await Promise.all([reloaded, late, notes, sprints].map((f) => f(check))); };
