// The mock board dressed as a live one: ServiceNow's typeface, colours, sizes and card footer. For the
// README's pictures and the tests that measure a layout; the other tests use the plain mock.
const fs = require("fs");
const path = require("path");

// ServiceNow's own typeface, so text sits as it does on a live board (npm install fetches it)
const fontDir = path.join(path.dirname(require.resolve("@fontsource/source-sans-pro/package.json")), "files");
const FONTS = ["SourceSansPro", "Source Sans Pro"].flatMap((family) => [300, 400, 600, 700].map((w) =>
  `@font-face{font-family:"${family}";font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(fontDir, `source-sans-pro-latin-${w}-normal.woff2`)).toString("base64")})}`)).join("\n");
const LATO = [400, 700].map((w) => `@font-face{font-family:"Lato";font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(path.dirname(require.resolve("@fontsource/lato/package.json")), "files", `lato-latin-${w}-normal.woff2`)).toString("base64")})}`).join("\n");   // the story form's
const icon = (d) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20' fill='none' stroke='#2e2e2e' stroke-width='1.6'>${d}</svg>`)}")`;

// The plain card view follows the look of a live board: number and arrows in the header, a light
// title, the activity on grey, and a Details panel with only the assignee, labels and due date.
const BOARD_CSS = `
  ${FONTS}
  body, li.vtb-card, .board-title, button, textarea { font-family:SourceSansPro, Arial !important; }
  body, .sn-vtb { background:#b5d1c5 !important; } .sn-vtb { display:flex; flex-direction:column; }
  .board-header { order:-1; position:relative; box-sizing:border-box; height:56px; padding:8px 16px 0 70px !important; border-bottom:1px solid #cbcfcc;
    background:#ebedea ${icon("<path d='M3 3h5.5v5.5H3zM11.5 3H17v5.5h-5.5zM3 11.5h5.5V17H3zM11.5 11.5H17V17h-5.5z'/>")} 6px 14px/28px no-repeat !important; }
  .board-title { font-size:18px !important; line-height:22px; } .board-header .sub { color:#555 !important; }
  .tools { position:absolute; right:0; top:0; height:55px; display:flex; align-items:center; gap:10px; font-size:13px; color:#666; }
  .tools .find { width:138px; padding:6px 12px 6px 28px; border:1px solid #aaa; border-radius:16px; background:#fff ${icon("<path d='M3 4h14l-5.5 6.5V16l-3-1.5v-4z'/>")} 8px center/15px no-repeat; }
  .tools .due { width:90px; padding:6px 10px; border:1px solid #bbb; border-radius:3px; background:#fff; color:#2e2e2e; }
  .tools i { width:44px; height:24px; background:center/22px no-repeat; }
  .vtb-quick-panel-content { background:#ebedea; padding:1px 4px; border-bottom:1px solid #cbcfcc; font-size:13px; }
  .vtb-quick-panel-content::before { content:"Labels   ❯"; white-space:pre; display:inline-block; margin:4px; padding:7px 10px; border:1px solid #cbcbcb; border-radius:16px; background:#fff; line-height:16px; }
  .v-lane-headers ul, .vtb-lanes-sortable { padding:0 12px !important; gap:10px !important; }
  .v-lane-headers ul { margin:10px 0 0 !important; }
  .v-lane-header-item, li.vtb-lane { width:316px !important; }
  .vtb-lane-header { background:#74a391 !important; color:#000 !important; font-size:15px; border-radius:5px 5px 0 0; min-height:24px; align-items:center; }
  .lane-count { font-weight:bold; margin-left:4px; }
  li.vtb-lane { background:none !important; padding:6px 0; } li.vtb-card { margin:0 0 6px !important; }
  li.vtb-card { border-radius:3px; box-shadow:0 1px 2px rgba(20,40,60,.25); }
  li.vtb-card .sn-card-component_summary { margin-top:4px; font-size:13px; color:#4b5a66; }
  .checklist-progress-indicator-row { margin:8px 0 2px; font-size:12px; color:#5b6b78; }
  .checklist-title { margin-right:6px; }
  .progress { height:4px; background:#dfe5e9; border-radius:2px; margin-top:4px; }
  .progress-bar { height:4px; background:#4a8f5c; border-radius:2px; }
  li.vtb-card .sn-widget-list { margin-top:8px !important; font-size:12px; color:#5b6b78; }
  li.vtb-card .vtb-card-component-meta-wrapper { margin-top:8px; }
  /* the board's one-line footer: avatar left, number and time right */
  .vtb-card-component-meta-wrapper { display:flex; align-items:center; } .vtb-compact-sla-checklist { display:none; } .vtb-card-component_meta_last { margin-left:auto; }
  .sn-controls { overflow:hidden; padding:6px 0; } #activity-stream-textarea { box-sizing:border-box; border:1px solid #c5ced6; border-radius:3px; }
  .vtb-card-details-stream .sn-widget-list li { list-style:none; } .vtb-card-details-stream .sn-widget-list-table-cell:first-child { display:inline-block; width:130px; color:#5b6b78; }
  li.vtb-card .avatar, .vtb-quick-panel-content .avatar { background:#e6e8ea !important; color:#2e2e2e !important; }
  /* the plain card as on a live board: title, label dots, then one line with the avatar, the checklist
     count, and the number over the time; no description, progress bar or field rows */
  li.vtb-card:not(.spm-sketch) { padding:10px !important; }
  li.vtb-card:not(.spm-sketch) :is(.sn-card-component_summary, .sn-card-component_checklist, .sn-card-component_records) { display:none; }
  li.vtb-card:not(.spm-sketch) .sn-card-component_headline { font-size:15px; line-height:17px; font-weight:600 !important; color:#2e2e2e; }
  li.vtb-card:not(.spm-sketch) .sn-card-component_labels { margin-top:4px; }
  li.vtb-card:not(.spm-sketch) .vtb-card-component-meta-wrapper { margin-top:14px; font-size:12px; line-height:12px; color:#666; }
  li.vtb-card:not(.spm-sketch) .avatar-container { padding:0; width:24px; height:24px; }
  li.vtb-card:not(.spm-sketch) .vtb-compact-sla-checklist { display:block; margin:8px 0 0 12px; font-weight:600; }
  li.vtb-card:not(.spm-sketch) .vtb-checklist-compact { display:flex; align-items:center; gap:4px; }
  li.vtb-card:not(.spm-sketch) .vtb-checklist-compact .icon-checkbox-checked { width:14px; height:14px; background:${icon("<path d='M15.5 10v5.5h-11v-11h8M7 9l3 3 6.5-7'/>")} center/16px no-repeat; }
  li.vtb-card:not(.spm-sketch) .open-record-button { color:#4a4a4a !important; text-decoration:none; }
  .modal-content { border-radius:4px; box-shadow:0 8px 30px rgba(10,30,50,.35); overflow:hidden; }
  .vtb-card-details-modal, .vtb-classic-form-modal { background:rgba(30,45,58,.55); }
  .aside-info h3 { margin:0; padding:12px 10px; font-size:24px; font-weight:400; color:#555; background:#fafafa; }
  .aside-info h4 { margin:0; padding:11px 10px; font-size:12px; font-weight:400; color:#555; background:#fafafa; border:solid #e5e5e5; border-width:1px 0; text-transform:uppercase; }
  .aside-info h4 + h4 { border-top:0; } .aside-info p { margin:0; padding:9px 10px; }
  .aside-info .who, .stream-who { display:inline-flex; width:32px; height:32px; border-radius:50%; background:#e6e8ea; align-items:center; justify-content:center; font-size:14px; }
  .stream-who { width:24px; height:24px; font-size:11px; margin-right:6px; font-weight:400; }
  .aside-info h4:first-of-type::after { content:"❯"; float:right; color:#999; }
  .aside-info .dot { display:inline-block; width:32px; height:32px; border-radius:50%; }
  .aside-info .date { display:flex; height:30px; border:1px solid #b5b5b5; border-radius:3px; } .aside-info .date::after { content:""; margin-left:auto; width:30px; border-left:1px solid #b5b5b5; background:${icon("<path d='M4 5h12v11H4zM4 8.5h12M7 3v3M13 3v3'/>")} center/16px no-repeat; }
  .vtb-card-details-stream .h-card { list-style:none; position:relative; border:1px solid #cbcbcb; border-left:5px solid #cbcbcb; border-radius:3px; background:#fff; padding:12px 14px; margin:0 0 14px; font-size:13px; }
  .vtb-card-details-stream .h-card > [role=group] { display:flex; flex-wrap:wrap; align-items:center; }
  .vtb-card-details-stream .h-card > [role=group] > :nth-child(2) { margin-left:auto; } .vtb-card-details-stream .h-card > [role=group] > :nth-child(3) { flex:0 0 100%; padding-top:10px; }
  .vtb-card-details-stream .h-card:not(:has(.sn-card-component_records)) { border-left-color:#ffd83d; }
  .vtb-card-details-stream .sn-card-component_summary { background:${icon("<path d='M7 6V3h9v11h-3M4 6h9v11H4z'/>")} right 4px bottom/16px no-repeat; }
  .vtb-card-details-stream ul { padding:0; margin:0; } .sn-card-component-createdby { display:inline-flex; align-items:center; }
  .date-calendar { display:inline; } .date-calendar::before { content:"•"; margin:0 6px; } .sn-card-component-time { color:#555; font-size:12px; }
  .vtb-card-details-stream .sn-widget-list li { list-style:none; padding:1px 0; } .vtb-card-details-stream .sn-widget-list-table-cell:first-child { display:inline-block; width:130px; margin-right:20px; text-align:right; color:#555; }
  .btn { background:#fff; border:1px solid #bdc0c4; border-radius:3px; padding:6px 9px; color:#2e2e2e; }
  .modal-header { padding:7px 14px !important; min-height:32px; } .modal-title { margin:0; font-size:17px; line-height:31px; font-weight:400; color:#2e2e2e; }
  .vtb-card-details-swap-btn-group { display:flex; } .modal-header .close { border:0; font-size:26px; line-height:1; margin-left:10px; color:#777; }
  .btn.icon-chevron-up, .btn.icon-chevron-down { width:32px; height:32px; background:#fff ${icon("<path d='M5 12.5l5-5 5 5' stroke-width='2'/>")} center/18px no-repeat; }
  .btn.icon-chevron-down { background-image:${icon("<path d='M5 7.5l5 5 5-5' stroke-width='2'/>")}; }
  .vtb-card-details .modal-body { min-height:552px; }
  .sn-stream-wrapper { padding:0 !important; display:flex; flex-direction:column; } .vtb-card-details-stream { flex:1; background:#f4f6f7; border-top:1px solid #e5e5e5; }
  .record-inputs { margin-top:20px; padding:0 16px 12px; } .h-card-wrapper { padding:0 16px 6px !important; }
  .vtb-card-details-title { padding:14px 14px 0; } .vtb-card-details-title label { font-size:24px; font-weight:300; }
  .vtb-card-details-description { padding:10px 14px 14px; font-size:15px; }
  #activity-stream-textarea { height:52px; padding:6px 14px; font-size:14px; box-shadow:inset 5px 0 0 #fff, inset 10px 0 0 #ffd400; border-color:#bdc0c4 !important; }
  .sn-navhub { display:flex; border-bottom:1px solid #cbcbcb; } .sn-navhub .btn { flex:1; height:55px; border:0; border-radius:0; font-size:0; background:center/22px no-repeat; }
  .sn-navhub .state-active { color:#1f8476 !important; border-color:#1f8476; box-shadow:inset 0 -3px 0 #1f8476; }
  #info-view { background-image:${icon("<circle cx='10' cy='10' r='7.5'/><path d='M10 9v5M10 6v1.4'/>")}; } #assignees-view { background-image:${icon("<circle cx='10' cy='7' r='3.5'/><path d='M3.5 16.5c0-3.5 3-4.5 6.5-4.5s6.5 1 6.5 4.5z'/>")}; }
  #labels-view { background-image:${icon("<path d='M10.5 3.5H16v5.5l-7.5 7.5L3 11z'/><circle cx='13.2' cy='6.3' r='.9'/>")}; } #attachments-view { background-image:${icon("<path d='M15.5 9l-6 6a3.2 3.2 0 01-4.5-4.5l6.5-6.5a2.2 2.2 0 013.1 3.1l-6.2 6.2'/>")}; }
  #checklist-view { background-image:${icon("<path d='M15.5 10v5.5h-11v-11h8M7 9l3 3 6.5-7'/>")}; }
`;

module.exports = { BOARD_CSS, FONTS, LATO, icon };
