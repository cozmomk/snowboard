// Plan the sprint's two batteries: the closing sprint drains, the next one fills towards the capacity.
const { start } = require("./lib/harness");
const { planSeed, openPlan, planText, submitPlan } = require("./lib/steps");

const seed = () => {
  const db = planSeed("Moves on", "Finished here", "Dropped", "Waiting already", "Waiting, a draft", "Ann's, waiting", "Cancelled there", "Copy of something");
  for (const n of [4, 5, 6, 7, 8]) Object.assign(db[`STRY000001${n}`], { sprint: "S2", lane: "Z" });
  Object.assign(db.STRY0000014, { pts: "60" });
  Object.assign(db.STRY0000015, { pts: "5", state: "1" });
  Object.assign(db.STRY0000016, { assignee: "U2" });
  Object.assign(db.STRY0000017, { state: "7" });
  return db;
};
const says = (b, k) => b.evaluate((x) => { const t = document.querySelector(`.spm-pl-bar.spm-${x} .spm-pl-track`); return t && t.getAttribute("aria-valuetext"); }, k);
const width = (b, k) => b.evaluate((x) => [...document.querySelectorAll(`.spm-pl-bar.spm-${x} .spm-pl-fill`)].reduce((sum, f) => sum + parseFloat(f.style.width), 0), k);
const read = (h, b) => h.until(async () => { const t = await says(b, "next"); return t && !/Reading/.test(t); }, 6000, "the next sprint's points");
const pick = (b, mode) => b.evaluate((m) => document.querySelector(`[name='spm-plan-mode'][value='${m}']`).click(), mode);
const onStory = (h, b, t) => h.until(() => b.evaluate((x) => (document.querySelector(".spm-pl-title") || {}).value === x && !document.querySelector(".spm-pl-go:disabled"), t), 6000, t);

module.exports = async (check) => {
  let h = await start({ seed: seed(), settings: { cardStyle: "metric" } });
  try {
    const b = await openPlan(h);
    await read(h, b);
    check("this sprint starts full", (await says(b, "now")) === "24 pts left, 24 committed" && (await width(b, "now")) === 100, await says(b, "now"));
    check("the next starts at my points already there, without cancelled ones and copies", /^65 of 80 pts, 60 committed, 5 /.test(await says(b, "next")), await says(b, "next"));
    await pick(b, "move");
    await b.fill("#sn-spm-plan [aria-label='Points, this story']", "10");
    await submitPlan(h);
    await onStory(h, b, "Finished here");
    check("a story moved on drains one and fills the other, with its new points", (await says(b, "now")) === "16 pts left, 16 committed" && /^75 of 80 pts, 70 committed, 5 /.test(await says(b, "next")), [await says(b, "now"), await says(b, "next")]);
    await pick(b, "done");
    await submitPlan(h);
    await onStory(h, b, "Dropped");
    check("a finished one only drains", (await says(b, "now")) === "8 pts left, 8 committed, 8 completed" && /^75 of 80/.test(await says(b, "next")), [await says(b, "now"), await says(b, "next")]);
    await pick(b, "move");
    await submitPlan(h);
    check("empty at the end, and the next is over its capacity", (await width(b, "now")) === 0 && /^83 of 80/.test(await says(b, "next")) && await b.evaluate(() => !!document.querySelector(".spm-next .spm-over") && !!document.querySelector(".spm-next .spm-pl-cap")), await says(b, "next"));
    check("no page errors", !h.log.errors.length, h.log.errors);
  } finally { await h.close(); }

  h = await start({ seed: seed(), settings: { cardStyle: "metric", planMine: false, capacity: 40 } });
  try {
    const b = await openPlan(h);
    await read(h, b);
    check("everyone's: all their points, of the capacity of the people in both sprints", /^73 of 80 pts/.test(await says(b, "next")), await says(b, "next"));
  } finally { await h.close(); }

  const no = seed();
  Object.defineProperty(no, "aheadFails", { value: true, enumerable: false });
  h = await start({ seed: no, settings: { cardStyle: "metric" } });
  try {
    const b = await openPlan(h, "move");
    await read(h, b);
    check("not readable: it says so, and planning goes on", /couldn't be read/.test(await says(b, "next")) && !(await b.evaluate(() => !!document.querySelector(".spm-pl-go:disabled"))), await planText(b));
  } finally { await h.close(); }
};
