// ⚙ > Script on: one switch for the whole script. Off: the page reloads as plain ServiceNow (nothing
// of ours on the board, no requests of ours, no shortcut), with only a grey ⚙ to turn it back on.
// The other settings, and Sprint Plan Mode being on, are kept.
const { start } = require("./lib/harness");

const OURS = "[class*='spm-'], [id^='sn-spm']";

module.exports = async (check) => {
  const h = await start({ settings: { cardStyle: "quiet", wrapTitle: true } });
  try {
    const ours = () => h.board().evaluate((q) => document.querySelectorAll(q).length, OURS);
    const cards = () => h.until(() => h.board() && h.board().evaluate(() => !!document.querySelector("li.vtb-card")), 8000, "board");
    const panel = () => h.page.evaluate(() => { const p = document.getElementById("sn-spm-settings"), cb = p && p.querySelector("[data-key='scriptOn'] input");
      return p && { on: cb.checked, tabs: p.querySelectorAll(".spm-tab").length, first: p.querySelector("[data-key]").dataset.key, text: p.innerText }; });
    await h.turnOn();
    await h.until(async () => (await ours()) > 5, 8000, "the script's parts");
    await h.page.click("#sn-spm-gear");
    const p1 = await panel();
    check("⚙ starts with Script on, switched on", p1.on && p1.first === "scriptOn" && p1.tabs === 4, p1);

    await h.page.evaluate(() => { window.beforeReload = true; });
    await h.page.click("#sn-spm-settings [data-key='scriptOn'] input");
    await h.until(() => h.page.evaluate(() => !window.beforeReload && !!document.getElementById("sn-spm-gear")), 8000, "reload, off");
    const asked = [];
    h.page.on("request", (r) => { if (/\/api\/now\//.test(r.url())) asked.push(r.url()); });
    await cards();
    await h.wait(1500);
    check("off: nothing of the script's on the board or in its frames", (await ours()) === 0, await ours());
    check("off: no requests of the script's", asked.length === 0, asked);
    check("off: only the ⚙ is left on the page, and it says so", await h.page.evaluate(() => !document.getElementById("sn-spm-toggle-v2") && !document.getElementById("sn-spm-dock") &&
      /turned off/.test(document.getElementById("sn-spm-gear").title)));
    await h.page.keyboard.press("Alt+Shift+S");
    check("off: the shortcut does nothing", await h.page.evaluate(() => localStorage.getItem("sn_spm_on")) === "true");
    await h.page.click("#sn-spm-gear");
    const p2 = await panel();
    check("off: ⚙ shows only the switch and what it means", p2.on === false && p2.tabs === 0 && /plain ServiceNow/.test(p2.text), p2);

    await h.page.evaluate(() => { window.beforeReload = true; });
    await h.page.click("#sn-spm-settings [data-key='scriptOn'] input");
    await h.until(() => h.page.evaluate(() => !window.beforeReload && !!document.getElementById("sn-spm-toggle-v2")), 8000, "reload, on");
    await cards();
    await h.until(async () => (await ours()) > 5, 8000, "back").catch(() => {});
    await h.until(() => h.board().evaluate(() => !!document.querySelector(".spm-quiet")), 8000, "quiet cards").catch(() => {});
    const back = await h.board().evaluate(() => ({ quiet: !!document.querySelector(".spm-quiet"), saved: JSON.parse(localStorage.getItem("sn_spm_settings")), off: localStorage.getItem("sn_spm_off"), mode: localStorage.getItem("sn_spm_on") }));
    check("back on: everything returns, with the settings and the mode as they were", back.quiet && back.saved.wrapTitle === true && back.off === null && back.mode === "true", back);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
