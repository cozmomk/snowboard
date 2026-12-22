// F10: if ServiceNow's board markup changes (simulated here by removing the card footer section),
// the script warns once in the console and skips that part instead of misplacing it. Removing the
// swimlanes is not a change worth warning about: boards without swimlanes get column totals.
const { start } = require("./lib/harness");

module.exports = async (check) => {
  const h = await start({ settings: { sketchCards: true } });
  try {
    const b = h.board();
    await h.until(() => b.evaluate(() => !!document.querySelector(".spm-card-tools, .spm-rail, .spm-sk-foot")), 8000, "badges");
    await b.evaluate(() => {
      document.querySelectorAll(".vtb-card-component-meta-wrapper").forEach((m) => m.classList.remove("vtb-card-component-meta-wrapper"));
      document.querySelectorAll("li.swim-lane-li").forEach((s) => s.classList.replace("swim-lane-li", "swim-lane-renamed"));
    });
    await h.wait(2000);
    const footer = h.log.warnings.filter((w) => w.includes("Card footer"));
    const totals = h.log.warnings.filter((w) => w.includes("Swimlanes"));
    check("one warning for the missing card footer section", footer.length === 1, h.log.warnings);
    // Since v3.19.1 a board without swimlanes is a normal case (the Agile board), not a warning
    check("no swimlanes: no warning, and the column totals are still shown", totals.length === 0 &&
      (await b.evaluate(() => document.querySelectorAll(".spm-total-col").length)) === 2, h.log.warnings);
    check("warnings name the version and how to switch the part off", footer[0] && /v\d+\.\d+\.\d+/.test(footer[0]) && /⚙/.test(footer[0]), footer[0]);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
