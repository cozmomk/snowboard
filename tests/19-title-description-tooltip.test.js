// Quiet / Metric rail: an info icon after the #number shows one tooltip with the title and the
// story's Description, read on hover for that story only, once per page. Hovering the title shows
// nothing; the board's own title tooltip comes back with the board default style.
const { start } = require("./lib/harness");

module.exports = async (check) => {
  const h = await start({ settings: { cardStyle: "quiet" } });
  try {
    const b = h.board();
    const hl = "[id='STRY0000001_id'] .sn-card-component_headline";
    const icon = "[id='STRY0000001_id'] .spm-sk-info";
    await h.until(() => b.evaluate(() => !!document.querySelector("[id='STRY0000001_id'] .spm-sk-top")), 8000, "quiet");
    await h.wait(500);
    const attrs = await b.evaluate((s) => { const e = document.querySelector(s); return [e.getAttribute("title"), e.getAttribute("data-original-title")]; }, hl);
    check("the board's own title tooltip is set aside", attrs.every((a) => !a), attrs);
    check("nothing read before hovering", h.log.descriptions.length === 0, h.log.descriptions);
    await b.hover(hl); await h.wait(400);
    check("hovering the title shows nothing and reads nothing", h.log.descriptions.length === 0 && await b.evaluate(() => !document.querySelector(".spm-note-tip")));
    const place = await b.evaluate(() => { const all = [...document.querySelectorAll("li.vtb-card")].filter((c) => c.querySelector(".spm-sk-top"));
      return { cards: all.length, one: all.every((c) => c.querySelectorAll(".spm-sk-info").length === 1 && c.querySelector(".spm-sk-num").nextElementSibling === c.querySelector(".spm-sk-info")) }; });
    check("one info icon per card, right after the #number", place.cards > 1 && place.one, place);
    await b.hover(icon);
    await h.until(() => b.evaluate(() => /Second paragraph/.test(document.querySelector(".spm-note-tip")?.textContent || "")), 4000, "description");
    const t = await b.evaluate(() => ({ n: document.querySelectorAll(".spm-note-tip").length, text: document.querySelector(".spm-note-tip").innerText }));
    check("one tooltip: the title, then the Description (line breaks kept)", t.n === 1 && /^Fake story\nDescription of Fake story\.\nSecond paragraph of the description\.\nSTRY0000001 · click to open$/.test(t.text), t);
    check("read once, for that story only", h.log.descriptions.join() === "STRY0000001", h.log.descriptions);
    await h.page.mouse.move(1500, 880); await h.wait(250);
    await b.hover(icon); await h.wait(300);
    check("hovering again uses what was read", h.log.descriptions.length === 1 && await b.evaluate(() => /Second paragraph/.test(document.querySelector(".spm-note-tip")?.textContent || "")));
    await b.click(icon);
    check("clicking the icon opens the card once, and closes the tooltip", await b.evaluate(() => window.quickViews === 1 && !document.querySelector(".spm-note-tip")));
    await b.click(hl);
    check("clicking the title still opens the card", await b.evaluate(() => window.quickViews === 2));
    await h.page.evaluate(() => localStorage.setItem("sn_spm_settings", JSON.stringify({ cardStyle: "none" })));
    await h.wait(1200);
    const back = await b.evaluate((s) => { const e = document.querySelector(s); return [e.getAttribute("title"), e.getAttribute("data-original-title")]; }, hl);
    check("Board default style: the board's own title tooltip comes back", back.every((a) => a === "Fake story"), back);
    await b.hover(hl); await h.wait(300);
    check("…and the info icon is gone", await b.evaluate(() => !document.querySelector(".spm-sk-info, .spm-note-tip")));
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
