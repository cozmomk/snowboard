// A board nobody touches is left alone; a change on it, in the settings or from ServiceNow still
// shows at once. A pass over the cards starts with a walk through the page's text, so walks are counted.
const { start } = require("./lib/harness");

module.exports = async (check) => {
  const h = await start({ settings: { cardStyle: "metric" } });
  try {
    const b = h.board();
    const total = () => b.evaluate(() => { const t = document.querySelector(".spm-total-cell"); return t ? t.textContent : null; });
    await h.until(() => b.evaluate(() => !!document.querySelector(".spm-rail") && !!document.querySelector(".spm-sk-noteq")), 8000, "cards");
    await h.wait(3000);
    await b.evaluate(() => {
      window.walks = 0;
      const real = document.createTreeWalker.bind(document);
      document.createTreeWalker = (...a) => { window.walks++; return real(...a); };
    });
    const walks = async (ms) => { const from = await b.evaluate(() => window.walks); await h.wait(ms); return (await b.evaluate(() => window.walks)) - from; };
    const idle = await walks(10000);
    check("untouched for 10 s: the cards are gone over 2 to 5 times, not 20", idle >= 1 && idle <= 5, idle);

    // The stories are read again every 20 s: the same answer draws nothing extra, a different one shows at once
    let reads = 0;
    h.page.on("response", (r) => { if (r.url().includes("numberIN")) reads++; });
    await h.until(() => reads > 0, 25000, "read again");
    await h.wait(700);
    const quiet = await walks(3000);
    check("read again with the same answer: no extra pass", quiet <= 1, quiet);
    const total0 = await total();
    h.db.STRY0000001.pts = "8"; reads = 0;
    await h.until(() => reads > 0, 25000, "read once more");
    await h.until(async () => (await total()) !== total0, 1000, "new points").catch(() => {});
    check("a teammate's change shows within a second of being read", (await total()) !== total0, await total());

    const before = await total();
    await b.evaluate(() => document.getElementById("STRY0000001_id").classList.add("ng-hide"));   // the board's own filter
    await h.until(async () => (await total()) !== before, 1500, "total").catch(() => {});
    check("a card filtered out: the total follows within 1.5 s", (await total()) !== before, { before, now: await total() });
    await b.evaluate(() => document.getElementById("STRY0000001_id").classList.remove("ng-hide"));
    await h.until(async () => (await total()) === before, 1500, "total back").catch(() => {});
    check("…and back", (await total()) === before);

    await b.evaluate(() => document.querySelector("#STRY0000001_id .spm-rail").remove());
    await h.until(() => b.evaluate(() => !!document.querySelector("#STRY0000001_id .spm-rail")), 1500, "rail").catch(() => {});
    check("a card redrawn by ServiceNow gets its points back within 1.5 s", await b.evaluate(() => !!document.querySelector("#STRY0000001_id .spm-rail")));

    await h.page.evaluate(() => localStorage.setItem("sn_spm_settings", JSON.stringify({ cardStyle: "none" })));
    await h.until(() => b.evaluate(() => !document.querySelector(".spm-rail")), 1500, "style").catch(() => {});
    check("a setting changed in another frame shows within 1.5 s", await b.evaluate(() => !document.querySelector(".spm-rail")));

    await b.evaluate(() => Object.defineProperty(document, "hidden", { configurable: true, value: true }));
    await h.wait(300);
    check("in a hidden tab, untouched: nothing", (await walks(6000)) === 0);
    const hidden = await b.evaluate(() => window.walks);
    await b.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event("visibilitychange")); });
    await h.wait(400);
    check("back in view: gone over at once", (await b.evaluate(() => window.walks)) > hidden);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
