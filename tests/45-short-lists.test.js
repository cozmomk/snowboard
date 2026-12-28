// Opening a linked field in the story view offers a short, relevant list before anything is typed,
// as the story form does; the project's phase is part of the Project hover, not a field; the
// paperclip on Attachments opens ServiceNow's own Attachments window.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");

module.exports = async (check) => {
  const db = seedDb();
  db.STRY0000001.phase = "Design";
  db.STRY0000001.files = [["plan.pdf", 2048]];
  for (const [k, value] of Object.entries({
    members: [["U2", "Ann Lee"], ["U1", "Kim Kay"], ["U7", "Rob Briggs"]],
    recents: { theme: ["T3", "T9", "T2"], enhancement: [] },
    used: { theme: ["T2", "T4", "T4", "T1"] },
    rows: { scrum_theme: [["T1", "Admin Time"], ["T2", "Ops Improvements"], ["T3", "Mobile"], ["T4", "Reporting"], ["T9", "Retired", "false"]].map(([sys_id, name, active]) => ({ sys_id, name, number: "THM" + sys_id, short_description: "about " + name, active: active || "true" })) }
  })) Object.defineProperty(db, k, { value });
  const h = await start({ seed: db, settings: { cardStyle: "quiet" } });
  try {
    const b = h.board();
    const cell = (f) => `.spm-uv-side [data-field='${f}']`;
    await h.until(() => b.evaluate(() => !!document.querySelector("[id='STRY0000001_id'] .spm-sk-num")), 8000, "card");
    await b.evaluate(() => { window.cardDetailsOn = true; });
    await b.click("[id='STRY0000001_id'] .spm-sk-num");
    await h.until(() => b.evaluate(() => document.querySelectorAll(".spm-uv-side .spm-uv-f").length > 6 && !!document.querySelector(".spm-uv-label")), 5000, "details");
    await h.wait(400);
    const lines = (f) => b.evaluate((s) => [...document.querySelectorAll(`${s} .spm-uv-opts > div:not(.spm-act)`)].map((e) => (e.classList.contains("spm-uv-opthead") ? "# " : "") + e.textContent), cell(f));
    const open = async (f) => { await b.click(`${cell(f)} .spm-uv-val`); await h.until(async () => { const l = await lines(f); return l.length && !l.includes("Loading…"); }, 4000, f).catch(() => {}); await h.wait(150); return lines(f); };
    const shut = async (f) => { await b.press(`${cell(f)} input`, "Escape"); await h.wait(100); };

    const who = await open("assigned_to");
    check("Assigned to: the assignment group's active members, without the current one", who.join("|") === "# Business Applications|Ann Lee|Rob Briggs|Clear assigned to" &&
      /^group=G1\^user\.active=true/.test(h.log.members[0]), { who, q: h.log.members });
    await b.type(`${cell("assigned_to")} input`, "r");
    await h.wait(400);
    check("one letter narrows the short list", (await lines("assigned_to")).join("|") === "# Business Applications|Rob Briggs", await lines("assigned_to"));
    await shut("assigned_to");

    const theme = await open("theme");
    check("Theme: recent selections, then what the group's stories use, each once, no inactive ones", theme.join("|") === "# Recent selections|Mobile|Ops Improvements|# Used by Business Applications|Reporting|Admin Time", theme);
    await b.press(`${cell("theme")} input`, "ArrowDown");
    await b.press(`${cell("theme")} input`, "Enter");
    await h.until(() => h.log.patches.length > 0, 4000, "saved").catch(() => {});
    check("the arrow keys skip the headings; Enter saves that one field", JSON.stringify(h.log.patches.map((p) => p.body)) === '[{"theme":"T3"}]', h.log.patches);
    await h.wait(800);

    const spr = await open("sprint");
    check("Sprint: the list of sprints ahead, not a search", spr[0] === "# Current and next" || /^Clear/.test(spr[0]), spr);
    await shut("sprint");
    // The board's column can be narrower than the mock's 320px, and it cuts off whatever sticks out
    for (const width of [250, 320]) {
      await b.evaluate((w) => { const a = document.querySelector(".sn-aside-wrapper"); a.dataset.was ??= a.style.width; a.style.flex = "none"; a.style.width = `${w}px`; }, width);
      for (const f of ["theme", "sprint", "assigned_to"]) {
        await open(f);
        const cut = await b.evaluate((s) => { const l = document.querySelector(`${s} .spm-uv-opts`), box = l.getBoundingClientRect(), a = l.closest(".sn-aside-wrapper").getBoundingClientRect();
          return { left: box.left - a.left, right: a.right - box.right, share: box.width / a.width, text: [...l.children].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent) }; }, cell(f));
        check(`${f}: in a ${width}px column its list is fully on show, and uses the width`, cut.left >= 0 && cut.right >= 0 && cut.share > 0.8 && !cut.text.length, cut);
        if (process.env.SHOT && width === 250 && f === "theme") await h.page.screenshot({ path: process.env.SHOT });
        await shut(f);
      }
    }
    await b.evaluate(() => { const a = document.querySelector(".sn-aside-wrapper"); a.style.flex = ""; a.style.width = a.dataset.was; });
    // Keys pressed before the list is there: never a save of something not shown, and none lost after
    let hold = 1200;
    await h.page.route((u) => /sys_user_grmember|scrum_theme/.test(u.href), async (r) => { await new Promise((ok) => setTimeout(ok, hold)); await r.fallback(); });
    const n0 = h.log.patches.length, on = (f) => b.evaluate((s) => document.querySelector(`${s} .spm-uv-on`)?.textContent, cell(f));
    await b.evaluate(() => { const real = Date.now; Date.now = () => real() + 6e5; });   // the kept lists are out of date
    await b.click(`${cell("assigned_to")} .spm-uv-val`);
    for (const k of ["ArrowDown", "ArrowDown", "Enter"]) await b.press(`${cell("assigned_to")} input`, k);
    await h.wait(300);
    check("while the list loads, Enter saves nothing (it used to clear the field) and Clear isn't offered", h.log.patches.length === n0 && (await lines("assigned_to")).join() === "Loading…", { p: h.log.patches.slice(n0), l: await lines("assigned_to") });
    await h.until(async () => (await lines("assigned_to")).length > 2, 5000, "members").catch(() => {});
    check("…and the arrow presses count once it's there", await on("assigned_to") === "Rob Briggs", await on("assigned_to"));
    await shut("assigned_to");
    hold = 0;
    const quick = await b.evaluate(async (s) => { document.querySelector(`${s} .spm-uv-val`).click(); const i = document.querySelector(`${s} input`), key = (key) => i.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
      for (let k = 0; k < 20; k++) await Promise.resolve();
      key("ArrowDown"); await new Promise((ok) => setTimeout(ok, 300)); return document.querySelector(`${s} .spm-uv-on`)?.textContent; }, cell("assigned_to"));
    check("a list already read: a key pressed the moment it opens isn't lost", quick === "Ann Lee", quick);
    hold = 1200;
    await b.press(`${cell("assigned_to")} input`, "ArrowDown");
    await b.type(`${cell("assigned_to")} input`, "zz");
    await b.press(`${cell("assigned_to")} input`, "Enter");
    await h.wait(300);
    check("Enter right after typing doesn't save the pick from before", h.log.patches.length === n0, h.log.patches.slice(n0));
    await shut("assigned_to");
    hold = 0;
    const enh = await open("enhancement");
    check("nothing to suggest: only Clear, and the search still works", enh.join("|") === "Clear enhancement", enh);
    await shut("enhancement");
    check("reading the lists wrote nothing", h.log.patches.length === 1);

    check("Project phase is not a field", !(await b.$(cell("project_phase"))));
    await b.hover(`${cell("project")} .spm-uv-val`);
    await h.wait(200);
    const tip = await b.evaluate(() => [...document.querySelectorAll(".spm-note-tip > div")].map((e) => e.textContent).join("|"));
    check("it is in the Project's hover", /\|Phase: Design(\||$)/.test(tip), tip);

    const win = h.page.frameLocator("#gsft_main").frameLocator("#sn-spm-attach");
    await b.click(".spm-uv-clip");
    await win.locator("#attachment").waitFor({ timeout: 4000 });
    await h.until(async () => (await win.locator("#attachment_list").innerText()) === "plan.pdf", 4000, "its list").catch(() => {});
    check("the paperclip opens ServiceNow's Attachments window for this story", (await win.locator("#attachment").getAttribute("data-target")) === "rm_story/STRY0000001_id" && (await win.locator("#attachment_list").innerText()) === "plan.pdf");
    await win.locator("#attachFile").setInputFiles([{ name: "photo.png", mimeType: "image/png", buffer: Buffer.from("abc") }]);
    await h.until(async () => /photo/.test(await win.locator("#attachment_list").innerText()), 4000, "uploaded");
    await win.locator("#attachment_closemodal").press("Escape");
    await h.until(() => b.evaluate(() => /photo\.png/.test(document.querySelector(".spm-uv-files")?.textContent || "")), 6000, "listed").catch(() => {});
    const after = await b.evaluate(() => ({ files: document.querySelector(".spm-uv-files").textContent, frame: !!document.querySelector("#sn-spm-attach"), story: !!document.querySelector(".vtb-card-details-modal"), focus: document.activeElement.classList.contains("spm-uv-clip"), labels: document.querySelectorAll(".spm-uv-label").length }));
    check("closed: the story view is still there, lists the new file, and the paperclip has the focus", /plan\.pdf.*photo\.png/.test(after.files) && !after.frame && after.story && after.focus && after.labels === 3, after);
    await h.page.context().route(/\/attachment\.do/, (r) => r.fulfill({ contentType: "text/html", body: "<body>Not here</body>" }));
    await b.click(".spm-uv-clip");
    await h.until(() => b.evaluate(() => document.querySelector(".vtb-card-details-modal").classList.contains("spm-uv-native")), 4000, "the board's panel").catch(() => {});
    check("no such window on this instance: the board's own attachments panel", await b.evaluate(() => !document.querySelector("#sn-spm-attach") && document.querySelector(".sn-navhub-btn.state-active")?.id === "attachments-view"));
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
