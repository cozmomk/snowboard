// Test harness: launches Chromium with the script injected into every frame (as the userscript
// manager or extension does), serves the ServiceNow mock, and offers small helpers.
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");
const { HOST, seedDb, attach } = require("./mock");

// SPM_SCRIPT=path/to/other.js runs the suite against another version (e.g. to confirm a test
// catches an old bug); by default it tests this folder's content.js
const SCRIPT = process.env.SPM_SCRIPT || path.join(__dirname, "..", "..", "content.js");

// settings: what's saved in the browser. Left out: an empty saved object (someone who has the
// script but never changed a setting). null: nothing saved at all (the script's first load).
// script: false leaves the script out (the board as it is without it). patch: changes its text first, to reach inside. scale: pixels per CSS pixel.
async function start({ settings, seed, script: withScript = true, patch = (s) => s, scale = 1, viewport = { width: 1600, height: 900 } } = {}) {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport, deviceScaleFactor: scale });
  const script = patch(fs.readFileSync(SCRIPT, "utf8"));
  if (withScript) await context.addInitScript({ content: script });
  if (settings) {
    await context.addInitScript({ content: `try { localStorage.setItem("sn_spm_settings", ${JSON.stringify(JSON.stringify(settings))}); } catch {}` });
  } else if (settings === undefined) {   // saved but empty, once: what the test changes survives a reload
    await context.addInitScript({ content: `try { if (localStorage.getItem("sn_spm_settings") === null) localStorage.setItem("sn_spm_settings", "{}"); } catch {}` });
  }
  const page = await context.newPage();
  const db = seed || seedDb();
  const log = { copies: [], patches: [], errors: [], warnings: [], journal: [], checklists: [], descriptions: [], noteTexts: [], audit: [] };
  page.on("pageerror", (e) => log.errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "warning" && m.text().includes("[SNOWboard]")) log.warnings.push(m.text()); });
  await attach(page, db, log);
  await page.goto(`${HOST}/top`);
  const h = {
    browser, context, page, db, log,
    board: () => page.frames().find((f) => f.url().endsWith("/$vtb.do")),
    // ServiceNow's popup frame (story form) and our second popup's frame
    main: () => page.frames().find((f) => f.name() === "classic_iframe"),
    ref: () => page.frames().find((f) => f.name() === "sn-spm-ref-frame"),
    solo: () => page.frames().find((f) => f.name() === "sn-spm-solo-frame"),
    wait: (ms) => page.waitForTimeout(ms),
    async until(fn, ms = 8000, label = "condition") {
      const end = Date.now() + ms;
      for (;;) {
        try { if (await fn()) return true; } catch {}
        if (Date.now() > end) throw new Error(`timed out waiting for ${label}`);
        await page.waitForTimeout(150);
      }
    },
    async turnOn() {
      await h.until(() => page.evaluate(() => !!document.querySelector("#sn-spm-toggle-v2, #sn-spm-toggle")), 5000, "mode button");
      if (await page.$("#sn-spm-toggle-v2")) {
        await page.click("#sn-spm-toggle-v2");
        await h.until(() => page.evaluate(() => localStorage.getItem("sn_spm_on") === "true"), 3000, "mode on");
      } else {   // versions before 2.3 (SPM_SCRIPT) used another button and setting
        await page.evaluate(() => localStorage.setItem("sn_spm_mode", "true"));
      }
    },
    async clickRollover(num) {
      await h.until(() => h.board().evaluate((n) => { const c = document.getElementById(n + "_id"); const b = c && c.querySelector(".spm-roll"); return b && b.offsetParent !== null; }, num), 8000, "⇥ on " + num);
      await h.board().hover(`[id="${num}_id"]`);   // ⇥ appears in the card's corner on hover
      await h.board().click(`[id="${num}_id"] .spm-roll`);
    },
    history: () => page.evaluate(() => JSON.parse(sessionStorage.getItem("sn_spm_log") || "[]").map((e) => e.msg)),
    close: () => browser.close()
  };
  await h.until(() => h.board() && h.board().evaluate(() => !!document.querySelector("li.vtb-card")), 8000, "board");
  return h;
}

// Assertions collected per test
function checker(name) {
  const results = [];
  const check = (label, ok, detail) => results.push({ label, ok: !!ok, detail });
  return { name, results, check };
}

module.exports = { start, checker };
