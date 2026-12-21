// Sketch layout labels: the board's label dots become tabs hanging from the card's top edge, in each
// label's colour with its name (readable text colour), above the title; cards without labels get none.
// The card's own overflow is never changed (v3.14.0 set it to visible, which collapsed the cards).
const { start } = require("./lib/harness");

module.exports = async (check) => {
  const h = await start({ settings: { sketchCards: true, quietCards: false } });
  try {
    const b = h.board();
    await h.until(() => b.evaluate(() => document.querySelectorAll("[id='STRY0000003_id'] .spm-sk-tab").length === 2), 8000, "tabs");
    const t = await b.evaluate(() => {
      const k = document.getElementById("STRY0000003_id"), above = document.getElementById("STRY0000002_id");
      const kr = k.getBoundingClientRect(), ar = above.getBoundingClientRect();
      const tabs = [...k.querySelectorAll(".spm-sk-tab")].map((x) => { const r = x.getBoundingClientRect(), cs = getComputedStyle(x);
        return { text: x.textContent, tip: x.title, bg: cs.backgroundColor, ink: cs.color, top: r.top, bottom: r.bottom, left: r.left }; });
      const title = k.querySelector(".vtb-card-header-wrapper").getBoundingClientRect();
      return { tabs, cardTop: kr.top, cardLeft: kr.left, aboveBottom: ar.bottom, titleTop: title.top,
        dotsHidden: getComputedStyle(k.querySelector(".sn-card-component_labels")).display === "none",
        none: !document.querySelector("[id='STRY0000001_id'] .spm-sk-tabs") && !document.querySelector("[id='STRY0000002_id'] .spm-sk-tabs") };
    });
    check("each label is a tab with its name, in the label's colour", t.tabs.map((x) => x.text).join("|") === "Urgent|Ops review" &&
      t.tabs[0].bg === "rgb(39, 142, 252)" && t.tabs[1].bg === "rgb(113, 226, 121)" && t.tabs[1].tip === "Ops review", t.tabs);
    check("tab text readable: white on the blue, dark on the light green", t.tabs[0].ink === "rgb(255, 255, 255)" && t.tabs[1].ink !== "rgb(255, 255, 255)", t.tabs);
    check("tabs hang from the card's top edge, from its left", t.tabs.every((x) => Math.abs(x.top - t.cardTop) <= 1.5 && x.left >= t.cardLeft), t);
    check("tabs stay inside the card, above the title, clear of the card above", t.tabs.every((x) => x.top >= t.aboveBottom && x.bottom <= t.titleTop + 0.5), t);
    check("the board's label dots are hidden; no tabs on cards without labels", t.dotsHidden && t.none, t);
    await h.page.evaluate(() => localStorage.setItem("sn_spm_settings", JSON.stringify({ sketchCards: false, quietCards: false })));
    await h.wait(1200);
    const off = await b.evaluate(() => ({ tabs: document.querySelectorAll(".spm-sk-tabs").length,
      dots: getComputedStyle(document.querySelector("[id='STRY0000003_id'] .sn-card-component_labels")).display !== "none",
      margin: document.querySelectorAll(".spm-sk-tabbed").length }));
    check("switching the layout off brings back the board's own label dots", off.tabs === 0 && off.dots && off.margin === 0, off);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
