// The story view's tabs and their status dots. Description & criteria is the first tab, red while the
// acceptance criteria are empty. Work notes: red when the user is tagged in a note they haven't answered,
// else green with a note in the last 14 days, else yellow (not in Draft, Ready or finished states).
// Each dot says why in words: a tooltip, and text for screen readers.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");

const open = async (h, b, sel, num) => {
  await b.evaluate(() => document.querySelector(".vtb-card-details-modal")?.remove());
  await h.wait(700);   // the script sees it closed
  await b.click(`[id='${num}_id'] ${sel}`);
  await h.until(() => b.evaluate(() => !!document.querySelector(".spm-cv-tabs") && document.querySelectorAll(".spm-uv-side .spm-uv-f").length > 6), 6000, "story");
  await h.wait(700);
};
const dots = (b) => b.evaluate(() => Object.fromEntries([...document.querySelectorAll(".spm-cv-tab")].map((t) => { const d = t.querySelector(".spm-dot");
  return [t.dataset.k, d ? `${d.dataset.tone}:${d.textContent.trim()}` : ""]; })));
const on = (b) => b.evaluate(() => document.querySelector(".spm-cv-tab[aria-pressed='true']")?.dataset.k);

const run = async (check, journal, state, activity, ac, body) => {
  const db = seedDb();
  Object.assign(db.STRY0000001, { state, ac, journal });
  if (activity) db.activity = activity;
  const h = await start({ seed: db, settings: { cardStyle: "quiet" } });
  try {
    const b = h.board();
    await h.until(() => b.evaluate(() => !!document.querySelector("[id='STRY0000001_id'] .spm-sk-num")), 8000, "card");
    await b.evaluate(() => { window.cardDetailsOn = true; window.NOW = Object.assign(window.NOW || {}, { user_display_name: "Kim Kay" }); });
    await open(h, b, ".spm-sk-num", "STRY0000001");
    await body(h, b);
    check(`no page errors (${state}, ${journal ? journal.daysAgo : "no notes"})`, h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};

module.exports = (check) => Promise.all([
  // Criteria empty, a recent note, tagged and not answered
  run(check, { count: 2, daysAgo: 4 }, "2", [["note", "Kim Kay", "12-18-2026 10:00:00", "Checklist item checked: Write the spec"], ["note", "Ann Lee", "12-17-2026 10:00:00", "Hi <a>@Kim&nbsp;Kay</a>, can you check?"], ["note", "Kim Kay", "12-10-2026 10:00:00", "Started"]], "&lt;p&gt;&lt;/p&gt;", async (h, b) => {
    const d = await dots(b);
    check("acceptance criteria empty: a red dot that names the field", d.story === "crit:Required field missing: Acceptance criteria", d);
    check("tagged and not answered: red, even with a recent note, saying who and how it clears (a checklist tick, which ServiceNow also writes as a note, is not an answer)", d.notes === "crit:You were tagged: Ann Lee, 12-17-2026 10:00:00. Clears when you add a note", d);
    check("no dot on Field changes or Related", d.changes === "" && d.related === "", d);
    const g = await b.evaluate(() => { const t = document.querySelector(".spm-cv-tab[data-k='story']"), r = t.getBoundingClientRect(), x = t.querySelector(".spm-dot").getBoundingClientRect(), n = t.nextElementSibling.getBoundingClientRect();
      return { size: [x.width, x.height].join(), corner: x.top < r.top + r.height / 2 && x.left >= r.right - 4, clear: x.right < n.left, label: t.firstChild.textContent, crit: document.querySelector(".spm-uv-crit").getClientRects().length > 0 }; });
    check("the dot: 8px, on the tab's top-right corner, clear of the next tab", g.size === "8,8" && g.corner && g.clear, g);
    check("the tab is named for what it holds, and shows the criteria", g.label === "Description & criteria" && g.crit, g);
    const wide = await b.evaluate(() => { const v = document.querySelector(".vtb-card-details-description .sn-focus-textarea-value"), was = v.innerHTML; v.textContent = "https://example.com/" + "x".repeat(300);
      const fits = v.scrollWidth <= v.clientWidth + 1; v.innerHTML = was; return fits; });
    check("a long link in the description wraps instead of being cut off", wide);
    await b.hover(".spm-cv-tab[data-k='notes']");
    check("hovering the tab says why", await b.evaluate(() => /You were tagged.*Ann Lee/s.test(document.querySelector(".spm-note-tip")?.textContent || "")));
    // Fill the criteria: the dot goes
    await b.click(".spm-uv-crit .spm-uv-val");
    await b.fill(".spm-uv-crit textarea", "It works");
    await b.press(".spm-uv-crit textarea", "Control+Enter");
    await h.until(async () => (await dots(b)).story === "", 5000, "story dot gone").catch(() => {});
    check("criteria filled in: the red dot goes", (await dots(b)).story === "", await dots(b));
    // The user answers (the board adds the entry on top): no longer red
    await b.evaluate(() => { const li = [...document.querySelectorAll(".vtb-card-details-modal li.h-card")].find((x) => x.querySelector(".sn-card-component-createdby").textContent === "Kim Kay" && /Started/.test(x.textContent)); li.parentElement.prepend(li.cloneNode(true)); });
    await h.until(async () => /^ok/.test((await dots(b)).notes), 4000, "answered").catch(() => {});
    check("answered with a newer note: back to green", (await dots(b)).notes === "ok:Recent work note: 4 days ago", await dots(b));
    // The note line opens on Work notes, that once; the title opens the tab last chosen
    await open(h, b, ".spm-sk-noteq", "STRY0000001");
    const viaNote = await on(b);
    await open(h, b, ".spm-sk-num", "STRY0000001");
    check("the card's note line opens Work notes; the number opens the description", viaNote === "notes" && await on(b) === "story", { viaNote, then: await on(b) });
    // Tabs off: the description above the whole activity, as the board has it
    await h.page.click("#sn-spm-gear");
    await h.page.click("#sn-spm-settings .spm-tab[data-tab='view']");
    await h.page.click("#sn-spm-settings [data-key='cvSplit']");
    await h.until(() => b.evaluate(() => !document.querySelector(".spm-cv-tabs")), 4000, "off").catch(() => {});
    check("Story tabs off: description, criteria and the activity all show", await b.evaluate(() => [".vtb-card-details-description", ".spm-uv-crit", ".record-inputs", "li.h-card"].every((s) => document.querySelector(`.vtb-card-details-modal ${s}`).getClientRects().length > 0)));
  }),
  // A longer name that starts with the user's isn't a tag; an old note is yellow
  run(check, { count: 1, daysAgo: 20 }, "2", [["note", "Ann Lee", "12-01-2026 10:00:00", "For @Kim Kayson"]], "Done when it works", async (h, b) => {
    const d = await dots(b);
    check("no note for 14 days: yellow, with the age; someone else's name isn't a tag", d.notes === "warn:No work note in the last 14 days: The last was 20 days ago", d);
    check("criteria filled in: no dot", d.story === "", d);
  }),
  run(check, null, "2", null, "x", async (h, b) => { const d = await dots(b); check("no notes at all, in progress: yellow", d.notes === "warn:No work note in the last 14 days: None yet", d); }),
  run(check, null, "1", null, "x", async (h, b) => { const d = await dots(b); check("no notes on a story not started: no nudge, as on the cards", d.notes === "", d); })
]);
