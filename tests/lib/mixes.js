// Every mix of card choices, and what a card must look like with any of them. Used by 61-card-mixes
// (a set in which every pair of choices meets) and, on its own, for all of them:
//   node tests/lib/mixes.js [quiet|none] [part] [parts]     e.g. "none 0 4": the first quarter
const { start } = require("./harness");
const { seedDb } = require("./mock");
const { BOARD_CSS } = require("./look");

const HOW = ["off", "text", "circle", "rail"];
const CHOICES = { points: HOW, note: HOW, step: HOW, check: HOW, labels: HOW, project: ["off", "icon", "text", "circle", "rail"], blocked: HOW, alert: HOW, lines: ["off", "text"] };
const KEYS = Object.keys(CHOICES), COUNT = KEYS.reduce((n, k) => n * CHOICES[k].length, 1);
const mixAt = (i) => { const m = {}; for (const k of KEYS) { m[k] = CHOICES[k][i % CHOICES[k].length]; i = Math.floor(i / CHOICES[k].length); } return m; };
const SAVE = { none: "og_", quiet: "qt_", metric: "mr_" };
const settingsFor = (style, { lines, ...picks }) => ({ cardStyle: style, picksVersion: 2, ...Object.fromEntries(Object.entries({ ...picks, enh: lines, desc: lines }).map(([k, v]) => [SAVE[style] + k, v])) });

// A few hundred mixes in which every choice meets every other one, for each two rows
const pairs = () => {
  const left = new Set(), out = [];
  KEYS.forEach((a, i) => KEYS.slice(i + 1).forEach((b) => CHOICES[a].forEach((x) => CHOICES[b].forEach((y) => left.add(`${a}=${x}&${b}=${y}`)))));
  const met = (m) => KEYS.flatMap((a, i) => KEYS.slice(i + 1).map((b) => `${a}=${m[a]}&${b}=${m[b]}`));
  for (let i = 1; left.size; i = (i * 48271 + 11) % 2147483647) { const m = mixAt(i % COUNT), hit = met(m).filter((p) => left.has(p)); if (hit.length) { hit.forEach((p) => left.delete(p)); out.push(m); } }
  return out;
};

const db = () => {
  const d = seedDb(), long = "Match the ledgers every night so that finance can close the books on the first day";
  Object.assign(d.STRY0000001, { lane: "B", sd: "Reconcile the ledgers automatically before the month closes", state: "2", stepDays: 600, desc: long, pts: "13", blocked: "Waiting for the vendor to answer the last question", checklist: [10, 12], items: [],
    labels: [["Urgent", "rgb(39, 142, 252)", "rgb(31, 113, 201)"], ["Ops review", "rgb(113, 226, 121)", "rgb(90, 180, 96)"], ["Needs a decision", "rgb(230, 90, 60)", "rgb(200, 70, 50)"]] });
  Object.assign(d.STRY0000002, { state: "2", stepDays: 20, desc: "" });   // little on it, two fields missing
  Object.assign(d.STRY0000003, { desc: long });
  d.boardCss = `${BOARD_CSS}
    /* as on the live board: the text is smaller, the footer's parts have their own top margins, and the checklist's box is there when empty */
    li.vtb-card:not(.spm-sketch) .vtb-card-component-meta-wrapper > * { margin-top:4px; }
    li.vtb-card { font-size:13px !important; }
    li.vtb-card:not(.spm-sketch) .vtb-compact-sla-checklist { min-width:12px; min-height:12px; }`;
  return d;
};
// (all fields are read from the start: a choice that needs another one would otherwise wait for the server, and the mix not be drawn)
const patch = (src) => src.replace("const statusFields = () => ", "const statusFields = () => [\"project.status\", \"project.overall_health\", \"blocked\", \"blocked_reason\"] || ").replace("  const boardPass = () => {", "  window.__spmDraw = (saved) => { localStorage.setItem(KEY_SETTINGS, JSON.stringify(saved)); settingsCache = null; boardCards(); };\n  const boardPass = () => {");

// Runs in the board: draws each mix and returns what is wrong with it
const inPage = ({ mixes, width }) => {
  document.querySelectorAll("li.vtb-lane, li.v-lane-header-item").forEach((l) => l.style.setProperty("width", `${width}px`, "important"));
  const PARTS = [".sn-card-component_headline", ".vtb-card-assignees-meta .avatar", ".open-record-button", ".sn-card-component-time", ".vtb-checklist-compact", ".spm-sk-num", ".spm-sk-info", ".spm-sk-status", ".spm-sk-step", ".spm-sk-tab", ".spm-sk-top .spm-sk-tabs",
    ".spm-card-sub", ".spm-sk-noterow > *", ".spm-card-tools .spm-pts", ".spm-ck-text", ".spm-miss > *", ".spm-sk-foot > .spm-sk-pts", ".spm-sk-prog", ".spm-sk-misstag", ".spm-sk-projicon", ".spm-cx", ".spm-rail-pts", ".spm-rail-bar", ".spm-rail-miss > span", ".spm-roll"].join(",");
  // these shorten with "…" by design (⇥ and ⓘ only have a larger click area); everything else has to be shown whole
  const SHORTENS = ".spm-sk-info, .spm-roll, .sn-card-component_headline, .spm-card-sub, .spm-sk-tab, .spm-sk-noterow > *, .spm-sk-tabs";
  const FOOT = ".spm-card-tools > *, .spm-sk-foot > *, .vtb-card-assignees-meta .avatar";
  const bad = [];
  for (const saved of mixes) {
    window.__spmDraw(saved);
    const say = (card, what) => bad.push({ card: card.id.replace(/\D+0*/, "").replace("_id", ""), what, saved });
    // the mix is what's on the cards: how many circles and rail parts there are, and the style
    const as = (how) => Object.entries(saved).filter(([k, v]) => /^(og|qt|mr)_/.test(k) && v === how).length;
    const rails = new Set(), numberAt = new Set();
    for (const card of document.querySelectorAll("li.vtb-card:not(.ng-hide)")) {
      const c = card.getBoundingClientRect(), rail = card.querySelector(":scope > .spm-rail"), railLeft = rail ? rail.getBoundingClientRect().left : c.right;
      // (a line of text is taller than its letters: 2 px less above and below for the title)
      const boxOf = (e) => { const r = e.getBoundingClientRect(), t = e.matches(".sn-card-component_headline") ? 2.5 : 0; return { left: r.left, right: r.right, top: r.top + t, bottom: r.bottom - t, width: r.width, height: r.height }; };
      if (card.querySelectorAll(".spm-cx-row > .spm-cx").length !== as("circle") || card.classList.contains("spm-quiet") !== (saved.cardStyle !== "none")) say(card, "not drawn with this mix");
      const seen = [...card.querySelectorAll(PARTS)].map((e) => ({ e, r: boxOf(e) })).filter(({ e, r }) => r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden" && getComputedStyle(e).opacity !== "0");
      const name = (e) => e.dataset?.k ? `${e.closest(".spm-rail") ? "rail" : "circle"} ${e.dataset.k}` : (e.getAttribute("class") || "").replace(/spm-ui |sn-card-component /g, "").split(" ")[0];
      for (const { e, r } of seen) {
        const right = e.matches(".spm-rail *") ? c.right - 1.5 : e.closest(".spm-roll") ? c.right : railLeft;
        if (r.left < c.left || r.right > right + 0.5 || r.top < c.top || r.bottom > c.bottom + 0.5) say(card, `${name(e)} outside its place`);
        if (!e.matches(SHORTENS) && e.scrollWidth > e.clientWidth + 1 && e.clientWidth) say(card, `${name(e)} cut off`);
        if (e.matches(".spm-sk-tab") && r.width < 14) say(card, "a label squeezed to nothing");
        if (e.matches(".spm-sk-notetext, .spm-card-sub") && r.width < 90) say(card, `${name(e)} squeezed to ${Math.round(r.width)}px`);
      }
      for (let i = 0; i < seen.length; i++) for (let j = i + 1; j < seen.length; j++) {
        const a = seen[i], b = seen[j];
        if (a.e.contains(b.e) || b.e.contains(a.e)) continue;
        if (Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 0.5 && Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > 0.5) say(card, `${name(a.e)} over ${name(b.e)}`);
      }
      // one line for the short text, middles level; the lines start where the title does; the rail's parts are centred in it
      const mid = (r) => (r.top + r.bottom) / 2, foot = seen.filter(({ e }) => e.matches(FOOT) || e.matches(".spm-card-tools .spm-miss > *"));
      // (more text than fits beside the avatar goes on, on a second line; the avatar stays level with the first)
      const first = Math.min(...foot.map(({ r }) => mid(r))), low = foot.filter(({ r }) => mid(r) - first > 3);
      const tooWide = foot.reduce((w, { r }) => w + r.width + 8, 0) > railLeft - c.left - 24;
      if (low.length && !(tooWide && low.every(({ e, r }) => !e.matches(".avatar") && r.top > first + 8 && Math.abs(mid(r) - mid(low[0].r)) <= 2))) say(card, `footer text not level: ${foot.map(({ e, r }) => `${name(e)} ${Math.round(mid(r) - c.top)}`)}`);
      const circles = seen.filter(({ e }) => e.matches(".spm-cx:not(.spm-rc)"));
      if (circles.length && Math.abs(Math.max(...circles.map(({ r }) => r.right)) - card.querySelector(".vtb-card-component-meta-wrapper").getBoundingClientRect().right) > 1.5) say(card, "circles not at the right edge");
      // no line of their own for circles that fit beside the text (space held for the add-checklist icon counts as text)
      const text = [...card.querySelectorAll(FOOT)].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0), all = card.querySelector(".vtb-card-component-meta-wrapper").getBoundingClientRect();
      const wide = circles.reduce((w, { r }) => w + r.width + 6, 0);
      if (circles.length && !card.matches(".spm-facts-wrap") && Math.min(...circles.map(({ r }) => r.top)) > Math.max(...text.map((r) => r.bottom)) - 2 &&
        text.reduce((w, r) => w + r.width + 9, 0) + wide + 2 < all.width) say(card, "circles on a line of their own with room beside the text");
      const title = card.querySelector(".sn-card-component_headline").getBoundingClientRect().left;
      for (const { e, r } of seen) if (e.matches(".spm-card-sub, .spm-sk-num") && Math.abs(r.left - title) > 1) say(card, `${name(e)} doesn't start under the title`);
      if (rail) {
        const m = (r) => (r.left + r.right) / 2, at = m(rail.getBoundingClientRect());
        const icons = seen.filter(({ e }) => e.matches(".spm-rc:not([data-k='blocked'])")).map(({ e }) => Math.round(e.firstElementChild.getBoundingClientRect().left));
        if (new Set(icons).size > 1) say(card, "the rail's icons aren't under each other");
        for (const { e, r } of seen) if (e.matches(".spm-rail-pts, .spm-rail-bar") && Math.abs(m(r) - at) > 1.5) say(card, `${name(e)} off the rail's middle`);
      }
      rails.add(rail ? Math.round(c.right - railLeft) : 0);
      const no = card.querySelector(".open-record-button"), av = card.querySelector(".vtb-card-assignees-meta .avatar");
      if (no?.offsetParent && av) numberAt.add(no.getBoundingClientRect().top > av.getBoundingClientRect().bottom - 2 ? "below" : "beside");
    }
    const any = document.querySelector("li.vtb-card:not(.ng-hide)");
    if (rails.size > 1) say(any, `the rail isn't the same on every card: ${[...rails]}`);
    if (numberAt.size > 1) say(any, "the number is below on some cards and beside on others");
  }
  return bad;
};

const open = async (style) => {
  const h = await start({ seed: db(), settings: settingsFor(style, mixAt(COUNT - 1)), patch });
  await h.turnOn();   // ⇥ is there too
  await h.wait(4500);   // notes, states, checklists and descriptions have been read
  return h;
};
module.exports = { open, inPage, pairs, settingsFor, mixAt, COUNT, CHOICES, KEYS, db, patch };

if (require.main === module) (async () => {
  const [style = "none", part = 0, parts = 1] = process.argv.slice(2), h = await open(style), t = Date.now();
  let n = 0; const kinds = new Map();
  for (const width of [316, 270]) for (let i = Number(part); i < COUNT;) {
    const mixes = []; for (; i < COUNT && mixes.length < 250; i += Number(parts)) mixes.push(settingsFor(style, mixAt(i)));
    for (const b of await h.board().evaluate(inPage, { mixes, width })) { const k = `${width} ${b.card}: ${b.what}`; const v = kinds.get(k) || { n: 0, first: b.saved }; v.n++; kinds.set(k, v); }
    n += mixes.length;
    if (process.env.LIMIT && n > Number(process.env.LIMIT)) break;
  }
  console.log(`${style}: ${n} mixes in ${Math.round((Date.now() - t) / 1000)} s, ${kinds.size} kinds of problem`, h.log.errors);
  for (const [k, v] of [...kinds].sort((a, b) => b[1].n - a[1].n).slice(0, 25)) console.log(v.n, k, JSON.stringify(v.first));
  await h.close();
})();
