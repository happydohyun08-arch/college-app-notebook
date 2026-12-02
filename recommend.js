// 선호도 설문 → 대학 추천. 화면과 상관없는 계산만 둔다. check.mjs가 검사한다.
// ponytail: 성적(Reach/Target/Safety)과 설문 응답만 본다. 에세이·활동·전공별 경쟁률·학과 순위는 반영하지 않는다.

/** 전공 → IPEDS CIP 코드 앞자리. 학사 학위(AWLEVEL 5)를 1명 이상 낸 학교를 '그 전공이 있는 학교'로 본다. */
export const MAJORS = {
  cs: ["11."], data: ["30.70", "27.05", "30.08"], math: ["27.01", "27.03", "27.99"], physics: ["40.08", "40.02"], chem: ["40.05"],
  bio: ["26."], neuro: ["26.15", "30.24"], env: ["03.", "40.06"],
  eng_mech: ["14.19"], eng_elec: ["14.10", "14.09", "14.47"], eng_civil: ["14.08", "14.14"], eng_chem: ["14.07"], eng_bio: ["14.05"], eng_aero: ["14.02"], eng_other: ["14."],
  business: ["52."], finance: ["52.08", "52.03"], econ: ["45.06"], polisci: ["45.10", "45.09"], psych: ["42."], soc: ["45.11", "45.02"],
  history: ["54."], lit: ["23.", "16."], phil: ["38."], comm: ["09."], art: ["50.04", "50.07"], music: ["50.09"], theater_film: ["50.05", "50.06"],
  arch: ["04."], nursing: ["51.38"], health: ["51."], edu: ["13."],
};
export const MAJOR_KEYS = Object.keys(MAJORS);
/** CIP 코드(예: "11.0701")가 어느 전공들에 속하는지. */
export const majorsOfCip = (cip) => MAJOR_KEYS.filter((k) => MAJORS[k].some((p) => String(cip).startsWith(p)));

// 미국 인구조사국 4개 지역
const REGION_STATES = {
  northeast: "CT ME MA NH RI VT NJ NY PA",
  midwest: "IL IN MI OH WI IA KS MN MO NE ND SD",
  south: "DE DC FL GA MD NC SC VA WV AL KY MS TN AR LA OK TX",
  west: "AZ CO ID MT NV NM UT WY AK CA HI OR WA",
};
export const REGIONS = Object.keys(REGION_STATES);
export const regionOf = (state) => REGIONS.find((r) => REGION_STATES[r].split(" ").includes(state)) ?? "other";
export const sizeOf = (ug) => (ug == null ? null : ug < 5000 ? "small" : ug <= 15000 ? "medium" : "large");

/** 설문 문항. type: multi(여러 개) / one(하나). ""는 '상관없음'. 화면 글자는 i18n.js의 rq_<id>, ro_<id>_<값>. */
export const QUESTIONS = [
  { id: "majors", type: "multi", max: 3, options: MAJOR_KEYS },
  { id: "regions", type: "multi", max: 4, options: REGIONS },
  { id: "size", type: "one", options: ["", "small", "medium", "large"] },
  { id: "type", type: "one", options: ["", "liberal_arts", "research"] },
  { id: "setting", type: "one", options: ["", "city", "suburb", "town_rural"] },
  { id: "control", type: "one", options: ["", "public", "private"] },
  { id: "budget", type: "one", options: ["", "40000", "60000", "80000"] },
  { id: "aid", type: "one", options: ["", "need", "no"] },
  { id: "mix", type: "one", options: ["balanced", "ambitious", "safe"] },
];
const MIX = { balanced: { Reach: 4, Target: 5, Safety: 3 }, ambitious: { Reach: 5, Target: 4, Safety: 3 }, safe: { Reach: 2, Target: 5, Safety: 5 } };

/** 저장된 설문 응답을 정해진 모양으로만 받는다 (가져온 백업 파일도 이걸 거친다). */
export function cleanPrefs(p) {
  const o = p && typeof p === "object" && !Array.isArray(p) ? p : {};
  const out = {};
  for (const q of QUESTIONS) {
    if (q.type === "multi") out[q.id] = [...new Set(Array.isArray(o[q.id]) ? o[q.id].filter((v) => q.options.includes(v)) : [])].slice(0, q.max);
    else out[q.id] = q.options.includes(o[q.id]) ? o[q.id] : q.options[0];
  }
  return out;
}

/** 학교 한 곳의 선호 점수와 이유. 전공을 골랐는데 그 전공 학사 과정이 없거나 자료가 없으면 null (추천에서 뺀다). */
export function prefScore(prefs, sc, x) {
  const why = [], warn = [];
  let score = 0;
  if (prefs.majors.length) {
    const have = prefs.majors.filter((k) => (x?.m?.[k] ?? 0) > 0);
    if (!have.length) return null;
    score += 3 + (have.length - 1);
    if (x.b && have.some((k) => x.m[k] / x.b >= 0.05)) score += 1;
    why.push({ k: "rr_major", majors: have });
  }
  const soft = (on, hit, good, bad, key, val) => {
    if (!on || hit == null) return;
    if (hit) { score += good; why.push({ k: key, v: val }); } else score -= bad;
  };
  soft(prefs.regions.length, prefs.regions.includes(regionOf(sc.state)), 2, 2, "rr_region", regionOf(sc.state));
  soft(prefs.size, x?.ug == null ? null : sizeOf(x.ug) === prefs.size, 1.5, 1, "rr_size", prefs.size);
  soft(prefs.type, prefs.type === "research" ? ["research", "doctoral"].includes(sc.kind) : sc.kind === prefs.type, 1.5, 1, "rr_type", prefs.type);
  soft(prefs.setting, x?.set == null ? null : (prefs.setting === "town_rural" ? ["town", "rural"].includes(x.set) : x.set === prefs.setting), 1, 0.5, "rr_setting", prefs.setting);
  soft(prefs.control, sc.control === prefs.control, 1, 0.5, "rr_control", prefs.control);
  const intlAid = sc.aid?.intl_aid; // CDS H6·학교 공식 페이지에서 확인한 151곳만 있다
  const coa = x?.tf && x?.rb ? x.tf + x.rb : null;
  if (prefs.budget && coa != null) {
    if (coa <= Number(prefs.budget)) { score += 2; why.push({ k: "rr_budget", v: coa }); }
    else if (prefs.aid === "need" && intlAid === true) warn.push({ k: "rw_over_budget_aid", v: coa });
    else { score -= 2; warn.push({ k: "rw_over_budget", v: coa }); }
  }
  if (prefs.aid === "need") {
    if (intlAid === true) { score += 2; why.push({ k: "rr_intl_aid" }); }
    else if (intlAid === false) { score -= 3; warn.push({ k: "rw_no_intl_aid" }); }
    else warn.push({ k: "rw_aid_unknown" });
  }
  return { score, why, warn, coa };
}

/**
 * 추천 목록. classify = logic.js의 classify (성적으로 Reach/Target/Safety).
 * 성적이 없으면 분류 없이 선호 점수 상위 12곳을 Unknown으로 돌려준다.
 * 누구나 붙는 학교(전원 입학·합격률 100%)는 뺀다. 학교 탭의 '내 스펙' 분류와 같은 기준.
 */
export function recommend(profile, prefsIn, schools, extra, classify) {
  const prefs = cleanPrefs(prefsIn);
  const hasSpec = ["gpa", "sat", "act"].some((k) => Number(profile?.[k]) > 0);
  const pool = [];
  for (const sc of schools) {
    if (sc.open_admission || sc.admit_rate == null || sc.admit_rate >= 1) continue;
    const p = prefScore(prefs, sc, extra?.[sc.id]);
    if (!p) continue;
    const label = hasSpec ? classify(profile, sc).label : "Unknown";
    pool.push({ sc, ...p, label });
  }
  // 점수가 같으면 고른 전공의 학사 졸업생이 많은 곳(과정이 큰 곳)을 먼저.
  const big = (it) => Math.max(0, ...prefs.majors.map((k) => extra?.[it.sc.id]?.m?.[k] ?? 0));
  pool.sort((a, b) => b.score - a.score || big(b) - big(a) || a.sc.admit_rate - b.sc.admit_rate);
  const want = hasSpec ? MIX[prefs.mix] : { Unknown: 12 };
  const picks = {};
  for (const [label, n] of Object.entries(want)) picks[label] = pool.filter((it) => it.label === label).slice(0, n);
  return { prefs, hasSpec, pool: pool.length, picks };
}
