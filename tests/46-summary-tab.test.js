// The story view's Summary tab: the description and criteria cut to the lines there is room for (Show
// all opens them), the board's own note box, the three newest entries of the activity list with the
// latest comment added when none of them is one, and the progress tiles. Whatever the length of the
// texts, the start of the latest comment is in view when a story opens.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");

const LONG = Array.from({ length: 30 }, (_, i) => `Line ${i + 1} of a long text that says what this story is for.`);
// The live dialog's shape: a fixed height, with the main column scrolling
const LIVE = ".vtb-card-details{height:600px} .sn-stream-wrapper{overflow-y:auto} .vtb-card-details-description .sn-focus-textarea-value{white-space:pre-wrap;padding:3px 5px;line-height:17px}";
const C = (day, f, v) => ["change", "Kim Kay", `12-${day}-2026 09:00:00`, [[f, v]]];
// (a formatted note is in the board's own element, which keeps its text in an attribute and a shadow root)
const N = (day, by, text) => ["note", by, `12-${day}-2026 10:00:00`, text];

const run = async (check, { story, extra, height = 749 }, body) => {
  const db = seedDb();
  Object.assign(db.STRY0000001, { state: "2", journal: { count: 1, daysAgo: 5 }, ...story });
  Object.assign(db, { boardCss: LIVE, ...extra });
  const h = await start({ seed: db, settings: { cardStyle: "quiet" }, viewport: { width: 1440, height } });
  try {
    const b = h.board();
    await h.until(() => b.evaluate(() => !!document.querySelector("[id='STRY0000001_id'] .spm-sk-num")), 8000, "card");
    await b.evaluate(() => { window.cardDetailsOn = true; });
    await b.evaluate((t) => { window.descWhole = t; }, db.storyDesc || "");
    await b.click("[id='STRY0000001_id'] .spm-sk-num");
    await h.until(() => b.evaluate(() => !!document.querySelector(".spm-cv-stat .spm-cv-statmain") || !!document.querySelector(".spm-cv-stat")), 6000, "summary").catch(() => {});
    await h.wait(1500);
    await body(h, b);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
const acts = (b) => b.evaluate(() => [...document.querySelectorAll(".spm-cv-act")].map((e) => `${e.dataset.kind}|${e.textContent}`));
// How much of the latest comment's text is in view, and the lines shown of each long text
const view = (b) => b.evaluate(() => { const s = document.querySelector(".sn-stream-wrapper").getBoundingClientRect(), t = document.querySelector(".spm-cv-cmttext").getBoundingClientRect();
  const lines = (e) => Math.round(e.clientHeight / parseFloat(getComputedStyle(e).lineHeight));
  return { peek: Math.min(s.bottom, innerHeight, t.bottom) - t.top, desc: lines(document.querySelector(".vtb-card-details-description .sn-focus-textarea-value")), crit: lines(document.querySelector(".spm-uv-crit .spm-uv-val > span")),
    more: [...document.querySelectorAll(".spm-cv-more")].filter((x) => x.getClientRects().length).map((x) => x.textContent), scrolled: document.querySelector(".sn-stream-wrapper").scrollTop }; });

module.exports = (check) => Promise.all([
  // Long texts, and no comment among the three newest entries
  run(check, { story: { ac: `<p>${LONG.join("</p><p>")}</p>`, sprints: ["BA 2026-09-07", "BA 2026-09-21", "BA 2026-10-05"] }, extra: { storyDesc: LONG.join("<br>"),
    activity: [C(20, "State", "Work in progress</span><span>was</span><span>Draft"), N(19, "Kim Kay", "Checklist item added: Write the spec"), C(18, "Sprint", "BA 2026-10-05"), C(17, "Points", "5"), N(16, "Ann Lee", `<sn-html-content-wrapper content="<p>Vendor <b>confirmed</b>\r<br/>the date</p>"></sn-html-content-wrapper>`), N(10, "Kim Kay", "Started")],
    progress: { "enhancement=E1": [["Complete", 6, 30], ["Work in progress", 2, 8], ["Draft", 1, 2], ["Cancelled", 4, 50]], "assigned_to=U1^sprint=S1": [["Complete", 1, 3], ["Ready", 1, 5]] },
    openStories: { "enhancement=E1": [["S1", "5"], ["S2", "3"], ["", ""]] } } }, async (h, b) => {
    const a = await acts(b);
    check("the three newest entries, then the latest comment as a fourth, skipping the change between", a.length === 4 && /^change\|State: Work in progress was DraftKim Kay/.test(a[0]) && /^auto\|Checklist item added/.test(a[1]) && /^change\|Sprint/.test(a[2]) && /^comment\|Ann Lee.*Vendor confirmed\nthe date/s.test(a[3]), a);
    check("the fourth is labelled", await b.evaluate(() => document.querySelector(".spm-cv-cmt").previousElementSibling.textContent === "Latest comment"));
    const v = await view(b);
    check("long description and criteria: the start of the latest comment is in view without scrolling", v.peek >= 18 && v.scrolled === 0, v);
    check("both texts are cut, each with Show all", v.desc >= 1 && v.desc < 30 && v.crit >= 1 && v.crit < 30 && v.more.filter((x) => x === "Show all").length === 2, v);
    await b.click(".spm-uv-crit .spm-cv-more");
    await h.wait(700);
    const o = await view(b);
    check("Show all opens the criteria only, and stays open", o.crit === 30 && o.desc < 30 && o.more.includes("Show less"), o);
    await b.click(".spm-uv-crit .spm-cv-more");
    await h.wait(700);
    check("Show less cuts them again", (await view(b)).peek >= 18, await view(b));
    const s = await b.evaluate(() => Object.fromEntries([...document.querySelectorAll(".spm-cv-stat")].map((e) => [e.dataset.stat, [...e.children].map((x) => x.textContent).filter(Boolean).join(" / ").replace(/\u00a0/g, " ")])));
    check("enhancement: points and stories done, cancelled ones left out; how far it is planned", s.enhancement === "Enhancement / Reliance reconciliation / 30 of 40 points done75% / 6 of 9 stories done · 2 in progress · 1 to start / Planned through BA 2026-10-19 / 1 open story not in a sprint · 1 without points", s);
    check("the assignee's sprint", s.person === "Kim Kay in BA 2026-10-05 / 3 of 8 points done37% / 1 of 2 stories done · 1 to start", s);
    check("the project: phase, status, end date and manager", /^Project \/ Field Tools Rollout \/ Phase: Executing · Status: Green \/ Planned end .* \/ Managed by Dana Ortiz$/.test(s.project), s);
    check("this story: the sprints it was planned in, and its share", s.story === "This story / Planned in 3 sprints so far / 13% of the enhancement's points (5 of 40)", s);
    const n = h.log.progress.length;
    await h.wait(1500);
    check("the progress is read once, not on every pass", h.log.progress.length === n && n === 2, h.log.progress);
    // the board's own note box: one quiet line until used
    const box = () => b.evaluate(() => { const t = document.querySelector("#activity-stream-textarea"); return { h: t.getBoundingClientRect().height, hint: t.placeholder, post: document.querySelector(".activity-submit").getClientRects().length > 0 }; });
    const q = await box();
    check("the note box is one line, without Post, and says what it's for", q.h === 32 && !q.post && q.hint === "What's new? Add an update…", q);
    // the timeline: every dot, and the empty point beside the box, sit on one line
    const line = () => b.evaluate(() => {
      const r = document.querySelector(".record-inputs"), a = document.querySelector(".spm-cv-acts"), mid = (e, p) => { const c = getComputedStyle(e, p); return e.getBoundingClientRect().left + e.clientLeft + parseFloat(c.left) + parseFloat(c.width) / 2; };
      return { mids: [mid(a, "::before"), mid(r, "::before"), ...[...document.querySelectorAll(".spm-cv-act")].map((e) => mid(e, "::before"))].map((x) => Math.round(x * 2) / 2), gap: a.getBoundingClientRect().top - r.getBoundingClientRect().bottom,
        point: getComputedStyle(r, "::before").borderTopStyle, pulse: getComputedStyle(r, "::after").animationName }; });
    const l = await line();
    check("the timeline: the flags, dots and waiting flag sit on one line, without a break", l.mids.length === 6 && l.mids.every((x) => Math.abs(x - l.mids[0]) <= 0.5) && l.gap <= 4, l);
    check("the next flag is an outline, waiting", l.point === "dashed" && l.pulse === "spm-cv-wait", l);
    await b.click("#activity-stream-textarea");
    check("clicked: Post shows", (await box()).post, await box());
    await b.fill("#activity-stream-textarea", "Half a thought");
    await b.evaluate(() => document.activeElement.blur());
    const f = await line();
    check("something typed: the flag fills in and stops waiting", f.point === "solid" && f.pulse === "none", f);
    check("a comment not posted yet stays open", (await box()).post, await box());
    await b.click(".spm-cv-tab[data-k='changes']");
    await b.click(".spm-cv-tab[data-k='notes']");
    check("on Work notes the box has its own hint again", (await box()).hint === "" && (await b.evaluate(() => getComputedStyle(document.querySelector(".record-inputs"), "::before").content)) === "none" && await b.evaluate(() => !document.querySelector(".spm-cv-sum")), await box());
  }),
  // A comment among the three: no fourth. Short texts: shown whole
  run(check, { story: { ac: "Done when it works", project: "" }, extra: { progressDenied: true, activity: [C(20, "State", "Work in progress"), N(19, "Ann Lee", LONG.join("<br>")), C(18, "Points", "5"), N(10, "Kim Kay", "Started")] } }, async (h, b) => {
    const a = await acts(b), v = await view(b);
    check("a comment among the three newest: no fourth", a.length === 3 && /^comment\|Ann Lee/.test(a[1]), a);
    check("short texts are whole; only the long comment has a link, to the Work notes tab", v.more.join() === "Read all", v);
    await b.click(".spm-cv-cmt .spm-cv-more");
    check("Read all opens Work notes", await b.evaluate(() => document.querySelector(".spm-cv-tab[aria-pressed='true']").dataset.k === "notes"));
    await b.click(".spm-cv-tab[data-k='story']");
    await h.wait(300);
    check("progress refused: the tile says so", await b.evaluate(() => /Couldn't be read here/.test(document.querySelector("[data-stat='enhancement']").textContent)));
  }),
  // A small window
  run(check, { height: 560, story: { ac: LONG.join("<br>") }, extra: { storyDesc: LONG.join("<br>"), descCut: 300, activity: [N(20, "Ann Lee", "Looks good")] } }, async (h, b) => {
    const v = await view(b); check("a small window: the latest comment still shows", v.peek >= 18, v);
    await b.click(".vtb-card-details-description > .spm-cv-more");
    await h.wait(700);
    const o = await view(b);
    check("the board's own Show more is opened for you: one Show all, with the whole text behind it", o.desc === 30 && await b.evaluate(() => !document.querySelector(".vtb-card-details-description .btn-link").getClientRects().length), o); }),
  // Never a comment
  run(check, { story: { journal: null }, extra: { activity: [C(20, "State", "Draft")] } }, async (h, b) => {
    check("no comment ever: the box asks for the first one", await b.evaluate(() => document.querySelector("#activity-stream-textarea").placeholder === "Add the first update…") && (await acts(b)).length === 1, await acts(b)); })
]);
