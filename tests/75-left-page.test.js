// Leaving a page cuts off what it was reading, with the same error as a dropped connection. That isn't a
// problem, so it isn't reported. A real one is, until it works again; and once its page is left, the
// list says it's from an earlier page.
const { start } = require("./lib/harness");

const READ = /table\/rm_story\?/, WARNING = /Couldn't read the stories on the board/;
const health = (h) => h.page.evaluate(() => (window.__spmHealth || []).map((x) => ({ msg: x.msg, left: x.left })));
const told = async (h) => (await health(h)).some((x) => WARNING.test(x.msg));
const dot = (h) => h.page.evaluate(() => document.querySelector("#sn-spm-gear .spm-health-dot")?.textContent || "");
const leave = (h) => h.board().evaluate(() => { location.href = "/$pmhome.do?a=1"; });
// a card the script hasn't read yet makes it read
const newCard = (h) => h.board().evaluate(() => {
  const c = document.querySelector("li.vtb-card"), d = /** @type {HTMLElement} */ (c.cloneNode(true));
  d.id = "STRY0000099_id"; d.innerHTML = d.innerHTML.replaceAll(c.id.replace("_id", ""), "STRY0000099"); c.after(d);
});
const open = async () => {
  const h = await start();
  await h.until(() => h.board().evaluate(() => document.querySelectorAll(".spm-card-tools").length >= 2), 8000, "badges");
  await h.context.route(/pmhome\.do/, (r) => r.fulfill({ contentType: "text/html", body: "<!DOCTYPE html><p id='next'>Projects</p>" }));
  return h;
};
const next = (h) => h.until(() => h.page.frames().some((f) => f.url().includes("pmhome")), 5000, "next page");

module.exports = async (check) => {
  await Promise.all([
    (async () => {
      const h = await open();
      try {
        let reads = 0;
        await h.page.route(READ, () => { reads++; });   // no answer yet
        await newCard(h);
        await h.until(() => reads > 0, 9000, "a read under way");
        await leave(h); await next(h); await h.wait(1200);
        check("leaving the board while its stories are read reports nothing", (await health(h)).length === 0 && !(await dot(h)), await health(h));
      } finally { await h.close(); }
    })(),
    (async () => {
      const h = await open();
      try {
        await h.page.route(READ, (r) => r.abort());
        await newCard(h);
        await h.until(() => told(h), 9000, "the warning");
        await h.until(async () => (await dot(h)) === "1", 6000, "the dot");
        check("a dropped connection while the board is open is reported, with the dot", true);
        await h.page.unroute(READ);
        await h.until(async () => !(await told(h)), 20000, "the warning to go");
        await h.until(async () => !(await dot(h)), 6000, "the dot to go");
        check("…and the warning goes once the stories are read again", true);
        await h.page.route(READ, (r) => r.abort());
        await h.board().evaluate(() => { document.getElementById("STRY0000099_id").outerHTML = document.getElementById("STRY0000099_id").outerHTML.replaceAll("STRY0000099", "STRY0000098"); });
        await h.until(() => told(h), 9000, "the warning again");
        check("…and a next failure is reported again", true);
        await leave(h); await next(h);
        await h.until(async () => !(await dot(h)), 6000, "no dot on the next page");
        await h.page.click("#sn-spm-gear");
        const panel = await h.page.evaluate(() => document.querySelector("#sn-spm-settings .spm-health")?.textContent || "");
        check("on the next page it's listed as from an earlier page, without the dot", /ℹ 1 problem on an earlier page/.test(panel) && /Earlier page \(\/\$vtb\.do, .*Couldn't read the stories/.test(panel), panel);
      } finally { await h.close(); }
    })()
  ]);
};
