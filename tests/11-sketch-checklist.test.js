// Sketch layout checklist boxes: each box's tooltip is its item's name (read from checklist_item,
// in the checklist's order, ticked as recorded), a finished checklist turns all green, and without
// access to the item names the boxes still show from the board's own "N of M".
const { start } = require("./lib/harness");

const boxes = (b, n) => b.evaluate((n) => [...document.querySelectorAll(`[id='${n}_id'] .spm-sk-box`)].map((x) => ({
  tip: x.title, done: x.classList.contains("spm-sk-done"), bg: getComputedStyle(x).backgroundColor })), n);

module.exports = async (check) => {
  const h = await start({ settings: { sketchCards: true, quietCards: false } });
  try {
    const b = h.board();
    await h.until(async () => (await boxes(b, "STRY0000001"))[0]?.tip === "Write the spec", 8000, "item names");
    const s1 = await boxes(b, "STRY0000001"), s3 = await boxes(b, "STRY0000003");
    check("hovering a box shows its checklist item", s1.map((x) => x.tip).join("|") === "Write the spec|Review with the team (done)|Sign-off", s1);
    check("the ticked box is the item that's done, not just the first", s1.map((x) => x.done).join() === "false,true,false", s1);
    check("a partly done checklist isn't green", s1.every((x) => x.bg !== "rgb(46, 125, 50)"), s1);
    const whole = await b.evaluate(() => { const c = document.querySelector("[id='STRY0000003_id'] .spm-sk-check"); return { cls: c.classList.contains("spm-sk-complete"), tip: c.getAttribute("aria-label") }; });
    check("a finished checklist shows all boxes filled green", s3.length === 2 && s3.every((x) => x.done && x.bg === "rgb(46, 125, 50)") && whole.cls && /complete/.test(whole.tip), { s3, whole });
    check("item names read only for cards with a checklist, asking for the ids (to save a tick, to add an item), name and completion only",
      h.log.checklists.length > 0 && h.log.checklists.every((r) => r.fields === "sys_id,checklist,checklist.document,name,complete,order" && !/STRY0000002/.test(r.query)), h.log.checklists);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }

  const h2 = await start({ settings: { sketchCards: true, quietCards: false } });
  try {
    h2.db.checklistDenied = true;
    const b = h2.board();
    const notes = () => b.evaluate(() => (window.top.__spmHealth || []).filter((x) => /checklist item names/.test(x.msg)).map((x) => x.level));
    await h2.until(async () => (await notes()).length > 0, 8000, "refused");
    await h2.wait(600);
    const s1 = await boxes(b, "STRY0000001");
    check("refused: boxes still show from the board's count, with numbered tooltips, and one note (an access limit, not a breakage)",
      s1.length === 3 && s1[0].done && s1[0].tip === "Checklist item 1 of 3 (done)" && (await notes()).join() === "note", { s1 });
  } finally { await h2.close(); }
};
