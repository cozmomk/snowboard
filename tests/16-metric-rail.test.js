// Card style "Metric rail": the points in their own right-hand column (big number, PTS, sprint-share
// bar), the rest of the card as in the quiet style, no footer points or left-edge meter, and the
// number still editable by double-click. Plus the Card style setting: three choices in ⚙, applied
// live, and older saved settings ("Sketch card layout" on) carried over as Quiet.
const { start } = require("./lib/harness");

module.exports = async (check) => {
  const h = await start({ settings: { cardStyle: "metric" } });
  try {
    const b = h.board();
    await h.until(() => b.evaluate(() => !!document.querySelector("[id='STRY0000001_id'] > .spm-rail .spm-n")), 8000, "rail");
    await h.wait(500);
    const m = await b.evaluate(() => {
      const c = document.getElementById("STRY0000001_id"), kr = c.getBoundingClientRect(), rail = c.querySelector(":scope > .spm-rail"), rr = rail.getBoundingClientRect();
      const title = c.querySelector(".sn-card-component_headline").getBoundingClientRect(), foot = c.querySelector(".vtb-card-component-meta-wrapper").getBoundingClientRect();
      const vis = (e) => !!e && e.offsetParent !== null && getComputedStyle(e).display !== "none";
      return { num: rail.querySelector(".spm-n").textContent, unit: rail.querySelector(".spm-u").textContent.trim(), share: rail.dataset.share,
        bar: rail.querySelector(".spm-rail-bar").firstChild.style.width, big: parseFloat(getComputedStyle(rail.querySelector(".spm-n")).fontSize) > parseFloat(getComputedStyle(c).fontSize) * 1.3,
        right: Math.abs(rr.right - kr.right) < 1 && Math.abs(rr.top - kr.top) < 1 && Math.abs(rr.bottom - kr.bottom) < 1,
        clear: title.right <= rr.left + 0.5 && foot.right <= rr.left + 0.5,
        footPts: vis(c.querySelector(".spm-sk-foot .spm-sk-pts")), meter: vis(c.querySelector(":scope > .spm-sk-meter")),
        quietBits: !!c.querySelector(".spm-sk-top .spm-sk-num") && vis(c.querySelector(".spm-sk-prog")) && vis(c.querySelector(".spm-sk-projicon")) };
    });
    check("points in a right-hand column: big number over PTS, full height of the card", m.num === "5" && m.unit === "pts" && m.big && m.right, m);
    check("sprint-share bar under the number (5 of 80 points)", m.share === "6.3" && m.bar === "6.25%", m);
    check("title and footer stay clear of the column", m.clear, m);
    check("no points in the footer and no left-edge meter; the rest as in the quiet style", !m.footPts && !m.meter && m.quietBits, m);
    const miss = await b.evaluate(() => { const vis = (e) => !!e && e.offsetParent !== null && getComputedStyle(e).display !== "none";
      const r = (n) => { const c = document.getElementById(n + "_id"), m = c.querySelector(".spm-rail-miss"), bar = c.querySelector(".spm-rail-bar");
        return { tags: [...m.children].map((x) => x.textContent).join(""), tip: m.title, below: !m.children.length || m.getBoundingClientRect().top >= bar.getBoundingClientRect().bottom,
          inRail: c.querySelector(".spm-rail").contains(m), text: vis(c.querySelector(".spm-sk-misstext")) }; };
      return { s1: r("STRY0000001"), s2: r("STRY0000002") }; });
    check("missing fields as small letter tags in the column, under the bar; no text in the footer",
      miss.s1.tags === "T" && miss.s2.tags === "EP" && miss.s2.below && miss.s2.inRail && !miss.s1.text && !miss.s2.text && /Missing Enhancement, Product/.test(miss.s2.tip), miss);
    const one = await b.evaluate(() => document.querySelectorAll("[id='STRY0000001_id'] .spm-rail").length);
    await h.wait(1500);
    check("one column per card, stable over time", one === 1 && (await b.evaluate(() => document.querySelectorAll("[id='STRY0000001_id'] .spm-rail").length)) === 1);
    await b.dblclick("[id='STRY0000001_id'] .spm-rail .spm-rail-pts");
    await b.fill("[id='STRY0000001_id'] .spm-rail input", "8");
    await b.press("[id='STRY0000001_id'] .spm-rail input", "Enter");
    await h.until(() => h.log.patches.some((p) => p.n === "STRY0000001"), 4000, "saved");
    await h.wait(700);
    check("double-click the number to edit: saved, shown, and the card didn't open", h.db.STRY0000001.pts === "8" &&
      (await b.evaluate(() => document.querySelector("[id='STRY0000001_id'] .spm-rail .spm-n")?.textContent)) === "8" &&
      (await b.evaluate(() => window.quickViews === 0 && window.formsOpened === 0)), h.log.patches);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }

  // ⚙: three choices, applied live
  const h2 = await start();
  try {
    await h2.until(() => h2.page.evaluate(() => !!document.getElementById("sn-spm-gear")), 5000, "gear");
    await h2.page.click("#sn-spm-gear");
    const opts = await h2.page.evaluate(() => [...document.querySelectorAll("#sn-spm-settings [data-key='cardStyle'] input[type=radio]")].map((r) => `${r.value}${r.checked ? "*" : ""}`));
    check("Card style offers Board default (selected), Quiet, Metric rail and Circles", opts.join() === "none*,quiet,metric,circles", opts);
    await h2.page.click("#sn-spm-settings [data-key='cardStyle'] .spm-style-opt:has(input[value='metric'])");
    await h2.until(() => h2.board().evaluate(() => !!document.querySelector(".spm-rail")), 4000, "metric applied");
    await h2.page.click("#sn-spm-settings [data-key='cardStyle'] .spm-style-opt:has(input[value='quiet'])");
    await h2.until(() => h2.board().evaluate(() => !document.querySelector(".spm-rail") && !!document.querySelector("li.spm-quiet")), 4000, "quiet applied");
    await h2.page.click("#sn-spm-settings [data-key='cardStyle'] .spm-style-opt:has(input[value='none'])");
    await h2.until(() => h2.board().evaluate(() => !document.querySelector("li.spm-sketch, .spm-rail, .spm-sk-top")), 4000, "none applied");
    check("switching between the three styles applies right away, and Board default removes it all", true);
  } finally { await h2.close(); }

  // Saved before v3.19.0 with "Sketch card layout" on: carried over as Quiet
  const h3 = await start({ settings: { sketchCards: true } });
  try {
    await h3.until(() => h3.board().evaluate(() => !!document.querySelector("li.spm-quiet")), 6000, "migrated");
    await h3.page.click("#sn-spm-gear");
    const sel = await h3.page.evaluate(() => document.querySelector("#sn-spm-settings [data-key='cardStyle'] input:checked")?.value);
    check("older saved setting (sketch layout on) becomes Card style: Quiet", sel === "quiet", sel);
  } finally { await h3.close(); }
};
