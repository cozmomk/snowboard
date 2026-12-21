#!/usr/bin/env node
// Runs every tests/*.test.js against the ServiceNow mock and prints PASS/FAIL per check.
// Exit code 0 when everything passes, 1 otherwise.
//   node tests/run.js            all tests
//   node tests/run.js board      only tests whose file name contains "board"
const fs = require("fs");
const path = require("path");
const { checker } = require("./lib/harness");

(async () => {
  const filter = process.argv[2] || "";
  const files = fs.readdirSync(__dirname).filter((f) => f.endsWith(".test.js") && f.includes(filter)).sort();
  let failed = 0, passed = 0;
  for (const file of files) {
    const test = require(path.join(__dirname, file));
    const c = checker(file);
    const t0 = Date.now();
    try {
      await test(c.check);
    } catch (err) {
      c.check(`no crash (${err.message.split("\n")[0]})`, false);
    }
    console.log(`\n${file}  (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    for (const r of c.results) {
      console.log(`  ${r.ok ? "PASS" : "FAIL"}  ${r.label}${!r.ok && r.detail !== undefined ? `  →  ${JSON.stringify(r.detail)}` : ""}`);
      r.ok ? passed++ : failed++;
    }
  }
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
