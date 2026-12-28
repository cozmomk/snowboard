// ServiceNow's story window has round corners and a ✕ over the form's top right corner: the
// COPY / ORIGINAL header ends before the ✕, and the form's frame follows the round corners.
const { start } = require("./lib/harness");

module.exports = async (check) => {
  const h = await start({ scale: 2 });
  // The window as on the live site: a 1px border, 8px corners, the ✕ laid over the frame
  const dress = () => h.board().evaluate(() => {
    const box = document.querySelector(".modal-content");
    box.style.cssText += ";position:relative;border:1px solid #cfd8dd;border-radius:8px";
    document.getElementById("classic_iframe").style.display = "block";
    const x = document.createElement("button");
    x.className = "btn btn-icon close"; x.setAttribute("aria-label", "Close"); x.textContent = "✕";
    x.style.cssText = "position:absolute;top:4px;right:4px;width:32px;height:32px;border:0;background:none;z-index:2";
    box.appendChild(x);
  });
  const look = () => h.board().evaluate(() => {
    const f = document.getElementById("classic_iframe"), r = f.getBoundingClientRect(), x = document.querySelector(".modal-content > .close").getBoundingClientRect();
    const card = f.contentDocument.getElementById("sn-spm-card"), cs = getComputedStyle(f);
    const all = card && [...card.querySelectorAll("button")].find((b) => /all fields|condensed/i.test(b.textContent)).getBoundingClientRect();
    return { x: x.left, card: card && r.left + card.getBoundingClientRect().right, button: all && r.left + all.right,
      corners: [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomLeftRadius, cs.borderBottomRightRadius].join(" ") };
  });
  try {
    await h.turnOn();
    await h.board().evaluate(() => openStory("STRY0000001"));
    await h.until(() => h.main() && h.main().evaluate(() => !!document.getElementById("sn-spm-card")), 8000, "the header");
    const plain = await h.main().evaluate(() => document.getElementById("sn-spm-card").style.marginRight);
    check("without a ✕ over it the header keeps its full width", plain === "8px", plain);
    await dress();
    await h.wait(1300);
    let g = await look();
    if (process.env.SPM_SHOT) await h.page.screenshot({ path: process.env.SPM_SHOT });
    check("the header and its button end before the ✕", g.card <= g.x && g.button < g.x, g);
    check("the form's corners fit inside the window's border", g.corners === "7px 7px 7px 7px", g);
    await h.wait(1200);
    const again = await look();
    check("nothing moves on later checks", JSON.stringify(again) === JSON.stringify(g), again);

    await h.page.click("#sn-spm-toggle-v2");
    await h.until(async () => (await look()).card === null, 4000, "mode off");
    g = await look();
    check("mode off: ServiceNow's window is as it was", g.corners === "0px 0px 0px 0px", g);
    check("no errors", !h.log.errors.length, h.log.errors);
  } finally { await h.close(); }
};
