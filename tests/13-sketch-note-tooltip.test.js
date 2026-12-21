// Runs in the pill style: since v3.29.0 Quiet and Metric rail show the note as its own line (test 26).
// Sketch layout: hovering the work-note pill shows the newest work note (author, date, text as
// plain text). The note's text is read only on hover, for that one story, once per page; the
// regular count refresh never asks for note text.
const { start } = require("./lib/harness");

module.exports = async (check) => {
  const h = await start({ settings: { cardStyle: "pills" } });
  try {
    const b = h.board();
    await h.until(() => b.evaluate(() => { const a = document.querySelector("[id='STRY0000001_id'] .spm-sk-activity"); return a && a.offsetParent !== null; }), 8000, "pill");
    const before = h.log.journal.filter((r) => /value/.test(r.fields)).length;
    check("no note text read until you hover", before === 0, h.log.journal);
    await b.hover("[id='STRY0000001_id'] .spm-sk-activity");
    await h.until(() => b.evaluate(() => /vendor/.test(document.querySelector(".spm-note-tip")?.textContent || "")), 4000, "tooltip");
    const tip = await b.evaluate(() => { const t = document.querySelector(".spm-note-tip"); return { text: t.textContent, html: t.innerHTML,
      below: t.getBoundingClientRect().top >= document.querySelector("[id='STRY0000001_id'] .spm-sk-activity").getBoundingClientRect().bottom }; });
    check("tooltip: the note's text first, then who and when in one line (no repeated heading or age)", /^Waiting on the vendor & legal/.test(tip.text) && /kim\.k · (\w{3} \d{1,2}, \d{4}|\d{1,2} \w{3} \d{4})/.test(tip.text) && !/Last work note|days ago/.test(tip.text), tip.text);
    check("the note is shown as plain text, never as HTML", !/<p>/.test(tip.text) && !/<p>|&lt;p/.test(tip.html), tip.html);
    check("the count, once, when there's more than one note", tip.text.includes(" · 12 work notes") && !/on STRY/.test(tip.text), tip.text);
    const reads = h.log.journal.filter((r) => /value/.test(r.fields));
    check("one read, for that story only, newest note only", reads.length === 1 && /element_id=STRY0000001_id\^/.test(reads[0].query), reads);
    await h.page.mouse.move(1500, 880);
    await h.wait(300);
    check("moving away hides it", await b.evaluate(() => !document.querySelector(".spm-note-tip")));
    await b.hover("[id='STRY0000001_id'] .spm-sk-activity");
    await h.wait(400);
    check("hovering again uses what was already read", h.log.journal.filter((r) => /value/.test(r.fields)).length === 1 &&
      await b.evaluate(() => /vendor/.test(document.querySelector(".spm-note-tip")?.textContent || "")));
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }

  // Journal rows can be counted but not read: the story's own Work notes field is used instead
  const h2 = await start({ settings: { cardStyle: "pills" } });
  try {
    h2.db.journalRowsHidden = true;
    const b = h2.board();
    await h2.until(() => b.evaluate(() => { const a = document.querySelector("[id='STRY0000001_id'] .spm-sk-activity"); return a && a.offsetParent !== null; }), 8000, "pill");
    await b.hover("[id='STRY0000001_id'] .spm-sk-activity");
    await h2.until(() => b.evaluate(() => /Vendor confirmed/.test(document.querySelector(".spm-note-tip")?.textContent || "")), 4000, "fallback text");
    const t = await b.evaluate(() => document.querySelector(".spm-note-tip").textContent);
    check("journal rows not readable: falls back to the story's Work notes, newest entry only, with its author", t.includes("Kim Kay") &&
      t.includes("Vendor confirmed the date.\nSecond line.") && !t.includes("Older note") && !t.includes("(no text)"), t);
  } finally { await h2.close(); }
};
