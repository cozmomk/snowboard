// ⚙ > Fields every story should have: the E/T/P list is now a setting. Untick a field and its
// tag goes from the cards; add your own (field name, letter, label) and cards missing it get the
// tag; a name the story table doesn't return is reported in ⚙ instead of tagging every card; bad
// names are refused; the list is kept across page loads.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");
const tags = (b) => b.evaluate(() => Object.fromEntries(["STRY0000001", "STRY0000002"].map((n) =>
  [n, document.querySelector(`[id='${n}_id'] .spm-miss`)?.textContent || ""])));
const BOX = "#sn-spm-settings .spm-required-fields";

module.exports = async (check) => {
  const db = seedDb(); db.STRY0000002.epic = "EP1";
  const h = await start({ seed: db });
  try {
    const b = h.board();
    await h.until(async () => (await tags(b)).STRY0000002 === "EP", 8000, "default tags");
    check("default list: Enhancement, Theme, Product (T on #1, E P on #2)", JSON.stringify(await tags(b)) === JSON.stringify({ STRY0000001: "T", STRY0000002: "EP" }));
    await h.page.click("#sn-spm-gear");
    const rows = () => h.page.evaluate((box) => [...document.querySelectorAll(`${box} [data-field]`)].map((r) => `${r.dataset.field}:${r.querySelector("input").checked}`), BOX);
    check("⚙ lists the three fields, all ticked", (await rows()).join() === "enhancement:true,theme:true,product:true", await rows());

    await h.page.click(`${BOX} [data-field='theme']`);
    await h.until(async () => (await tags(b)).STRY0000001 === "", 5000, "theme off");
    check("untick Theme: the T tag goes", JSON.stringify(await tags(b)) === JSON.stringify({ STRY0000001: "", STRY0000002: "EP" }));

    const add = async (field, icon, label) => {
      if (await h.page.isVisible(`${BOX} button:text("+ Field")`)) await h.page.click(`${BOX} button:text("+ Field")`);
      const inputs = await h.page.$$(`${BOX} .spm-add-field input`);
      await inputs[0].fill(field); await inputs[1].fill(icon); await inputs[2].fill(label);
      await h.page.click(`${BOX} button:text("Add")`);
    };
    await add("bad name", "X", "Bad");
    check("a bad field name is refused", await h.page.evaluate((box) => /letters, digits and underscores/.test(document.querySelector(box).textContent), BOX));
    await add("epic", "Ep", "Epic");
    await h.until(async () => (await tags(b)).STRY0000001 === "Ep", 6000, "epic tag");
    check("add Epic (Ep): cards without an epic get the tag, the one with an epic doesn't", JSON.stringify(await tags(b)) === JSON.stringify({ STRY0000001: "Ep", STRY0000002: "EP" }));
    check("the tag's tooltip names the field", await b.evaluate(() => /Missing Epic/.test(document.querySelector("[id='STRY0000001_id'] .spm-miss").title)));

    await add("u_not_here", "N", "Not here");
    await h.until(() => h.page.evaluate(() => (window.__spmHealth || []).some((x) => /"u_not_here" isn't returned/.test(x.msg))), 6000, "reported");
    const t = await tags(b);
    check("a field the story table doesn't return: reported in ⚙, and no N tags", !/N/.test(t.STRY0000001 + t.STRY0000002) &&
      await h.page.evaluate(() => (window.__spmHealth || []).some((x) => /the N tag \(Not here\); check the name in ⚙/.test(x.msg))), t);

    await h.page.reload();
    await h.until(() => h.board() && h.board().evaluate(() => /Ep/.test(document.querySelector("[id='STRY0000001_id'] .spm-miss")?.textContent || "")), 8000, "after reload");
    await h.page.click("#sn-spm-gear");
    const kept = await rows();
    check("the list is kept across page loads", kept.join() === "enhancement:true,theme:false,product:true,epic:true,u_not_here:true", kept);
    await h.page.click(`${BOX} [data-field='u_not_here'] button`);
    check("a field you added can be removed", await h.page.evaluate((box) => !document.querySelector(`${box} [data-field='u_not_here']`), BOX));
  } finally { await h.close(); }
};
