// Quiet style: clicking the checklist bar opens a drawer at the bottom of the card, in the card's
// flow, listing the items with checkboxes. A click saves that one item (one PATCH of "complete")
// and the bar's count follows at once; a refused save puts the box back and says so. Esc or the
// bar again closes it. Editing the list itself is left to the story ("Add, rename or reorder in the
// story"). A card with no checklist shows a checklist-plus icon on hover that opens the card the board's way.
// ⚙ > Cards > Checklists off hides all of it and stops reading checklists.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");

module.exports = async (check) => {
  const db = seedDb();
  const h = await start({ seed: db, settings: { cardStyle: "quiet" } });
  const sel = "[id='STRY0000001_id']";
  try {
    const b = h.board();
    await h.until(() => b.evaluate((s) => { const p = document.querySelector(`${s} .spm-sk-prog`); return p && p.offsetParent !== null && /1\/3/.test(p.textContent); }, sel), 8000, "bar");
    await h.until(() => h.log.checklists.length > 0, 4000, "items read").catch(() => {});
    await h.wait(500);
    const before = await b.evaluate((s) => document.querySelector(s).getBoundingClientRect().height, sel);
    await b.click(`${sel} .spm-sk-prog`);
    await h.until(() => b.evaluate((s) => document.querySelectorAll(`${s} .spm-sk-ckrow`).length === 3, sel), 4000, "rows").catch(() => {});
    await h.wait(150);
    const d = await b.evaluate((s) => { const c = document.querySelector(s), dr = c.querySelector(".spm-sk-ckdrawer"), meta = c.querySelector(".vtb-card-component-meta-wrapper");
      return { open: !!dr, afterFooter: !!dr && dr.previousElementSibling === meta, inside: !!dr && dr.getBoundingClientRect().right <= c.getBoundingClientRect().right + 0.5,
        rows: [...c.querySelectorAll(".spm-sk-ckrow")].map((r) => `${r.querySelector("input").checked ? "x" : "_"} ${r.textContent}`), head: c.querySelector(".spm-sk-ckhead")?.textContent,
        link: c.querySelector(".spm-sk-ckfoot a")?.textContent, height: c.getBoundingClientRect().height, focus: document.activeElement?.type,
        quick: window.quickViews, forms: window.formsOpened, expanded: c.querySelector(".spm-sk-prog").getAttribute("aria-expanded") }; }, sel);
    check("clicking the bar opens the drawer under the footer, inside the card; the card grows", d.open && d.afterFooter && d.inside && d.height > before + 30 && d.expanded === "true", d);
    check("the drawer lists the items with their boxes, and the count", d.rows.join("|") === "_ Write the spec|x Review with the team|_ Sign-off" && /Checklist1 of 3/.test(d.head || ""), d);
    check("editing the list itself is left to the card view", /Add, rename or reorder in the card view/.test(d.link || ""), d.link);
    check("opening it doesn't open the card, and focus goes to the first box", d.quick === 0 && d.forms === 0 && d.focus === "checkbox", d);

    // Tick "Write the spec": one PATCH, the bar says 2/3 at once
    await b.click(`${sel} .spm-sk-ckrow:nth-child(1) input`);
    await h.until(() => (h.log.checkWrites || []).length === 1, 4000, "saved");
    await h.wait(700);
    const t = await b.evaluate((s) => ({ bar: document.querySelector(`${s} .spm-sk-prog`).textContent, first: document.querySelector(`${s} .spm-sk-ckrow:nth-child(1) input`).checked,
      done: document.querySelector(`${s} .spm-sk-ckrow:nth-child(1)`).classList.contains("spm-sk-ckdone"), quick: window.quickViews }), sel);
    check("ticking a box saves just that item, once", JSON.stringify(h.log.checkWrites) === JSON.stringify([{ itemId: "ck_STRY0000001_0", body: { complete: "true" } }]), h.log.checkWrites);
    check("the box stays ticked and the bar's count follows (2/3), without opening the card", t.first && t.done && t.bar === "2/3" && t.quick === 0, t);
    check("the change is in the activity log", (await h.history()).some((m) => /STRY0000001 checklist item checked from the card/.test(m)), await h.history());

    // A refused save: the box goes back and the drawer says so
    Object.defineProperty(db, "checklistWriteDenied", { value: true, configurable: true });
    await b.click(`${sel} .spm-sk-ckrow:nth-child(3) input`);
    await h.until(() => b.evaluate((s) => !document.querySelector(`${s} .spm-sk-ckerr`).hidden, sel), 4000, "error").catch(() => {});
    const f = await b.evaluate((s) => ({ third: document.querySelector(`${s} .spm-sk-ckrow:nth-child(3) input`).checked, err: document.querySelector(`${s} .spm-sk-ckerr`).textContent,
      bar: document.querySelector(`${s} .spm-sk-prog`).textContent }), sel);
    check("a refused save puts the box back and says so; the count stays", !f.third && /Not saved \(HTTP 403\)/.test(f.err) && f.bar === "2/3", f);

    // Esc closes it
    await h.page.keyboard.press("Escape");
    await h.wait(200);
    check("Esc closes the drawer", !(await b.evaluate((s) => !!document.querySelector(`${s} .spm-sk-ckdrawer`), sel)));

    // No checklist: a checklist-plus icon on hover, which opens the story
    const n2 = "[id='STRY0000002_id']";
    const hidden = await b.evaluate((s) => getComputedStyle(document.querySelector(`${s} .spm-sk-addck`)).visibility, n2);
    await b.hover(`${n2} .vtb-card-header-wrapper`);
    await h.wait(150);
    const shown = await b.evaluate((s) => ({ vis: getComputedStyle(document.querySelector(`${s} .spm-sk-addck`)).visibility, label: document.querySelector(`${s} .spm-sk-addck`).getAttribute("aria-label") }), n2);
    check("no checklist: an add-checklist icon that shows on hover", hidden === "hidden" && shown.vis === "visible" && /Add a checklist/.test(shown.label), { hidden, shown });
    check("a card with a checklist has no add icon", await b.evaluate((s) => getComputedStyle(document.querySelector(`${s} .spm-sk-addck`)).display === "none", sel));
    const v0 = await b.evaluate(() => ({ q: window.quickViews, f: window.formsOpened }));
    await b.click(`${n2} .spm-sk-addck`);
    await h.until(() => b.evaluate((v) => window.quickViews === v.q + 1, v0), 4000, "card view").catch(() => {});
    check("clicking it opens the card the board's way (its default view, where checklists are added), not the story form",
      await b.evaluate((v) => window.quickViews === v.q + 1 && window.formsOpened === v.f, v0));

    // A big enough target: at least 24px, and clicks on the icon's drawing or just beside it work
    const box = await b.evaluate((s) => { const r = document.querySelector(`${s} .spm-sk-addck`).getBoundingClientRect(); return { w: r.width, h: r.height, x: r.left, y: r.top }; }, n2);
    check("the add-checklist target is at least 24px", box.w >= 24 && box.h >= 24, box);
    for (const [dx, dy, where] of [[box.w / 2, box.h / 2, "the icon"], [-3, box.h / 2, "just left of it"], [box.w + 3, box.h / 2, "just right of it"]]) {
      const q0 = await b.evaluate(() => window.quickViews);
      await b.hover(`${n2} .vtb-card-header-wrapper`);
      const off = await h.page.evaluate(() => { const f = [...document.querySelectorAll("iframe")].find((x) => /vtb/.test(x.src)); const r = f.getBoundingClientRect(); return { x: r.left, y: r.top }; });
      await h.page.mouse.click(off.x + box.x + dx, off.y + box.y + dy);
      await h.wait(250);
      check(`a click on ${where} opens the card view (once)`, await b.evaluate((q) => window.quickViews === q + 1, q0), await b.evaluate(() => window.quickViews));
    }

    // With the board's card view: it opens on its Checklist tab, with the cursor in "Add Item"
    await b.evaluate(() => { window.cardDetailsOn = true; });
    await b.hover(`${n2} .vtb-card-header-wrapper`);
    await b.click(`${n2} .spm-sk-addck`);
    await h.until(() => b.evaluate(() => document.activeElement?.classList.contains("checklist_item_name")), 4000, "add item").catch(() => {});
    const cv = await b.evaluate(() => ({ active: document.querySelector(".vtb-card-details-modal .sn-navhub-btn.state-active")?.id, focus: document.activeElement?.getAttribute("aria-label"),
      views: window.asideViews }));
    check("in the card view, the side panel switches to Checklist and the cursor is in Add Item", cv.active === "checklist-view" && cv.focus === "Add Item Input" && cv.views[cv.views.length - 1] === "checklist-view", cv);
    await b.evaluate(() => { document.querySelector(".vtb-card-details-modal")?.remove(); window.cardDetailsOn = false; });

    // The drawer's "Add, rename or reorder" opens the card view on its Checklist tab (not the story
    // form, which has no checklist), without starting a new item
    await b.evaluate(() => { window.cardDetailsOn = true; window.asideViews = []; });
    const f0 = await b.evaluate(() => window.formsOpened);
    await b.evaluate((s) => document.querySelector(`${s} .spm-sk-prog`).click(), sel);
    await h.until(() => b.evaluate((s) => !!document.querySelector(`${s} .spm-sk-ckfoot a`), sel), 3000, "drawer");
    await b.evaluate((s) => document.querySelector(`${s} .spm-sk-ckfoot a`).click(), sel);
    await h.until(() => b.evaluate(() => !!document.querySelector(".vtb-card-details-modal .spm-uv-ckadd input")), 4000, "our checklist").catch(() => {});
    const ed = await b.evaluate((f) => { const g = document.querySelector(".vtb-card-details-modal .spm-uv-ckadd")?.closest(".spm-uv-grp");
      return { group: !!g && getComputedStyle(g).display !== "none", items: g ? g.querySelectorAll(".spm-sk-ckrow").length : 0, forms: window.formsOpened - f,
        native: document.querySelector(".vtb-card-details-modal").classList.contains("spm-uv-native"), drawer: !!document.querySelector(".spm-sk-ckdrawer") }; }, f0);
    check("'Add, rename or reorder' opens the card view with its Checklist (in the side column), not the story form, and closes the drawer",
      ed.group && ed.items === 3 && ed.forms === 0 && !ed.native && !ed.drawer, ed);
    await b.evaluate(() => { document.querySelector(".vtb-card-details-modal")?.remove(); window.cardDetailsOn = false; });
    // ⚙ > Cards > Checklists, off: no bar, no drawer, no add icon, no checkbox row; nothing more read
    await b.evaluate((s) => document.querySelector(`${s} .spm-sk-prog`).click(), sel);
    await h.wait(200);
    const openBefore = await b.evaluate(() => !!document.querySelector(".spm-sk-ckdrawer"));
    await h.page.click("#sn-spm-gear");
    await h.page.click("#sn-spm-settings .spm-tab[data-tab='cards']");
    await h.page.click("#sn-spm-settings [data-key='pick_check'] label:has-text('Off')");
    await h.page.click("#sn-spm-gear");
    await h.until(() => b.evaluate(() => !document.querySelector(".spm-sk-ckdrawer, .spm-sk-check")), 4000, "gone").catch(() => {});
    await h.wait(600);
    const reads = h.log.checklists.length;
    const off = await b.evaluate(() => { const vis = (e) => !!e && getComputedStyle(e).display !== "none" && getComputedStyle(e).visibility !== "hidden";
      return { bars: [...document.querySelectorAll(".spm-sk-prog")].filter(vis).length, adds: [...document.querySelectorAll(".spm-sk-addck")].filter((e) => getComputedStyle(e).display !== "none").length,
        drawer: !!document.querySelector(".spm-sk-ckdrawer"), boxes: !!document.querySelector(".spm-sk-check") }; });
    check("Checklists off: no checklist bar, drawer, add icon or boxes on any card", openBefore && off.bars === 0 && off.adds === 0 && !off.drawer && !off.boxes, { off, openBefore });
    await h.wait(1500);
    check("Checklists off: no more checklist reads", h.log.checklists.length === reads, { before: reads, after: h.log.checklists.length });
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
