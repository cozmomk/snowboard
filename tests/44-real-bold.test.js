// ServiceNow's classic pages load the bold weights of Source Sans Pro as separate families. The
// script's bold text uses those font files instead of an imitation, and other pages are left alone.
const { start } = require("./lib/harness");

const face = (f, file) => `@font-face{font-family:${f};src:url("/styles/fonts/${file}.woff") format("woff")}`;
const weights = () => [...document.fonts].filter((f) => f.family.replace(/["']/g, "") === "SourceSansPro").map((f) => f.weight.replace("normal", "400").replace("bold", "700")).sort().join();

module.exports = async (check) => {
  const h = await start({ settings: { cardStyle: "metric" } });
  try {
    const b = h.board();
    await h.until(() => b.evaluate(() => !!document.querySelector(".spm-rail-pts .spm-n")), 8000, "points");
    check("a page without ServiceNow's separate bold fonts: none added", (await b.evaluate(weights)) === "" && !(await b.$("#sn-spm-bold")));

    const asked = [];
    h.page.on("request", (r) => { const m = r.url().match(/fonts\/(\w+)\.woff/); if (m) asked.push(m[1]); });
    // the fonts arrive after the script's own styles, as they can on a live board
    await b.addStyleTag({ content: face("SourceSansPro", "Regular") + face("SourceSansProSemibold", "Semibold") + face("SourceSansProBold", "Bold") });
    await h.until(async () => (await b.evaluate(weights)) === "400,600,700", 8000, "real weights");
    check("semibold and bold join the regular font", true);
    await b.evaluate(() => Promise.all([600, 700].map((w) => document.fonts.load(`${w} 14px SourceSansPro`).catch(() => {}))));
    await h.wait(300);
    check("each weight comes from ServiceNow's own font file", ["Bold", "Semibold"].every((f) => asked.includes(f)), asked);
    await h.wait(1500);
    check("added once", (await b.evaluate(weights)) === "400,600,700", await b.evaluate(weights));
    check("no page errors", h.log.errors.filter((e) => !/font|woff/i.test(String(e))).length === 0, h.log.errors);
  } finally { await h.close(); }
};
