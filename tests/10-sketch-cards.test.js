// Sketch card layout (off by default): #number before the title, Enhancement and Project lines,
// checklist boxes, footer [avatar|points] [work notes] [age] … [E T P], size meter on the left
// edge, ⇥ as a small button near the top-right corner, always visible while the mode is on (not on "Copy of" stories).
// The board's description, field rows, checklist bar and number/age are hidden, never removed.
// Work-note counts are read without the notes' text, falling back to the Table API.
const { start } = require("./lib/harness");

const look = (b) => b.evaluate(() => {
  const c = (n) => document.getElementById(n + "_id");
  const vis = (e) => !!e && e.offsetParent !== null && getComputedStyle(e).display !== "none";
  const one = (n) => { const k = c(n), r = k.getBoundingClientRect();
    const g = k.querySelector(":scope > .spm-roll"), m = k.querySelector(":scope > .spm-sk-meter");
    const foot = k.querySelector(".spm-sk-foot"), miss = k.querySelector(".spm-sk-miss"), meta = k.querySelector(".vtb-card-component-meta-wrapper");
    const head = k.querySelector(".vtb-card-header-wrapper");
    return {
      num: k.querySelector(".spm-sk-num")?.textContent, numFirst: head?.firstElementChild?.classList.contains("spm-sk-num"),
      boardRowsHidden: [".sn-card-component_summary", ".sn-card-component_records", ".sn-card-component_checklist", ".vtb-card-component_meta_last"].every((s) => !vis(k.querySelector(s))),
      boardRowsInDom: !!k.querySelector(".sn-card-component_summary") && !!k.querySelector("a.open-record-button"),
      subsAfterTitle: k.querySelector(".spm-enh-sub")?.previousElementSibling === head,
      boxes: k.querySelectorAll(".spm-sk-box").length, done: k.querySelectorAll(".spm-sk-done").length,
      checkAfterSubs: k.querySelector(".spm-sk-check")?.previousElementSibling?.classList.contains("spm-card-sub") || false,
      ptsAfterAvatar: foot?.previousElementSibling?.classList.contains("vtb-card-assignees-meta") && foot.firstElementChild?.classList.contains("spm-sk-pts"),
      pts: foot?.querySelector(".spm-sk-pts")?.textContent, joined: k.classList.contains("spm-sk-avatar"),
      ptsShown: foot?.querySelector(".spm-sk-pts")?.innerText,
      notes: vis(k.querySelector(".spm-sk-notes")) ? k.querySelector(".spm-sk-notes").textContent : null,
      age: vis(k.querySelector(".spm-sk-age")) ? k.querySelector(".spm-sk-age").textContent : null,
      stale: !!k.querySelector(".spm-sk-age.spm-sk-stale"), ageBg: k.querySelector(".spm-sk-activity") ? getComputedStyle(k.querySelector(".spm-sk-activity")).backgroundColor : "",
      act: (() => { const a = k.querySelector(".spm-sk-activity"), p = k.querySelector(".spm-sk-pts"); if (!vis(a) || !p) return null;
        const ar = a.getBoundingClientRect(), pr = p.getBoundingClientRect();
        const avr = k.querySelector(".vtb-card-assignees-meta .avatar").getBoundingClientRect(), fs = parseFloat(getComputedStyle(k.querySelector(".vtb-card-component-meta-wrapper")).fontSize);
        const cr = k.querySelector(".vtb-card-assignees-meta .avatar-container").getBoundingClientRect();
        const centred = Math.abs((avr.top + avr.bottom) / 2 - (pr.top + pr.bottom) / 2) <= 1.5;
        return { h: ar.height, avatar: avr.height, container: cr.height, centred, fits: cr.height <= avr.height + 1 && pr.height <= avr.height + 4, slim: avr.height <= fs * 1.6 && ar.height <= avr.height + 3, sameHeight: Math.abs(ar.height - pr.height) <= 1, sameRow: Math.abs(ar.top - pr.top) <= 1, inside: a.contains(k.querySelector(".spm-sk-notes")) && a.contains(k.querySelector(".spm-sk-age")) }; })(),
      missText: miss?.textContent, missRight: miss && meta ? meta.getBoundingClientRect().right - miss.getBoundingClientRect().right < 14 : false,
      meter: m ? { left: Math.round(m.getBoundingClientRect().left - r.left), share: m.dataset.share, h: m.firstChild.style.height } : null,
      corner: g ? { shown: getComputedStyle(g).display !== "none", opacity: getComputedStyle(g).opacity, topRight: g.getBoundingClientRect().top - r.top <= 8 && r.right - g.getBoundingClientRect().right >= 12 && r.right - g.getBoundingClientRect().right <= 20 } : null };
  };
  return { s1: one("STRY0000001"), s2: one("STRY0000002"), s3: one("STRY0000003") };
});

module.exports = async (check) => {
  const h = await start({ settings: { sketchCards: true, quietCards: false } });
  try {
    const b = h.board();
    await h.until(() => b.evaluate(() => !!document.querySelector(".spm-sk-notes") && document.querySelector(".spm-sk-notes").offsetParent !== null), 8000, "work-note count");
    await h.turnOn();
    await h.page.mouse.move(1500, 880);
    await h.wait(900);
    const { s1, s2, s3 } = await look(b);
    check("#number before the title (STRY0000001 → #1)", s1.num === "#1" && s1.numFirst, s1);
    check("board's description, field rows, checklist bar and number/age hidden, still in the page", s1.boardRowsHidden && s1.boardRowsInDom, s1);
    check("Enhancement and Project lines still directly under the title row", s1.subsAfterTitle, s1);
    check("checklist as boxes: 1 of 3 ticked, under the subheaders; none without a checklist", s1.boxes === 3 && s1.done === 1 && s1.checkAfterSubs && s2.boxes === 0, { s1, s2 });
    check("footer: points right after the avatar, joined as one pill", s1.ptsAfterAvatar && s1.joined && s1.pts === "5 pts", s1);
    check("points read \"5 pts\" on screen, with the space", s1.ptsShown === "5 pts", s1.ptsShown);
    check("work-note count and age (12, −15d); none on a story without work notes", s1.notes === "12" && s1.age === "−15d" && s2.notes === null && s2.age === null, { s1, s2 });
    check("slim footer: avatar about 1.5× the footer text, pills no taller than it", s1.act && s1.act.slim, s1.act);
    check("the board's avatar container shrinks with the avatar, which stays centred in the pill (photo and initials)",
      s1.act && s1.act.fits && s1.act.centred && s3.act && s3.act.fits && s3.act.centred, { s1: s1.act, s3: s3.act });
    check("work-note count and age share one pill, as tall as the avatar|points pill", s1.act && s1.act.sameHeight && s1.act.sameRow && s1.act.inside && s2.act === null, { s1: s1.act, s2: s2.act });
    check("age turns amber after 30 days (−45d), not at −15d", s3.age === "−45d" && s3.stale && s3.ageBg === "rgb(255, 224, 138)" && !s1.stale, { s1: [s1.age, s1.stale], s3: [s3.age, s3.stale, s3.ageBg] });
    check("E/T/P at the right end of the footer", s2.missText === "EP" && s2.missRight, s2);
    check("size meter on the card's left edge (5 of 80 points)", s1.meter && s1.meter.left <= 1 && s1.meter.share === "6.3", s1.meter);
    check("⇥ in the top-right, inset from the edge, visible without hovering while the mode is on", s1.corner && s1.corner.shown && s1.corner.opacity === "1" && s1.corner.topRight, s1.corner);
    check("no ⇥ on the Complete story", s3.corner && !s3.corner.shown, s3.corner);
    // v3.14.0 regression: the board sizes cards with overflow:hidden around floated content; the
    // sketch layout must not change it, or every card collapses to its padding
    const box = await b.evaluate(() => ["STRY0000001", "STRY0000002", "STRY0000003"].map((n) => { const k = document.getElementById(n + "_id");
      return { n, overflow: getComputedStyle(k).overflow, card: k.getBoundingClientRect().height, content: k.querySelector(".vtb-card-component-wrapper").getBoundingClientRect().height }; }));
    check("cards keep the board's overflow and still wrap their content", box.every((x) => x.overflow === "hidden" && x.card >= x.content), box);
    const reads = h.log.journal;
    check("work notes read as counts and dates only, never the notes' text", reads.length > 0 && reads.every((r) => !/value/.test(r.fields)) && reads[0].path.includes("/stats/"), reads);
    await h.page.screenshot({ path: process.env.SPM_SHOT || "/dev/null", clip: await b.evaluate(() => {
      const r = document.getElementById("STRY0000001_id").getBoundingClientRect(); return { x: r.x - 10, y: r.y - 10, width: r.width + 20, height: r.height + 20 }; })
      .then((c) => ({ ...c, y: c.y + 0 })) }).catch(() => {});

    // A story made by Copy Story gets no ⇥
    await b.evaluate(() => { const k = document.getElementById("STRY0000002_id"); k.setAttribute("aria-label", "Copy of Second story");
      k.querySelector(".sn-card-component_headline").textContent = "Copy of Second story"; });
    await h.wait(900);
    check("no ⇥ on a 'Copy of …' story", !(await look(b)).s2.corner.shown);

    // #number opens the story form, not the quick view (last: it opens the form popup)
    await b.click("[id='STRY0000001_id'] .spm-sk-num");
    await h.until(() => b.evaluate(() => window.quickViews === 1), 4000, "card view opened");
    check("#number opens the story in the card view (one story view), not the form", await b.evaluate(() => window.quickViews === 1 && window.formsOpened === 0));
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }

  // Off again: everything goes, the board's own card comes back
  const h2 = await start({ settings: { sketchCards: true, quietCards: false } });
  try {
    const b = h2.board();
    await h2.until(() => b.evaluate(() => !!document.querySelector(".spm-sk-foot")), 8000, "sketch");
    await h2.page.evaluate(() => localStorage.setItem("sn_spm_settings", JSON.stringify({ sketchCards: false, quietCards: false })));
    await h2.wait(1200);
    const off = await b.evaluate(() => ({ left: document.querySelectorAll(".spm-sketch, .spm-sk-num, .spm-sk-check, .spm-sk-foot, .spm-sk-meter").length,
      desc: document.querySelector("#STRY0000001_id .sn-card-component_summary").offsetParent !== null,
      sub: !!document.querySelector("#STRY0000001_id .spm-enh-sub") }));
    check("switching it off removes the sketch parts and shows the board's own rows again", off.left === 0 && off.desc && off.sub, off);
  } finally { await h2.close(); }

  // Aggregate API refused: the Table API is used instead (dates only)
  const h3 = await start({ settings: { sketchCards: true, quietCards: false } });
  try {
    h3.db.statsDenied = true;
    const b = h3.board();
    await h3.until(() => b.evaluate(() => { const n = document.querySelector("#STRY0000001_id .spm-sk-notes"); return n && n.offsetParent !== null; }), 8000, "count via Table API");
    const t = await look(b);
    const tableReads = h3.log.journal.filter((r) => r.path.includes("/table/"));
    check("falls back to the Table API, asking only for element_id and sys_created_on", t.s1.notes === "12" && t.s1.age === "−15d" &&
      tableReads.length > 0 && tableReads.every((r) => r.fields === "element_id,sys_created_on"), { s1: t.s1, tableReads });
  } finally { await h3.close(); }
};
