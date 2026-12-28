// Two versions installed at once: only one draws. And what used to stop the planning window: a save that is
// never answered, a connection that comes back, being signed out, many stories or sprints, a sprint made since.
const fs = require("fs");
const { start } = require("./lib/harness");
const { planSeed, openPlan } = require("./lib/steps");

const S = { cardStyle: "metric" }, V = /VERSION = "([\d.]+)"/;
const as = (src, v) => src.replace(V, `VERSION = "${v}"`);
// v3.108 and before: no way to stop them, and they only look for their own version
const before = (src) => as(src, "3.108.0").replace(/let stopped = noStop\(prior\);/, "let stopped = false; W.__snSprintPlanLoaded = VERSION;").replace("W.__snSprintPlanStop = stopHere;", "")
  .replace("vNum(prior) > vNum(VERSION)", "false").replace("now !== VERSION && noStop(now)", "false").replace('typeof W.__snSprintPlanStop === "function"', "false");
const json = (r, result, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(status === 200 ? { result } : { error: { message: "no" } }) });
const message = (b) => b.evaluate(() => [...document.querySelectorAll(".spm-pl-msg")].map((n) => n.textContent).join(" | "));
const title = (b) => b.evaluate(() => (document.querySelector(".spm-pl-title") || {}).value);

async function copies(check, [name, patch, runs, says]) {
  const h = await start({ seed: planSeed("One", "Two", "Three"), settings: S, patch });
  try {
    const b = h.board();
    await h.until(() => b.evaluate(() => document.querySelectorAll(".spm-rail").length === 3), 8000, "the cards");
    await h.wait(2500);
    await b.evaluate(() => { window.changes = 0; new MutationObserver((l) => { window.changes += l.length; }).observe(document.body, { subtree: true, childList: true, attributes: true }); });
    await h.wait(3000);
    const got = await b.evaluate(() => ({ v: window.__snSprintPlanLoaded, changes: window.changes, rails: document.querySelectorAll(".spm-rail").length }));
    check(`${name}: one draws, every card once`, got.v === runs && got.rails === 3 && got.changes < 300, got);
    const warn = await h.page.evaluate(() => (document.getElementById("sn-spm-warn") || {}).textContent || "");
    check(`${name}: a notice says so`, says.test(warn), warn);
    await openPlan(h);
    check(`${name}: Plan the sprint works`, (await title(b)) === "One");
    check(`${name}: no page errors`, !h.log.errors.length, h.log.errors);
  } finally { await h.close(); }
}

async function unanswered(check) {
  const h = await start({ seed: planSeed("One", "Two"), settings: S, patch: (s) => s.replace("saveWaitMs: 30 * 1000", "saveWaitMs: 1500") });
  try {
    const b = await openPlan(h, "move"); let hang = true;
    await b.fill("[data-note=note]", "My update");
    await h.context.route(/rm_story\/STRY0000011/, (r) => (hang && r.request().method() === "PATCH" ? new Promise(() => {}) : r.fallback()));
    await b.click(".spm-pl-go");
    await h.until(async () => /didn't answer in time while saving/.test(await message(b)), 6000, "the notice");
    check("a save without an answer ends, and the window can be used again", !(await b.$("#sn-spm-plan [aria-label=Close]:disabled")));
    hang = false;
    await b.click(".spm-pl-go");
    await h.until(async () => (await title(b)) === "Two", 6000, "the next story");
    check("...submitting again saves it once", h.db.STRY0000011.notes.join() === "My update");
  } finally { await h.close(); }
}

async function signedOut(check) {
  const h = await start({ seed: planSeed("One", "Two"), settings: S });
  try {
    let b = await openPlan(h, "move"), how = "401", asked = 0;
    await b.fill("[data-note=note]", "Typed before");
    await h.context.route(/\/api\/now\//, (r) => (how === "401" ? json(r, null, 401) : how === "page" ? r.fulfill({ contentType: "text/html", body: "<!doctype html><title>Log in</title>" }) : r.fallback()));
    await h.context.route(/rm_story\/STRY0000011/, (r) => { asked++; return r.fallback(); });
    for (const k of ["401", "page"]) {
      how = k;
      await b.click(".spm-pl-go"); await h.wait(700);
      check(`signed out (${k}): it says so in plain words`, /you're signed out\. Sign in, then reload/.test(await message(b)) && !/Unexpected|api\/now/.test(await message(b)), await message(b));
    }
    for (let k = 0; k < 3; k++) { await b.click(".spm-pl-go"); await h.wait(300); }
    const n = asked;
    await b.click(".spm-pl-go"); await h.wait(400);
    check("Submit always asks ServiceNow again, however often it failed", asked > n, { n, asked });
    how = "";
    let asks = 0; h.page.on("dialog", (d) => { asks++; d.accept(); });
    await h.page.reload();
    await h.until(() => h.board() && h.board().evaluate(() => !!document.querySelector(".spm-roll")), 10000, "the board");
    await h.page.waitForSelector("#sn-spm-plan-btn"); await h.page.click("#sn-spm-plan-btn"); b = h.board();
    await h.until(async () => (await title(b)) === "One", 8000, "the story");
    check("what was typed is still there after signing in", (await b.inputValue("[data-note=note]")) === "Typed before" && asks === 0, asks);
    await b.click(".spm-pl-go");
    await h.until(async () => (await title(b)) === "Two", 8000, "the next story");
    await b.fill("[data-note=note]", "Not sent");
    await h.page.reload();
    check("a reload with something typed and not submitted asks first", asks === 1, asks);
  } finally { await h.close(); }
}

async function laterSprint(check) {
  const h = await start({ seed: planSeed("One", "Two"), settings: S });
  try {
    let none = true;
    await h.context.route(/table\/rm_sprint/, (r) => (none && /start_date%3E/.test(r.request().url()) ? json(r, []) : r.fallback()));
    const b = await openPlan(h, "move"), to = () => b.evaluate(() => (document.querySelector("select[aria-label='Sprint, this story']") || { selectedOptions: [{}] }).selectedOptions[0].textContent);
    check("no next sprint yet", (await to()) === "No sprint", await to());
    none = false;
    await h.page.keyboard.press("Escape"); await h.page.click("#sn-spm-plan-btn");
    await h.until(async () => (await to()) === "BA 2026-10-19", 6000, "the new sprint").catch(() => {});
    check("one made since is found when the window opens again, also for a story already looked at", (await to()) === "BA 2026-10-19", await to());
  } finally { await h.close(); }
}

const src = fs.readFileSync(process.env.SPM_SCRIPT || require("path").join(__dirname, "..", "content.js"), "utf8"), now = V.exec(src)[1];
module.exports = async (check) => {
  const both = (a, b) => () => `${a}\n;${b}`;
  await Promise.all([
    ["an old one that can't be stopped, first", both(before(src), src), "3.108.0", /older one \(v3\.108\.0\) is running/],
    ["...and second", both(src, before(src)), "3.108.0", /older one \(v3\.108\.0\) is running/]
  ].map((x) => copies(check, x)));
  await Promise.all([
    ["the newer one second", both(src, as(src, "3.999.0")), "3.999.0", /switched off/],
    ["the newer one first", both(as(src, "3.999.0"), src), "3.999.0", new RegExp(`v${now.replace(/\./g, "\\.")}.*switched off`)]
  ].map((x) => copies(check, x)));
  await Promise.all([unanswered, signedOut, laterSprint].map((f) => f(check)));
};
