// One story view, the right panel: the details, then Checklist (tick, add an item), Labels and
// Attachments in the same format; the board's own panel hidden until asked for ("In the board's
// panel: People, Edit labels, Attachments, Reorder checklist"), then "Back to details". Reference fields
// have a 🔍 that opens ServiceNow's lookup window; its pick comes back through reflistPick.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");

module.exports = async (check) => {
  const db = seedDb();
  db.STRY0000003.files = [["Vendor quote.pdf", 212000], ["Floor plans.zip", 4300000]];
  const h = await start({ seed: db, settings: { cardStyle: "quiet" } });
  try {
    const b = h.board();
    await h.until(() => b.evaluate(() => !!document.querySelector("[id='STRY0000003_id'] .spm-sk-num")), 8000, "card");
    await b.evaluate(() => { window.cardDetailsOn = true; window.__opened = []; window.open = (u, n, f) => { window.__opened.push(u); return null; }; });
    await b.click("[id='STRY0000003_id'] .spm-sk-num");
    await h.until(() => b.evaluate(() => /Floor plans/.test(document.querySelector(".spm-uv-panels")?.textContent || "") && document.querySelectorAll(".spm-uv-panels .spm-sk-ckrow").length === 2), 6000, "panels").catch(() => {});
    await h.wait(300);
    const l = await b.evaluate(() => { const m = document.querySelector(".vtb-card-details-modal"), vis = (e) => !!e && getComputedStyle(e).display !== "none";
      const p = m.querySelector(".spm-uv-panels");
      return { heads: [...p.querySelectorAll(":scope > .spm-uv-grp > .spm-uv-gh")].map((h) => h.textContent), ck: [...p.querySelectorAll(".spm-sk-ckrow")].map((r) => `${r.querySelector("input").checked ? "x" : "_"} ${r.textContent}`),
        chips: [...p.querySelectorAll(".spm-uv-chip")].map((c) => c.textContent), files: [...p.querySelectorAll(".spm-uv-file")].map((f) => `${f.firstChild.textContent}|${f.querySelector(".spm-uv-size").textContent}|${f.getAttribute("href")}|${f.target}`),
        nativeHidden: !vis(m.querySelector(".sn-navhub")), sideTop: m.querySelector(".sn-aside-wrapper").firstElementChild.classList.contains("spm-uv-side"),
        bar: m.querySelector(".spm-uv-native-bar").textContent }; });
    check("the right panel: details, then Checklist, Labels, Attachments in the same format", l.sideTop && JSON.stringify(l.heads.map((x) => x.replace(/^Labels.*/, "Labels"))) === JSON.stringify(["Checklist2 of 2", "Labels", "Attachments2"]), l);
    check("checklist items with their boxes; files with sizes, opening in a new tab", l.ck.join("|") === "x Build|x Test" &&
      l.files[0] === "Vendor quote.pdf|207 KB|/sys_attachment.do?sys_id=att_STRY0000003_0|_blank" && l.files[1] === "Floor plans.zip|4.1 MB|/sys_attachment.do?sys_id=att_STRY0000003_1|_blank", l);
    // Labels: every board label with a switch, working the board's own labels panel (loaded out of sight)
    await h.until(() => b.evaluate(() => document.querySelectorAll(".spm-uv-label").length === 3), 4000, "labels").catch(() => {});
    const lb = await b.evaluate(() => ({ rows: [...document.querySelectorAll(".spm-uv-label")].map((r) => `${r.textContent}:${r.getAttribute("aria-checked")}`),
      head: [...document.querySelectorAll(".spm-uv-panels .spm-uv-gh")].find((x) => /Labels/.test(x.textContent))?.textContent,
      nativeHidden: getComputedStyle(document.querySelector(".vtb-card-details-modal .sn-navhub")).display === "none" }));
    check("Labels lists every board label with its switch (on for the card's labels), the board's panel still out of sight",
      lb.rows.join() === "Urgent:true,Ops review:true,Idea:false" && /^Labels2 of 3Create or rename$/.test(lb.head || "") && lb.nativeHidden, lb);
    await b.click(".spm-uv-label:nth-child(3)");
    await h.until(() => b.evaluate(() => (window.labelUpdates || []).length === 1), 3000, "label").catch(() => {});
    await h.wait(500);
    const lu = await b.evaluate(() => ({ upd: window.labelUpdates, idea: document.querySelector(".spm-uv-label:nth-child(3)")?.getAttribute("aria-checked") }));
    check("a switch flips the board's own switch (which saves it); no request of ours", JSON.stringify(lu.upd) === '[{"name":"Idea","active":true}]' && lu.idea === "true" &&
      !h.log.patches.length, lu);
    check("the board's own panel is hidden (nothing pushed down), one click away", l.nativeHidden && /In the board's panel:People.*Edit labels.*Attachments.*Reorder checklist/.test(l.bar), l.bar);

    // Add a checklist item: one POST, then it's in the list
    await b.fill(".spm-uv-ckadd input", "Sign-off");
    await b.press(".spm-uv-ckadd input", "Enter");
    await h.until(() => b.evaluate(() => document.querySelectorAll(".spm-uv-panels .spm-sk-ckrow").length === 3), 4000, "added").catch(() => {});
    check("adding an item: one POST to the story's checklist, at the end, then it's listed", JSON.stringify(h.log.checkAdds) === JSON.stringify([{ checklist: "CL_STRY0000003", name: "Sign-off", order: "200", complete: "false" }]) &&
      await b.evaluate(() => [...document.querySelectorAll(".spm-uv-panels .spm-sk-ckrow")].pop().textContent === "Sign-off" && document.activeElement?.closest(".spm-uv-ckadd") !== null), h.log.checkAdds);
    // Tick it
    await b.click(".spm-uv-panels .spm-sk-ckrow:nth-child(3) input");
    await h.until(() => (h.log.checkWrites || []).length === 1, 4000, "ticked").catch(() => {});
    check("ticking it: one PATCH of that item", JSON.stringify(h.log.checkWrites) === JSON.stringify([{ itemId: "ck_STRY0000003_2", body: { complete: "true" } }]), h.log.checkWrites);

    // The board's panel when asked, and back
    await b.click(".spm-uv-native-bar .spm-uv-link:nth-of-type(2)");   // Edit labels
    await h.wait(200);
    const nat = await b.evaluate(() => { const m = document.querySelector(".vtb-card-details-modal"); return { native: m.classList.contains("spm-uv-native"),
      navhub: getComputedStyle(m.querySelector(".sn-navhub")).display !== "none", active: m.querySelector(".sn-navhub-btn.state-active")?.id, side: getComputedStyle(m.querySelector(".spm-uv-side")).display }; });
    check("'Edit labels' shows the board's panel on Labels (the details step aside)", nat.native && nat.navhub && nat.active === "labels-view" && nat.side === "none", nat);
    await b.click(".spm-uv-native-bar .spm-uv-link");
    await h.wait(200);
    check("'Back to details' hides it again", await b.evaluate(() => !document.querySelector(".vtb-card-details-modal").classList.contains("spm-uv-native")));

    // 🔍 lookup: ServiceNow's window for the table; its pick saves the field
    await b.click(".spm-uv-side [data-field='project'] .spm-uv-val");
    await b.click(".spm-uv-side [data-field='project'] .spm-uv-look");
    const url = await b.evaluate(() => window.__opened.pop());
    check("🔍 opens ServiceNow's lookup window for the field's table", /^\/pm_project_list\.do\?sysparm_target=spm_lookup_\d+&.*sysparm_reference=pm_project/.test(url || ""), url);
    const target = new URL("https://x" + url).searchParams.get("sysparm_target");
    await b.evaluate((t) => window.reflistPick(t, "PR9", "Another project"), target);
    await h.until(() => h.log.patches.some((p) => p.body.project === "PR9"), 4000, "picked").catch(() => {});
    check("a pick in that window saves the field (one PATCH)", JSON.stringify(h.log.patches.filter((p) => p.n === "STRY0000003").map((p) => p.body)) === '[{"project":"PR9"}]', h.log.patches);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
