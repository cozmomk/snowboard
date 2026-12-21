// Safety: with the mode on, opening a story must never create a copy by itself
// (the v2.1 copy loop), and a copied story must not be copied again without confirmation.
const { start } = require("./lib/harness");

module.exports = async (check) => {
  const h = await start();
  try {
    await h.turnOn();
    await h.board().evaluate(() => openStory("STRY0000001"));
    await h.until(() => h.main(), 5000, "story form");
    await h.wait(6000);
    check("opening a story with the mode on creates no copy", h.log.copies.length === 0, h.log.copies);
    const next = await h.page.evaluate(() => document.getElementById("sn-spm-banner")?.innerText || "");
    check("status box asks the user to click Copy Story", /click the yellow Copy Story/.test(next), next);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
