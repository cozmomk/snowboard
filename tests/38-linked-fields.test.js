// The story view's linked fields read the same way: the linked record's short description as the
// value, its number, state and people on hover (or keyboard focus), and a search that takes a
// number or a description, also where "contains" conditions match nothing for the user.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");

module.exports = async (check) => {
  const db = seedDb();
  db.STRY0000001.epic = "EP1";
  const h = await start({ seed: db, settings: { cardStyle: "quiet" } });
  try {
    const b = h.board();
    const val = (f) => `.spm-uv-side [data-field='${f}'] .spm-uv-val`;
    await h.until(() => b.evaluate(() => !!document.querySelector("[id='STRY0000001_id'] .spm-sk-num")), 8000, "card");
    await b.evaluate(() => { window.cardDetailsOn = true; });
    await b.click("[id='STRY0000001_id'] .spm-sk-num");
    await h.until(() => b.evaluate(() => document.querySelectorAll(".spm-uv-side .spm-uv-f").length > 6), 5000, "details");
    await h.wait(400);

    const text = (f) => b.evaluate((s) => document.querySelector(s).textContent.replace("✎", "").trim(), val(f));
    const shown = [await text("enhancement"), await text("epic"), await text("project")];
    check("enhancement (whose table displays the number), epic and project all show the short description",
      shown.join("|") === "Reliance reconciliation|Payments epic|Field Tools Rollout", shown);

    const tip = async (f) => { await b.hover(val(f)); await h.wait(150); return b.evaluate(() => [...document.querySelectorAll(".spm-note-tip")].map((t) => [...t.children].map((c) => c.textContent).join("|")).join("##")); };
    const tips = [await tip("enhancement"), await tip("epic"), await tip("project")];
    check("hovering shows the name, number, state, person and description there is, one tooltip at a time",
      tips[0] === "Reliance reconciliation|Number: ENHC0001001|State: Work in Progress|Assigned to: Dana Ortiz|Match the ledgers every night" &&
      tips[1] === "Payments epic|Number: EPIC0002001|State: Draft" && /^Field Tools Rollout\|Number: PRJ0001001\|State: Work in Progress\|Project manager: Dana Ortiz$/.test(tips[2]), tips);

    const search = async (f, q) => {
      await b.click(val(f));
      await b.fill(`.spm-uv-side [data-field='${f}'] input`, q);
      await h.until(() => b.evaluate(() => { const o = document.querySelector(".spm-uv-opts .spm-uv-opt:not(.spm-act)"); return !!o && !/^(Clear |Loading)/.test(o.textContent); }), 4000, "matches").catch(() => {});
      const r = await b.evaluate(() => [...document.querySelectorAll(".spm-uv-opts > div:not(.spm-act)")].map((e) => e.textContent).join(""));
      await b.press(`.spm-uv-side [data-field='${f}'] input`, "Escape");
      await h.wait(100);
      return r;
    };
    const ENH = "ENHC0001001 · Reliance reconciliation", EPIC = "EPIC0002001 · Payments epic";
    const found = [await search("enhancement", "1001"), await search("enhancement", "relia"), await search("epic", "2001"), await search("epic", "paym")];
    check("both are found by part of the number and part of the description", JSON.stringify(found) === JSON.stringify([ENH, ENH, EPIC, EPIC]), found);

    Object.defineProperty(db, "likeBlocked", { value: true });   // "contains" matches nothing for this user
    const blocked = [await search("enhancement", "1001"), await search("enhancement", "enhc1001"), await search("enhancement", "ENHC0001001"), await search("epic", "2001"), await search("epic", "payments")];
    check("where 'contains' is refused: the number, short or whole, and a word of the description still find it, once each",
      JSON.stringify(blocked) === JSON.stringify([ENH, ENH, ENH, EPIC, EPIC]), blocked);
    check("another table's number finds nothing", await search("epic", "ENHC0001001") === "No matches");

    // ServiceNow answers a keyword search of only common words, one or two characters or a wildcard
    // with a message on the user's next page: those are never sent as one
    const from = h.log.searches.length;
    for (const q of ["the", "12", "it's", "*01", "&&", "for the"]) await search("epic", q);
    await search("epic", "the payments*");
    const sent = h.log.searches.slice(from).map((x) => (/123TEXTQUERY321=([^^]*)/.exec(x.q) || [])[1]).filter((x) => x !== undefined);
    check("common words, one or two characters and wildcards never go to the keyword search; the other words do", [...new Set(sent)].join("|") === "payments", sent);

    await b.click(val("epic"));
    await b.fill(".spm-uv-side [data-field='epic'] input", "2001");
    await h.until(() => b.evaluate(() => { const o = document.querySelector(".spm-uv-opts .spm-uv-opt:not(.spm-act)"); return !!o && !/^(Clear |Loading)/.test(o.textContent); }), 4000, "matches");
    await b.hover(".spm-uv-opts .spm-uv-opt");
    await h.wait(150);
    const optTip = await b.evaluate(() => document.querySelector(".spm-note-tip")?.textContent);
    check("hovering a match shows its full name and number", optTip === "Payments epicNumber: EPIC0002001", optTip);
    await b.press(".spm-uv-side [data-field='epic'] input", "Escape");
    check("closing the search takes its tooltip away; looking and searching wrote nothing", await b.evaluate(() => !/EPIC0002001/.test(document.querySelector(".spm-note-tip")?.textContent || "") && !document.querySelector(".spm-uv-opts")) && !h.log.patches.length, h.log.patches);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
