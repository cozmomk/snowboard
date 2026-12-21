// The path where the original isn't saved in its popup: Update on the copy → the original
// reopens in ServiceNow's popup with the next sprint, the copy's points, and its empty Theme
// filled from the copy (never overwriting a value).
const { start } = require("./lib/harness");

module.exports = async (check) => {
  const h = await start();
  try {
    await h.turnOn();
    await h.clickRollover("STRY0000001");
    await h.until(() => h.log.copies.length === 1 && h.ref(), 10000, "side by side");
    const copy = h.log.copies[0];
    await h.wait(1200);
    await h.main().fill("[id='rm_story.story_points']", "6");
    await h.main().evaluate(() => { g_form.setValue("theme", "T2", "Ops Improvements"); g_form.setValue("product", "P9", "Other"); });
    await h.until(() => h.ref().evaluate(() => g_form.getValue("theme") === "T2"), 4000, "theme filled on original");
    check("original's empty Theme filled from the copy", true);
    check("original's existing Product not overwritten", await h.ref().evaluate(() => g_form.getValue("product") === "P1"));

    await h.main().click("#sysverb_update");
    await h.until(() => h.main() && h.main().url().endsWith("/story/STRY0000001"), 6000, "original reopened");
    await h.until(() => h.main().evaluate(() => g_form.getValue("sprint") === "S2"), 6000, "sprint on reopened original");
    const v = await h.main().evaluate(() => ({ pts: g_form.getValue("story_points"), theme: g_form.getValue("theme"), product: g_form.getValue("product") }));
    check("reopened original: next sprint, copy's points, Theme filled, Product kept", v.pts === "6" && v.theme === "T2" && v.product === "P1", v);
    check("copy shown on the left for reference", await h.board().evaluate(() => /COPY/.test(document.getElementById("sn-spm-ref-popup")?.innerText || "")));

    await h.until(() => h.main().evaluate(() => !!document.getElementById("rm_story.work_notes")), 4000, "work notes");
    await h.main().click("#sysverb_update");
    await h.until(() => h.db.STRY0000001.sprint === "S2", 6000, "original saved");
    check("original saved with next sprint, points and Theme", h.db.STRY0000001.pts === "6" && h.db.STRY0000001.theme === "T2", h.db.STRY0000001);
    check("nothing added to the original's Work notes by the script", !(h.db.STRY0000001.notes || []).some((n) => n.includes("[Sprint Plan Mode")), h.db.STRY0000001.notes);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
