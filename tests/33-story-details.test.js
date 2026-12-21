// One story view: the card view gets the story's fields in its side column (Status, People,
// Planning, Classification) and Acceptance criteria under the description, each editable in place
// with one PATCH; required fields that are empty read in red with their tag; the #number opens
// this view. ⚙ > Card view > Story details off puts things back as they were.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");

module.exports = async (check) => {
  const db = seedDb();
  db.STRY0000001.state = "2"; db.STRY0000001.ac = "Floor plans imported";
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
        groups: side ? [...side.querySelectorAll(".spm-uv-grp")].map((g) => g.querySelector(".spm-uv-gh").textContent + ": " +
          [...g.querySelectorAll(".spm-uv-f")].map((f) => `${f.querySelector(".spm-uv-k").textContent}=${f.querySelector(".spm-uv-val").textContent.replace("✎", "").trim()}`).join(", ")) : [],
        themeReq: !!side?.querySelector("[data-field='theme'] .spm-uv-req"), themeTag: side?.querySelector("[data-field='theme'] .spm-uv-tag")?.textContent,
        crit: document.querySelector(".spm-uv-crit .spm-uv-val")?.textContent, critAfterTitle: document.querySelector(".vtb-card-details-title")?.nextElementSibling?.classList.contains("spm-uv-crit") };
    });
    const l = await look();
    check("the #number opens the card view with the story's details in its side column", l.first && l.groups.length === 4, l);
    check("Status: state, points, sprint, release (empty: Add)", l.groups[0] === "Status: State=Work in progress, Story points=5, Sprint=BA 2026-10-05, Release=Add", l.groups[0]);
    check("People: assigned to, group, opened by (read-only, with the date)", /^People: Assigned to=Kim Kay, Assignment group=Business Applications, Opened by=Ann Lee · /.test(l.groups[1]), l.groups[1]);
    check("Planning and Classification; a field the story doesn't have (Epic) is left out", l.groups[2] === "Planning: Enhancement=ENHC0001001, Project=Field Tools Rollout, Project phase=—" && /^Classification: Theme=TAdd, Product=/.test(l.groups[3]), l.groups.slice(2));
    check("an empty required field reads in red with its tag (T)", l.themeReq && l.themeTag === "T", l);
    const strip = await b.evaluate(() => [...document.querySelectorAll(".spm-cv-facts .spm-cv-fl")].map((e) => e.textContent));
    check("with the details column, the key facts strip leaves out what it shows (assignee, project): one row", strip.join() === "State,Points,Sprint,Checklist,Last note,Story age" &&
      await b.evaluate(() => { const f = [...document.querySelectorAll(".spm-cv-facts .spm-cv-fact")]; return f.every((x) => Math.abs(x.getBoundingClientRect().top - f[0].getBoundingClientRect().top) < 1); }), strip);
    const chip = await b.evaluate(() => getComputedStyle(document.querySelector(".spm-uv-side [data-field='state'] .spm-sk-status")).textTransform);
    check("the state chip in sentence case", chip === "none", chip);
    check("Acceptance criteria under the title, shown as text", l.crit === "Floor plans imported" && l.critAfterTitle, l);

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
    // Assigned to: search, then choose
    await b.click(".spm-uv-side [data-field='assigned_to'] .spm-uv-val");
    await b.fill(".spm-uv-side [data-field='assigned_to'] input", "rob");
    await h.until(() => b.evaluate(() => /Rob Briggs/.test(document.querySelector(".spm-uv-opts")?.textContent || "")), 4000, "search").catch(() => {});
    await b.press(".spm-uv-side [data-field='assigned_to'] input", "Enter");
    await h.until(() => h.log.patches.some((p) => p.body.assigned_to === "U7"), 4000, "assigned").catch(() => {});
    // Acceptance criteria: Ctrl+Enter
    await b.click(".spm-uv-crit .spm-uv-val");
    await b.fill(".spm-uv-crit textarea", "Floor plans imported; booking live");
    await b.press(".spm-uv-crit textarea", "Control+Enter");
    await h.until(() => h.log.patches.some((p) => p.body.acceptance_criteria), 4000, "ac").catch(() => {});
    await h.wait(1200);
    const bodies = h.log.patches.filter((p) => p.n === "STRY0000001").map((p) => JSON.stringify(p.body));
    check("each edit is one PATCH of just that field", JSON.stringify(bodies) === JSON.stringify(['{"story_points":"8"}', '{"state":"3"}', '{"assigned_to":"U7"}', '{"acceptance_criteria":"Floor plans imported; booking live"}']), bodies);
    check("people search asked for active users by name", (h.log.searches || []).some((s) => s.table === "sys_user" && /^active=true\^nameLIKErob/.test(s.q)), h.log.searches);
    const after = await look();
    check("the side column shows the saved values (re-read)", /State=Complete, Story points=8/.test(after.groups[0]) && /Assigned to=Rob Briggs/.test(after.groups[1]) && after.crit === "Floor plans imported; booking live", after);
    check("the card picks up the new points", await b.evaluate(() => /8/.test(document.querySelector("[id='STRY0000001_id'] .spm-sk-pts")?.textContent || "")));

    // A reference field whose table came from the dictionary (Theme here), Esc cancels without writing
    await b.click(".spm-uv-side [data-field='theme'] .spm-uv-val");
    await b.fill(".spm-uv-side [data-field='theme'] input", "th");
    await h.until(() => (h.log.searches || []).some((s) => s.table === "scrum_theme_x"), 4000, "theme search").catch(() => {});
    await b.press(".spm-uv-side [data-field='theme'] input", "Escape");
    await h.wait(300);
    check("the dictionary's table is used for the search; Esc closes without writing", (h.log.searches || []).some((s) => s.table === "scrum_theme_x") && h.log.patches.length === bodies.length &&
      !(await b.evaluate(() => !!document.querySelector(".spm-uv-editor"))), h.log.searches);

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
