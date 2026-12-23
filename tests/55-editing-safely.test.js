// Editing in place never loses someone's work unasked: formatting in the acceptance criteria, a value a
// teammate saved meanwhile, the next stories in planning, or a note on a card the board used again.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");
const { openDetails, planSeed, openPlan, planText, submitPlan } = require("./lib/steps");

module.exports = async (check) => {
  await Promise.all([
    (async () => {
      const db = seedDb(); db.STRY0000001.ac = '<p>See <a href="https://wiki.example/x">spec</a></p>';
      const h = await start({ seed: db, settings: { cardStyle: "quiet" } });
      try {
        const b = await openDetails(h), save = ".spm-uv-crit .spm-sk-compsave", box = ".spm-uv-crit textarea";
        await b.click(".spm-uv-crit .spm-uv-val"); await b.click(save); await h.wait(500);
        check("Save with nothing typed writes nothing", !h.log.patches.length && !(await b.$(box)));
        await b.click(".spm-uv-crit .spm-uv-val"); await b.fill(box, "See spec, v2"); await b.click(save); await h.wait(500);
        check("links would be lost: it asks first", !h.log.patches.length && /have formatting/.test(await b.textContent(".spm-uv-crit .spm-uv-msg")));
        h.db.STRY0000001.uv = { acceptance_criteria: { v: "Teammate's text", d: "" } };
        await b.click(save); await h.wait(600);
        check("changed by a teammate meanwhile: not overwritten, and theirs is shown", !h.log.patches.length && /Someone changed this.*Teammate's text/s.test(await b.textContent(".spm-uv-crit .spm-uv-msg")));
        await b.dblclick(save); await h.wait(700);
        check("saved again: yours, once, even with a double click", h.log.patches.length === 1 && h.log.patches[0].body.acceptance_criteria === "See spec, v2", h.log.patches);
      } finally { await h.close(); }
    })(),
    (async () => {
      const h = await start({ seed: planSeed("First", "Second", "Third"), settings: { cardStyle: "metric" } });
      try {
        const b = await openPlan(h, "split");
        await b.focus("#sn-spm-plan textarea"); await h.page.keyboard.down("Control");
        for (let i = 0; i < 45; i++) { await h.page.keyboard.down("Enter"); await h.wait(33); }
        await h.page.keyboard.up("Enter"); await h.page.keyboard.up("Control"); await h.wait(600);
        check("holding Ctrl+Enter submits one story", h.log.creates.length === 1, h.log.creates);
      } finally { await h.close(); }
    })(),
    (async () => {
      const h = await start({ seed: planSeed("Worked on"), settings: { cardStyle: "metric" } }); let once = true;
      try {
        await h.page.route("**/api/now/table/rm_story/**", (r) => { if (r.request().method() === "PATCH" && once) { once = false; h.db.STRY0000011.uv = { assigned_to: { v: "U2", d: "Ann Lee" } }; } return r.fallback(); });
        const b = await openPlan(h, "split"); await b.fill("#sn-spm-plan textarea", "Half done"); await submitPlan(h);
        check("reassigned by a teammate during the submit: it stops and says so", /someone changed this story at the same moment/.test(await planText(b, ".spm-pl-msg")) && !h.log.creates, await planText(b));
        await submitPlan(h); await h.wait(500);
        check("then goes on with the new assignee, and one comment", !h.log.patches.some((p) => p.body.assigned_to) && h.db.STRY0000011.notes.length === 1 && h.log.patches.some((p) => p.body.sprint === "S2"), h.log.patches);
      } finally { await h.close(); }
    })(),
    (async () => {
      const h = await start({ settings: { cardStyle: "quiet" } });
      try {
        const b = h.board(), card = "[id='STRY0000001_id']";
        await h.until(() => b.evaluate((q) => !!document.querySelector(`${q} .spm-sk-noteicon`), card), 9000, "note icon");
        await b.evaluate((q) => { document.querySelector(`${q} a.open-record-button`).textContent = "STRY0000002"; }, card);
        await h.until(() => b.evaluate((q) => /STRY0000002/.test(document.querySelector(`${q} .spm-sk-noteicon`)?.getAttribute("aria-label")), card), 7000, "card redrawn").catch(() => {});
        await b.evaluate((q) => document.querySelector(`${q} .spm-sk-noteicon`).click(), card);
        await b.fill(`${card} .spm-sk-composer textarea`, "For story 2"); await b.click(`${card} .spm-sk-compsave`); await h.wait(500);
        check("a card used again for another story: the note goes to the story it shows", h.log.patches.length === 1 && h.log.patches[0].n === "STRY0000002", h.log.patches);
      } finally { await h.close(); }
    })()
  ]);
};
