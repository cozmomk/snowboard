// What content.js relies on in the page, for `npm run types` only: nothing here is part of the script.
declare const unsafeWindow: Window & typeof globalThis;

interface Window {
  // ServiceNow's own
  g_form: any; g_ck: string; g_user: any; NOW: any; angular: any; jQuery: any; reflistPick: any; g_user_date_format: any;
  // The script's, shared between frames
  __snSprintPlanLoaded: any; __spmHealth: any[]; __spmTeamCap: any; __spmPlan: any; __spmLookupHook: any;
  __snSprintPlanOther?: string;
  __snSprintPlanStop?: () => void;
}

// querySelector, closest and children give Element, but the script only looks for HTML elements
interface Element extends ElementCSSInlineStyle, HTMLOrSVGElement {
  hidden: any; title: any; value: any; disabled: any; checked: any;
  offsetHeight: any; offsetParent: any;
  click(): void;
  _spmTip: any; _spmDot: any; bySig: any; pmSig?: any; pmCard?: any; pmAt?: any;
}
