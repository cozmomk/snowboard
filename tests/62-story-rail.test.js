// The rail beside the planning window: look through the queue, jump to a story, skip one and come back to it.
const { start } = require("./lib/harness");
const { planSeed, openPlan, submitPlan } = require("./lib/steps");

const NAMES = ["One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight"];

module.exports = async (check) => {
  const h = await start({ seed: planSeed(...NAMES), settings: { cardStyle: "metric" }, viewport: { width: 1400, height: 560 } });
  try {
    const b = await openPlan(h);
    const num = (i) => `STRY000001${i}`, writes = () => h.log.patches.length + (h.log.creates || []).length;
    const rail = () => b.evaluate(() => {
      const t = (q) => (document.querySelector(q) || {}).innerText || "";
      return {
        cards: [...document.querySelectorAll(".spm-rl-card")].filter((c) => c.offsetParent).map((c) => c.innerText.replace(/\s*\n\s*/g, "|")), cur: t(".spm-rl-card.spm-cur b"),
        tabs: t(".spm-rl-tabs").replace(/\s*\n\s*/g, "|"), count: t(".spm-rl-count").replace(/\s*\n\s*/g, "|"), bar: document.querySelector(".spm-rl-bar").getAttribute("aria-valuetext"),
        back: document.querySelector(".spm-rl-back").hidden ? "" : t(".spm-rl-back"), msg: t(".spm-pl-msg"), title: (document.querySelector(".spm-pl-title") || {}).value, top: document.querySelector(".spm-rl-list").scrollTop
      };
    });
    const on = (t) => h.until(async () => { const r = await rail(); return r.title === t && r.cur === t && !(await b.evaluate(() => !!document.querySelector(".spm-pl-go:disabled"))); }, 5000, `on ${t}`);
    const card = (i) => b.click(`.spm-rl-card >> nth=${i - 1}`);
    const foot = (t) => b.click(`#sn-spm-plan .spm-pl-foot button:has-text('${t}')`);
    const pick = (v) => b.evaluate((x) => document.querySelector(`[name='spm-plan-mode'][value='${x}']`).click(), v);

    let r = await rail();
    check("every queued story is in the rail, with its number, person and points; the open one is marked", r.cards.length === 8 && r.cur === "One" && /^Two\|#12 · .+\|8$/.test(r.cards[1]), r.cards);
    check("progress counts stories", r.count === "Stories|0 of 8 done|0%" && r.bar === "0 of 8 stories done, 0 to come back to", r);

    await b.fill("[aria-label='Points, work completed']", "5");
    await b.fill("[aria-label='Points, this story']", "3");
    r = await rail();
    check("what's typed shows on the card as not submitted", /Not submitted: 5 done, 3 to continue/.test(r.cards[0]), r.cards[0]);
    await card(5); await on("Five");
    check("a click opens that story, ready to type", await b.evaluate(() => document.activeElement.getAttribute("aria-label")) === "Points, work completed");
    await card(1); await on("One");
    check("what was typed is still there on coming back", (await b.inputValue("[aria-label='Points, work completed']")) === "5" && writes() === 0);

    // the arrow keys, from the current card
    await b.focus(".spm-rl-card.spm-cur");
    await h.page.keyboard.press("ArrowDown"); await h.page.keyboard.press("ArrowDown");
    await on("Three");
    check("the arrow keys go through the stories and stay in the rail", await b.evaluate(() => document.activeElement.classList.contains("spm-cur")));

    // looking further without leaving the story
    await b.evaluate(() => { const l = document.querySelector(".spm-rl-list"); l.scrollTop = l.scrollHeight; });
    await h.until(async () => /Back to #13/.test((await rail()).back), 3000, "back button");
    check("scrolling the list doesn't change the story", (await rail()).title === "Three");
    await b.click(".spm-rl-back");
    await h.until(async () => !(await rail()).back, 3000, "back in view");

    // search and tabs
    await b.fill(".spm-rl-head input", "sev");
    r = await rail();
    check("search narrows the list, and a way back stays", r.cards.length === 1 && /^Seven/.test(r.cards[0]) && /Back to #13/.test(r.back), r);
    await b.focus(".spm-rl-head input"); await h.page.keyboard.press("Escape");
    check("Esc clears the search first", (await rail()).cards.length === 8);

    // skip: the next one, and back to it at the end
    await foot("Skip for now"); await on("Four");
    r = await rail();
    check("a skipped story is marked, and the bar says so", /Come back to this/.test(r.cards[2]) && r.tabs === "All 8|To do 7|Come back 1|Done 0" && /1 to come back to/.test(r.bar), r);
    await b.click(".spm-rl-tabs [data-tab='later']");
    check("Come back shows only the skipped ones", (await rail()).cards.length === 1);
    await b.click(".spm-rl-tabs [data-tab='all']");

    // the strip
    const mark = async (i) => { const m = await (await b.$(`.spm-rl-mark >> nth=${i - 1}`)).boundingBox(); return [m.x + 18, m.y + m.height / 2]; };
    await h.page.mouse.move(...(await mark(6)));
    check("the strip names the story under the pointer", /^Six/.test(await b.evaluate(() => (document.querySelector(".spm-rl-tip") || {}).innerText || "")));
    await h.page.mouse.down(); await h.page.mouse.move(...(await mark(7)), { steps: 3 });
    check("dragging along it doesn't open anything yet", (await rail()).title === "Four");
    await h.page.mouse.up(); await on("Seven");

    // while a save is on its way, the rail waits
    await pick("move");
    const busy = await b.evaluate(() => { document.querySelector(".spm-pl-go").click(); const c = document.querySelector(".spm-rl-card"); c.click(); return { off: c.disabled, cur: document.querySelector(".spm-rl-card.spm-cur b").innerText }; });
    check("no jumping in the middle of a save", busy.off && busy.cur === "Seven", busy);
    await on("Eight");
    r = await rail();
    check("a submitted story says what happened to it", r.cards[6] === "✓|Seven|→ BA 2026-10-19" && r.count === "Stories|1 of 8 done|13%", r);
    await card(7);
    const text = await b.evaluate(() => document.querySelector(".spm-pl-box").innerText);
    check("opened again, it shows what was saved and can't be sent twice", /Saved\. → BA 2026-10-19/.test(text) && !(await b.$(".spm-pl-go")) && !(await b.$(".spm-pl-title")), text);
    await foot("Next open story"); await on("Eight");

    for (const next of ["One", "Two", "Four", "Five", "Six"]) { await pick("move"); await submitPlan(h); await on(next); }
    await foot("Skip for now"); await on("Three");
    r = await rail();
    check("after the rest, the skipped ones come back, in order", r.msg === "Only the 2 stories you skipped are left.", r);
    await foot("Skip for now"); await on("Six");
    await pick("move"); await submitPlan(h);
    await h.until(() => b.evaluate(() => /7 planned, 1 skipped/.test(document.querySelector(".spm-pl-body").innerText)), 5000, "summary");
    check("skipped twice: left alone, and the summary offers it again", (await rail()).count === "Stories|7 of 8 done|88%" && !h.log.patches.some((p) => p.n === num(3)), await rail());
    await foot("Go through the skipped ones"); await on("Three");
    await pick("move"); await submitPlan(h);
    await h.until(async () => (await rail()).count === "Stories|8 of 8 done|100%", 5000, "all done");
    check("each story was saved once", h.log.patches.length === 8 && new Set(h.log.patches.map((p) => p.n)).size === 8, h.log.patches.map((p) => p.n));

    await b.click(".spm-rl-fold");
    check("it shrinks to the strip", await b.evaluate(() => { const l = document.querySelector(".spm-rl"); return l.classList.contains("spm-shut") && getComputedStyle(document.querySelector(".spm-rl-panel")).visibility === "hidden"; }));
    const sizes = await b.evaluate(() => [...new Set([...document.querySelectorAll(".spm-rl *")].filter((n) => n.offsetParent && n.textContent).map((n) => getComputedStyle(n).fontSize))]);
    check("only the script's four text sizes", sizes.every((s) => ["11px", "13px", "14px", "20px"].includes(s)), sizes);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
