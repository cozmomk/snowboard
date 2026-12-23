// "Saved" is only said when ServiceNow's answer shows it: a rule can keep the old value and still answer
// OK, and a signed-out session can answer with a page. Points that aren't a number are never sent.
const { start } = require("./lib/harness");
const { openDetails, planSeed, openPlan, planText, submitPlan } = require("./lib/steps");
const { seedDb } = require("./lib/mock");
const keeps = (db, list) => { Object.defineProperty(db, "keeps", { enumerable: false, writable: true, value: list }); return db; };

module.exports = async (check) => {
  await Promise.all([
    (async () => {
      const h = await start({ seed: keeps(seedDb(), ["story_points"]), settings: { cardStyle: "quiet" } });
      try {
        const b = await openDetails(h), cell = ".spm-uv-side [data-field='story_points']";
        await b.click(`${cell} .spm-uv-val`); await h.page.keyboard.type("3-5"); await h.page.keyboard.press("Enter"); await h.wait(500);
        check("card view: 3-5 isn't sent as empty points, and it says so", !h.log.patches.length && /isn't a number/.test(await b.textContent(`${cell} .spm-uv-msg`)));
        await b.fill(`${cell} input`, "8"); await h.page.keyboard.press("Enter"); await h.wait(700);
        check("card view: the old value kept by ServiceNow is a failed save", h.log.patches.length === 1 && /Not saved \(ServiceNow didn't save story_points\)/.test(await b.textContent(`${cell} .spm-uv-msg`)), await b.textContent(cell));
        check("and nothing in the history claims it", !(await h.history()).some((m) => /story_points changed/.test(m)));
      } finally { await h.close(); }
    })(),
    (async () => {
      const h = await start({ settings: { cardStyle: "none", og_points: "text" } });
      try {
        const b = h.board(), pill = "[id='STRY0000001_id'] .spm-pts", says = [];
        h.page.on("dialog", (d) => { says.push(d.message()); d.accept(); });
        await h.until(() => b.evaluate((q) => !!document.querySelector(q), pill), 8000, "badge");
        await b.dblclick(pill); await h.page.keyboard.type("3-5"); await h.page.keyboard.press("Enter"); await h.wait(500);
        check("card badge: 3-5 isn't sent either", !h.log.patches.length && /isn't a number/.test(says[0]) && /^5 /.test(await b.textContent(pill)), says);
        await h.page.route("**/api/now/table/rm_story/**", (r) => (r.request().method() === "PATCH" ? r.fulfill({ status: 200, contentType: "text/html", body: "<html>Log in</html>" }) : r.fallback()));
        await b.dblclick(pill); await h.page.keyboard.type("9"); await h.page.keyboard.press("Enter"); await h.wait(500);
        check("a login page instead of an answer is a failed save", /weren't saved/.test(says[1]) && /^5 /.test(await b.textContent(pill)), says);
      } finally { await h.close(); }
    })(),
    (async () => {
      const h = await start({ seed: planSeed("Worked on"), settings: { cardStyle: "metric" } });
      try {
        const b = await openPlan(h, "move"), points = "[aria-label='Points, this story']";
        await b.click(points); await b.evaluate((q) => document.querySelector(q).select(), points); await h.page.keyboard.type("3-5"); await submitPlan(h);
        check("planning: 3-5 isn't saved as empty points", !h.log.patches.length && /aren't a number/.test(await planText(b, ".spm-pl-msg")), await planText(b));
        await b.fill(points, "8");
        h.db.keeps = ["sprint"]; await submitPlan(h);
        check("planning: a story ServiceNow didn't move isn't reported as moved", /ServiceNow didn't save sprint/.test(await planText(b, ".spm-pl-msg")) && !(await h.history()).some((m) => /moved to/.test(m)), await planText(b));
      } finally { await h.close(); }
    })(),
    (async () => {
      const h = await start({ seed: planSeed("Worked on"), settings: { cardStyle: "metric" } });
      try {
        const b = await openPlan(h, "split"); h.db.keeps = ["state"]; await submitPlan(h);
        check("planning: the copy stayed open, so the story waits", /didn't save state on it/.test(await planText(b, ".spm-pl-msg")) && !h.log.patches.some((p) => p.n === "STRY0000011"), await planText(b));
        await submitPlan(h);
        check("submitted again: it moves, one copy only, and the summary says to check that copy", h.log.creates.length === 1 && h.log.patches.some((p) => p.n === "STRY0000011" && p.body.sprint === "S2") && /check its State/.test(await planText(b)), await planText(b));
      } finally { await h.close(); }
    })()
  ]);
};
