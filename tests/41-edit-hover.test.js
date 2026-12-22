// Every editable field answers the mouse the same way: a light fill and a thin solid border, without
// moving; read-only fields don't react.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");

const look = (el) => {
  const cs = getComputedStyle(el), r = el.getBoundingClientRect();
  return { fill: cs.backgroundColor, line: `${cs.outlineWidth} ${cs.outlineStyle} ${cs.outlineColor}`, radius: cs.borderRadius,
    box: [r.x, r.y, r.width, r.height].map(Math.round).join(), border: cs.borderTopColor };
};

module.exports = async (check) => {
  const db = seedDb();
  db.STRY0000001.state = "2"; db.STRY0000001.ac = "Floor plans imported";
  const h = await start({ seed: db, settings: { cardStyle: "metric" } });
  try {
    const b = h.board();
    // the live board's own hover on the Description
    await b.addStyleTag({ content: ".sn-focus-textarea-value{border:1px solid transparent;border-radius:3px}.sn-focus-textarea-value:hover{border-color:rgb(31,132,118)}" });
    const hovered = async (sel) => {
      const el = await b.$(sel);
      await h.page.mouse.move(2, 2);
      const rest = await el.evaluate(look);
      await el.hover(); await h.wait(150);
      return { rest, on: await el.evaluate(look) };
    };
    await h.until(() => b.evaluate(() => !!document.querySelector("[id='STRY0000001_id'] .spm-rail-pts")), 8000, "card");
    await h.wait(800);   // the card grows as its note and checklist load
    const looks = { "card points": await hovered("[id='STRY0000001_id'] .spm-rail-pts") };

    await b.evaluate(() => { window.cardDetailsOn = true; });
    await b.click("[id='STRY0000001_id'] .spm-sk-num");
    await h.until(() => b.evaluate(() => document.querySelectorAll(".spm-uv-panels .spm-uv-grp").length >= 3), 6000, "view");
    await h.wait(600);
    looks["side field"] = await hovered(".spm-uv-side .spm-uv-f .spm-uv-val:not(.spm-uv-ro)");
    looks.title = await hovered(".spm-uv-ttl .spm-uv-val");
    looks["acceptance criteria"] = await hovered(".spm-uv-crit .spm-uv-val");
    looks.description = await hovered(".sn-focus-textarea-value");
    looks["sprint in the facts strip"] = await hovered(".spm-cv-facts .spm-uv-val");
    looks["points in the facts strip"] = await hovered(".spm-cv-pts");
    for (const [name, { rest, on }] of Object.entries(looks)) {
      check(`${name}: hover adds a fill and a 1px solid border`, on.fill !== rest.fill && /^1px solid/.test(on.line) && on.radius === "4px", { rest, on });
      check(`${name}: hover doesn't move the field`, on.box === rest.box, { rest, on });
    }
    check("the Description doesn't show the board's own hover border too", looks.description.on.border === "rgba(0, 0, 0, 0)", looks.description);
    const ro = await hovered(".spm-uv-val.spm-uv-ro");
    check("a read-only field doesn't react", JSON.stringify(ro.rest) === JSON.stringify(ro.on), ro);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }

  const q = await start({ settings: { cardStyle: "quiet" } });
  try {
    const b = q.board();
    await q.until(() => b.evaluate(() => !!document.querySelector(".spm-sk-pts")), 8000, "pill");
    const el = await b.$(".spm-sk-pts");
    const rest = await el.evaluate(look);
    await el.hover(); await q.wait(150);
    const on = await el.evaluate(look);
    check("points beside the avatar: same fill and border, in the pill's own shape", on.fill !== rest.fill && /^1px solid/.test(on.line) && on.radius === rest.radius && on.box === rest.box, { rest, on });
  } finally { await q.close(); }
};
