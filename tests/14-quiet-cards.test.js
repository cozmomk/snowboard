// Quiet style (prototype, with the sketch layout): no pill borders, the points number bold, the
// checklist as a bar with "done/total" (items on hover), work notes as a plain "bubble 12 · 15d",
// the latest note as its own line (see test 26), missing fields as red text, label tabs as tinted chips.
const { start } = require("./lib/harness");

module.exports = async (check) => {
  const h = await start({ settings: { sketchCards: true, quietCards: true } });
  try {
    const b = h.board();
    await h.until(() => b.evaluate(() => { const a = document.querySelector("[id='STRY0000003_id'] .spm-sk-noterow"); return a && a.offsetParent !== null; }), 8000, "ready");
    await h.wait(500);
    const q = await b.evaluate(() => {
      const k = (n) => document.getElementById(n + "_id"), cs = (e) => e && getComputedStyle(e), vis = (e) => !!e && e.offsetParent !== null && cs(e).display !== "none";
      const c1 = k("STRY0000001"), c2 = k("STRY0000002"), c3 = k("STRY0000003");
      return {
        quiet: c1.classList.contains("spm-quiet"),
        borders: [c1.querySelector(".spm-sk-pts"), c1.querySelector(".vtb-card-assignees-meta")].map((e) => cs(e).borderTopWidth),
        bold: cs(c1.querySelector(".spm-sk-pts .spm-n")).fontWeight, pts: c1.querySelector(".spm-sk-pts").innerText,
        boxesHidden: !vis(c1.querySelector(".spm-sk-check")), prog: vis(c1.querySelector(".spm-sk-prog")) ? c1.querySelector(".spm-sk-prog").textContent : null,
        progTip: ((c1.querySelector(".spm-sk-prog")._spmTip || {}).lines || []).join("\n"), progDone: c3.querySelector(".spm-sk-prog").textContent,
        missText: vis(c2.querySelector(".spm-sk-misstext")) ? c2.querySelector(".spm-sk-misstext").textContent : null, circlesHidden: !vis(c2.querySelector(".spm-sk-miss")),
        missLabel: c2.querySelector(".spm-sk-misstext").getAttribute("aria-label"), missTag: (() => { const t = c2.querySelector(".spm-sk-misstag"); return t && { bg: cs(t).backgroundColor, color: cs(t).color }; })(),
        chip: (() => { const t = c3.querySelector(".spm-sk-tab"); return { bg: cs(t).backgroundColor, radius: cs(t).borderTopLeftRadius }; })(),
        proj: (() => { const i = c1.querySelector(".spm-sk-projicon"), hl = c1.querySelector(".sn-card-component_headline"), kr = c1.getBoundingClientRect();
          const ir = i && i.getBoundingClientRect(), hr = hl.getBoundingClientRect();
          return { icon: !!i && vis(i), lineHidden: !vis(c1.querySelector(".spm-proj-sub")), inFooter: !!i && i.parentElement.classList.contains("spm-sk-foot") && i.nextElementSibling === c1.querySelector(".spm-sk-misstext"),
            rightSide: !!ir && ir.left > kr.left + kr.width * 0.6, notInTitle: !c1.querySelector(".vtb-card-header-wrapper .spm-sk-projicon"),
            inside: !!ir && ir.right <= kr.right + 0.5, color: i && cs(i).color, label: i && i.getAttribute("aria-label"), noText: i && !i.textContent.trim(), others: !!c2.querySelector(".spm-sk-projicon") }; })(),
        top: (() => { const t = c3.querySelector(".spm-sk-top"), num = t && t.querySelector(".spm-sk-num"), tabs = t && t.querySelector(".spm-sk-tabs");
          const head = c3.querySelector(".vtb-card-header-wrapper").getBoundingClientRect(), hl = c3.querySelector(".sn-card-component_headline").getBoundingClientRect(), kr = c3.getBoundingClientRect();
          const nr = num && num.getBoundingClientRect(), tr = tabs && tabs.lastElementChild.getBoundingClientRect();
          return { num: num && num.textContent, sameRow: !!(nr && tr) && Math.abs((nr.top + nr.bottom) / 2 - (tr.top + tr.bottom) / 2) < 3,
            numAlignedWithTitle: !!nr && Math.abs(nr.left - hl.left) < 2, tagsRight: !!tr && tr.right > kr.left + kr.width * 0.6, aboveTitle: !!nr && nr.bottom <= head.top + 1,
            titleHasNoNum: !c3.querySelector(".vtb-card-header-wrapper .spm-sk-num"), clearOfCorner: !!tr && tr.right <= kr.right - 20,
            gap: nr ? Math.round(hl.top - nr.bottom) : null }; })(),
        topGap: (() => { const t = c1.querySelector(".spm-sk-top"), hl = c1.querySelector(".sn-card-component_headline"), kr = c1.getBoundingClientRect();
          return { aboveNum: Math.round(t.getBoundingClientRect().top - kr.top), numToTitle: Math.round(hl.getBoundingClientRect().top - t.getBoundingClientRect().bottom) }; })(),
        labelledGap: (() => { const t = c3.querySelector(".spm-sk-top"), kr = c3.getBoundingClientRect(); return Math.round(t.getBoundingClientRect().top - kr.top); })(),
        plainTop: (() => { const t = c1.querySelector(".spm-sk-top"); return t && t.querySelector(".spm-sk-num")?.textContent; })()
      };
    });
    check("quiet style applies with the sketch layout", q.quiet, q);
    // The #number and labels move to the top line; they must not be added again on every refresh
    const count = () => b.evaluate(() => ["STRY0000001", "STRY0000003"].map((x) => { const c = document.getElementById(x + "_id");
      return `${c.querySelectorAll(".spm-sk-num").length}/${c.querySelectorAll(".spm-sk-tabs").length}`; }).join(" "));
    const first = await count(); await h.wait(2000); const later = await count();
    check("exactly one #number and one label row per card, stable over time", first === "1/0 1/1" && later === first, { first, later });
    check("no pill borders around the avatar and points; the number is bold", q.borders.every((w) => w === "0px") && Number(q.bold) >= 700 && q.pts === "5 pts", q);
    check("checklist as a progress bar with 1/3 and its items on hover; boxes hidden", q.boxesHidden && q.prog === "1/3" && /☐ Write the spec\n✓ Review with the team/.test(q.progTip), q);
    check("a finished checklist reads ✓ 2/2", q.progDone === "✓ 2/2", q.progDone);
    check("missing fields as soft letter tags (E, P), the names in the label", q.circlesHidden && q.missText === "EP" && q.missLabel === "Missing Enhancement, Product", q);
    check("the tags are a pale tint, not solid red", !!q.missTag && /^(rgba|color)/.test(q.missTag.bg) && q.missTag.bg !== "rgb(198, 40, 40)", q.missTag);
    check("label tabs as tinted chips", q.chip.bg !== "rgb(39, 142, 252)" && q.chip.radius === "3px", q.chip);
    check("top line: #number on the left (aligned with the title), labels on the right, clear of the ⇥ corner", q.top.num === "#3" && q.top.sameRow &&
      q.top.numAlignedWithTitle && q.top.tagsRight && q.top.aboveTitle && q.top.titleHasNoNum && q.top.clearOfCorner, q.top);
    check("cards without labels still get the #number on the top line", q.plainTop === "#1", q.plainTop);
    check("#number sits right above the title, with only the card's own top padding above it", q.topGap.numToTitle <= 4 && q.topGap.aboveNum <= 12, q.topGap);
    check("a card with labels has no extra space at the top (same as one without)", Math.abs(q.labelledGap - q.topGap.aboveNum) <= 2, { labelled: q.labelledGap, plain: q.topGap.aboveNum });
    await h.turnOn(); await h.wait(700);
    const g = await b.evaluate(() => { const c = document.getElementById("STRY0000001_id"), btn = c.querySelector(":scope > .spm-roll"), r = btn.getBoundingClientRect(), kr = c.getBoundingClientRect();
      const range = document.createRange(); range.selectNodeContents(btn); const t = range.getBoundingClientRect();
      const hit = (x, y) => { const e = document.elementFromPoint(x, y); return !!e && (e === btn || btn.contains(e)); };
      return { dx: Math.round((t.left + t.right) / 2 - (r.left + r.right) / 2), dy: Math.round((t.top + t.bottom) / 2 - (r.top + r.bottom) / 2), w: r.width, h: r.height,
        inset: Math.round(kr.right - r.right), edgeFree: !hit(kr.right - 4, r.top + r.height / 2),
        bigger: hit(r.left - 4, r.top + r.height / 2) && hit(r.left + r.width / 2, r.bottom + 4) && hit(r.left + 2, r.top + 2) && hit(r.right - 2, r.bottom - 2) }; });
    check("⇥ is a 24px button, its glyph centred, 12px+ in from the card's right edge (clear of a column's scrollbar)", g.w >= 24 && g.h >= 24 && Math.abs(g.dx) <= 2 && Math.abs(g.dy) <= 2 && g.inset >= 12 && g.edgeFree, g);
    check("⇥ takes clicks a little beyond its edges, so it's easy to hit", g.bigger, g);
    check("Project as a small blue folder at the bottom right, before the missing-field tags; no Project line, nothing in the title", q.proj.icon && q.proj.lineHidden && q.proj.inFooter && q.proj.rightSide && q.proj.notInTitle && q.proj.inside &&
      q.proj.color === "rgb(21, 101, 192)" && q.proj.noText && q.proj.label === "Project: Field Tools Rollout" && !q.proj.others, q.proj);
    await b.hover("[id='STRY0000001_id'] .spm-sk-projicon");
    await h.until(() => b.evaluate(() => /Dana Ortiz/.test(document.querySelector(".spm-note-tip")?.textContent || "")), 3000, "project tip").catch(() => {});
    const ptipAll = await b.evaluate(() => { const t = document.querySelector(".spm-note-tip"), d = t && t.querySelector(".spm-proj-dot");
      return { lines: [...(t ? t.children : [])].map((e) => (e.querySelector(":scope > span:last-child") && e.querySelector(".spm-proj-dot") ? e.lastChild.textContent : e.textContent).trim()),
        dot: d && getComputedStyle(d).backgroundColor, sr: (t.querySelector(".spm-visually-hidden") || {}).textContent }; });
    const ptip = ptipAll.lines;
    check("hovering the folder shows the Project: name, number and phase, state, project manager, start, planned end", ptip[0] === "Field Tools Rollout" &&
      ptip[1] === "PRJ0001001 · Phase: Executing" && ptip[2] === "State: Work in Progress" && ptip[3] === "Project manager: Dana Ortiz" &&
      /^Started .*2026 \(\d+ (days|months) ago\)$/.test(ptip[4]) && /^Planned end: .*2026$/.test(ptip[5]) && /click to open/.test(ptip[6]), ptip);
    check("the status (Green) as a green dot before the name, and as words for screen readers", ptipAll.dot === "rgb(46, 125, 50)" && /Status Green/.test(ptipAll.sr || ""), ptipAll);
    check("the details are read once, through the story's Project field", (h.log.projects || []).join() === "STRY0000001", h.log.projects);
    await h.page.mouse.move(0, 0);
    await b.hover("[id='STRY0000001_id'] .spm-sk-projicon");
    await h.wait(200);
    check("hovering again doesn't read them again", (h.log.projects || []).length === 1, h.log.projects);
    await b.evaluate(() => { window.__opened = []; window.open = (u, t) => { window.__opened.push([u, t]); return null; }; window.quickViews = 0; window.formsOpened = 0; });
    await b.click("[id='STRY0000001_id'] .spm-sk-projicon");
    await h.wait(300);
    const opened = await b.evaluate(() => ({ opened: window.__opened, quick: window.quickViews, forms: window.formsOpened }));
    check("clicking the folder opens the project in a new tab, not the story", opened.opened.length === 1 && opened.opened[0][0] === "/nav_to.do?uri=" + encodeURIComponent("pm_project.do?sys_id=PR1") &&
      opened.opened[0][1] === "_blank" && !opened.quick && !opened.forms, opened);
    await h.page.mouse.move(0, 0);
    // Narrow card: the title shortens with "…" and the folder stays in view, inside the card
    const narrow = await b.evaluate(async () => { const c = document.getElementById("STRY0000001_id"); c.style.width = "140px";
      c.querySelector(".sn-card-component_headline").textContent = "Fake story with a much longer title";
      await new Promise((r) => setTimeout(r, 700));
      const i = c.querySelector(".spm-sk-projicon"), ir = i.getBoundingClientRect(), kr = c.getBoundingClientRect(), hl = c.querySelector(".sn-card-component_headline");
      return { visible: ir.width > 5 && ir.right <= kr.right + 0.5 && ir.left >= kr.left, cut: hl.scrollWidth > hl.clientWidth }; });
    check("on a narrow card (140px) the folder stays in view", narrow.visible, narrow);
    // A theme that defines ServiceNow's colours: the tags, the folder and the status chip follow it
    const themed = await b.evaluate(async () => {
      document.documentElement.style.setProperty("--now-color_alert--critical-2", "120, 0, 160");
      document.documentElement.style.setProperty("--now-color_alert--info-2", "0, 128, 128");
      await new Promise((r) => setTimeout(r, 100));
      const c = document.getElementById("STRY0000001_id"), c2 = document.getElementById("STRY0000002_id");
      return { tag: getComputedStyle(c2.querySelector(".spm-sk-misstag")).backgroundColor, folder: getComputedStyle(c.querySelector(".spm-sk-projicon")).color };
    });
    check("with a ServiceNow theme's colours defined, the tags and folder use them", /120|0\.47/.test(themed.tag) && themed.folder === "rgb(0, 128, 128)", themed);
    await h.page.screenshot({ path: process.env.SPM_SHOT || "/dev/null" }).catch(() => {});
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
