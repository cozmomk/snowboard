// Safety: with the mode on, opening a story or clicking ServiceNow's own Copy Story leaves everything to
// the user: no copy is made by the script (the v2.1 copy loop), and nothing on the form is filled in.
const { start } = require("./lib/harness");

module.exports = async (check) => {
  const h = await start();
  try {
    await h.turnOn();
    await h.board().evaluate(() => openStory("STRY0000001"));
    await h.until(() => h.main() && h.main().evaluate(() => !!document.getElementById("sn-spm-card")), 5000, "story form");
    await h.wait(4000);
    check("opening a story with the mode on creates no copy", h.log.copies.length === 0, h.log.copies);
    const next = await h.page.evaluate(() => document.getElementById("sn-spm-banner")?.innerText || "");
    check("the status box points to ⇥", /click ⇥ on its card/.test(next), next);

    const shown = (f) => h.main().evaluate((x) => document.getElementById(`element.rm_story.${x}`).offsetParent !== null, f);
    check("condensed form: Acceptance criteria hidden while it isn't needed", !(await shown("acceptance_criteria")));
    await h.main().evaluate(() => { g_form.getMissingFields = () => ["acceptance_criteria"]; });
    await h.until(() => shown("acceptance_criteria"), 4000, "the field").catch(() => {});
    check("mandatory: shown in the condensed form", await shown("acceptance_criteria"));

    await h.main().evaluate(() => [...document.querySelectorAll("a")].find((a) => a.textContent === "Copy Story").click());
    await h.until(() => h.log.copies.length === 1, 5000, "ServiceNow's copy");
    await h.until(() => h.main().evaluate((n) => (document.getElementById("sn-spm-card")?.innerText || "").includes(n), h.log.copies[0]), 6000, "the copy");
    await h.wait(1500);
    const copy = await h.main().evaluate(() => ({ state: g_form.getValue("state"), sprint: g_form.getValue("sprint") }));
    check("ServiceNow's own Copy Story opens the copy as ServiceNow makes it", copy.state !== "3" && copy.sprint === "S1", copy);
    check("one popup, one copy, nothing saved", h.log.copies.length === 1 && !h.log.patches.length && await h.board().evaluate(() => document.querySelectorAll("iframe").length === 1), h.log);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
