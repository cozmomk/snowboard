// The card view (restyled) follows one type scale and one gutter: text only at 11, 13, 14 or 20px;
// the main column's blocks (description, acceptance criteria, tabs, note box, notes) start at the
// same left edge. "Original view" in its top bar switches all of it off (the board's own view) and
// "Story view" back on, the same as ⚙ > Card view > Restyle the card view.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");

module.exports = async (check) => {
  const db = seedDb();
  db.STRY0000001.state = "2"; db.STRY0000001.ac = "Floor plans imported";
  const h = await start({ seed: db, settings: { cardStyle: "quiet" } });
  try {
    const b = h.board();
    await h.until(() => b.evaluate(() => !!document.querySelector("[id='STRY0000001_id'] .spm-sk-num")), 8000, "card");
    await b.evaluate(() => { window.cardDetailsOn = true; });
    await b.click("[id='STRY0000001_id'] .spm-sk-num");
    await h.until(() => b.evaluate(() => !!document.querySelector(".spm-uv-ttl") && document.querySelectorAll(".spm-uv-panels .spm-uv-grp").length >= 3), 6000, "view").catch(() => {});
    await h.wait(600);
    const m = await b.evaluate(() => {
      const modal = document.querySelector(".vtb-card-details-modal");
      const ours = modal.querySelectorAll(".spm-cv-facts, .spm-cv-tabs, .spm-uv-side, .spm-uv-panels, .spm-uv-crit, .spm-uv-ttl");
      const sizes = new Set(), bad = [];
      for (const root of ours) for (const e of [root, ...root.querySelectorAll("*")]) {
        if (!e.getClientRects().length || !(e.innerText || "").trim() || [...e.childNodes].every((n) => n.nodeType !== 3 || !n.textContent.trim())) continue;
        const fs = parseFloat(getComputedStyle(e).fontSize); sizes.add(fs);
        if (![11, 13, 14, 20].includes(fs)) bad.push(`${e.className || e.tagName}:${fs}`);
      }
      const left = (sel) => { const e = modal.querySelector(sel); return e ? Math.round(e.getBoundingClientRect().left) : null; };
      const desc = modal.querySelector(".vtb-card-details-description .sn-focus-textarea-value span") || modal.querySelector(".vtb-card-details-description");
      return { sizes: [...sizes].sort((a, b) => a - b), bad: bad.slice(0, 10), lefts: { desc: Math.round(desc.getBoundingClientRect().left), crit: left(".spm-uv-crit .spm-uv-gh"),
        tabs: left(".spm-cv-tabs .spm-cv-tab"), box: left(".sn-stream-textarea-container"), note: left("li.h-card") } };
    });
    check("text in the restyled view only at 11, 13, 14 or 20px", m.bad.length === 0, m);
    const ls = Object.values(m.lefts);
    check("the main column's blocks start at one left edge (one gutter)", ls.every((x) => x !== null && Math.abs(x - ls[0]) <= 1), m.lefts);

    // Original view: everything of ours goes, the board's own view stays; Story view: back
    await b.click(".vtb-card-details-modal .spm-cv-mode");
    await h.wait(300);
    const off = await b.evaluate(() => { const modal = document.querySelector(".vtb-card-details-modal");
      return { ours: modal.querySelectorAll(".spm-cv-facts, .spm-cv-tabs, .spm-uv-side, .spm-uv-panels, .spm-uv-crit, .spm-uv-ttl").length, cls: modal.className,
        btn: modal.querySelector(".spm-cv-mode")?.textContent, saved: JSON.parse(localStorage.getItem("sn_spm_settings") || "{}").cvOn,
        hidden: [...modal.querySelectorAll("li.h-card")].filter((e) => getComputedStyle(e).display === "none").length, title: getComputedStyle(modal.querySelector(".vtb-card-details-title")).display }; });
    check("Original view: none of the script's parts, the board's own view as it was (all entries, its own title), saved as the setting",
      off.ours === 0 && !/spm-uv-on|spm-cv-on/.test(off.cls) && off.btn === "Story view" && off.saved === false && off.hidden === 0 && off.title !== "none", off);
    await h.wait(700);
    check("…and it stays that way on the next pass", await b.evaluate(() => !document.querySelector(".spm-uv-side, .spm-cv-facts")));
    await b.click(".vtb-card-details-modal .spm-cv-mode");
    await h.until(() => b.evaluate(() => !!document.querySelector(".spm-uv-side") && !!document.querySelector(".spm-cv-facts")), 4000, "back").catch(() => {});
    check("Story view: back on", await b.evaluate(() => !!document.querySelector(".spm-uv-side") && document.querySelector(".spm-cv-mode").textContent === "Original view" &&
      JSON.parse(localStorage.getItem("sn_spm_settings") || "{}").cvOn === true));
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
