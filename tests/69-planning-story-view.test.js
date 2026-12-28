// The Agile board's Sprint Planning page: a story opens in the story view, as on a board. The page has no card view
// of its own, so the script draws the window. ServiceNow's story form stays one click away.
const { start } = require("./lib/harness");

const A = "a".repeat(32), STATES = { 1: "Ready", 2: "Work in progress" };
const ago = (min) => new Date(Date.now() - min * 60000).toISOString().slice(0, 19).replace("T", " ");
const HTML = `<!doctype html><meta charset="utf-8"><body style="margin:0;font:14px Lato,Arial"><script>window.opened = [];
  for (const k of ["animate", "scrollTo"]) HTMLElement.prototype[k] = () => { throw new Error("the page's own " + k); };   // as this page has them
</script><style>.filters-left{display:flex;padding:6px}.panel-heading{padding:8px;background:#e4ecef}.modal{display:none}
button:not(.btn){min-width:2.25em;min-height:2.25em;border:1px solid red;color:#111;background-color:pink}button:not(.btn):hover{background-color:red}</style>
<div class="ag_sprint_planning"><div class="filters-left"></div>
<div class="panel"><div class="panel-heading"><a class="edit-sprint-link" href="/rm_sprint.do?sys_id=${A}">EX 1</a></div><div class="panel-collapse in"><div class="sn-ag-table"><table><tbody id="${A}"></tbody></table></div></div></div>
<div class="panel"><div class="panel-heading">Backlog</div><div class="panel-collapse in"><div class="sn-ag-table"><table><tbody id="backlog"></tbody></table></div></div></div></div></body>`;

module.exports = async (check) => {
  const h = await start({ settings: { spBy: "list" } });
  try {
    const p = h.page, saves = [], notes = [["Kim Kay", 90, "Met with the vendor <today>\nand agreed"]];
    let refuse = false, noActivity = false;
    const story = (n, sprint, title) => ({ id: String(n).padStart(32, "0"), num: `STRY00900${n}`, sprint, short_description: title, state: "1", story_points: "5", description: `About ${title}`, acceptance_criteria: "<p>Done</p>" });
    const stories = [story(10, A, "First"), story(11, A, "Second"), story(12, A, "Third"), story(20, "", "Later")], at = (n) => stories.find((s) => s.num.endsWith(n));
    const f = (value, display_value = value) => ({ value, display_value });
    const rec = (s) => ({ sys_id: f(s.id), number: f(s.num), assigned_to: f("u1", "Alex Rivera"), sprint: f(s.sprint, s.sprint && "EX 1"), state: f(s.state, STATES[s.state]), theme: f("t", "Theme"), product: f("p", "Product"), enhancement: f(""), project: f(""),
      sys_created_on: f("2026-09-01 08:00:00"), sys_updated_on: f("2026-09-20 08:00:00"), ...Object.fromEntries(["short_description", "story_points", "description", "acceptance_criteria"].map((k) => [k, f(s[k])])) });
    await p.context().route(/agile_board\.do/, (r) => r.fulfill({ contentType: "text/html", body: HTML }));
    await p.context().route(/angular\.do/, (r) => {
      const u = new URL(r.request().url()).searchParams, own = u.get("sys_id") === stories[0].id;
      if (noActivity) return r.fulfill({ status: 403, body: "{}" });
      const entry = (by, min, part) => ({ sys_created_by: by, sys_created_on: ago(min), sys_created_on_adjusted: "then", entries: { journal: [], changes: [], ...part } });
      return r.fulfill({ contentType: "application/json", body: JSON.stringify({ entries: u.get("sysparm_type") !== "list_history" ? [] : [
        ...(own ? notes.map(([by, min, text]) => entry(by, min, { journal: [{ field_label: "Work notes", field_type: "journal_input", new_value: text }] })) : []),
        entry("Ann Lee", 3000, { changes: [{ field_label: "State", new_value: "Ready", old_value: "Draft" }] })] }) });
    });
    await p.context().route(/\/api\/now\//, (r) => {
      const url = new URL(r.request().url()), q = url.searchParams.get("sysparm_query") || "", send = (result, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify({ result }) });
      const one = /\/table\/rm_story\/(\w+)/.exec(url.pathname), s = one && stories.find((x) => x.id === one[1]);
      if (s && r.request().method() === "PATCH") {
        const b = r.request().postDataJSON(); saves.push({ num: s.num.slice(-2), ...b });
        if (refuse) return send(null, 403);
        if (b.work_notes) notes.unshift(["Me", 0, b.work_notes]);
        Object.assign(s, b);
        return send({ ...Object.fromEntries(Object.entries(rec(s)).map(([k, v]) => [k, v.value])), work_notes: "" });
      }
      if (s) return send(/display_value/.test(url.search) ? rec(s) : Object.fromEntries(Object.entries(rec(s)).map(([k, v]) => [k, v.value])));
      if (/\/table\/rm_story$/.test(url.pathname)) { const nums = /numberIN([^^]+)/.exec(q), sprint = /sprint=(\w+)/.exec(q); return send(stories.filter((x) => (nums ? nums[1].split(",").includes(x.num) : sprint && x.sprint === sprint[1])).map(rec)); }
      return send([]);
    });
    await p.exposeFunction("mockRows", (id) => stories.filter((s) => (s.sprint || "backlog") === id).map((s) => `<tr id="sn_ag_id_${s.id}"><td><a href="/rm_story.do?sys_id=${s.id}" onclick="event.preventDefault();window.opened.push(this.textContent)">${s.num}</a></td><td>${s.short_description}</td></tr>`).join(""));
    const open = async () => {
      await p.goto(new URL("/$agile_board.do", p.url()).href);
      await p.evaluate(() => {
        const load = async (t) => { t.innerHTML = await window.mockRows(t.id); };
        window.reloads = [];
        window.angular = { element: (e) => ({ isolateScope: () => ({ $evalAsync(fn) { fn(); }, getTableData() { const t = e.querySelector("tbody"); window.reloads.push(t.id); load(t); } }), scope: () => ({ hdr: { getStoryPoints() {} } }) }) };
        return Promise.all([...document.querySelectorAll("tbody")].map(load));
      });
      await p.waitForSelector(".spm-by-switch");
    };
    const win = p.locator(".spm-ag-story"), gone = () => h.until(async () => !(await win.count()), 3000, "the window to close"), text = (sel) => win.locator(sel).first().innerText();
    const row = (n) => p.locator(`#sn_ag_id_${at(n).id} a`), forms = () => p.evaluate(() => window.opened.join());

    await open();
    await row(10).click();
    await win.locator(".spm-uv-side .spm-uv-grp").first().waitFor();
    await win.locator(".spm-cv-cmt").waitFor();
    check("a click on a story in ServiceNow's list opens the story view, not the form", (await win.count()) === 1 && (await forms()) === "", await forms());
    check("...with the title, the key facts, the tabs and the fields", /STRY0090010\s*First/.test(await text(".modal-title")) && /READY[\s\S]*5[\s\S]*EX 1/i.test(await text(".spm-cv-facts")) &&
      /Summary[\s\S]*Work notes\s*1[\s\S]*Field changes\s*1/.test(await text(".spm-cv-tabs")) && /Alex Rivera/.test(await text(".spm-uv-side")), [await text(".spm-cv-facts"), await text(".spm-cv-tabs")]);
    check("the description, the criteria and the latest note are on Summary, the note as it was typed", (await text(".sn-focus-textarea-value")) === "About First" && /Done/.test(await text(".spm-uv-crit")) && /Kim Kay\s*1h ago\s*Met with the vendor <today>\nand agreed/.test(await text(".spm-cv-cmt")), await text(".spm-cv-cmt"));
    const plain = (sel) => win.locator(sel).first().evaluate((n) => { const c = getComputedStyle(n); return [c.borderTopWidth, c.borderTopColor, c.backgroundColor].join(); });
    await win.locator(".spm-cv-tab").nth(1).hover();
    const looks = [await plain(".spm-cv-tab >> nth=1"), await plain(".spm-uv-side .spm-uv-val")];
    check("the page's own look for buttons doesn't get in", looks.every((x) => !/255, 0, 0\)|255, 192, 203/.test(x)), looks);
    check("nothing that only a board has: no labels, no Board card, no links to the board's panel", !/Labels|board's panel/i.test(await text(".spm-uv-panels")) && !(await win.locator("text=Board card").count()), await text(".spm-uv-panels"));

    const files = p.frameLocator("#sn-spm-attach");
    await win.locator(".spm-uv-clip").click();
    await files.locator("#attachment").waitFor({ timeout: 4000 });
    check("the paperclip opens ServiceNow's Attachments window for this story", (await files.locator("#attachment").getAttribute("data-target")) === `rm_story/${at(10).id}`);
    await files.locator("#attachment_closemodal").press("Escape");
    await h.until(async () => !(await p.locator("#sn-spm-attach").count()), 3000, "the window to close");
    check("Esc closes that window only", (await win.count()) === 1 && (await forms()) === "");

    await win.locator(".sn-focus-textarea-value").click();
    await win.locator(".vtb-card-details-description textarea").fill("Better words");
    await win.locator(".vtb-card-details-description .spm-sk-compsave").click();
    await h.until(async () => (await text(".sn-focus-textarea-value")) === "Better words", 4000, "the description");
    check("the description is edited in place: one field saved, and the page's list loads again", JSON.stringify(saves) === JSON.stringify([{ num: "10", description: "Better words" }]) && (await p.evaluate(() => window.reloads.join())) === A, saves);

    const box = win.locator(".comment-box textarea");
    refuse = true;
    check("the note box is one quiet line until it's used", !(await win.locator(".activity-submit").isVisible()));
    await box.fill("Shipped it"); await win.locator(".activity-submit").click();
    await h.until(async () => /Not posted \(HTTP 403\)/.test(await text(".record-inputs .spm-ag-said")), 4000, "the refusal");
    check("a refused note says so and keeps the text", (await box.inputValue()) === "Shipped it");
    refuse = false; saves.length = 0;
    p.once("dialog", (d) => d.dismiss());
    await p.keyboard.press("Escape"); await win.locator(".spm-ag-close").click();
    check("closing with an unposted note asks first", (await win.count()) === 1);
    await box.fill("Shipped it"); await box.press("Control+Enter");
    await h.until(async () => /Me\s*just now\s*Shipped it/.test(await text(".spm-cv-cmt")), 4000, "the note");
    check("a note is posted as a work note and shows at once", JSON.stringify(saves) === JSON.stringify([{ num: "10", work_notes: "Shipped it" }]) && (await box.inputValue()) === "", saves);
    await win.locator(".spm-cv-tab[data-k=changes]").click();
    check("Field changes lists what changed, and from what", /Ann Lee[\s\S]*State\s*Ready was Draft/.test(await text("ul.h-card-wrapper")), await text("ul.h-card-wrapper"));
    await win.locator(".spm-cv-tab[data-k=story]").click();

    check("on the sprint's first story the arrow up is off", await win.locator("[aria-label='Previous story']").isDisabled());
    await win.locator("[aria-label='Next story']").click();
    await h.until(async () => /STRY0090011\s*Second/.test(await text(".modal-title")), 4000, "the next story");
    await win.locator("[aria-label='Next story']").click();
    check("the arrows go through the sprint's stories and stop at its last", (await win.count()) === 1 && /0090012/.test(await text(".modal-title")) && await win.locator("[aria-label='Next story']").isDisabled());
    await p.keyboard.press("Escape"); await gone();
    check("Esc closes it, and the focus goes to the story last looked at", await row(12).evaluate((a) => document.activeElement === a));

    await row(20).click(); await win.locator(".spm-uv-side .spm-uv-grp").first().waitFor();
    check("a backlog story too", /Later/.test(await text(".modal-title")));
    await win.locator("text=Story form").click(); await gone();
    check("Story form opens ServiceNow's form, through its own link", (await forms()) === "STRY0090020", await forms());

    await p.click("[data-mode=person]"); await p.click(".spm-by-all");
    await p.click(".spm-by-story >> nth=1 >> a"); await win.waitFor();
    check("By person: the same", /0090011/.test(await text(".modal-title")));
    await win.click({ position: { x: 5, y: 300 } }); await gone();
    await p.click("[data-mode=cards]");
    const card = p.locator(".spm-ag-card").nth(1);
    await card.locator(".sn-card-component_headline").click(); await win.waitFor();
    check("As cards: a click on a card opens it, a click on its number the form, as on a board", /0090011/.test(await text(".modal-title")));
    await win.locator(".spm-ag-close").click(); await gone();
    await card.locator("a.open-record-button").click();
    check("...the number", (await forms()) === "STRY0090020,STRY0090011" && !(await win.count()), await forms());

    // a field changed and the window closed at once: a refusal that comes after is said on the page
    const late = async (r) => { if (r.request().method() !== "PATCH") return r.fallback(); await new Promise((ok) => setTimeout(ok, 600)); return r.fulfill({ status: 403, contentType: "application/json", body: "{}" }); };
    await p.context().route(/\/table\/rm_story\//, late);
    await card.locator(".sn-card-component_headline").click(); await win.waitFor();
    await win.locator(".spm-uv-val[aria-label^='Story points']").click(); await win.locator(".spm-uv-editor input").fill("77");
    await win.locator(".spm-ag-close").click(); await gone();
    const told = () => p.evaluate(() => (document.querySelector("#sn-spm-by-toasts .spm-bad") || {}).textContent || "");
    await h.until(async () => /Story points of STRY0090011 not saved: HTTP 403/.test(await told()), 4000, "the refusal").catch(() => {});
    check("closed before a save is refused: the page says so", /not saved: HTTP 403/.test(await told()), await told());
    await p.context().unroute(/\/table\/rm_story\//, late);

    noActivity = true;
    await card.locator(".sn-card-component_headline").click(); await win.waitFor();
    await h.until(async () => /activity can't be read here \(HTTP 403\)/.test(await text(".spm-ag-acts-said")), 4000, "the message");
    await h.until(async () => /Second/.test(await text(".modal-title")), 4000, "the title");
    check("the activity can't be read: it says so, the rest works", true);
    await win.locator(".spm-ag-close").click(); await gone();

    await p.evaluate(() => localStorage.setItem("sn_spm_settings", JSON.stringify({ spBy: "list", spStory: false })));
    await h.until(() => p.evaluate(() => document.querySelector("[data-mode=list]").getAttribute("aria-pressed") === "true"), 4000, "the setting");
    await row(12).click();
    check("switched off in ⚙: ServiceNow's form, as before", /STRY0090012$/.test(await forms()) && !(await win.count()));
    check("no page errors", !h.log.errors.length && !h.log.warnings.some((w) => /stopped working/.test(w)), [h.log.errors, h.log.warnings]);
  } finally { await h.close(); }
};
