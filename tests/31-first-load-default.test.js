// First load (nothing saved in the browser yet): cards use Metric rail. Someone who already has
// saved settings keeps the style they had (here: none saved for the style, so the board default),
// so an update never restyles an existing board. Choosing a style in ⚙ is saved as before.
const { start } = require("./lib/harness");

const style = (b) => b.evaluate(() => { const c = document.getElementById("STRY0000001_id");
  return c.classList.contains("spm-rail-on") ? "metric" : c.classList.contains("spm-quiet") ? "quiet" : c.classList.contains("spm-sketch") ? "sketch" : "none"; });

module.exports = async (check) => {
  const h = await start({ settings: null });
  try {
    const b = h.board();
    await h.until(async () => (await style(b)) === "metric", 8000, "metric").catch(() => {});
    check("first load: Metric rail", (await style(b)) === "metric", await style(b));
    check("nothing is saved until you change a setting", await h.page.evaluate(() => localStorage.getItem("sn_spm_settings") === null));
    await h.page.click("#sn-spm-gear");
    const picked = await h.page.evaluate(() => { const r = [...document.querySelectorAll("#sn-spm-settings input[type=radio]")].find((x) => x.checked); return r && r.value; });
    check("⚙ shows Metric rail as the chosen style", picked === "metric", picked);
    await h.page.click("#sn-spm-settings [data-key='wrapTitle']");
    const saved = await h.page.evaluate(() => JSON.parse(localStorage.getItem("sn_spm_settings") || "{}"));
    check("changing any setting keeps Metric rail saved with it", saved.cardStyle === "metric" && saved.wrapTitle === true, saved);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }

  const h2 = await start({ settings: { points: true } });
  try {
    const b = h2.board();
    await h2.until(() => b.evaluate(() => !!document.querySelector("[id='STRY0000001_id'] .spm-card-tools, [id='STRY0000001_id'] .spm-roll")), 8000, "ready").catch(() => {});
    await h2.wait(500);
    check("someone with saved settings keeps their style (board default here)", (await style(b)) === "none", await style(b));
  } finally { await h2.close(); }
};
