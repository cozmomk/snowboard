#!/usr/bin/env node
// Measures what the script costs on ServiceNow pages, on the same mock as the tests, with a
// 150-card board, 150 ms per API request and the CPU slowed 4 times.
//   node tests/bench/bench.js                          this folder's content.js
//   CARDS=1000 SWIMLANES=190 node tests/bench/bench.js  a large board, with a row per sprint
//   SPM_SCRIPT=path/to/old.js node tests/bench/bench.js  another version, to compare
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");
const { HOST, seedDb, attach } = require("../lib/mock");

const SCRIPT = process.env.SPM_SCRIPT || path.join(__dirname, "..", "..", "content.js");
const CARDS = Number(process.env.CARDS || 150), SWIMLANES = Number(process.env.SWIMLANES || 0), IDLE = 20000, SLOW = 4;

function bigDb() {
  const db = seedDb(), base = Object.values(db), lanes = ["A", "B", "C", "D", "E"];
  for (let k = 5; k <= CARDS; k++) {
    const b = base[k % 3];
    db[`STRY${String(k).padStart(7, "0")}`] = { ...b, sd: `Story number ${k}`, lane: lanes[k % 5], sprint: "S1", swim: `Sprint ${k % (SWIMLANES || 1)}`,
      enhancement: k % 4 ? "E1" : "", project: k % 3 ? "PR1" : "", assignee: k % 2 ? "U1" : "U2", journal: { count: k % 9, daysAgo: k % 40 } };
  }
  db.columns = [["A", "Draft"], ["B", "Ready"], ["C", "Work in progress"], ["D", "Testing"], ["E", "Complete"]];
  if (SWIMLANES) { db.swimlanes = Array.from({ length: SWIMLANES }, (_, k) => `Sprint ${k}`); for (const b of base) b.swim = "Sprint 0"; } else db.noSwimlanes = true;
  db.boardTitle = "Team board";
  db.peopleChips = [["Kim Kay", "KK"], ["Ann Lee", "AL"]];
  for (const k of ["columns", "swimlanes", "noSwimlanes", "boardTitle", "peopleChips"]) if (k in db) Object.defineProperty(db, k, { enumerable: false });
  return db;
}

// Counts the time spent in the script's own timers and its first run, per frame
const probe = `window.__b = { eval: 0, ms: 0, n: 0, max: 0 }; { const t = (f) => function () { const a = performance.now(); try { return f.apply(this, arguments); } finally { const d = performance.now() - a; __b.ms += d; __b.n++; __b.max = Math.max(__b.max, d); } };
  for (const k of ["setInterval", "setTimeout"]) { const o = window[k]; window[k] = (f, ...a) => o(typeof f === "function" && new Error().stack.includes("__spmBench") ? t(f) : f, ...a); } }`;

async function run(label, url, withScript, ready) {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  const src = fs.readFileSync(SCRIPT, "utf8");
  await context.addInitScript({ content: `try { localStorage.setItem("sn_spm_on", "true"); } catch {}` });
  // as the extension does: once the page has loaded
  if (withScript) await context.addInitScript({ content: `${probe}\nconst __spmBench = () => { const a = performance.now(); (0, eval)(${JSON.stringify(`function __spmBenchRun(){${src}\n}`)}); __spmBenchRun(); __b.eval = performance.now() - a; };
    addEventListener("load", () => __spmBench());` });
  const page = await context.newPage(), db = bigDb(), log = { copies: [], patches: [], errors: [], warnings: [], journal: [], checklists: [], descriptions: [], noteTexts: [], audit: [] };
  page.on("pageerror", (e) => log.errors.push(e.message));
  await attach(page, db, log);
  const api = [];
  await context.route(/\/api\/now\//, async (route) => { api.push(Date.now()); await new Promise((r) => setTimeout(r, 150)); return route.fallback(); });
  await context.route(`${HOST}/plain`, (route) => route.fulfill({ contentType: "text/html", body: `<!doctype html><title>List</title><table>${"<tr><td><a href='#'>INC0010001</a></td><td>Some text</td><td>Open</td></tr>".repeat(1500)}</table>` }));
  const cdp = await context.newCDPSession(page);
  await cdp.send("Performance.enable");
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: SLOW });
  const metrics = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
  const t0 = Date.now();
  await page.goto(HOST + url);
  let readyMs = null;
  if (withScript && ready) {
    const frame = () => page.frames().find((f) => f.url().endsWith("/$vtb.do"));
    while (Date.now() - t0 < 60000) { try { if (await frame().evaluate(ready)) { readyMs = Date.now() - t0; break; } } catch {} await page.waitForTimeout(50); }
  }
  await page.waitForTimeout(6000);
  const loadApi = api.length, a = await metrics();
  const before = await Promise.all(page.frames().map((f) => f.evaluate(() => window.__b && { ...window.__b })));
  await page.waitForTimeout(IDLE);
  const b = await metrics(), after = await Promise.all(page.frames().map((f) => f.evaluate(() => window.__b && { ...window.__b })));
  const out = { page: label, script: withScript, startMs: +after.reduce((s, x) => s + (x ? x.eval : 0), 0).toFixed(1), readyMs, loadRequests: loadApi, idleRequests: api.length - loadApi,
    idleTimersPerMin: Math.round(after.reduce((s, x, i) => s + (x ? x.n - before[i].n : 0), 0) * 60000 / IDLE),
    idleTimerMsPerMin: Math.round(after.reduce((s, x, i) => s + (x ? x.ms - before[i].ms : 0), 0) * 60000 / IDLE), worstTimerMs: +Math.max(0, ...after.map((x) => (x ? x.max : 0))).toFixed(1),
    idleBusyMsPerMin: Math.round((b.TaskDuration - a.TaskDuration) * 1000 * 60000 / IDLE), layoutsPerMin: Math.round((b.LayoutCount - a.LayoutCount) * 60000 / IDLE),
    styleMsPerMin: Math.round((b.RecalcStyleDuration - a.RecalcStyleDuration) * 1000 * 60000 / IDLE), errors: log.errors.length };
  await browser.close();
  return out;
}

(async () => {
  const done = `document.querySelectorAll("li.vtb-card:not(.ng-hide) .spm-rail").length >= ${CARDS - 1} && !!document.querySelector(".spm-sk-noteq") && !!document.querySelector(".spm-total-colbox")`;
  const rows = [];
  for (const [label, url, ready] of [["board", "/top", done], ["plain page", "/plain", null]]) {
    rows.push(await run(label, url, false, null));
    rows.push(await run(label, url, true, ready));
  }
  if (process.argv.includes("--json")) console.log(JSON.stringify(rows)); else console.table(rows);
})();
