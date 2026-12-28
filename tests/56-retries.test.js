// A save whose answer never came may have worked: trying again looks first, so nothing is posted twice.
// And what was half saved is never called unchanged.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");
const { openDetails, planSeed, openPlan, planText, submitPlan } = require("./lib/steps");

module.exports = async (check) => {
  await Promise.all([
    (async () => {
      const h = await start({ settings: { cardStyle: "quiet" } }); let posts = 0, made = [];
      try {
        await h.page.route("**/api/now/table/checklist_item**", (r) => {
          const u = new URL(r.request().url());
          if (r.request().method() === "POST") { posts++; made.push({ sys_id: "ckNew", name: r.request().postDataJSON().name }); return r.abort(); }
          if (/^checklist=/.test(u.searchParams.get("sysparm_query") || "")) return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ result: made }) });
          return r.fallback();
        });
        const b = await openDetails(h), box = ".spm-uv-ckadd input";
        h.db.patchDrop = true;
        const icon = "[id='STRY0000001_id'] .spm-sk-noteicon";
        await b.evaluate((q) => document.querySelector(q).click(), icon);
        await b.fill(".spm-sk-composer textarea", "Vendor called");
        const save = () => b.evaluate(() => document.querySelector(".spm-sk-compsave").click());
        await save(); await h.wait(600);
        const told = await b.textContent(".spm-sk-compmsg");
        await save(); await h.wait(900);
        check("a card note whose answer was lost, saved again: on the story once", /Not saved/.test(told) && h.db.STRY0000001.notes.length === 1 && !(await b.$(".spm-sk-composer")), h.db.STRY0000001.notes);
        await h.until(() => b.evaluate((q) => !!document.querySelector(q), box), 6000, "add box");
        await b.fill(box, "New item"); await b.press(box, "Enter"); await h.wait(500);
        await b.press(box, "Enter"); await h.wait(700);
        check("the same for a new checklist item", posts === 1 && (await b.evaluate(() => /New item/.test(document.querySelector(".spm-uv-cklist").textContent))), posts);
      } finally { await h.close(); }
    })(),
    (async () => {
      const h = await start({ seed: planSeed("Worked on"), settings: { cardStyle: "metric" } });
      try {
        const b = await openPlan(h, "split"); h.db.patchDrop = true;
        await b.fill("#sn-spm-plan textarea", "Half is done"); await submitPlan(h);
        const told = await planText(b, ".spm-pl-msg");
        await submitPlan(h); await h.wait(500);
        check("planning: the update isn't posted twice, and no teammate is blamed", /connection dropped/.test(told) && h.db.STRY0000011.notes.length === 1 && h.log.creates.length === 1 && h.log.patches.some((p) => p.body.sprint === "S2"), { told, notes: h.db.STRY0000011.notes, now: await planText(b) });
      } finally { await h.close(); }
    })(),
    (async () => {
      const h = await start({ seed: planSeed("Worked on"), settings: { cardStyle: "metric", plan_description: true } });
      try {
        const b = await openPlan(h, "split"); h.db.patchDrop = true;
        await b.fill("#sn-spm-plan .spm-pl-note textarea", "Half is done"); await b.fill("[aria-label='Description']", "First try"); await submitPlan(h);
        await b.fill("[aria-label='Description']", "Second thoughts"); await submitPlan(h); await h.wait(500);
        check("planning: what was changed before trying again is saved too", h.db.STRY0000011.uv.description.v === "Second thoughts" && h.db.STRY0000011.notes.length === 1, h.log.patches);
      } finally { await h.close(); }
    })(),
    (async () => {
      const db = planSeed("Worked on"); db.patchDenied = "copy";
      const h = await start({ seed: db, settings: { cardStyle: "metric" } });
      try {
        const b = await openPlan(h, "split"); await b.fill("#sn-spm-plan textarea", "Half is done"); await submitPlan(h);
        await b.evaluate(() => [...document.querySelectorAll("#sn-spm-plan button")].find((x) => /^Skip/.test(x.textContent)).click()); await h.wait(400);
        check("skipped after a half save: the summary names the copy and doesn't say unchanged", /Not finished/.test(await planText(b)) && (await planText(b)).includes(h.log.creates[0].num) && !/unchanged/.test(await planText(b)), await planText(b));
      } finally { await h.close(); }
    })(),
    (async () => {
      const db = seedDb(); db.checklistKept = true; Object.defineProperty(db, "checklistKept", { enumerable: false });
      const h = await start({ seed: db, settings: { cardStyle: "quiet" } });
      try {
        const b = await openDetails(h), tick = ".spm-uv-cklist input[type=checkbox]";
        await h.until(() => b.evaluate((q) => !!document.querySelector(`${q}:not(:disabled)`), tick), 6000, "items");
        await b.evaluate((q) => document.querySelector(q).click(), tick); await h.wait(600);
        check("a tick ServiceNow didn't keep is taken back", !(await b.evaluate((q) => document.querySelector(q).checked, tick)) && h.log.checkWrites.length === 1);
      } finally { await h.close(); }
    })(),
    (async () => {
      const db = planSeed("STRY0000012"); db.STRY0000012 = { ...db.STRY0000011, sd: "Not on this board", lane: "Z" };
      const h = await start({ seed: db, settings: { cardStyle: "none", planMine: false } });
      try {
        const b = await openPlan(h);
        check("a title that is another story's number doesn't bring that story in", /0 of 1 done/.test(await planText(b)), await planText(b));
      } finally { await h.close(); }
    })()
  ]);
};
