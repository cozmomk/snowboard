// The rollover: only the copy is treated as the copy, "done" means ServiceNow moved the story, and the
// original's own values aren't replaced by a slow lookup, a missing field or a second fill.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");
const { openPair, workflow } = require("./lib/steps");
const refuseSave = (frame) => frame.evaluate(() => { document.getElementById("sysverb_update_and_stay").onclick = () => location.reload(); });   // a rule on the server: the page comes back as it was

module.exports = async (check) => {
  await Promise.all([
    (async () => {
      const db = seedDb(); db.STRY0000002.sd = "Copy of something else";   // a copy, but not this story's
      const h = await start({ seed: db });
      try {
        await h.turnOn();
        await h.page.route("**/copy/**", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<html><body>Error</body></html>" }));
        await h.clickRollover("STRY0000001");
        await h.until(async () => (await workflow(h)).step === "COPY_OPEN", 9000, "copy asked for");
        await h.wait(600);
        await h.board().evaluate(() => document.querySelector(".modal").remove());
        await h.board().click("[id='STRY0000002_id'] a.open-record-button");
        await h.until(() => h.main() && h.main().evaluate(() => !!document.getElementById("sn-spm-card")), 8000, "other story");
        check("the copy failed: another story opened next isn't closed as the copy", (await h.main().evaluate(() => g_form.getValue("state"))) === "1" && (await workflow(h)).step === "IDLE");
        check("and it says what to look for", (await h.history()).some((m) => /isn't a copy\. Look for "Copy of Fake story"/.test(m)), await h.history());
      } finally { await h.close(); }
    })(),
    (async () => {
      const h = await start();
      try {
        await openPair(h);
        await h.until(() => h.ref().evaluate(() => g_form.getValue("sprint") === "S2"), 6000, "next sprint"); await h.wait(700);
        await refuseSave(h.ref()); await h.ref().click("#sysverb_update_and_stay");
        await h.until(async () => (await h.history()).some((m) => /STRY0000001 was not saved: ServiceNow kept its old sprint/.test(m)), 6000, "refusal").catch(() => {});
        check("the original's save refused by a rule: said, and not counted", (await h.history()).some((m) => /kept its old sprint/.test(m)) && !(await workflow(h)).origDone, await h.history());
      } finally { await h.close(); }
    })(),
    (async () => {
      const h = await start();
      try {
        await openPair(h);
        await h.until(() => h.ref().evaluate(() => g_form.getValue("sprint") === "S2"), 6000, "next sprint"); await h.wait(700);
        await h.ref().evaluate(() => { document.getElementById("sysverb_update_and_stay").onclick = () => {}; });
        await h.ref().click("#sysverb_update_and_stay");
        await h.main().evaluate(() => document.getElementById("sysverb_update").click());
        await h.wait(800);
        await h.board().evaluate(() => document.querySelector(".modal")?.remove());
        await h.until(async () => (await h.history()).some((m) => /isn't finished/.test(m)), 9000, "check").catch(() => {});
        const hist = await h.history();
        check("Update on the copy before the original's save was refused: not called done", hist.some((m) => /Rollover of STRY0000001 isn't finished: STRY0000001 wasn't moved/.test(m)) && !hist.some((m) => /Rollover of .* done/.test(m)), hist);
      } finally { await h.close(); }
    })(),
    (async () => {
      const h = await start(); let slow = true;
      try {
        await h.page.route("**/api/now/table/rm_sprint?**", async (r) => { if (slow) await new Promise((x) => setTimeout(x, 3000)); return r.fallback(); });
        await openPair(h); await h.wait(700);
        await h.ref().evaluate(() => g_form.setValue("sprint", "S9", "Picked by hand"));
        await h.wait(4500);
        check("a sprint picked by hand stays when the lookup answers late", (await h.ref().evaluate(() => g_form.getValue("sprint"))) === "S9");
        await h.main().evaluate(() => g_form.setValue("theme", "T1", "Admin Time"));
        await h.until(() => h.ref().evaluate(() => g_form.getValue("theme") === "T1"), 6000, "theme filled");
        await h.ref().evaluate(() => g_form.setValue("theme", "", "")); await h.wait(1500);
        check("a field cleared by hand on the original stays empty", (await h.ref().evaluate(() => g_form.getValue("theme"))) === "");
        await h.main().evaluate(() => { const g = g_form.getValue; g_form.getValue = (f) => (f === "story_points" ? "" : g(f)); }); await h.wait(1500);
        check("no Points on the copy's form: the original keeps its points", (await h.ref().evaluate(() => g_form.getValue("story_points"))) === "5");
      } finally { await h.close(); }
    })()
  ]);
};
