// Teammates, two tabs, slow tabs and things you can't read: nothing doubled, lost, or put on the wrong story.
const { start } = require("./lib/harness");
const { openDetails, planSeed, openPlan, planText, submitPlan } = require("./lib/steps");

const skip = (b) => b.evaluate(() => [...document.querySelectorAll("#sn-spm-plan button")].find((x) => /^Skip/.test(x.textContent)).click());
const run = async (opts, fn) => { const h = await start(opts); try { await fn(h); } finally { await h.close(); } };

module.exports = async (check) => {
  await Promise.all([
    run({ settings: { cardStyle: "quiet" } }, async (h) => {
      let reads = 0;
      h.db.STRY0000001.journal = { count: 13, daysAgo: 0 };
      await h.page.route("**/api/now/table/rm_story?**", (r) => {
        if (!/work_notes/.test(new URL(r.request().url()).searchParams.get("sysparm_fields") || "")) return r.fallback();
        reads++; return r.fulfill({ status: 200, contentType: "application/json", body: '{"result":[]}' });
      });
      await h.page.reload(); await h.wait(5000);
      check("notes that can't be read are asked for once, not over and over", reads >= 1 && reads <= 2, reads);
    }),
    (async () => {
      const db = planSeed("Worked on");
      db.sprints = { S1: { ...db.sprints.S1, assignment_group: "" }, S0: { sys_id: "S0", short_description: "OTHER TEAM 2026-10-12", start_date: "2026-10-12 08:00:00", assignment_group: "ZZ" } };
      await run({ seed: db, settings: { cardStyle: "metric" } }, async (h) => {
        const say = await planText(await openPlan(h, "move"), ".spm-pl-say");
        check("a sprint without a team: another team's sprint isn't suggested", !/OTHER TEAM/.test(say) && /BA 2026-10-19/.test(say), say);
      });
    })(),
    run({ seed: planSeed("First", "Second", "Third"), settings: { cardStyle: "metric" } }, async (h) => {
      const b = await openPlan(h);
      h.db.STRY0000013.uv = { state: { v: "3", d: "Complete" }, sprint: { v: "S2", d: "BA 2026-10-19" } }; h.db.STRY0000013.mod = 4;
      await skip(b); await h.wait(700);
      check("planning: a story nobody touched has no warning", !(await planText(b, ".spm-pl-msg")), await planText(b, ".spm-pl-msg"));
      await skip(b); await h.wait(700);
      const msg = await planText(b, ".spm-pl-msg"), mode = await b.evaluate(() => document.querySelector("[name=spm-plan-mode]:checked").value);
      check("planning: a story a teammate closed meanwhile says so and isn't split", /already Complete/.test(msg) && mode === "move", { msg, mode });
      await b.evaluate(() => document.querySelector("[name=spm-plan-mode][value=split]").click()); await submitPlan(h);
      check("and one Submit doesn't change it", !h.log.patches.length && !(h.log.creates || []).length && /Submit again/.test(await planText(b, ".spm-pl-msg")), h.log.patches);
    }),
    run({ seed: planSeed("Worked on"), settings: { cardStyle: "metric" } }, async (h) => {
      await h.page.route("**/api/now/table/rm_story/STRY0000011_id?**", async (r) => {
        if (r.request().method() !== "GET") return r.fallback();
        const f = (value, display_value = value) => ({ value, display_value });
        r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ result: { sys_id: f("STRY0000011_id"), number: f("STRY0000011"), state: f("2", "Work in progress"), sprint: f("S1", "BA 2026-10-05"), short_description: f("Worked on"), sys_mod_count: f("0"), assigned_to: f("U1", "Kim") } }) });
      });
      await openPlan(h, "split"); await submitPlan(h); await h.wait(400);
      check("points you can't read aren't saved as blank on the copy", h.log.patches.length === 2 && h.log.patches.every((p) => !("story_points" in p.body)), h.log.patches);
    }),
    run({ settings: { cardStyle: "quiet" } }, async (h) => {
      const b = await openDetails(h), q = ".spm-uv-cklist input";
      await h.until(() => b.evaluate((x) => !!document.querySelector(x), q), 6000, "items");
      await b.evaluate(() => { document.querySelector(".vtb-card-details-modal .modal-title a").textContent = "STRY0000099"; }); await h.wait(1200);
      check("the last story's checklist doesn't stay on a story the script can't read", !(await b.$(q)));
    }),
    run({ settings: { cardStyle: "quiet" } }, async (h) => {
      let fail = false, sent = 0;
      await h.page.route("**/api/now/table/checklist_item/**", async (r) => { sent++; await new Promise((x) => setTimeout(x, 1800)); return fail ? r.fulfill({ status: 403, body: "{}" }) : r.fallback(); });
      const b = await openDetails(h), q = ".spm-uv-cklist input", at = () => b.evaluate((x) => { const i = document.querySelector(x); return { off: i.disabled, on: i.checked, text: document.querySelector(".spm-uv-cklist").textContent }; }, q);
      await h.until(() => b.evaluate((x) => !!document.querySelector(x), q), 6000, "items");
      const was = await at();
      await b.evaluate((x) => document.querySelector(x).click(), q); await h.wait(1200);
      const mid = await at(); await h.wait(1500); const after = await at();
      check("a checklist box stays off until its save is done", mid.off && !after.off && after.on === !was.on && sent === 1, { mid, after, sent });
      fail = true; await b.evaluate((x) => document.querySelector(x).click(), q); await h.wait(3300);
      const no = await at();
      check("a refused tick goes back and says so", !no.off && no.on === after.on && /Not saved/.test(no.text), no);
    })
  ]);
};
