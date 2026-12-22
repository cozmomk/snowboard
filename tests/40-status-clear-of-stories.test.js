// While a story is open the status box never covers it: it is a bar along the bottom and the
// popups end above it. A field empty on both the copy and the original is mentioned once, and
// "not needed" covers both; a field empty on only one of them says which.
const { start } = require("./lib/harness");

module.exports = async (check) => {
  // A screen too short for the popups at full height, as on a laptop
  const h = await start({ viewport: { width: 1312, height: 600 } });
  const geometry = () => h.page.evaluate(() => {
    const board = [...document.querySelectorAll("iframe")].find((f) => f.contentDocument.querySelector(".sn-vtb"));
    const y = board.getBoundingClientRect().top, d = board.contentDocument;
    const bottom = (s) => { const n = d.querySelector(s); return n ? Math.round(n.getBoundingClientRect().bottom + y) : null; };
    const top = (s) => Math.round(document.querySelector(s).getBoundingClientRect().top);
    return { bar: top("#sn-spm-dock"), corner: top("#sn-spm-controls"), dialog: bottom(".modal-dialog"), form: bottom("#classic_iframe"), ref: bottom("#sn-spm-ref-popup"), refForm: bottom("#sn-spm-ref-frame"),
      barRight: Math.round(document.querySelector("#sn-spm-dock").getBoundingClientRect().right), cornerLeft: Math.round(document.querySelector("#sn-spm-controls").getBoundingClientRect().left) };
  });
  const clear = (g) => [g.dialog, g.form, g.ref, g.refForm].every((b) => b === null || (b <= g.bar && b <= g.corner));
  const notes = () => h.page.evaluate(() => [...document.querySelectorAll("#sn-spm-dock .spm-warn")].map((n) => n.innerText));
  try {
    await h.turnOn();
    await h.clickRollover("STRY0000001");
    await h.until(() => h.log.copies.length === 1 && h.ref(), 10000, "side by side");
    const copy = h.log.copies[0];
    await h.until(async () => /both stories/.test((await notes()).join()), 6000, "one note for both");
    await h.wait(1200);
    let g = await geometry();
    check("both stories end above the status bar and the corner buttons", g.ref !== null && clear(g), g);
    check("the bar stops before the corner buttons", g.barRight <= g.cornerLeft, g);
    check("the forms keep a usable height", g.form > 300 && g.refForm > 300, g);
    let n = await notes();
    check("a field empty on both is mentioned once", n.length === 1 && n[0].split("Theme").length === 2 && !/STRY/.test(n[0]), n);

    await h.page.click("#sn-spm-banner .spm-link");
    await h.wait(800);
    g = await geometry();
    check("with the history open they still end above it", clear(g), g);
    await h.page.click("#sn-spm-banner .spm-link");

    // Filled on the copy: the original follows, so nothing is missing
    await h.main().evaluate(() => g_form.setValue("theme", "T1", "Admin Time"));
    await h.until(async () => (await notes()).length === 0, 5000, "note gone");
    check("filled on the copy: the original follows and the note goes", await h.ref().evaluate(() => g_form.getValue("theme") === "T1"));
    await h.main().evaluate(() => g_form.setValue("product", "", ""));
    await h.until(async () => (await notes()).length === 1, 5000, "copy only");
    n = await notes();
    check("empty on the copy only: says it's the copy", n[0].includes(`Missing on the copy, ${copy}`) && !/both/.test(n[0]), n);
    await h.ref().evaluate(() => g_form.setValue("product", "", ""));
    await h.until(async () => /both stories/.test((await notes()).join()), 5000, "both again");
    await h.page.click("#sn-spm-missing button");
    await h.until(async () => (await notes()).length === 0, 5000, "dismissed");
    const keys = await h.page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("sn_spm_dismissed"))).sort());
    check("not needed: one click covers both stories", keys.join() === [`${copy}:product`, "STRY0000001:product"].sort().join(), keys);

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

    // Side by side hidden: one popup, still clear, at its own width again
    await h.main().click('button:text("Hide ORIGINAL")');
    await h.wait(1000);
    g = await geometry();
    check("one story open: still clear of the bar", g.ref === null && clear(g), g);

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
