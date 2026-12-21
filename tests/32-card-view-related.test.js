// Card view, Related tab: up to 10 other stories under the same enhancement or epic, newest first,
// each with its number, short description, state and assignee; read when the tab is opened, once.
// The number opens that story in a new tab; more than 10 shows "10 of N" with View all.
const { start } = require("./lib/harness");
const { seedDb } = require("./lib/mock");

module.exports = async (check) => {
  const db = seedDb();
  db.STRY0000001.state = "2";
  db.STRY0000001.tasks = [["STSK0001", "Build the import", "Work in progress", "Kim Kay"], ["STSK0002", "Test the import", "Draft", ""]];
  db.STRY0000001.prereqs = [["STRY0000777", "Vendor contract signed", "Complete", "Ann Lee"]];
  Object.defineProperty(db, "testsDenied", { value: true });
  const h = await start({ seed: db, settings: { cardStyle: "quiet" } });
  try {
    const b = h.board();
    await h.until(() => b.evaluate(() => !!document.querySelector("[id='STRY0000001_id'] .spm-sk-top")), 8000, "card");
    await b.evaluate(() => { window.cardDetailsOn = true; window.__opened = []; window.open = (u, t) => { window.__opened.push([u, t]); return null; }; });
    await b.click("[id='STRY0000001_id'] .sn-card-component_headline");
    await h.until(() => b.evaluate(() => !!document.querySelector(".spm-cv-tab[data-k='related']")), 4000, "tabs");
    check("a Related tab next to Field changes, nothing read until it's opened", await b.evaluate(() => [...document.querySelectorAll(".spm-cv-tab")].map((t) => t.dataset.k).join() === "notes,changes,related") && !(h.log.related || []).length);
    await b.click(".spm-cv-tab[data-k='related']");
    await h.until(() => b.evaluate(() => document.querySelectorAll(".spm-cv-relrow").length > 0), 4000, "rows").catch(() => {});
    await h.wait(300);
    const r = await b.evaluate(() => { const p = document.querySelector(".spm-cv-relpanel"), vis = (e) => getComputedStyle(e).display !== "none";
      const par = p.querySelector(".spm-cv-parent");
      return { rows: [...p.querySelectorAll(":scope > .spm-cv-rellist .spm-cv-relrow")].map((x) => [...x.children].map((c) => c.textContent)), head: [...p.querySelectorAll(".spm-cv-relhead")].pop()?.textContent,
        parent: par && { kind: par.querySelector(".spm-cv-parentkind").textContent, num: par.querySelector(".spm-cv-relnum").textContent, state: par.querySelector(".spm-cv-relstate").textContent,
          age: par.querySelector(".spm-cv-relage").textContent, sd: par.querySelector(".spm-cv-parentsd")?.textContent, who: par.querySelector(".spm-cv-parentwho").textContent },
        count: document.querySelector(".spm-cv-tab[data-k='related'] .spm-cv-count").textContent, entries: [...document.querySelectorAll(".vtb-card-details-modal li.h-card")].filter(vis).length,
        afterTabs: p.previousElementSibling === document.querySelector(".spm-cv-tabs") }; });
    const own = await b.evaluate(() => [...document.querySelectorAll(".spm-cv-relpanel .spm-cv-relsec")].map((x) => ({ list: x.dataset.list, head: x.querySelector(".spm-cv-relhead").textContent,
      rows: [...x.querySelectorAll(".spm-cv-relrow")].map((r) => [...r.children].map((c) => c.textContent).join("|")), msg: x.querySelector(".spm-cv-relmsg")?.textContent })));
    check("the story's own related lists first: scrum tasks, prerequisite stories; tests that can't be read say so; empty ones left out",
      JSON.stringify(own.map((x) => x.list)) === '["tasks","pre","tests"]' && own[0].head === "Scrum tasks2" && own[0].rows[0] === "STSK0001|Build the import|Work in progress|Kim Kay|10d" &&
      own[0].rows[1] === "STSK0002|Test the import|Draft|Unassigned|11d" && own[1].head === "Prerequisite stories1" && own[1].rows[0].startsWith("STRY0000777|Vendor contract signed|Complete|Ann Lee") &&
      /Can't be read here \(HTTP 403/.test(own[2].msg || ""), own);
    const lq = h.log.relLists || [];
    check("one request per list, linked the way the form's related lists are", lq.length === 4 &&
      lq.some((x) => x.table === "rm_scrum_task" && /^story=STRY0000001_id\^ORDERBYnumber$/.test(x.q)) &&
      lq.some((x) => x.table === "m2m_story_dependencies" && /^dependent_story=STRY0000001_id\^ORDERBYprerequisite_story\.number$/.test(x.q) && /^prerequisite_story,prerequisite_story\.number,/.test(x.fields)) &&
      lq.some((x) => x.table === "m2m_story_dependencies" && /^prerequisite_story=STRY0000001_id\^ORDERBYdependent_story\.number$/.test(x.q)) &&
      lq.some((x) => x.table === "sn_test_management_m2m_task_test" && /^task=STRY0000001_id/.test(x.q) && /^test,test\.number,/.test(x.fields)), lq);
    check("lists 10 other stories, newest first: number, short description, state, assignee, age", r.rows.length === 10 && r.rows[0].join("|") === "STRY0000003|Done story|Complete|Kim Kay|3d" &&
      r.rows[1][0] === "STRY0000900" && r.rows[1][4] === "40d" && r.rows[9][4] === "4mo" && r.rows.every((x) => x.length === 5) && !r.rows.some((x) => x[0] === "STRY0000001"), r.rows);
    check("the enhancement on top: a link to it, its short description, state, assignee and age", !!r.parent && r.parent.kind === "Enhancement" && r.parent.num === "ENHC0001001 ↗" &&
      r.parent.sd === "Reliance reconciliation" && r.parent.state === "Work in Progress" && r.parent.who === "Assigned to Dana Ortiz" && /^1[0-9]mo$/.test(r.parent.age), r.parent);
    check("an unassigned story says so", r.rows.some((x) => x[3] === "Unassigned"), r.rows);
    check("'10 of 13' with View all, and the tab's count is the total of everything listed (13 + 3)", /Other stories under this enhancement, newest first10 of 13View all/.test(r.head || "") && r.count === "16", r);
    check("the activity entries are hidden while Related is shown; the list sits under the tabs", r.entries === 0 && r.afterTabs, r);
    const q = (h.log.related || []).find((x) => x.query);
    check("one request for the story's enhancement and epic, one for the list (10, newest first, without the story itself)",
      (h.log.related || []).length === 2 && /^enhancement,epic,enhancement\.number,/.test(h.log.related[0].fields) && /^enhancement=E1\^sys_id!=STRY0000001_id\^ORDERBYDESCsys_created_on$/.test(q.query) && q.limit === "10" &&
      q.fields === "sys_id,number,short_description,state,assigned_to,sys_created_on", h.log.related);
    await b.click(".spm-cv-parent .spm-cv-relnum");
    check("the enhancement's number opens it in a new tab", await b.evaluate(() => window.__opened.length === 1 && window.__opened[0][0] === "/nav_to.do?uri=" + encodeURIComponent("rm_enhancement.do?sys_id=E1")), await b.evaluate(() => window.__opened));
    await b.evaluate(() => { window.__opened = []; });
    await b.click(".spm-cv-relpanel > .spm-cv-rellist .spm-cv-relrow:nth-child(2) .spm-cv-relnum");
    check("a story's number opens it in a new tab", await b.evaluate(() => JSON.stringify(window.__opened) === JSON.stringify([["/nav_to.do?uri=" + encodeURIComponent("rm_story.do?sys_id=STRY0000900_id"), "_blank"]])),
      await b.evaluate(() => window.__opened));
    await b.click(".spm-cv-tab[data-k='notes']");
    await h.wait(300);
    const back = await b.evaluate(() => ({ panel: !!document.querySelector(".spm-cv-relpanel"), notes: [...document.querySelectorAll(".vtb-card-details-modal li.h-card")].filter((e) => getComputedStyle(e).display !== "none").length }));
    check("back on Work notes: the list goes, the notes show", !back.panel && back.notes === 2, back);
    await b.click(".spm-cv-tab[data-k='related']");
    await h.wait(400);
    check("opening Related again doesn't read it again", (h.log.related || []).length === 2 && (h.log.relLists || []).length === 4 && await b.evaluate(() => document.querySelectorAll(".spm-cv-relpanel > .spm-cv-rellist .spm-cv-relrow").length === 10), h.log.related);

    // A story with no enhancement or epic
    await b.click(".vtb-card-details-modal .close");
    await b.evaluate(() => document.querySelector(".vtb-card-details-modal")?.remove());
    await b.click("[id='STRY0000002_id'] .sn-card-component_headline");
    await h.until(() => b.evaluate(() => /no enhancement or epic/.test(document.querySelector(".spm-cv-relpanel")?.textContent || "")), 4000, "none").catch(() => {});
    check("a story with no enhancement or epic says there's nothing to relate it to (Related stays chosen)",
      await b.evaluate(() => /no enhancement or epic/.test(document.querySelector(".spm-cv-relpanel")?.textContent || "")));
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
