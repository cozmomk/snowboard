// ⚙ settings panel (v3.28.0 redesign): three tabs by where things show up (Cards, Totals,
// Rollover), one line per option with a switch, explanations in ⓘ tooltips, the capacity on the
// Totals tab with the team figure, the last tab remembered, short enough to need no scrolling,
// and changes still saved.
const { start } = require("./lib/harness");

const keysOf = (h) => h.page.evaluate(() => [...document.querySelectorAll("#sn-spm-settings [data-tab] [data-key]")].map((n) => n.dataset.key));

module.exports = async (check) => {
  const h = await start();
  try {
    await h.until(() => h.page.evaluate(() => !!document.getElementById("sn-spm-gear")), 5000, "gear");
    await h.page.click("#sn-spm-gear");
    await h.until(() => h.page.evaluate(() => !!document.getElementById("sn-spm-settings")), 3000, "panel");
    const tabs = await h.page.evaluate(() => [...document.querySelectorAll("#sn-spm-settings .spm-tab")].map((t) => t.textContent));
    check("five tabs: Cards, Totals, Card view, Rollover, Plan", tabs.join() === "Cards,Totals,Card view,Rollover,Plan", tabs);
    const want = { cards: ["cardStyle", "pick_points", "pick_note", "pick_step", "pick_check", "pick_labels", "pick_project", "pick_enh", "pick_desc", "pick_blocked", "pick_alert", "sizeBar", "rollover", "wrapTitle"],
      totals: ["totals", "sprintTotal", "capacityRings", "spPeople", "spStory", "capacity", "teamCapacity"], view: ["cvOn", "cvFacts", "cvDetails", "cvOrder", "cvSplit"], rollover: ["sideBySide", "condensed"] };
    const got = {};
    for (const id of ["cards", "totals", "view", "rollover"]) {
      await h.page.click(`#sn-spm-settings .spm-tab[data-tab='${id}']`);
      got[id] = await keysOf(h);
    }
    check("each option sits on the tab where it shows up", JSON.stringify(got) === JSON.stringify(want), got);
    // The ⓘ tooltips show above the settings panel, not behind it
    await h.page.click("#sn-spm-settings .spm-tab[data-tab='cards']");
    await h.page.hover("#sn-spm-settings .spm-info");
    await h.until(() => h.page.evaluate(() => !!document.querySelector(".spm-note-tip")), 3000, "tip").catch(() => {});
    const onTop = await h.page.evaluate(() => { const t = document.querySelector(".spm-note-tip"); if (!t) return { tip: false }; t.style.pointerEvents = "auto";   // (it ignores the mouse; let elementFromPoint see it)
      const r = t.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { tip: true, top: !!e && (e === t || t.contains(e)), at: e && (e.id || e.className) }; });
    check("hovering ⓘ shows its tooltip above the settings panel (readable)", onTop.tip && onTop.top, onTop);

    await h.page.click("#sn-spm-settings .spm-tab[data-tab='cards']");
    const shape = await h.page.evaluate(() => {
      const p = document.getElementById("sn-spm-settings"), rows = [...p.querySelectorAll("[data-tab] label[data-key]")];
      return { height: Math.round(p.getBoundingClientRect().height), scrolls: p.scrollHeight > p.clientHeight + 1,
        oneLine: rows.every((r) => r.getBoundingClientRect().height < 34), switches: rows.every((r) => r.querySelector("input.spm-switch")),
        infos: p.querySelectorAll(".spm-info").length, noHints: !p.querySelector("[data-tab] .spm-hint") };
    });
    check("short: no scrolling, one line per option, switches, no paragraphs (details in ⓘ)", shape.height < 660 && !shape.scrolls && shape.oneLine && shape.switches && shape.infos >= 3 && shape.noHints, shape);

    await h.page.hover("#sn-spm-settings [data-key='pick_points'] .spm-info");
    await h.until(() => h.page.evaluate(() => /double-click to edit/i.test(document.querySelector(".spm-note-tip")?.textContent || "")), 3000, "info tooltip");
    check("ⓘ shows the explanation on hover", true);

    await h.page.click("#sn-spm-settings .spm-tab[data-tab='totals']");
    await h.page.click("#sn-spm-settings [data-key='totals']");
    const saved = await h.page.evaluate(() => JSON.parse(localStorage.getItem("sn_spm_settings") || "{}").totals);
    check("changing an option still saves it", saved === false, saved);
    await h.page.fill("#sn-spm-settings [data-key='capacity'] input", "60");
    await h.page.press("#sn-spm-settings [data-key='capacity'] input", "Tab");
    check("capacity per person is set on the Totals tab", await h.page.evaluate(() => JSON.parse(localStorage.getItem("sn_spm_settings")).capacity === 60));

    await h.page.click("#sn-spm-gear"); await h.page.click("#sn-spm-gear");
    check("the last tab is remembered", await h.page.evaluate(() => document.querySelector("#sn-spm-settings .spm-tab-on")?.dataset.tab === "totals"));
    check("no problems: no banner", await h.page.evaluate(() => !document.querySelector("#sn-spm-settings .spm-health")));
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
