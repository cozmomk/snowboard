// Everything the script draws uses the card view's type scale (11, 13, 14, 20px) and the board's
// font, in each card style; and the story view fits the fixed-height dialog the live board uses.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");

const offScale = (root) => {
  const bad = new Set();
  for (const r of document.querySelectorAll(root)) for (const e of [r, ...r.querySelectorAll("*")]) {
    if (!e.getClientRects().length || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const cs = getComputedStyle(e), fs = parseFloat(cs.fontSize);
    if (![11, 13, 14, 20].includes(fs)) bad.add(`${e.className || e.tagName}:${fs}`);
  }
  return [...bad];
};

module.exports = async (check) => {
  for (const cardStyle of ["quiet", "metric", "none"]) {
    const h = await start({ settings: { cardStyle } });
    try {
      const b = h.board();
      await h.until(() => b.evaluate(() => !!document.querySelector(".spm-pts") && !!document.querySelector(".spm-total")), 8000, "cards and totals");
      await h.wait(800);
      const bad = await b.evaluate(offScale, ".spm-sk-top, .spm-sk-foot, .spm-rail, .spm-sk-notebox, .spm-card-tools, .spm-card-sub, .spm-total, .spm-sprint-total");
      check(`${cardStyle}: card and total text only at 11, 13, 14 or 20px`, bad.length === 0, bad);
      if (cardStyle !== "metric") continue;
      await h.page.click("#sn-spm-gear");
      for (const tab of ["cards", "totals", "view", "rollover"]) {
        await h.page.click(`#sn-spm-settings [data-tab="${tab}"].spm-tab`);
        const s = await h.page.evaluate(offScale, "#sn-spm-settings");
        check(`settings, ${tab}: text on the scale`, s.length === 0, s);
      }
      const fonts = await h.page.evaluate(() => [getComputedStyle(document.querySelector(".spm-tab")).fontFamily, getComputedStyle(document.querySelector("#sn-spm-settings")).fontFamily]);
      check("settings tabs use the panel's font", fonts[0] === fonts[1], fonts);
      await h.page.hover("#sn-spm-settings .spm-info");
      const tip = await h.page.evaluate(offScale, ".spm-note-tip");
      check("tooltip text on the scale", tip.length === 0 && await h.page.evaluate(() => !!document.querySelector(".spm-note-tip")), tip);
    } finally { await h.close(); }
  }

  const db = seedDb();
  db.STRY0000001.state = "2"; db.STRY0000001.ac = "Floor plans imported";
  const h = await start({ seed: db, settings: { cardStyle: "quiet" } });
  try {
    const b = h.board();
    // as on the live board: a dialog of fixed height that clips, a body sized for the board's own
    // header, columns that scroll, and Bootstrap's clearfix on the note box
    await b.addStyleTag({ content: `.vtb-card-details.modal-dialog{height:500px;overflow:hidden}.vtb-card-details .modal-body{height:453px}
      .vtb-card-details :is(.sn-stream-wrapper,.sn-aside-wrapper){overflow:auto}.comment-box::before,.comment-box::after{content:" ";display:table}` });
    await h.until(() => b.evaluate(() => !!document.querySelector("[id='STRY0000001_id'] .spm-sk-num")), 8000, "card");
    await b.evaluate(() => { window.cardDetailsOn = true; });
    await b.click("[id='STRY0000001_id'] .spm-sk-num");
    await h.until(() => b.evaluate(() => document.querySelectorAll(".spm-uv-panels .spm-uv-grp").length >= 3), 6000, "view");
    await b.click(".spm-cv-tab[data-k='notes']");
    await h.wait(600);
    const fit = await b.evaluate(() => {
      const q = (s) => document.querySelector(`.vtb-card-details-modal ${s}`), dlg = q(".modal-dialog"), end = dlg.getBoundingClientRect().bottom;
      return { over: dlg.scrollHeight - dlg.clientHeight, side: q(".sn-aside-wrapper").getBoundingClientRect().bottom - end, main: q(".sn-stream-wrapper").getBoundingClientRect().bottom - end,
        box: Math.round(q(".sn-stream-textarea-container").getBoundingClientRect().left), tab: Math.round(q(".spm-cv-tab").getBoundingClientRect().left) };
    });
    check("story view: both columns end inside the dialog, nothing clipped", fit.over <= 0 && fit.side <= 0 && fit.main <= 0, fit);
    check("story view: the note box starts at the tabs' left edge", Math.abs(fit.box - fit.tab) <= 1, fit);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
