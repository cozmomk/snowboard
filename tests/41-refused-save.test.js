// ServiceNow can refuse a Save or Update (a mandatory field is empty, or a script on the form says
// no) and leave the page as it is. The rollover must not count that as done. Also: the closed copy
// isn't called the original, and "not needed" on the original holds for its copy.
const { start } = require("./lib/harness");

// The live form refuses before anything is sent; g_form.getMissingFields names the empty fields
const refuse = (frame, button, fields) => frame.evaluate(([id, list]) => {
  const b = document.getElementById(id);
  b.dataset.real = "1"; window.realSave = window.realSave || {}; window.realSave[id] = b.onclick;
  b.onclick = () => {};
  g_form.getMissingFields = () => list;
}, [button, fields]);
const allow = (frame, button) => frame.evaluate((id) => { document.getElementById(id).onclick = window.realSave[id]; g_form.getMissingFields = () => []; }, button);

module.exports = async (check) => {
  const h = await start();
  const wf = () => h.page.evaluate(() => JSON.parse(sessionStorage.getItem("sn_spm_workflow")));
  const banner = () => h.page.evaluate(() => document.getElementById("sn-spm-banner").innerText);
  try {
    await h.page.evaluate(() => localStorage.setItem("sn_spm_dismissed", JSON.stringify({ "STRY0000001:theme": Date.now() })));
    await h.turnOn();
    await h.clickRollover("STRY0000001");
    await h.until(() => h.log.copies.length === 1 && h.ref(), 10000, "side by side");
    const copy = h.log.copies[0];
    await h.until(() => h.ref().evaluate(() => g_form.getValue("sprint") === "S2"), 6000, "next sprint");
    await h.wait(1200);
    check("not needed on the original: the copy isn't flagged either", !(await h.page.$("#sn-spm-missing")));

    await refuse(h.ref(), "sysverb_update_and_stay", ["description"]);
    await h.ref().click("#sysverb_update_and_stay");
    await h.wait(2200);
    check("original's Save refused: not counted, and it says why", !(await wf()).origDone && !(await wf()).origSaving && /STRY0000001 was not saved: ServiceNow needs Description/.test(await banner()), await banner());
    await allow(h.ref(), "sysverb_update_and_stay");
    await h.ref().click("#sysverb_update_and_stay");
    await h.until(async () => (await wf()).origDone, 6000, "original saved");
    check("saved on the second try: counted", h.db.STRY0000001.sprint === "S2");
    await h.wait(1200);

    const shown = (f) => h.main().evaluate((x) => document.getElementById(`element.rm_story.${x}`).offsetParent !== null, f);
    check("condensed form: Acceptance criteria hidden while it isn't needed", !(await shown("acceptance_criteria")));
    await refuse(h.main(), "sysverb_update", ["acceptance_criteria"]);
    await h.wait(1200);
    check("mandatory: shown in the condensed form, before any Update", await shown("acceptance_criteria"));
    await h.main().click("#sysverb_update");
    await h.wait(2200);
    let hist = await h.history();
    check("copy's Update refused: the rollover isn't done", (await wf()).step === "COPY_OPEN" && !hist.some((m) => /saved and closed|Rollover of .* done/.test(m)), hist);
    check("the side by side stays, and it says why", !!h.ref() && new RegExp(`⚠ ${copy} was not saved`).test(await banner()), await banner());

    // Refused by a script on the form: nothing is reported missing, the form is simply used again
    await h.main().evaluate(() => { g_form.getMissingFields = () => []; });
    await h.main().click("#sysverb_update");
    await h.main().fill("[id='rm_story.story_points']", "4");
    await h.board().evaluate(() => document.querySelector(".modal").remove());
    await h.wait(800);
    check("refused without a reason, then closed: still not done", (await wf()).step === "COPY_OPEN" && !(await h.history()).some((m) => /Rollover of .* done/.test(m)));

    // Another story opened now is not the copy
    await h.board().click("[id='STRY0000002_id'] a.open-record-button");
    await h.until(() => h.main() && h.main().evaluate(() => !!document.getElementById("sn-spm-card")), 8000, "other story");
    check("another story isn't taken for the copy: its State is left alone", await h.main().evaluate(() => g_form.getValue("state") === "1") && (await wf()).step === "IDLE");
    await h.board().evaluate(() => document.querySelector(".modal").remove());

    // A closed story, as ServiceNow leaves the copy open after its Update
    await h.page.evaluate(() => sessionStorage.setItem("sn_spm_done", JSON.stringify({ copy: "STRY0000003", orig: "STRY0000001" })));
    await h.board().click("[id='STRY0000003_id'] a.open-record-button");
    await h.until(() => h.main() && h.main().evaluate(() => !!document.getElementById("sn-spm-card")), 8000, "closed story");
    const head = await h.main().evaluate(() => document.getElementById("sn-spm-card").innerText);
    check("a closed story is labelled closed, not original", /CLOSED/i.test(head) && !/ORIGINAL|Work planned/i.test(head), head);
    check("and the next step is the next story", /STRY0000003 is closed and STRY0000001 is in the next sprint/.test(await banner()), await banner());
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
