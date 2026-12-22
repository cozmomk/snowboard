// Notes whose header carries a bracket inside ("(Work notes (Internal Only))", as on the live
// instance) show the note, not the header; the note tooltip isn't repeated on the line. ⚙ > Cards >
// Text: "Wrap long titles" and "Wrap the note" (up to three lines), both off by default.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");

module.exports = async (check) => {
  const db = seedDb();
  db.STRY0000001.state = "2";
  db.STRY0000001.sd = "A deliberately long story title that cannot possibly fit on a single line of a board card";
  db.STRY0000001.journal = { count: 1, daysAgo: 3, text: "Requested a quote for the renewal from the vendor, and asked legal to review the terms before we sign anything" };
  const h = await start({ seed: db, settings: { cardStyle: "quiet" } });
  const card = "[id='STRY0000001_id']";
  const measure = () => h.board().evaluate((sel) => {
    const c = document.querySelector(sel), t = c.querySelector(".sn-card-component_headline"), n = c.querySelector(".spm-sk-notetext");
    const lines = (e) => { const cs = getComputedStyle(e), lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2; return Math.round(e.getBoundingClientRect().height / lh); };
    return { note: n.textContent, titleCut: t.scrollWidth > t.clientWidth + 1, titleLines: lines(t), noteLines: lines(n), noteCut: n.scrollWidth > n.clientWidth + 1 || n.scrollHeight > n.clientHeight + 1,
      who: (() => { const w = c.querySelector(".spm-sk-notewho"), wr = w.getBoundingClientRect(), nr = n.getBoundingClientRect();
        return { text: w.textContent, shown: wr.width > 4 && wr.right <= nr.right + 1 && wr.bottom <= nr.bottom + 1 }; })() };
  }, card);
  try {
    const b = h.board();
    await h.until(async () => /Requested a quote/.test((await measure()).note), 8000, "note line");
    const one = await measure();
    check("a header with a bracket inside is parsed: the line shows the note, not the date and name", /^“Requested a quote/.test(one.note) && !/Work notes|\d{4}-\d{2}-\d{2}/.test(one.note), one.note);
    check("by default the title and the note are one line each, cut short, the initials still shown", one.titleLines <= 1 && one.titleCut && one.noteLines <= 1 && one.who.shown, one);

    await h.page.click("#sn-spm-gear");
    await h.page.click("#sn-spm-settings .spm-tab[data-tab='cards']");
    await h.page.click("#sn-spm-settings [data-key='wrapTitle']");
    await h.page.click("#sn-spm-settings [data-key='wrapNote']");
    // Two clicks can fall either side of one redraw (every half second), so wait for both
    await h.until(async () => { const m = await measure(); return m.titleLines >= 2 && m.noteLines >= 2; }, 1500, "wrapped");
    await h.wait(100);
    const two = await measure();
    check("Wrap long titles: the whole title shows, on several lines", two.titleLines >= 2 && !two.titleCut, two);
    check("Wrap the note: the note takes up to three lines", two.noteLines >= 2 && two.noteLines <= 3, two);
    check("wrapped, the author's initials follow the note and stay in view", two.who.text === "– KK" && two.who.shown, two.who);

    await h.page.click("#sn-spm-settings [data-key='wrapTitle']");
    await h.page.click("#sn-spm-settings [data-key='wrapNote']");
    await h.until(async () => { const m = await measure(); return m.titleLines <= 1 && m.noteLines <= 1; }, 4000, "unwrapped");
    check("switching them off goes back to one line each", true);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
