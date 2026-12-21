// Quiet style: clicking the checklist opens its drawer on the card (not the board's card view);
// the note line opens the story form (to write a note); double-clicking the points still edits them
// without opening the card; hovering shows exactly one tooltip at a time (no native title alongside).
const { start } = require("./lib/harness");

module.exports = async (check) => {
  const h = await start({ settings: { cardStyle: "quiet" } });
  try {
    const b = h.board();
    await h.until(() => b.evaluate(() => { const a = document.querySelector("[id='STRY0000001_id'] .spm-sk-noterow"), p = document.querySelector("[id='STRY0000001_id'] .spm-sk-prog");
      return a && a.offsetParent !== null && p && p.offsetParent !== null; }), 8000, "footer");
    await h.wait(400);
    const titles = await b.evaluate(() => [...document.querySelectorAll("[id='STRY0000001_id'] :is(.spm-sk-prog, .spm-sk-noterow, .spm-sk-check)[title], [id='STRY0000001_id'] :is(.spm-sk-prog, .spm-sk-noterow) [title]")].map((e) => e.className));
    check("no native title tooltips on the checklist or the note line (they doubled up with the script's own)", titles.length === 0, titles);

    await b.hover("[id='STRY0000001_id'] .spm-sk-noterow");
    await h.until(() => b.evaluate(() => document.querySelectorAll(".spm-note-tip").length === 1), 3000, "note tip");
    await b.hover("[id='STRY0000001_id'] .spm-sk-prog");
    await h.wait(300);
    const tips = await b.evaluate(() => [...document.querySelectorAll(".spm-note-tip")].map((t) => t.textContent));
    check("moving from the note line to the checklist leaves exactly one tooltip: the checklist's", tips.length === 1 && /Checklist: 1 of 3 done/.test(tips[0]) && /Review with the team/.test(tips[0]), tips);

    const views = () => b.evaluate(() => ({ quick: window.quickViews, forms: window.formsOpened, tips: document.querySelectorAll(".spm-note-tip").length }));
    await b.click("[id='STRY0000001_id'] .spm-sk-prog");
    const v1 = await views();
    const drawer = await b.evaluate(() => !!document.querySelector("[id='STRY0000001_id'] .spm-sk-ckdrawer"));
    check("clicking the checklist opens its drawer on the card (not the card view), and closes the tooltip", drawer && v1.quick === 0 && v1.forms === 0 && v1.tips === 0, { v1, drawer });
    await b.click("[id='STRY0000001_id'] .spm-sk-prog");
    await h.wait(200);
    await b.dblclick("[id='STRY0000001_id'] .spm-sk-pts");
    await h.wait(200);
    const v3 = await b.evaluate(() => ({ quick: window.quickViews, editing: !!document.querySelector("[id='STRY0000001_id'] input") }));
    check("double-clicking the points still edits them, without opening the card", v3.quick === 0 && v3.editing, v3);
    await b.press("[id='STRY0000001_id'] input", "Escape");
    await h.wait(200);
    await b.click("[id='STRY0000001_id'] .spm-sk-noterow");
    await h.until(() => b.evaluate(() => window.quickViews === 1), 4000, "card view");
    const v2 = await views();
    check("clicking the note line opens the story in the card view (to write a note there), not the form", v2.quick === 1 && v2.forms === 0 && v2.tips === 0, v2);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
