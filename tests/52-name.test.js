// The script shows as SNOWboard (v3.78.0), while everything that existing installs rely on keeps its
// old name: the userscript's identity (@name + @namespace), its update link and the saved settings.
const fs = require("fs");
const path = require("path");
const { start } = require("./lib/harness");

module.exports = async (check) => {
  const header = fs.readFileSync(path.join(__dirname, "..", "sprint-plan-mode.user.js"), "utf8").split("==/UserScript==")[0];
  const meta = (key) => (header.match(new RegExp(`^// @${key}\\s+(.+)$`, "m")) || [])[1];
  check("userscript managers show SNOWboard", meta("name:en") === "SNOWboard", meta("name:en"));
  check("the identity of existing installs is unchanged", meta("name") === "ServiceNow Sprint Plan Mode" && meta("namespace") === "https://github.com/cozmomk/playground", [meta("name"), meta("namespace")]);
  check("the update link is unchanged", /\/main\/servicenow-sprint-plan-mode\/sprint-plan-mode\.user\.js$/.test(meta("updateURL")) && meta("updateURL") === meta("downloadURL"), meta("updateURL"));

  const h = await start();
  try {
    await h.until(() => h.page.evaluate(() => !!document.getElementById("sn-spm-gear")), 5000, "gear");
    const button = await h.page.evaluate(() => document.getElementById("sn-spm-toggle-v2").textContent);
    check("the mode button says Sprint planning", /Sprint planning: (ON|OFF)$/.test(button), button);
    await h.page.click("#sn-spm-gear");
    await h.until(() => h.page.evaluate(() => !!document.getElementById("sn-spm-settings")), 3000, "panel");
    const panel = await h.page.evaluate(() => document.querySelector("#sn-spm-settings b").textContent);
    check("the ⚙ panel is headed SNOWboard", panel === "SNOWboard", panel);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
