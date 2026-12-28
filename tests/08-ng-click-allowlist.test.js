// Infosec: when a click on a card's number opens the form through the STRY number link's ng-click, the script calls only
// openClassicFormDialog on the link's scope, and never evaluates the attribute. A link whose
// ng-click says anything else is not run (one console warning instead).
const { start } = require("./lib/harness");

module.exports = async (check) => {
  const h = await start({ settings: { cardStyle: "quiet", cvDetails: false } });
  try {
    const b = h.board();
    await h.until(() => b.evaluate(() => document.querySelectorAll(".spm-sk-num").length >= 2), 8000, "badges");
    // Take away the jQuery route so the ng-click route is used, and add a minimal Angular whose
    // scope records what is called on it
    await b.evaluate(() => {
      window.jQuery._data = () => undefined;
      window.ngCalls = []; window.evals = 0;
      const scope = { $apply(f) { f(); }, $eval() { window.evals++; },
        openClassicFormDialog(ev) { window.ngCalls.push(ev.target.textContent.trim()); },
        evil() { window.ngCalls.push("evil"); } };
      window.angular = { element: () => ({ scope: () => scope, isolateScope: () => null }) };
      document.querySelectorAll("a.open-record-button").forEach((a) => {
        a.setAttribute("ng-click", "openClassicFormDialog($event)");
        a.addEventListener("click", (e) => e.preventDefault(), true);   // keep the fallback click from navigating
      });
      document.querySelector("[id='STRY0000002_id'] a.open-record-button").setAttribute("ng-click", "evil()");
    });
    await h.wait(800);
    await b.click("[id='STRY0000001_id'] .spm-sk-num");
    await h.wait(400);
    const ok = await b.evaluate(() => ({ calls: window.ngCalls.slice(), evals: window.evals }));
    check("expected ng-click: openClassicFormDialog called on the link's scope", ok.calls.join() === "STRY0000001", ok);
    check("the ng-click attribute is never evaluated", ok.evals === 0, ok);

    await b.click("[id='STRY0000002_id'] .spm-sk-num");
    await h.wait(400);
    const bad = await b.evaluate(() => ({ calls: window.ngCalls.slice(), evals: window.evals }));
    check("any other ng-click is not run", !bad.calls.includes("evil") && bad.calls.length === 1 && bad.evals === 0, bad);
    check("one console warning names the unexpected ng-click", h.log.warnings.filter((w) => w.includes("ng-click isn't")).length === 1, h.log.warnings);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
