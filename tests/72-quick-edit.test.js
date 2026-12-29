// A click on a missing field's letter on a card opens a small box beside it, with that field's search: a pick saves that
// one field and the letter goes. Several missing: the box's letters switch between them.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");

const on = (as) => ({ points: as, alert: as });
const og = (as) => Object.fromEntries(Object.entries(on(as)).map(([k, v]) => [`og_${k}`, v]));
const card = "[id='STRY0000002_id']";   // no enhancement, no product

module.exports = async (check) => {
  const run = async ([name, settings, spot]) => {
    const h = await start({ seed: seedDb(), settings, viewport: { width: 1600, height: 900 } });
    try {
      const b = h.board(), box = () => b.evaluate(() => { const p = document.querySelector(".spm-quick"); if (!p) return null; const r = p.getBoundingClientRect();
        return { label: p.getAttribute("aria-label"), chips: [...p.querySelectorAll(".spm-quick-head button")].map((x) => x.textContent + (x.getAttribute("aria-pressed") === "true" ? "*" : "")).join(""),
          focus: document.activeElement?.closest(".spm-quick") === p, inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, opts: p.querySelector(".spm-uv-opts")?.textContent }; });
      const opened = () => b.evaluate(() => (window.quickViews || 0) + (window.formsOpened || 0));
      await h.until(() => b.evaluate((s) => !!document.querySelector(s), `${card} ${spot}`), 8000, "the letter");
      await h.wait(500);
      const before = await opened();
      await b.click(`${card} ${spot}`);
      await h.wait(400);
      const first = await box();
      check(`${name}: a click opens the box at Enhancement, ready to type, and not the story`, first && first.label === "Enhancement of STRY0000002" && first.chips === "E*P" && first.focus && first.inside && (await opened()) === before, first);
      await b.press(".spm-quick input", "Escape");
      await h.wait(200);
      check(`${name}: Esc closes it, nothing saved`, !(await box()) && !h.log.patches.length, h.log.patches);
      await b.click(`${card} ${spot}`);
      await b.fill(".spm-quick input", "recon");
      await h.until(async () => /Reliance/.test((await box())?.opts || ""), 4000, "the match");
      if (name === "Quiet") {   // the save is refused: it says so and stays
        h.db.patchDenied = true;
        await b.press(".spm-quick input", "Enter");
        await h.until(() => b.evaluate(() => /Not saved/.test(document.querySelector(".spm-quick .spm-uv-msg")?.textContent || "")), 4000, "the refusal").catch(() => {});
        const said = await b.evaluate((c) => [document.querySelector(".spm-quick .spm-uv-msg")?.textContent, document.querySelectorAll(`${c} .spm-miss-letter`).length], card);
        check("a refused save is said in the box, and the letter stays", /^Not saved/.test(said[0] || "") && said[1] === 2, said);
        h.db.patchDenied = false;
      }
      await b.press(".spm-quick input", "Enter");
      await h.until(async () => !(await box()), 4000, "saved").catch(() => {});
      check(`${name}: a pick saves that one field and closes the box`, JSON.stringify(h.log.patches.map((p) => [p.n, p.body])) === '[["STRY0000002",{"enhancement":"E1"}]]' && !(await box()), h.log.patches);
      const left = () => b.evaluate((c) => (document.querySelector(`${c} .spm-cx[data-k='alert'] .spm-cx-mid`)?.textContent || [...document.querySelectorAll(`${c} .spm-miss-letter`)].filter((x) => x.offsetParent).map((x) => x.textContent).join("")), card);
      await h.until(async () => (await left()) === "P", 1500, "the letter to go").catch(() => {});
      check(`${name}: its letter goes at once, the other stays`, (await left()) === "P", await left());
      check(`${name}: no errors`, !h.log.errors.length, h.log.errors);
    } finally { await h.close(); }
  };
  await Promise.all([["Quiet", { cardStyle: "quiet" }, ".spm-sk-misstext .spm-miss-letter"], ["Metric rail", { cardStyle: "metric" }, ".spm-rail .spm-miss-letter"]].map(run));
  await Promise.all([["Original, text", { cardStyle: "none", ...og("text") }, ".spm-card-tools .spm-miss-letter"], ["Original, circle", { cardStyle: "none", ...og("circle") }, ".spm-cx[data-k='alert']"]].map(run));

  const seed = seedDb();
  Object.defineProperty(seed, "moreFields", { value: ["acceptance_criteria", "u_code"] });
  const h = await start({ seed, settings: { cardStyle: "quiet", cardFields: [{ field: "product", icon: "P", label: "Product", on: true }, { field: "acceptance_criteria", icon: "A", label: "Acceptance criteria", on: true }, { field: "u_code", icon: "C", label: "Code", on: true }] } });
  try {
    const b = h.board(), letter = (t) => `${card} .spm-miss-letter:text-is("${t}")`;
    await h.until(() => b.evaluate((s) => !!document.querySelector(s), `${card} .spm-miss-letter`), 8000, "letters");
    await h.wait(500);
    await b.click(letter("P"));
    await h.page.mouse.click(700, 850);
    await h.wait(400);
    check("a click elsewhere closes the box", !(await b.$(".spm-quick")) && !h.log.patches.length);
    {
      await b.click(letter("A"));
      await b.fill(".spm-quick textarea", "It works");
      await b.click(letter("P"));
      await h.wait(300);
      check("text typed in a longer field isn't lost by clicking another letter", (await b.inputValue(".spm-quick textarea").catch(() => "")) === "It works");
      await b.click(".spm-quick .spm-sk-compsave");
      await h.until(() => h.log.patches.some((p) => p.body.acceptance_criteria === "It works"), 4000, "criteria").catch(() => {});
      await b.click(letter("C"));
      await h.wait(300);
      check("a field of your own that has no editor here opens the story", !(await b.$(".spm-quick")) && (await b.evaluate(() => (window.quickViews || 0) + (window.formsOpened || 0))) === 1);
      check("Acceptance criteria is a text box with Save", h.log.patches.some((p) => p.body.acceptance_criteria === "It works"), h.log.patches);
    }
  } finally { await h.close(); }
};
