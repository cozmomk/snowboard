// Steps several tests share: opening the story details, the planning window and the side-by-side rollover
const { seedDb } = require("./mock");

const openDetails = async (h) => {
  const b = h.board();
  await h.until(() => b.evaluate(() => !!document.querySelector("[id='STRY0000001_id'] .spm-sk-num")), 8000, "card");
  await b.evaluate(() => { window.cardDetailsOn = true; });
  await b.click("[id='STRY0000001_id'] .spm-sk-num");
  await h.until(() => b.evaluate(() => document.querySelectorAll(".spm-uv-side .spm-uv-f").length > 6), 6000, "details");
  await h.wait(300);
  return b;
};
// Stories in progress in the current sprint, one per title
const planSeed = (...titles) => {
  const db = seedDb();
  for (const k of Object.keys(db)) delete db[k];
  titles.forEach((sd, i) => { db[`STRY000001${i + 1}`] = { sd, state: "2", pts: "8", sprint: "S1", theme: "T1", product: "P1", project: "", enhancement: "E1", lane: "A" }; });
  const hidden = { createDenied: false, patchDenied: false, copyDrop: false, patchDrop: false, keeps: null,
    sprints: { S1: { sys_id: "S1", short_description: "BA 2026-10-05", start_date: "2026-10-05 08:00:00", assignment_group: "G", state: "Current" } } };
  for (const [k, value] of Object.entries(hidden)) Object.defineProperty(db, k, { enumerable: false, writable: true, value });   // not stories
  return db;
};
const openPlan = async (h, mode) => {
  const b = h.board();
  await h.turnOn();
  await h.page.waitForSelector("#sn-spm-plan-btn");
  await h.until(() => b.evaluate(() => !!document.querySelector(".spm-pts, .spm-sk-pts, .spm-roll")), 8000, "stories read");
  await h.page.click("#sn-spm-plan-btn");
  await h.until(() => b.evaluate(() => (document.querySelector(".spm-pl-title") || {}).value && !document.querySelector(".spm-pl-go:disabled")), 8000, "planning window");
  if (mode) await b.evaluate((m) => document.querySelector(`[name='spm-plan-mode'][value='${m}']`).click(), mode);
  return b;
};
const planText = (b, q = "#sn-spm-plan") => b.evaluate((x) => (document.querySelector(x) || {}).innerText || "", q);
const submitPlan = async (h) => {
  await h.board().click(".spm-pl-go");
  await h.wait(200);
  await h.until(() => h.board().evaluate(() => !/Saving…/.test(document.querySelector("#sn-spm-plan").innerText)), 8000, "submit");
};
const openPair = async (h) => {
  await h.turnOn();
  await h.clickRollover("STRY0000001");
  await h.until(() => h.log.copies.length === 1 && h.ref(), 10000, "side by side");
  await h.until(() => h.ref().evaluate(() => !!window.g_form && !!document.getElementById("sysverb_update_and_stay")), 6000, "original");
};
const workflow = (h) => h.page.evaluate(() => JSON.parse(sessionStorage.getItem("sn_spm_workflow")));

module.exports = { openDetails, planSeed, openPlan, planText, submitPlan, openPair, workflow };
