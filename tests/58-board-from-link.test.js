// Opened from a bookmark or link, the page around the board has the board's address inside its own.
const { start } = require("./lib/harness");

module.exports = async (check) => {
  const h = await start();
  try {
    await h.turnOn();
    await h.page.goto("https://test.service-now.com/now/nav/ui/classic/params/target/%24vtb.do%3Fsysparm_board%3D1");
    await h.until(() => h.board() && h.board().evaluate(() => !!document.querySelector(".spm-roll")), 8000, "board");
    await h.wait(1500);
    let there = 0;
    for (let i = 0; i < 20; i++) { there += Number(!!(await h.page.$("#sn-spm-plan-btn"))); await h.wait(100); }
    check("a board opened from a link has the planning button, and keeps it", there === 20, there);
    await h.page.click("#sn-spm-plan-btn");
    check("and it opens the planning window on the board", await h.until(() => h.board().evaluate(() => !!document.querySelector("#sn-spm-plan")), 4000, "planning").then(() => true, () => false));
  } finally { await h.close(); }
};
