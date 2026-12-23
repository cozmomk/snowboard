// The board drags its cards with jQuery UI's sortable, which starts on a press that reaches the card
// list. A card can be dragged by everything the script adds to it, in every card style, and a click
// there still does what it did. The real jQuery UI is used, set up as the live board does it.
const { start } = require("./lib/harness");
const JQ = require.resolve("jquery"), UI = require.resolve("jquery-ui-dist/jquery-ui.js");

const CARD = "[id='STRY0000001_id']";
const text = { og_points: "text", og_note: "text", og_step: "text", og_project: "text", og_check: "text", og_alert: "text" };
const circle = Object.fromEntries(["points", "note", "step", "project", "check", "alert", "labels"].map((k) => [`og_${k}`, "circle"]));

const rail = Object.fromEntries(["points", "note", "step", "project", "check", "alert", "labels", "blocked"].map((k) => [`og_${k}`, "rail"]));
const mixed = { qt_points: "circle", qt_note: "rail", qt_step: "circle", qt_check: "text", qt_project: "icon", qt_labels: "rail" };

const sortable = async (b) => {
  await b.addScriptTag({ path: JQ }); await b.addScriptTag({ path: UI });
  await b.evaluate(() => {
    const $ = window.jQuery.noConflict(true);
    $("ul.vtb-lane-body").css("min-height", "300px").sortable({ items: "li.vtb-card", helper: "clone", appendTo: "body", distance: 1,
      cancel: ".vtb-card-dirty,.vtb-lane-bottom-spacer", connectWith: "ul.vtb-lane-body", start: () => { window.drags = (window.drags || 0) + 1; } });
  });
};
const opened = (b) => b.evaluate(() => window.quickViews + window.formsOpened + document.querySelectorAll(".modal, .spm-sk-composer, .spm-sk-ckdrawer").length);

module.exports = async (check) => {
  for (const [name, settings] of [["quiet", { cardStyle: "quiet" }], ["metric rail", { cardStyle: "metric" }],
    ["original, text", { cardStyle: "original", ...text }], ["original, circles", { cardStyle: "original", ...circle }],
    ["original, rail", { cardStyle: "none", ...rail }], ["quiet, mixed", { cardStyle: "quiet", ...mixed }]]) {
    const h = await start({ settings });
    try {
      const b = h.board();
      await h.until(() => b.evaluate((c) => !!document.querySelector(c + " .spm-ui"), CARD), 8000, "our parts");
      await h.wait(2500);
      await sortable(b);
      // one point on each different part of the card, as the mouse finds them; ⇥ is a button and stays one
      const spots = await b.evaluate((sel) => {
        const c = document.querySelector(sel), r = c.getBoundingClientRect(), seen = new Map();
        for (let y = r.top + 2; y < r.bottom - 1; y += 3) for (let x = r.left + 2; x < r.right - 1; x += 3) {
          const t = document.elementFromPoint(x, y);
          if (t && c.contains(t) && !t.closest(".spm-roll") && !seen.has(t)) seen.set(t, { x: x - r.left, y: y - r.top, ours: !!t.closest(".spm-ui"), what: `${t.tagName}.${t.getAttribute("class") || ""}` });
        }
        return [...seen.values()];
      }, CARD);
      const failed = [], before = await opened(b);
      for (const s of spots) {
        const box = await (await b.$(CARD)).boundingBox(), n = await b.evaluate(() => window.drags || 0);
        await h.page.mouse.move(box.x + s.x, box.y + s.y);
        await h.page.mouse.down();
        await h.page.mouse.move(box.x + s.x + 5, box.y + s.y + 3);
        await h.page.mouse.move(box.x + s.x + 12, box.y + s.y + 6);
        if ((await b.evaluate(() => window.drags || 0)) !== n + 1 || !(await b.$(".ui-sortable-helper"))) failed.push(s.what);
        await h.page.mouse.move(box.x + s.x, box.y + s.y);
        await h.page.mouse.up();
        await h.wait(30);
      }
      check(`${name}: a card can be dragged by each of its ${spots.length} parts (${spots.filter((s) => s.ours).length} ours)`, spots.some((s) => s.ours) && !failed.length, failed);
      check(`${name}: dropping it where it was opens nothing`, (await opened(b)) === before);
      check(`${name}: no errors`, !h.log.errors.length, h.log.errors);

      if (name === "quiet") {
        const total = () => b.evaluate(() => [...document.querySelectorAll(".spm-total-cell")].map((t) => t.textContent).join("|"));
        const t0 = await total();
        // to the other column, by the note line; nothing is drawn on the board's copy while it's held
        const row = await (await b.$(CARD + " .spm-sk-noterow")).boundingBox(), to = await (await b.$("#lane_B ul.vtb-lane-body")).boundingBox();
        await h.page.mouse.move(row.x + 60, row.y + 8);
        await h.page.mouse.down();
        await h.page.mouse.move(to.x + 40, to.y + 30, { steps: 8 });
        const drawn = await b.evaluate(() => new Promise((res) => {
          let n = 0; const real = document.createTreeWalker.bind(document);
          document.createTreeWalker = (...a) => { n++; return real(...a); };
          setTimeout(() => { document.createTreeWalker = real; res(n); }, 1500);
        }));
        check("held for 1.5 s: the cards aren't redrawn", drawn === 0, drawn);
        await h.page.mouse.up();
        check("dropped in the other column", await b.evaluate((c) => !!document.querySelector("#lane_B " + c), CARD));
        check("…and no story opens", (await opened(b)) === before);
        await h.wait(1200);
        check("…and drawing starts again: the column totals follow", (await total()) !== t0, [t0, await total()]);

        // a click that slips 2 px is a click
        const num = await (await b.$(CARD + " .spm-sk-noteicon")).boundingBox();
        const x = num.x + num.width / 2, y = num.y + num.height / 2;
        await h.page.mouse.move(x, y); await h.page.mouse.down(); await h.page.mouse.move(x + 2, y); await h.page.mouse.up();
        check("a click that slips 2 px still writes a note", !!(await b.$(CARD + " .spm-sk-composer textarea")));
        const n = await b.evaluate(() => window.drags);
        const ta = await (await b.$(CARD + " .spm-sk-composer textarea")).boundingBox();
        await h.page.mouse.move(ta.x + 10, ta.y + 10); await h.page.mouse.down(); await h.page.mouse.move(ta.x + 60, ta.y + 12, { steps: 4 }); await h.page.mouse.up();
        check("dragging inside the note box selects text, it doesn't move the card", (await b.evaluate(() => window.drags)) === n);
      }
    } finally { await h.close(); }
  }
};
