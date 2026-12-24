// The story view's right column in the person's own order: hold a section's grip to shrink them all to
// titles, drag, let go. The same order on every story; arrow keys do it too;
// Esc and a plain click change nothing; ⚙ puts the standard order back.
const { start } = require("./lib/harness");

const STANDARD = "status,people,planning,classification,more fields,checklist,labels,attachments";
module.exports = async (check) => {
  const h = await start({ settings: { cardStyle: "quiet" }, viewport: { width: 1600, height: 700 } });
  try {
    const open = async (num) => {
      const b = h.board();
      await h.until(() => b.evaluate((n) => !!document.querySelector(`[id='${n}_id'] .spm-sk-num`), num), 8000, "card");
      await b.evaluate(() => { document.querySelector(".vtb-card-details-modal")?.remove(); window.cardDetailsOn = true; });
      await b.click(`[id='${num}_id'] .spm-sk-num`);
      await h.until(() => b.evaluate(() => document.querySelectorAll(".spm-uv-grp[data-grp]").length === 8 && document.querySelectorAll(".spm-uv-label").length === 3), 8000, "sections");
      await b.evaluate(() => { const a = document.querySelector(".sn-aside-wrapper"); a.style.height = "560px"; a.style.boxSizing = "border-box"; });   // the live board gives it a height
      await h.wait(300);
    };
    const look = () => h.board().evaluate(() => {
      const a = document.querySelector(".sn-aside-wrapper"), box = a.getBoundingClientRect();
      const gs = [...a.querySelectorAll(".spm-uv-grp[data-grp]")].map((g) => ({ id: g.dataset.grp, top: g.getBoundingClientRect().top - box.top, h: g.offsetHeight })).sort((x, y) => x.top - y.top);
      return { order: gs.map((g) => g.id).join(), gs, scroll: a.scrollTop, arr: a.classList.contains("spm-uv-arr"), text: a.innerText,
        saved: JSON.parse(localStorage.getItem("sn_spm_settings")).cvOrder, open: !!document.querySelector(".vtb-card-details-modal") };
    });
    const grip = async (id) => {   // hover a section, then its grip; returns the grip's middle
      const g = await h.board().$(`[data-grp='${id}']`);
      await g.scrollIntoViewIfNeeded(); await g.hover();
      const box = await (await g.$(".spm-uv-grip")).boundingBox();
      return { x: box.x + 18, y: box.y + 12 };
    };
    const m = h.page.mouse;
    await open("STRY0000003");
    const l0 = await look();
    check("the standard order until someone changes it", l0.order === STANDARD && !l0.saved, l0.order);
    await m.move(5, 5); await h.wait(200);
    const op = () => h.board().evaluate(() => Number(getComputedStyle(document.querySelector("[data-grp='people'] .spm-uv-grip")).opacity));
    const rest = await op(); await grip("people"); await h.wait(200);
    check("the grip shows only while a section is hovered", rest === 0 && await op() > 0.3, rest);

    // Hold: titles only, the held one under the pointer
    let p = await grip("attachments");
    await m.move(p.x, p.y); await m.down(); await h.wait(250);
    const l1 = await look();
    const under = await h.board().evaluate(() => { const r = document.querySelector(".spm-uv-held").getBoundingClientRect(); return r.top + r.height / 2; });
    const frameTop = (await (await h.board().$(".sn-aside-wrapper")).boundingBox()).y - await h.board().evaluate(() => document.querySelector(".sn-aside-wrapper").getBoundingClientRect().top);
    check("holding it shrinks every section to its title, all in view", l1.arr && l1.gs.every((g) => g.h === 32 && g.top >= 0 && g.top + g.h <= 560) && !/Assigned to|Create or rename/i.test(l1.text), l1);
    check("the held title stays under the pointer", Math.abs(under + frameTop - p.y) < 2, [under + frameTop, p.y]);
    // Drag it to second place (while the script's own redraws go on), let go
    const second = l1.gs[1];
    const to = frameTop + await h.board().evaluate((t) => document.querySelector(".sn-aside-wrapper").getBoundingClientRect().top + t, second.top) + 16;
    await m.move(p.x, (p.y + to) / 2, { steps: 5 }); await h.wait(700); await m.move(p.x, to, { steps: 8 }); await h.wait(250);
    const mid = await look();
    await m.up(); await h.wait(250);
    const l2 = await look(), want = "status,attachments,people,planning,classification,more fields,checklist,labels";
    check("the others make room while it's dragged; nothing saved yet", mid.order === want && mid.arr && !mid.saved, mid.order);
    check("letting go: full size again, in the new order, saved", l2.order === want && !l2.arr && l2.gs[0].h > 60 && (l2.saved || []).join() === want, l2);
    const at = l2.gs[1];
    check("scrolled so the moved section is in view, where it was let go", at.top >= 0 && at.top + at.h <= 560 &&
      (Math.abs(at.top - second.top) < 3 || l2.scroll === 0), { at, second, scroll: l2.scroll });

    // Down to the last place: the column scrolls there
    p = await grip("status");
    await m.move(p.x, p.y); await m.down(); await m.move(p.x, p.y + 500, { steps: 10 }); await h.wait(250); await m.up(); await h.wait(250);
    const l3 = await look(), last = l3.gs[7];
    check("dropped last: the column is scrolled to it, in full view", last.id === "status" && l3.scroll > 0 && last.top >= 0 && last.top + last.h <= 560, l3);

    // Esc while dragging, and a click without dragging, change nothing
    p = await grip("people");
    const l4 = await look();
    await m.move(p.x, p.y); await m.down(); await m.move(p.x, p.y + 150, { steps: 5 }); await h.page.keyboard.press("Escape"); await h.wait(250); await m.up();
    const l5 = await look();
    check("Esc puts it back and keeps the story open", l5.open && !l5.arr && l5.order === l4.order && l5.scroll === l4.scroll, [l5, l4]);
    p = await grip("labels");
    const l6 = await look();
    await m.move(p.x, p.y); await m.down(); await m.up(); await h.wait(250);
    const l7 = await look();
    check("a plain click changes nothing", !l7.arr && l7.order === l6.order && l7.scroll === l6.scroll, [l7, l6]);

    // Without a mouse; text being typed stays
    await h.board().fill(".spm-uv-ckadd input", "Half typed");
    await h.board().focus("[data-grp='people'] .spm-uv-grip");
    await h.page.keyboard.press("ArrowUp"); await h.wait(250);
    const l8 = await look(), k = await h.board().evaluate(() => ({ focus: document.activeElement.className, said: document.querySelector(".spm-uv-said").textContent, typed: document.querySelector(".spm-uv-ckadd input").value }));
    check("↑ on a grip moves its section up one, keeps the focus and says so", l8.order.startsWith("people,attachments,") && k.focus === "spm-uv-grip" && k.said === "People: 1 of 8", [l8.order, k]);
    check("text being typed in the column is kept", k.typed === "Half typed", k);
    await h.board().evaluate(() => { document.querySelector(".spm-uv-panels").dataset.key = ""; }); await h.wait(900);   // drawn again, as when an attachment comes in
    check("...also when the column is drawn again meanwhile", await h.board().evaluate(() => document.querySelector(".spm-uv-panels").dataset.key !== "" && document.querySelector(".spm-uv-ckadd input").value === "Half typed"));
    await h.page.keyboard.press("Tab");
    const tabbed = [];
    for (let i = 0; i < 9; i++) { tabbed.push(await h.board().evaluate(() => document.activeElement.closest("[data-grp]")?.dataset.grp)); await h.page.keyboard.press("Tab"); }
    check("Tab goes through the sections as they are shown", [...new Set(tabbed)].slice(0, 2).join() === "people,attachments", tabbed);

    const edge = await h.board().evaluate(() => { const f = [...document.querySelectorAll(".sn-stream button, .spm-cv-tab")].filter((x) => x.getClientRects().length).pop(); f.focus(); return !!f; });
    let into = ""; for (let i = 0; i < 12 && !into; i++) { await h.page.keyboard.press("Tab"); into = await h.board().evaluate(() => document.activeElement.closest(".sn-aside-wrapper") ? document.activeElement.closest("[data-grp]")?.dataset.grp || "?" : ""); }
    await h.page.keyboard.press("Shift+Tab");
    const out = await h.board().evaluate(() => !document.activeElement.closest(".sn-aside-wrapper"));
    check("Tab enters the column at its top section, and Shift+Tab leaves it from there", edge && into === "people" && out, [edge, into, out]);

    // Another story
    await open("STRY0000001");
    const l9 = await look();
    check("another story has the same order", l9.order === l8.order, l9.order);
    await h.board().evaluate(() => { const s = JSON.parse(localStorage.getItem("sn_spm_settings")); s.checklists = false; localStorage.setItem("sn_spm_settings", JSON.stringify(s)); });
    await h.until(() => h.board().evaluate(() => !document.querySelector("[data-grp='checklist']")), 4000, "no checklist");
    await h.board().focus("[data-grp='labels'] .spm-uv-grip"); await h.page.keyboard.press("ArrowUp"); await h.wait(200);
    const l10 = await look();
    check("a section that isn't shown keeps its place", l10.saved.length === 8 && l10.saved.indexOf("checklist") > l10.saved.indexOf("classification"), l10.saved);

    // A page where the column has no height of its own: it keeps its size, so the held title stays on show
    await h.board().evaluate(() => { document.querySelector(".sn-aside-wrapper").style.height = ""; });
    p = await grip("planning");
    await m.move(p.x, p.y); await m.down(); await m.move(p.x, p.y - 40, { steps: 5 }); await h.wait(250);
    const free = await h.board().evaluate(() => { const r = document.querySelector(".spm-uv-held").getBoundingClientRect(), e = document.elementFromPoint(r.left + 60, r.top + 16); return !!e && !!e.closest(".spm-uv-held"); });
    await h.page.keyboard.press("Escape"); await m.up(); await h.wait(250);
    check("a column without a fixed height keeps the held title on show, and gets its own height back", free && await h.board().evaluate(() => !document.querySelector(".sn-aside-wrapper").style.minHeight), free);

    // ⚙ > Card view > Section order > Reset
    await h.until(() => h.page.evaluate(() => !!document.getElementById("sn-spm-gear")), 5000, "gear");
    await h.page.click("#sn-spm-gear");
    await h.until(() => h.page.evaluate(() => !!document.querySelector("#sn-spm-settings")), 3000, "settings");
    await h.page.evaluate(() => [...document.querySelectorAll("#sn-spm-settings [role=tab]")].find((t) => t.textContent === "Card view").click());
    const row = () => h.page.evaluate(() => { const r = document.querySelector("#sn-spm-settings [data-key='cvOrder']"); return `${r.textContent}|${r.querySelector("button").disabled}`; });
    const r1 = await row();
    await h.page.evaluate(() => document.querySelector("#sn-spm-settings [data-key='cvOrder'] button").click());
    await h.wait(1200);
    const r2 = await row(), l11 = await look();
    check("⚙ > Section order > Reset puts the standard order back, on the open story too", /yours/.test(r1) && /false$/.test(r1) && /standard/.test(r2) && /true$/.test(r2) && !l11.saved &&
      l11.order === STANDARD.replace("checklist,", ""), [r1, r2, l11.order]);
    check("nothing is read or saved in ServiceNow for this; no page errors", !h.log.patches.length && h.log.errors.length === 0, [h.log.patches, h.log.errors]);
  } finally { await h.close(); }
};
