// One story view: the card view gets the story's fields in its side column (Status, People,
// Planning, Classification) and Acceptance criteria under the description, each editable in place
// with one PATCH; required fields that are empty read in red with their tag; the #number opens
// this view. ⚙ > Card view > Story details off puts things back as they were.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");

module.exports = async (check) => {
  const db = seedDb();
  db.STRY0000001.state = "2"; db.STRY0000001.ac = "&lt;p&gt;Floor plans imported&lt;/p&gt;&lt;ul&gt;&lt;li&gt;Desk booking live&lt;/li&gt;&lt;/ul&gt;";   // returned escaped once more, as on the live instance
  const h = await start({ seed: db, settings: { cardStyle: "quiet" } });
  try {
    const b = h.board();
    await h.until(() => b.evaluate(() => !!document.querySelector("[id='STRY0000001_id'] .spm-sk-num")), 8000, "card");
    await b.evaluate(() => { window.cardDetailsOn = true; });
    await b.click("[id='STRY0000001_id'] .spm-sk-num");
    await h.until(() => b.evaluate(() => document.querySelectorAll(".spm-uv-side .spm-uv-f").length > 6), 5000, "details").catch(() => {});
    await h.wait(400);
    const look = () => b.evaluate(() => {
      const side = document.querySelector(".spm-uv-side");
      return { first: side && side.parentElement.classList.contains("sn-aside-wrapper") && side.parentElement.firstElementChild === side,
        groups: side ? [...side.querySelectorAll(".spm-uv-grp")].map((g) => g.querySelector(".spm-uv-gh").textContent + (g.querySelector(".spm-uv-f") ? ": " : "") +
          [...g.querySelectorAll(".spm-uv-f")].map((f) => `${f.querySelector(".spm-uv-k").textContent}=${f.querySelector(".spm-uv-val").textContent.replace("✎", "").trim()}`).join(", ")) : [],
        themeReq: !!side?.querySelector("[data-field='theme'] .spm-uv-req"), themeTag: side?.querySelector("[data-field='theme'] .spm-uv-tag")?.textContent,
        crit: document.querySelector(".spm-uv-crit .spm-uv-val")?.textContent, critAfterTitle: document.querySelector(".vtb-card-details-description")?.nextElementSibling?.classList.contains("spm-uv-crit") };
    });
    const l = await look();
    check("the #number opens the card view with the story's details in its side column (More fields folded)", l.first && l.groups.length === 5 && /^More fields3/.test(l.groups[4]), l);
    check("Status: state, points, sprint, release (empty: Add), blocked (no reason while not blocked)", l.groups[0] === "Status: State=Work in progress, Story points=5, Sprint=BA 2026-10-05, Release=Add, Blocked=No", l.groups[0]);
    check("People: assigned to, group, opened by (read-only, with the date)", /^People: Assigned to=Kim Kay, Assignment group=Business Applications, Opened by=Ann Lee · /.test(l.groups[1]), l.groups[1]);
    check("Planning and Classification; a field the story doesn't have (Epic) is left out", l.groups[2] === "Planning: Enhancement=Reliance reconciliation, Project=Field Tools Rollout, Project phase=Add" && /^Classification: Theme=TAdd, Product=/.test(l.groups[3]), l.groups.slice(2));
    check("an empty required field reads in red with its tag (T)", l.themeReq && l.themeTag === "T", l);
    const strip = await b.evaluate(() => [...document.querySelectorAll(".spm-cv-facts .spm-cv-fl")].map((e) => e.textContent));
    check("with the details column, the key facts strip leaves out what it shows (assignee, project): one row", strip.join() === "State,Points,Sprint,Checklist,Last note,Story age" &&
      await b.evaluate(() => { const f = [...document.querySelectorAll(".spm-cv-facts .spm-cv-fact")]; return f.every((x) => Math.abs(x.getBoundingClientRect().top - f[0].getBoundingClientRect().top) < 1); }), strip);
    const chip = await b.evaluate(() => getComputedStyle(document.querySelector(".spm-uv-side [data-field='state'] .spm-sk-status")).textTransform);
    check("the state chip in sentence case", chip === "none", chip);
    check("Acceptance criteria under the description, its HTML shown as text", l.crit === "Floor plans imported\n• Desk booking live" && l.critAfterTitle, l);

    // Points: a number box; Enter saves one PATCH
    await b.click(".spm-uv-side [data-field='story_points'] .spm-uv-val");
    await b.fill(".spm-uv-side [data-field='story_points'] input", "8");
    await b.press(".spm-uv-side [data-field='story_points'] input", "Enter");
    await h.until(() => h.log.patches.some((p) => p.body.story_points === "8"), 4000, "points").catch(() => {});
    // State: a choice list
    await b.click(".spm-uv-side [data-field='state'] .spm-uv-val");
    await h.until(() => b.evaluate(() => !!document.querySelector(".spm-uv-side [data-field='state'] select")), 3000, "select").catch(() => {});
    await b.selectOption(".spm-uv-side [data-field='state'] select", "3");
    await h.until(() => h.log.patches.some((p) => p.body.state === "3"), 4000, "state").catch(() => {});
    check("the state's choices come from the form's metadata; sys_choice, which leaves error messages on the next page when refused, is never read",
      (h.log.choices || []).length === 1 && !(h.log.sysChoice || []).length && h.log.patches.some((p) => p.body.state === "3"), { meta: h.log.choices, sysChoice: h.log.sysChoice });
    // Assigned to: search, then choose
    await b.click(".spm-uv-side [data-field='assigned_to'] .spm-uv-val");
    await b.fill(".spm-uv-side [data-field='assigned_to'] input", "rob");
    await h.until(() => b.evaluate(() => /Rob Briggs/.test(document.querySelector(".spm-uv-opts")?.textContent || "")), 4000, "search").catch(() => {});
    await b.press(".spm-uv-side [data-field='assigned_to'] input", "Enter");
    await h.until(() => h.log.patches.some((p) => p.body.assigned_to === "U7"), 4000, "assigned").catch(() => {});
    // Acceptance criteria: Ctrl+Enter
    await b.click(".spm-uv-crit .spm-uv-val");
    check("editing acceptance criteria starts from its text, not its HTML", (await b.inputValue(".spm-uv-crit textarea")) === "Floor plans imported\n• Desk booking live");
    await b.fill(".spm-uv-crit textarea", "Floor plans imported\nBooking <live>");
    await b.press(".spm-uv-crit textarea", "Control+Enter");
    await h.until(() => h.log.patches.some((p) => p.body.acceptance_criteria), 4000, "ac").catch(() => {});
    await h.wait(1200);
    const bodies = h.log.patches.filter((p) => p.n === "STRY0000001").map((p) => JSON.stringify(p.body));
    check("each edit is one PATCH of just that field (acceptance criteria saved as escaped lines)", JSON.stringify(bodies) === JSON.stringify(['{"story_points":"8"}', '{"state":"3"}', '{"assigned_to":"U7"}', '{"acceptance_criteria":"Floor plans imported<br>Booking &lt;live&gt;"}']), bodies);
    check("people search asked for active users by name", (h.log.searches || []).some((s) => s.table === "sys_user" && /^active=true\^nameLIKErob/.test(s.q)), h.log.searches);
    const after = await look();
    check("the side column shows the saved values (re-read)", /State=Complete, Story points=8/.test(after.groups[0]) && /Assigned to=Rob Briggs/.test(after.groups[1]) && after.crit === "Floor plans imported\nBooking <live>", after);
    check("the card picks up the new points", await b.evaluate(() => /8/.test(document.querySelector("[id='STRY0000001_id'] .spm-sk-pts")?.textContent || "")));

    // A reference field whose table came from the dictionary (Theme here), Esc cancels without writing
    await b.click(".spm-uv-side [data-field='theme'] .spm-uv-val");
    await b.fill(".spm-uv-side [data-field='theme'] input", "th");
    await h.until(() => (h.log.searches || []).some((s) => s.table === "scrum_theme" && s.q), 4000, "theme search").catch(() => {});
    await b.press(".spm-uv-side [data-field='theme'] input", "Escape");
    await h.wait(300);
    check("Theme searches its table from the live form (scrum_theme), with no dictionary read (a refused one left error messages); Esc closes without writing",
      (h.log.searches || []).some((s) => s.table === "scrum_theme" && s.q) && !(h.log.dictionary || []).length && h.log.patches.length === bodies.length &&
      !(await b.evaluate(() => !!document.querySelector(".spm-uv-editor"))), h.log.searches);

    // Blocked: a switch, one PATCH; the reason then shows
    const before = h.log.patches.length;
    await b.click(".spm-uv-side [data-field='blocked'] .spm-uv-val");
    await h.until(() => b.evaluate(() => !!document.querySelector(".spm-uv-side [data-field='blocked_reason']")), 4000, "reason").catch(() => {});
    check("Blocked is a switch: one PATCH of 'true', then Blocked reason shows", JSON.stringify(h.log.patches.slice(before).map((p) => p.body)) === '[{"blocked":"true"}]' &&
      await b.evaluate(() => document.querySelector(".spm-uv-side [data-field='blocked'] .spm-uv-val").getAttribute("aria-checked") === "true" && !!document.querySelector(".spm-uv-side [data-field='blocked_reason']")), h.log.patches.slice(before));
    // Project phase: searched within the story's project, on the fields the table has
    await b.click(".spm-uv-side [data-field='project_phase'] .spm-uv-val");
    await b.fill(".spm-uv-side [data-field='project_phase'] input", "exe");
    await h.until(() => (h.log.searches || []).some((x) => x.table === "pm_project_task" && /LIKEexe/.test(x.q)), 4000, "phase search").catch(() => {});
    const ph = (h.log.searches || []).filter((x) => x.table === "pm_project_task");
    check("project phase: one look at the table's fields, then a search within the story's project only", ph.length === 2 && ph[0].q === "" &&
      /^top_task=PR1\^numberLIKEexe\^ORshort_descriptionLIKEexe\^ORDERBYDESCnumber$/.test(ph[1].q) && ph[1].fields === "sys_id,number,short_description", ph);
    await b.press(".spm-uv-side [data-field='project_phase'] input", "Escape");
    // Product: its real table (cmdb_model), searched by name only
    await b.click(".spm-uv-side [data-field='product'] .spm-uv-val");
    await b.fill(".spm-uv-side [data-field='product'] input", "fac");
    await h.until(() => (h.log.searches || []).some((x) => x.table === "cmdb_model" && /LIKEfac/.test(x.q)), 4000, "product search").catch(() => {});
    const pm = (h.log.searches || []).filter((x) => x.table === "cmdb_model" && x.q);
    check("product searches cmdb_model by name only (the field it has)", pm.length === 1 && /^nameLIKEfac\^ORDERBYname$/.test(pm[0].q), pm);
    await b.press(".spm-uv-side [data-field='product'] input", "Escape");
    // Where "contains" matches nothing for this user (query ACLs, as on the live instance): the keyword search
    Object.defineProperty(db, "likeBlocked", { value: true });
    await b.click(".spm-uv-side [data-field='product'] .spm-uv-val");
    await b.fill(".spm-uv-side [data-field='product'] input", "apps");
    await h.until(() => (h.log.searches || []).some((x) => x.table === "cmdb_model" && /123TEXTQUERY321=apps/.test(x.q)), 4000, "keyword").catch(() => {});
    await h.until(() => b.evaluate(() => /Facilities app/.test(document.querySelector(".spm-uv-side [data-field='product'] .spm-uv-opts")?.textContent || "")), 3000, "opts").catch(() => {});
    const kw = (h.log.searches || []).filter((x) => x.table === "cmdb_model" && /apps/.test(x.q)).map((x) => x.q);
    check("when 'contains' finds nothing, the lookup window's keyword search is tried, and its matches show",
      kw.length === 2 && /^nameLIKEapps/.test(kw[0]) && kw[1] === "123TEXTQUERY321=apps" && await b.evaluate(() => /Facilities app/.test(document.querySelector(".spm-uv-side [data-field='product'] .spm-uv-opts")?.textContent || "")), kw);
    await b.press(".spm-uv-side [data-field='product'] input", "Escape");
    // More fields: folded, then open
    await b.click(".spm-uv-side .spm-uv-fold");
    await h.wait(200);
    const more = (await look()).groups[4];
    check("More fields opens: demand, defect, original task", more === "More fields3▾: Demand=Add, Defect=Add, Original task=—", more);

    // The title in the top bar, next to the number, editable; Description with its heading; Post on the note's line
    await b.click(".spm-cv-tab[data-k='notes']");
    await h.wait(200);
    const top = await b.evaluate(() => { const m = document.querySelector(".vtb-card-details-modal"), t = m.querySelector(".modal-title .spm-uv-ttl"), a = m.querySelector(".modal-title > a");
      const desc = m.querySelector(".vtb-card-details-description"), box = m.querySelector(".sn-stream-textarea-container").getBoundingClientRect(), post = m.querySelector(".activity-submit").getBoundingClientRect();
      return { title: t?.textContent, sameRow: !!t && Math.abs(t.getBoundingClientRect().top - a.getBoundingClientRect().top) < 12, titleBlock: getComputedStyle(m.querySelector(".vtb-card-details-title")).display,
        descHead: getComputedStyle(desc, "::before").content, postBeside: post.left >= box.right - 1 && post.top < box.bottom && post.bottom > box.top,
        postBg: getComputedStyle(m.querySelector(".activity-submit")).backgroundColor }; });
    check("the title sits in the top bar next to the number; the separate title block is hidden", top.title === "Fake story" && top.sameRow && top.titleBlock === "none", top);
    check("Description has its own heading", top.descHead === '"Description"', top.descHead);
    check("Post sits beside the note box, as a filled button", top.postBeside && top.postBg !== "rgba(0, 0, 0, 0)", top);
    await b.click(".spm-uv-ttl .spm-uv-val");
    await b.fill(".spm-uv-ttl input", "Fake story, renamed");
    await b.press(".spm-uv-ttl input", "Enter");
    await h.until(() => h.log.patches.some((p) => p.body.short_description), 4000, "title").catch(() => {});
    check("clicking the title edits it: one PATCH of short_description", h.log.patches.filter((p) => p.body.short_description).map((p) => p.body.short_description).join() === "Fake story, renamed", h.log.patches);
    check("Labels has a link to the board's own labels panel (create or rename)", await b.evaluate(() => /Create or rename|Add or edit/.test([...document.querySelectorAll(".spm-uv-panels .spm-uv-gh")].find((h) => /Labels/.test(h.textContent))?.textContent || "")));

    // ⚙ off: no details; the #number opens the form again
    await h.page.click("#sn-spm-gear");
    await h.page.click("#sn-spm-settings .spm-tab[data-tab='view']");
    await h.page.click("#sn-spm-settings [data-key='cvDetails']");
    await h.page.click("#sn-spm-gear");
    await h.until(() => b.evaluate(() => !document.querySelector(".spm-uv-side, .spm-uv-crit")), 4000, "off").catch(() => {});
    check("Story details off: the side column and acceptance criteria go", await b.evaluate(() => !document.querySelector(".spm-uv-side, .spm-uv-crit")));
    await b.evaluate(() => { document.querySelector(".vtb-card-details-modal")?.remove(); window.formsOpened = 0; window.quickViews = 0; });
    await b.click("[id='STRY0000001_id'] .spm-sk-num");
    await h.until(() => b.evaluate(() => window.formsOpened === 1), 4000, "form").catch(() => {});
    check("…and the #number opens the story form again", await b.evaluate(() => window.formsOpened === 1));
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
