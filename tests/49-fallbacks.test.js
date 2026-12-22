// When ServiceNow changes (an upgrade, a move to its newer boards), the script has to step back
// cleanly: no repeated requests, no wrong numbers, nothing reported as saved that wasn't, and
// ServiceNow's own page left as it was. Each case breaks one thing in the mock.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");

const refuse = (h, re, status, seen) => h.context.route(re, (r) => {
  seen.push(r.request().url());
  return r.fulfill({ status, contentType: "application/json", body: '{"error":{"message":"x"}}' });
});
const reload = async (h) => {
  await h.page.reload();
  await h.until(() => h.board() && h.board().evaluate(() => !!document.querySelector("li.vtb-card")), 8000, "board");
};
const totals = (h) => h.board().evaluate(() => document.querySelectorAll(".spm-total, .spm-sprint-total").length);
const badges = (h) => h.board().evaluate(() => document.querySelectorAll(".spm-card-tools").length);
const health = (h) => h.page.evaluate(() => (window.__spmHealth || []).map((x) => x.msg));

module.exports = async (check) => {
  // 1. Stories can't be read any more
  let h = await start();
  try {
    const seen = [];
    await refuse(h, /\/api\/now\/table\/rm_story\?/, 403, seen);
    await reload(h);
    await h.wait(7000);
    check("stories refused: asked again a few times at most, not on every pass", seen.length >= 1 && seen.length <= 4, seen.length);
    check("stories refused: no totals rather than a wrong 0", (await totals(h)) === 0);
    check("stories refused: ⚙ says so", (await health(h)).some((m) => m.includes("Couldn't read the stories")));
    await h.context.unroute(/\/api\/now\/table\/rm_story\?/);
    await h.until(async () => (await badges(h)) > 0 && (await totals(h)) > 0, 40000, "recovery");
    check("stories readable again: badges and totals come back without a reload", true);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }

  // 2. One story on the board isn't readable, and a board whose cards have no STRY numbers
  h = await start();
  try {
    const reads = [];
    h.page.on("request", (r) => { if (/rm_story\?/.test(r.url())) reads.push(r.url()); });
    await h.until(async () => (await badges(h)) > 0, 8000, "badges");
    await h.board().evaluate(() => { document.querySelectorAll(".spm-card-tools").forEach((n) => n.remove()); document.querySelector("a.open-record-button").textContent = "STRY0099999"; });
    reads.length = 0;
    await h.wait(5000);
    check("one unreadable story: not asked for on every pass", reads.length <= 2, reads.length);
    check("one unreadable story: the others keep their totals", (await totals(h)) > 0);
    await h.board().evaluate(() => document.querySelectorAll("a.open-record-button").forEach((a) => { a.textContent = a.textContent.replace("STRY", "WORK"); }));
    await h.until(async () => (await health(h)).some((m) => m.includes("No story numbers")), 5000, "note about the numbers");
    check("cards without story numbers: ⚙ says so, and no totals", (await totals(h)) === 0);
  } finally { await h.close(); }

  // 3. A field is gone: ServiceNow answers OK without saving it
  const db = seedDb();
  h = await start({ seed: db });
  try {
    await h.until(async () => (await badges(h)) > 0, 8000, "badges");
    await h.context.route(/\/api\/now\/table\/rm_story\/\w+$/, (r) => r.request().method() !== "PATCH" ? r.fallback()
      : r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ result: { sys_id: "x", number: "STRY0000001", state: "1" } }) }));
    let said = "";
    h.page.on("dialog", (d) => { said = d.message(); d.accept(); });
    await h.board().dblclick('[id="STRY0000001_id"] .spm-pts');
    await h.board().fill('[id="STRY0000001_id"] .spm-card-tools input', "8");
    await h.page.keyboard.press("Enter");
    await h.until(() => said, 5000, "message");
    check("points that weren't saved: said so", /weren't saved/.test(said) && /story_points/.test(said), said);
    check("points that weren't saved: the badge shows the old points", (await h.board().textContent('[id="STRY0000001_id"] .spm-pts')).includes("5"));
  } finally { await h.close(); }

  // 4. A renamed sprint field: ServiceNow ignores the condition and answers with any sprint
  h = await start();
  try {
    await h.context.route(/\/api\/now\/table\/rm_sprint\?.*sysparm_limit=12/, (r) => r.fulfill({ status: 200, contentType: "application/json",
      body: JSON.stringify({ result: [{ sys_id: "OLD", short_description: "BA 2020-01-06" }] }) }));
    await h.turnOn();
    await h.until(() => h.page.evaluate(() => !!document.getElementById("sn-spm-plan-btn")), 8000, "plan button");
    await h.page.click("#sn-spm-plan-btn");
    await h.until(() => h.board().evaluate(() => !!document.querySelector("#sn-spm-plan .spm-pl-go:not(:disabled)")), 10000, "planning window");
    check("wrong sprints aren't offered", !(await h.board().evaluate(() => document.querySelector("#sn-spm-plan").innerHTML)).includes("BA 2020-01-06"));
    check("⚙ says why", (await health(h)).some((m) => m.includes("rm_sprint")), await health(h));
  } finally { await h.close(); }

  // 5. A part that keeps failing is switched off and takes its drawing with it
  h = await start({ settings: { sketchCards: true, quietCards: true } });
  try {
    await h.until(() => h.board().evaluate(() => !!document.querySelector(".spm-sketch")), 8000, "card style");
    await h.board().evaluate(() => { window.walks = 0; document.createTreeWalker = function () { window.walks++; throw new Error("changed by the upgrade"); }; });
    await h.until(async () => (await health(h)).some((m) => m.includes("kept failing")), 8000, "part switched off");
    const left = await h.board().evaluate(() => document.querySelectorAll(".spm-sketch, .spm-card-tools, .spm-card-sub").length);
    check("a part that keeps failing: ServiceNow's own cards are back", left === 0, left);
    const at = await h.board().evaluate(() => window.walks);
    await h.wait(1500);
    check("a part that keeps failing: not tried again", (await h.board().evaluate(() => window.walks)) === at);
    check("the rest keeps running", (await totals(h)) > 0 && (await h.page.evaluate(() => !!document.getElementById("sn-spm-gear"))));
  } finally { await h.close(); }

  // 6. ⚙ > Check this page
  h = await start();
  try {
    await h.until(async () => (await badges(h)) > 0, 8000, "badges");
    const run = async () => {
      await h.page.click(".spm-check-btn");
      await h.until(() => h.page.evaluate(() => { const b = document.querySelector(".spm-check b"); return !!b; }), 5000, "result");
      return h.page.evaluate(() => document.querySelector(".spm-check").innerText);
    };
    await h.page.route(/rm_story\?sysparm_limit=1/, (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ result: [Object.fromEntries(
      ["number", "short_description", "state", "story_points", "sprint", "assigned_to", "assignment_group", "work_notes", "enhancement", "theme", "product", "project"].map((f) => [f, "SECRET"]))] }) }));
    await h.page.route(/rm_sprint\?sysparm_limit=1/, (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ result: [{ short_description: "a", start_date: "b", end_date: "c", state: "d", assignment_group: "e" }] }) }));
    // as the live board does: a closed card view stays in the page, nearly empty
    await h.board().evaluate(() => { const m = document.createElement("div"); m.className = "vtb-card-details-modal modal"; m.style.display = "none"; document.body.appendChild(m); });
    await h.page.click("#sn-spm-gear");
    let text = await run();
    check("page check: all found on a healthy board", /✓ All \d+ found/.test(text), text);
    await h.board().evaluate(() => document.querySelectorAll("li.v-lane-header-item").forEach((n) => n.classList.remove("v-lane-header-item")));
    await h.page.route(/rm_sprint\?sysparm_limit=1/, (r) => r.fulfill({ status: 404, contentType: "application/json", body: "{}" }));
    text = await run();
    check("page check: names what is missing and what it's for", /⚠ 2 of/.test(text) && /Column headers/.test(text) && /column totals/.test(text) && /rm_sprint: HTTP 404/.test(text), text);
    check("page check: no story data in it", !/SECRET|Fake story|STRY0/.test(text), text);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
