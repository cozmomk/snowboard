// While a story is open the status box never covers it: it is a bar along the bottom and ServiceNow's
// popup ends above it. A field that's empty is named there, and "not needed" stops it.
const { start } = require("./lib/harness");

module.exports = async (check) => {
  // A screen too short for the popup at full height, as on a laptop
  const h = await start({ viewport: { width: 1312, height: 600 } });
  const geometry = () => h.page.evaluate(() => {
    const board = [...document.querySelectorAll("iframe")].find((f) => f.contentDocument.querySelector(".sn-vtb"));
    const y = board.getBoundingClientRect().top, bottom = (s) => Math.round(board.contentDocument.querySelector(s).getBoundingClientRect().bottom + y);
    const box = (s) => document.querySelector(s).getBoundingClientRect();
    return { bar: Math.round(box("#sn-spm-dock").top), corner: Math.round(box("#sn-spm-controls").top), dialog: bottom(".modal-dialog"), form: bottom("#classic_iframe"),
      barRight: Math.round(box("#sn-spm-dock").right), cornerLeft: Math.round(box("#sn-spm-controls").left) };
  });
  const clear = (g) => [g.dialog, g.form].every((b) => b <= g.bar && b <= g.corner);
  const notes = () => h.page.evaluate(() => [...document.querySelectorAll("#sn-spm-dock .spm-warn")].map((n) => n.innerText));
  try {
    await h.turnOn();
    await h.board().evaluate(() => openStory("STRY0000001"));
    await h.until(async () => /STRY0000001 is missing/.test((await notes()).join()), 8000, "the note");
    await h.wait(1200);
    let g = await geometry();
    check("the story ends above the status bar and the corner buttons", clear(g), g);
    check("the bar stops before the corner buttons", g.barRight <= g.cornerLeft, g);
    check("the form keeps a usable height", g.form > 300, g);
    const n = await notes();
    check("the empty field is named once", n.length === 1 && n[0].split("Theme").length === 2, n);

    await h.main().evaluate(() => g_form.setValue("theme", "T1", "Admin Time"));
    await h.until(async () => (await notes()).length === 0, 5000, "note gone");
    check("filled in: the note goes", true);
    await h.main().evaluate(() => g_form.setValue("product", "", ""));
    await h.until(async () => /Product/.test((await notes()).join()), 5000, "product");
    await h.page.click("#sn-spm-missing button");
    await h.until(async () => (await notes()).length === 0, 5000, "dismissed");
    const keys = await h.page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("sn_spm_dismissed"))));
    check("not needed: remembered for that story", keys.join() === "STRY0000001:product", keys);

    // The live form scrolls in an area as tall as the frame less its own header, not counting ours
    const area = () => h.main().evaluate(() => { const n = document.getElementById("rm_story.form_scroll"); return { bottom: Math.round(n.getBoundingClientRect().bottom), frame: innerHeight, height: n.style.height }; });
    const before = await h.main().evaluate(() => {
      const n = document.getElementById("sec1"); n.id = "rm_story.form_scroll"; n.style.overflow = "auto"; n.style.boxSizing = "border-box"; n.style.height = "10px";
      const card = document.getElementById("sn-spm-card").offsetHeight + 12;
      n.style.height = `${Math.round(innerHeight - n.getBoundingClientRect().top + card)}px`;
      return { height: n.style.height, over: n.getBoundingClientRect().bottom - innerHeight };
    });
    await h.wait(1200);
    let a = await area();
    check("the end of the form can be scrolled to: its area ends inside the frame", before.over > 30 && a.bottom <= a.frame, { before, a });

    await h.page.click("#sn-spm-toggle-v2");
    await h.wait(1200);
    check("mode off: the popup gets its own size back", await h.board().evaluate(() => document.querySelector("#classic_iframe").style.height === "560px" && !document.querySelector(".modal-dialog").style.height));
    a = await area();
    check("mode off: the form's area gets ServiceNow's height back", a.height === before.height, { before, a });
    await h.page.click("#sn-spm-toggle-v2");
    await h.board().evaluate(() => document.querySelector(".modal").remove());
    await h.until(() => h.page.evaluate(() => { const d = document.getElementById("sn-spm-dock"); return d && !d.classList.contains("spm-bar") && Math.round(d.getBoundingClientRect().width) === 460; }), 8000, "corner box");
    check("no story open: the status box is back in the corner", true);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
