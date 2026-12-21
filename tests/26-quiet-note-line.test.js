// Quiet style: the latest work note as its own line, `2d “Met with stakeholders, got sign-off” – KK` (the author's initials right after the quote),
// with the age in a chip; the line is the button (click opens the story form, a speech-bubble icon
// shows on hover); 14+ days without a note on a story in progress makes it soft amber with the icon
// always shown; no notes yet reads "No work notes yet". The top line shows time in this step as a
// clock (from the audit history, else the record history), and the state only when the column
// doesn't already say it. With neither: the story's age, "30d old", with a note in ⚙.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");

const board = (audit) => {
  const db = seedDb();
  db.STRY0000001.state = "2"; db.STRY0000001.journal = { count: 4, daysAgo: 2, text: "Met with stakeholders, got sign-off" }; db.STRY0000001.stepDays = 3;
  db.STRY0000002.state = "2"; db.STRY0000002.journal = { count: 2, daysAgo: 19, text: "Waiting on the storage quote" }; db.STRY0000002.assignee = "U2"; db.STRY0000002.stepDays = 21;
  db.STRY0000003.state = "1"; db.STRY0000003.journal = undefined; db.STRY0000003.updatedDays = 4;   // Draft, no notes (column "Ready")
  if (!audit) Object.defineProperty(db, "auditDenied", { value: true });
  return db;
};
const look = (b) => b.evaluate(() => Object.fromEntries(["STRY0000001", "STRY0000002", "STRY0000003"].map((n) => {
  const c = document.getElementById(n + "_id"), row = c.querySelector(".spm-sk-noterow"), top = c.querySelector(".spm-sk-top");
  const vis = (e) => !!e && getComputedStyle(e).display !== "none" && getComputedStyle(e).visibility !== "hidden";
  return [n, row && { chip: vis(row.querySelector(".spm-sk-chip")) ? row.querySelector(".spm-sk-chip").textContent : "", text: row.querySelector(".spm-sk-noteq").textContent + (row.querySelector(".spm-sk-notewho").textContent ? " " + row.querySelector(".spm-sk-notewho").textContent : ""),
    whoRight: (() => { const q = row.querySelector(".spm-sk-noteq").getBoundingClientRect(), w = row.querySelector(".spm-sk-notewho").getBoundingClientRect(); return !w.width || (w.left >= q.right - 0.5 && w.left - q.right < 10); })(),
    label: row.getAttribute("aria-label"),
    whoWhole: (() => { const w = row.querySelector(".spm-sk-notewho"); return !w.textContent || w.scrollWidth <= w.clientWidth + 1; })(),
    due: row.classList.contains("spm-sk-due"), icon: vis(row.querySelector(".spm-sk-noteicon")), belowTitle: row.getBoundingClientRect().top > c.querySelector(".sn-card-component_headline").getBoundingClientRect().bottom,
    status: vis(top.querySelector(".spm-sk-status")) ? top.querySelector(".spm-sk-status").textContent : "", step: top.querySelector(".spm-sk-step").textContent, clock: !!top.querySelector(".spm-sk-step svg"),
    stepDue: top.querySelector(".spm-sk-step").classList.contains("spm-sk-due"), oldPill: vis(c.querySelector(".spm-sk-activity")) || vis(c.querySelector(".spm-sk-addnote")) }];
})));

module.exports = async (check) => {
  const h = await start({ seed: board(true), settings: { cardStyle: "quiet" } });
  try {
    const b = h.board();
    await h.until(async () => { const l = await look(b); return l.STRY0000001 && /Met with/.test(l.STRY0000001.text) && /^21d$/.test(l.STRY0000002.step); }, 8000, "note lines");
    await h.wait(400);
    const l = await look(b);
    check("the latest note as its own line: age chip, the note, the author", l.STRY0000001.chip === "2d" && l.STRY0000001.text === "“Met with stakeholders, got sign-off” – KK" && l.STRY0000001.belowTitle, l.STRY0000001);
    check("the author's initials sit right after the quote; the full name is in the label", Object.values(l).every((x) => x.whoRight) && /, by Kim Kay/.test(l.STRY0000001.label), l);
    check("a recent note: calm, the icon hidden until hover", !l.STRY0000001.due && !l.STRY0000001.icon, l.STRY0000001);
    check("the initials are never cut off; the quote shortens instead", Object.values(l).every((x) => x.whoWhole), l);
    check("14+ days without a note, in progress: soft amber with the icon shown", l.STRY0000002.chip === "19d" && l.STRY0000002.due && l.STRY0000002.icon && /Waiting on the storage quote” – AL/.test(l.STRY0000002.text), l.STRY0000002);
    check("no notes yet on a Draft story: plain 'No work notes yet', no nudge", l.STRY0000003.text === "No work notes yet" && !l.STRY0000003.chip && !l.STRY0000003.due, l.STRY0000003);
    check("time in this step from the audit history: a clock with 3d, 21d; amber after 14", l.STRY0000001.step === "3d" && l.STRY0000002.step === "21d" && l.STRY0000001.clock &&
      l.STRY0000002.stepDue && !l.STRY0000001.stepDue, l);
    check("a story never moved counts from its creation", /^\d+d$/.test(l.STRY0000003.step) && l.STRY0000003.clock, l.STRY0000003.step);
    await b.hover("[id='STRY0000002_id'] .spm-sk-step");
    await h.until(() => b.evaluate(() => /for 21 days/.test(document.querySelector(".spm-note-tip")?.textContent || "")), 3000, "step tip").catch(() => {});
    const stip = (await b.evaluate(() => document.querySelector(".spm-note-tip")?.innerText || "")).split("\n").map((x) => x.trim());
    check("hovering the clock says the step, since when, and the story's age", stip[0] === "Work in progress for 21 days" && /^since /.test(stip[1]) && /^Story opened .* \(\d+ days ago\)$/.test(stip[2]), stip);
    await h.page.mouse.move(0, 0);
    check("the state shows only when the column doesn't say it", l.STRY0000002.status === "Work in progress" && l.STRY0000003.status === "Draft" && l.STRY0000001.status === "Work in progress", l);
    check("the footer note pill and slots are gone in this style", Object.values(l).every((x) => !x.oldPill), l);
    check("note texts read once per story, from the story's Work notes", h.log.noteTexts.length >= 1 && h.log.noteTexts.every((q) => !/STRY0000003/.test(q)), h.log.noteTexts);

    await b.hover("[id='STRY0000001_id'] .spm-sk-noterow");
    await h.wait(300);
    check("hover: the icon shows", (await look(b)).STRY0000001.icon);
    await b.click("[id='STRY0000001_id'] .spm-sk-noterow");
    await h.until(() => b.evaluate(() => window.quickViews === 1), 4000, "card view");
    check("click: opens the story in the card view (one story view), not the form", await b.evaluate(() => window.quickViews === 1 && window.formsOpened === 0));
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }

  // Audit history refused: the record history (what the activity stream shows) instead
  const seed2 = board(false); seed2.STRY0000003.noHistory = true;
  const h2 = await start({ seed: seed2, settings: { cardStyle: "quiet" } });
  try {
    const b = h2.board();
    await h2.until(async () => (await look(b)).STRY0000002?.step === "21d", 8000, "from history");
    await h2.wait(300);
    const l = await look(b);
    check("audit history refused: time in step from the record history (3d, 21d, clock)", l.STRY0000001.step === "3d" && l.STRY0000002.step === "21d" && l.STRY0000002.clock && l.STRY0000002.stepDue, l);
    check("a story with no history kept yet shows its age, labelled 'old', no clock", l.STRY0000003.step === "30d old" && !l.STRY0000003.clock, l.STRY0000003);
    check("no note in ⚙ while the record history works", !(await h2.page.evaluate(() => (window.__spmHealth || []).some((x) => /audit history/.test(x.msg)))));
  } finally { await h2.close(); }

  // Neither readable: each story's age, and a note in ⚙
  const seed3 = board(false); Object.defineProperty(seed3, "historyDenied", { value: true });
  const h3 = await start({ seed: seed3, settings: { cardStyle: "quiet" } });
  try {
    const b = h3.board();
    await h3.until(async () => /old/.test((await look(b)).STRY0000002?.step || ""), 8000, "age fallback");
    const l = await look(b);
    check("neither history readable: the story's age ('30d old'), no amber, and a note in ⚙", l.STRY0000002.step === "30d old" && !l.STRY0000002.stepDue && !l.STRY0000002.clock &&
      await h3.page.evaluate(() => (window.__spmHealth || []).some((x) => x.level === "note" && /audit history and record history/.test(x.msg))), { l, h: await h3.page.evaluate(() => window.__spmHealth) });
    await b.hover("[id='STRY0000002_id'] .spm-sk-step");
    await h3.until(() => b.evaluate(() => /Story opened/.test(document.querySelector(".spm-note-tip")?.textContent || "")), 3000, "age tip").catch(() => {});
    const atip = await b.evaluate(() => document.querySelector(".spm-note-tip")?.innerText || "");
    check("its hover says it's the story's age and why", /^Story opened/.test(atip.trim()) && /isn't readable/.test(atip), atip);
  } finally { await h3.close(); }
};
