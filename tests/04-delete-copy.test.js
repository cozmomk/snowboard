// Deleting the copy closes ServiceNow's popup layer; the original must stay open on its own,
// and become copyable again. Cancelling the delete must change nothing.
const { start } = require("./lib/harness");

module.exports = async (check) => {
  const h = await start();
  let answer = false;
  h.page.on("dialog", (d) => (answer ? d.accept() : d.dismiss()));
  try {
    await h.turnOn();
    await h.clickRollover("STRY0000001");
    await h.until(() => h.log.copies.length === 1 && h.ref(), 10000, "side by side");
    const copy = h.log.copies[0];
    await h.wait(1200);

    answer = false;
    await h.main().click("#sysverb_delete");
    await h.wait(2500);
    check("cancelled delete: still side by side, nothing deleted", !!h.ref() && !h.db[copy].deleted);

    answer = true;
    await h.main().click("#sysverb_delete");
    await h.until(() => h.board().evaluate(() => !!document.getElementById("sn-spm-solo-popup")), 10000, "original kept open");
    check("copy deleted", h.db[copy].deleted === true);
    const label = await h.board().evaluate(() => document.querySelector("#sn-spm-solo-popup .spm-head").innerText);
    check("original reopened on its own, labelled", /ORIGINAL/.test(label) && /STRY0000001/.test(label), label);
    const guard = await h.page.evaluate(() => JSON.parse(localStorage.getItem("sn_spm_copied") || "{}"));
    check("copy guard cleared, so it can be copied again", !guard.STRY0000001, guard);
    await h.board().click("#sn-spm-solo-popup >> text=✕ Close");
    check("✕ Close removes it", await h.board().evaluate(() => !document.getElementById("sn-spm-solo-popup")));
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
