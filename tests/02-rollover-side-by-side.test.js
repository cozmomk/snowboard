// The main flow: ⇥ on a card → one copy → copy (left) and original (right) side by side →
// points follow → Save original → Update copy. Also checks the IT-review fixes:
// no extra Work notes from the script (the marker was removed in v3.11.0), F7 history without story text and no story-number cookie.
const { start } = require("./lib/harness");

module.exports = async (check) => {
  const h = await start();
  try {
    await h.turnOn();
    await h.clickRollover("STRY0000001");
    await h.until(() => h.log.copies.length === 1 && h.ref(), 10000, "copy and original side by side");
    const copy = h.log.copies[0];
    await h.wait(1500);
    check("⇥ opened the form, not the card's quick view", await h.board().evaluate(() => window.quickViews === 0 && window.formsOpened === 1));
    check("exactly one copy created", h.log.copies.length === 1, h.log.copies);

    const pos = await h.board().evaluate(() => {
      const a = document.querySelector(".modal-dialog").getBoundingClientRect(), b = document.getElementById("sn-spm-ref-popup").getBoundingClientRect();
      const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height - 30);
      return { copyLeft: a.left < b.left, sameSize: Math.abs(a.width - b.width) < 2, onTop: document.getElementById("sn-spm-ref-popup").contains(hit),
        insideLayer: !!document.getElementById("sn-spm-ref-popup").closest(".modal") };
    });
    check("copy on the left, original on the right, same size", pos.copyLeft && pos.sameSize, pos);
    check("original popup is inside ServiceNow's popup layer and on top", pos.insideLayer && pos.onTop, pos);

    check("copy State set to Complete", await h.main().evaluate(() => g_form.getValue("state") === "3"));
    await h.until(() => h.ref().evaluate(() => g_form.getValue("sprint") === "S2"), 6000, "original moved to next sprint");
    check("original Sprint moved to the next sprint", true);

    await h.main().fill("[id='rm_story.story_points']", "8");
    await h.until(() => h.ref().evaluate(() => g_form.getValue("story_points") === "8"), 4000, "points follow the copy");
    check("original Points follow the copy's", true);

    await h.until(() => h.main().evaluate(() => !!document.getElementById("rm_story.work_notes")), 4000, "work notes");
    await h.main().fill("[id='rm_story.work_notes']", "Built the API; UI tests remain");
    await h.until(() => h.ref().evaluate(() => !!document.getElementById("rm_story.work_notes")), 4000, "original work notes");

    await h.ref().click("#sysverb_update_and_stay");
    await h.until(() => h.db.STRY0000001.sprint === "S2", 6000, "original saved");
    check("original saved with the next sprint and the copy's points", h.db.STRY0000001.sprint === "S2" && h.db.STRY0000001.pts === "8", h.db.STRY0000001);
    check("nothing added to the original's Work notes by the script", !(h.db.STRY0000001.notes || []).some((n) => n.includes("[SNOWboard")), h.db.STRY0000001.notes);

    await h.main().click("#sysverb_update");
    await h.until(() => h.db[copy].state === "3", 6000, "copy saved");
    check("copy saved as Complete with 8 points", h.db[copy].state === "3" && h.db[copy].pts === "8", h.db[copy]);
    const copyNotes = (h.db[copy].notes || []).join("\n");
    check("copy's own work note kept", copyNotes.includes("Built the API; UI tests remain"), copyNotes);
    check("nothing added to the copy's Work notes by the script", !copyNotes.includes("[SNOWboard"), copyNotes);

    await h.wait(1500);
    const wf = await h.page.evaluate(() => JSON.parse(sessionStorage.getItem("sn_spm_workflow")).step);
    check("rollover finished (workflow back to idle)", wf === "IDLE", wf);
    check("still exactly one copy", h.log.copies.length === 1, h.log.copies);

    await h.until(async () => (await h.history()).some((m) => m.includes("Rollover of STRY0000001 done")), 6000, "both stories read back").catch(() => {});
    const hist = await h.history();
    check("history records the steps", hist.some((m) => m.includes(`STRY0000001 copied → ${copy}`)) && hist.some((m) => m.includes("Rollover of STRY0000001 done")), hist);
    check("F7: history contains no short descriptions or note text", !hist.some((m) => /Fake story|Built the API/.test(m)), hist);
    const cookies = (await h.context.cookies()).map((c) => c.name);
    check("F7: no sn_spm_copied cookie", !cookies.includes("sn_spm_copied"), cookies);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
