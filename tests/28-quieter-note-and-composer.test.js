// Quiet style, quieter: the note text is lighter than the title, and a note that's due colours only
// its age chip (no tinted row, no amber text). The speech bubble writes a work note on the card
// itself: Save sends one PATCH to the story's Work notes and the line shows it at once; Esc or
// Cancel closes it and writes nothing; an empty note isn't sent; a failed save keeps the text.
// Clicking the rest of the line still opens the story.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");

module.exports = async (check) => {
  const db = seedDb();
  db.STRY0000001.state = "2"; db.STRY0000001.journal = { count: 4, daysAgo: 2, text: "Met with stakeholders, got sign-off" };
  db.STRY0000002.state = "2"; db.STRY0000002.journal = { count: 2, daysAgo: 19, text: "Waiting on the storage quote" };
  const h = await start({ seed: db, settings: { cardStyle: "quiet" } });
  try {
    const b = h.board();
    await h.until(() => b.evaluate(() => /Waiting on/.test(document.querySelector("[id='STRY0000002_id'] .spm-sk-notetext")?.textContent || "")), 8000, "note lines");
    await h.wait(300);
    const look = await b.evaluate(() => {
      const c = (n) => document.getElementById(n + "_id"), cs = (e) => getComputedStyle(e);
      const r2 = c("STRY0000002").querySelector(".spm-sk-noterow"), r1 = c("STRY0000001").querySelector(".spm-sk-noterow");
      const alpha = (col) => { const m = /rgba?\(([^)]+)\)/.exec(col) || /color\(srgb ([^)]+)\)/.exec(col); if (!m) return 1; const p = m[1].split(/[ ,/]+/).filter(Boolean); return p.length > 3 ? Number(p[3]) : 1; };
      return { dueRowBg: cs(r2).backgroundColor, dueText: cs(r2.querySelector(".spm-sk-notetext")).color, calmText: cs(r1.querySelector(".spm-sk-notetext")).color,
        textAlpha: alpha(cs(r1.querySelector(".spm-sk-notetext")).color), chip: cs(r2.querySelector(".spm-sk-chip")).backgroundColor,
        iconShown: cs(r2.querySelector(".spm-sk-noteicon")).visibility, inBox: r2.parentElement.classList.contains("spm-sk-notebox") };
    });
    check("a due note colours only its age chip: no tinted row, the text as light as on a calm note", look.dueRowBg === "rgba(0, 0, 0, 0)" && look.dueText === look.calmText &&
      look.chip !== "rgba(0, 0, 0, 0)" && /^(rgba|color)/.test(look.chip) && look.iconShown === "visible", look);
    check("the note text is lighter than the card text", look.textAlpha < 0.8, look);

    // A calm type scale: the number, the clock and the note's age chip the same small size; the
    // two age chips the same shape; the title larger
    const scale = await b.evaluate(() => { const c = document.getElementById("STRY0000002_id"), fs = (sel) => { const e = c.querySelector(sel); return e ? parseFloat(getComputedStyle(e).fontSize) : null; };
      const chip = c.querySelector(".spm-sk-noterow .spm-sk-chip"), step = c.querySelector(".spm-sk-step");
      return { num: fs(".spm-sk-num"), step: fs(".spm-sk-step"), chip: fs(".spm-sk-noterow .spm-sk-chip"), title: fs(".sn-card-component_headline"), note: fs(".spm-sk-noterow"),
        sameShape: !!step && step.textContent !== "" ? getComputedStyle(step).borderTopLeftRadius === getComputedStyle(chip).borderTopLeftRadius && Math.abs(step.getBoundingClientRect().height - chip.getBoundingClientRect().height) < 1.5 : "no clock" }; });
    check("type scale: number, clock and age chip small and equal; note 12px; title 15px; the two chips the same shape", scale.chip === 11 && scale.num === 11.5 && scale.note === 12 && scale.title === 15 &&
      (scale.sameShape === true || scale.sameShape === "no clock"), scale);

    // ⚙ Highlight overdue ages, off: the due chip stays grey
    await h.page.click("#sn-spm-gear");
    await h.page.click("#sn-spm-settings .spm-tab[data-tab='cards']");
    await h.page.click("#sn-spm-settings [data-key='ageColors']");
    await h.until(() => b.evaluate(() => document.getElementById("STRY0000002_id").classList.contains("spm-flat-ages")), 4000, "flat").catch(() => {});
    const flat = await b.evaluate(() => { const r = document.querySelector("[id='STRY0000002_id'] .spm-sk-noterow"); return { cls: r.closest("li").classList.contains("spm-flat-ages"), due: r.classList.contains("spm-sk-due"), chip: getComputedStyle(r.querySelector(".spm-sk-chip")).backgroundColor }; });
    check("Highlight overdue ages off: the overdue chip is grey, like a calm one", flat.cls && flat.due && flat.chip !== look.chip && /^(rgba|color)/.test(flat.chip), { flat, before: look.chip });
    await h.page.click("#sn-spm-settings [data-key='ageColors']");
    await h.page.click("#sn-spm-gear");
    await h.until(() => b.evaluate(() => !document.getElementById("STRY0000002_id").classList.contains("spm-flat-ages")), 4000, "colours back").catch(() => {});

    // Click the speech bubble: a box to write in opens under the line; nothing opens the story
    const sel = "[id='STRY0000001_id']";
    await b.hover(`${sel} .spm-sk-noterow`);
    await b.click(`${sel} .spm-sk-noteicon`);
    await h.until(() => b.evaluate((s) => document.activeElement === document.querySelector(`${s} .spm-sk-composer textarea`), sel), 3000, "composer").catch(() => {});
    const opened = await b.evaluate((s) => ({ box: !!document.querySelector(`${s} .spm-sk-composer textarea`), focused: document.activeElement?.tagName,
      forms: window.formsOpened, quick: window.quickViews }), sel);
    check("the speech bubble opens a box to write in, focused, without opening the story", opened.box && opened.focused === "TEXTAREA" && !opened.forms && !opened.quick, opened);

    // Empty: Save sends nothing. Esc closes without writing.
    await b.click(`${sel} .spm-sk-compsave`);
    await h.wait(300);
    check("an empty note isn't sent", h.log.patches.length === 0, h.log.patches);
    await h.page.keyboard.type("draft I will throw away");
    await h.page.keyboard.press("Escape");
    await h.wait(300);
    const esc = await b.evaluate((s) => ({ box: !!document.querySelector(`${s} .spm-sk-composer`), forms: window.formsOpened, quick: window.quickViews }), sel);
    check("Esc closes the box and writes nothing", !esc.box && h.log.patches.length === 0 && !esc.forms && !esc.quick, esc);

    // A failed save keeps the text and says so
    await h.page.route("**/api/now/table/rm_story/STRY0000001_id", (route) => route.request().method() === "PATCH" ? route.fulfill({ status: 403, body: "{}" }) : route.fallback());
    await b.hover(`${sel} .spm-sk-noterow`);
    await b.click(`${sel} .spm-sk-noteicon`);
    await h.page.keyboard.type("Vendor confirmed the install date");
    await h.page.keyboard.press("Control+Enter");
    await h.until(() => b.evaluate((s) => /Not saved/.test(document.querySelector(`${s} .spm-sk-compmsg`)?.textContent || ""), sel), 3000, "error shown").catch(() => {});
    const fail = await b.evaluate((s) => ({ msg: document.querySelector(`${s} .spm-sk-compmsg`)?.textContent, text: document.querySelector(`${s} .spm-sk-composer textarea`)?.value }), sel);
    check("a failed save says so and keeps the text", /Not saved \(HTTP 403\)/.test(fail.msg || "") && fail.text === "Vendor confirmed the install date", fail);
    await h.page.unroute("**/api/now/table/rm_story/STRY0000001_id");

    // Ctrl+Enter saves: one PATCH to Work notes, the line shows the note at once
    await h.page.keyboard.press("Control+Enter");
    await h.until(() => h.log.patches.some((p) => p.n === "STRY0000001"), 4000, "saved");
    await h.until(() => b.evaluate((s) => /Vendor confirmed/.test(document.querySelector(`${s} .spm-sk-notetext`)?.textContent || ""), sel), 3000, "line updated").catch(() => {});
    const saved = await b.evaluate((s) => { const r = document.querySelector(`${s} .spm-sk-noterow`);
      return { box: !!document.querySelector(`${s} .spm-sk-composer`), chip: r.querySelector(".spm-sk-chip").textContent, text: r.querySelector(".spm-sk-noteq").textContent,
        forms: window.formsOpened, quick: window.quickViews }; }, sel);
    check("Save sends one PATCH with just the work note", h.log.patches.length === 1 && JSON.stringify(h.log.patches[0].body) === JSON.stringify({ work_notes: "Vendor confirmed the install date" }), h.log.patches);
    check("the line shows the new note at once (today), and the box closes", !saved.box && saved.chip === "today" && saved.text === "“Vendor confirmed the install date”" && !saved.forms && !saved.quick, saved);
    await h.until(() => b.evaluate((s) => /KK/.test(document.querySelector(`${s} .spm-sk-notewho`)?.textContent || ""), sel), 4000, "author re-read").catch(() => {});
    const who = await b.evaluate((s) => document.querySelector(`${s} .spm-sk-notewho`)?.textContent, sel);
    check("then the author's name is read back from the story", who === "– KK", who);
    check("the save is in the activity log", (await h.history()).some((m) => /STRY0000001 work note added from the card/.test(m)), await h.history());

    // Cancel button; then the rest of the line still opens the story
    await b.hover(`${sel} .spm-sk-noterow`);
    await b.click(`${sel} .spm-sk-noteicon`);
    await b.click(`${sel} .spm-sk-compbar .spm-sk-compbtn:not(.spm-sk-compsave)`);
    await h.wait(200);
    check("Cancel closes the box", !(await b.evaluate((s) => !!document.querySelector(`${s} .spm-sk-composer`), sel)), "");
    await b.click(`${sel} .spm-sk-notetext`);
    await h.wait(300);
    check("clicking the note itself still opens the story", await b.evaluate(() => window.formsOpened + window.quickViews > 0), "");
    check("only one PATCH in all", h.log.patches.length === 1, h.log.patches);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
