// Linked fields in the planning window: a click opens a short list in full view, typing searches without
// emptying the box first, an emptied box gets its value back, and changes can be undone before Submit.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");

module.exports = async (check) => {
  const db = seedDb();
  for (const k of Object.keys(db)) delete db[k];
  const s = (sd, more) => ({ sd, state: "2", pts: "3", sprint: "S1", theme: "T1", product: "P1", project: "", enhancement: "E1", lane: "A", ...more });
  Object.assign(db, { STRY0000011: s("Wrong fields"), STRY0000012: s("The next one") });
  for (const [k, value] of Object.entries({
    recents: { theme: ["T3", "T2"] }, used: { theme: ["T4", "T1"] },
    models: [[["M1", "Kahua: costs"], ["M2", "Kahua: documents"]], [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ["S" + n, "Kahua"])].map((l) => l.map(([sys_id, name]) => ({ sys_id, name }))),
    rows: { scrum_theme: [["T1", "Admin Time"], ["T2", "Ops Improvements"], ["T3", "Mobile"], ["T4", "Reporting"]].map(([sys_id, name]) => ({ sys_id, name, number: "THM" + sys_id, short_description: "", active: "true" })) }
  })) Object.defineProperty(db, k, { value });
  const h = await start({ seed: db, settings: { cardStyle: "metric", plan_theme: true, plan_enhancement: true, plan_project: true, plan_product: true, plan_description: true } });
  try {
    const b = h.board(), box = (l) => `#sn-spm-plan input[aria-label='${l}']`;
    const val = (l) => b.evaluate((q) => document.querySelector(q).value, box(l));
    const lines = () => b.evaluate(() => [...document.querySelectorAll(".spm-pl-opts > div:not(.spm-act)")].map((e) => (e.classList.contains("spm-pl-opthead") ? "# " : "") + e.textContent));
    const ready = () => h.until(async () => { const l = await lines(); return l.length && !l.includes("Loading…"); }, 4000, "list").catch(() => {});
    const shown = (q) => b.evaluate((x) => [...document.querySelectorAll(x)].some((e) => e.offsetParent), q);
    const title = () => b.evaluate(() => (document.querySelector(".spm-pl-title") || {}).value);
    const onStory = (t) => h.until(async () => (await title()) === t && !(await b.evaluate(() => !!document.querySelector(".spm-pl-go:disabled"))), 6000, t);
    // every row of the open list is on screen, on top, or reachable by scrolling the list itself
    const inView = () => b.evaluate(() => { const l = [...document.querySelectorAll(".spm-pl-opts")].find((x) => x.children.length), r = l.getBoundingClientRect();
      return r.height > 20 && r.top >= 0 && r.bottom <= innerHeight && [r.top + 4, r.bottom - 4].every((y) => l.contains(document.elementFromPoint(r.left + 20, y))); });
    await h.turnOn();
    await h.until(() => b.evaluate(() => !!document.querySelector(".spm-pts, .spm-sk-pts, .spm-roll")), 8000, "stories read");
    await h.page.click("#sn-spm-plan-btn");
    await onStory("Wrong fields");
    check("nothing to undo on a story just opened", !(await shown(".spm-pl-undo")) && !(await shown(".spm-pl-undoall")));

    await b.click(box("Theme"));
    await ready();
    check("a click opens the short list, without the current value", (await lines()).join("|") === "# Recent selections|Mobile|Ops Improvements|# Used by Business Applications|Reporting|Clear theme", await lines());
    check("the list is in full view, over the window's edge", await inView());
    check("the details tooltip isn't over it", !(await b.evaluate(() => !!document.querySelector(".spm-note-tip"))));
    await h.page.keyboard.type("mo");
    await h.wait(100);
    check("typing replaces the name: no clearing first", (await val("Theme")) === "mo" && (await lines()).includes("Mobile") && !(await lines()).includes("Reporting"), await lines());
    await h.page.keyboard.press("Escape");
    check("Esc closes the list, not the window, and puts the name back", (await val("Theme")) === "Admin Time" && !(await lines()).length && (await title()) === "Wrong fields");

    await b.fill(box("Theme"), "");
    await b.click(".spm-pl-title");
    check("a box left empty gets its value back", (await val("Theme")) === "Admin Time" && !(await shown(".spm-pl-undo")));
    await b.fill(box("Theme"), "theme o");
    await h.page.keyboard.press("Enter");
    check("Enter before the search answers picks nothing", !(await shown(".spm-pl-undo")));
    await b.click(".spm-pl-title");

    for (const l of ["Enhancement", "Project", "Product"]) {
      await b.click(box(l));
      await ready();
      const click = await inView();
      await h.page.keyboard.type("re");
      await h.wait(700);
      check(`${l}: the list and the search open in full view`, click && await inView(), await lines());
      await h.page.keyboard.press("Escape");
    }

    await b.click(box("Product"));
    await h.page.keyboard.type("kahua");
    await h.wait(700);
    const prod = await lines();
    check("Product: applications come before the software inventory's entries", prod.slice(0, 3).join("|") === "Kahua: costs|Kahua: documents|Kahua" && prod.length === 8, prod);
    await h.page.keyboard.press("Escape");

    await b.click(box("Theme"));
    await ready();
    await b.click(".spm-pl-opts [role=option]");
    check("a pick shows, is only a draft, and can be undone", (await val("Theme")) === "Mobile" && (await shown("[aria-label='Undo Theme']")) && (await shown(".spm-pl-undoall")) && !h.log.patches.length);
    await b.click("[aria-label='Undo Theme']");
    check("Undo puts that field back", (await val("Theme")) === "Admin Time" && !(await shown(".spm-pl-undo")) && !(await shown(".spm-pl-undoall")));

    await b.click(box("Theme"));
    await ready();
    await b.click(".spm-pl-opts .spm-pl-optclear");
    check("removing the value is its own choice", (await val("Theme")) === "" && (await shown("[aria-label='Undo Theme']")));
    await b.fill("#sn-spm-plan textarea[aria-label='Description']", "Oops");
    await b.fill(box("Title"), "Oops");
    await b.fill(box("Points, work completed"), "9");
    check("a text field has its own Undo too", await shown("[aria-label='Undo Description']"));
    await b.click(".spm-pl-undoall");
    check("Undo changes puts the whole story back", (await title()) === "Wrong fields" && (await val("Theme")) === "Admin Time" && (await val("Points, work completed")) === "3" && !(await shown(".spm-pl-undo")) && !(await shown(".spm-pl-undoall")));

    await b.click(box("Theme"));
    await ready();
    await h.page.keyboard.press("ArrowDown");
    await h.page.keyboard.press("Enter");
    await b.click(".spm-pl-go");
    await onStory("The next one");
    const [first, ...rest] = h.log.patches;
    check("Submit saves the pick, on the story before it's copied", JSON.stringify(first.body) === '{"theme":"T3"}' && rest.every((p) => !("theme" in p.body)), h.log.patches);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
