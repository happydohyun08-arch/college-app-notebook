// 맞춤 대학 찾기(recommendation-demo.html)의 계산. 화면과 상관없는 부분만 둔다. check.mjs가 검사한다.
// ponytail: 선호 적합도·합격 가능성(성적 구간)·정가·유학생 평균 장학금만 본다. 순위·에세이·활동·개인 재정 상황은 넣지 않는다.

/** 희망 전공 → IPEDS CIP 코드 앞자리. 2023-24년에 그 CIP로 학사 학위(AWLEVEL 5)를 1명 이상 낸 학교를 '과정이 있는 학교'로 본다. */
// [id, 분야, 영어 이름, 한국어 이름, CIP 앞자리]
export const MAJORS = [
  ["cs", "cs", "computer science", "컴퓨터과학", ["11.01", "11.07"]],
  ["ce", "cs", "computer engineering", "컴퓨터공학", ["14.09", "14.47"]],
  ["se", "cs", "software engineering", "소프트웨어공학", ["14.0903", "11.02"]],
  ["ds", "cs", "data science", "데이터사이언스", ["30.70", "30.71", "11.0802"]],
  ["ai", "cs", "artificial intelligence", "인공지능", ["11.0102"]],
  ["stat", "cs", "statistics", "통계학", ["27.05"]],
  ["math", "cs", "mathematics", "수학", ["27.01", "27.03", "27.99"]],
  ["is", "cs", "information systems", "정보시스템", ["11.0103", "11.04", "52.12"]],
  ["me", "engineering", "mechanical engineering", "기계공학", ["14.19"]],
  ["ee", "engineering", "electrical engineering", "전기전자공학", ["14.10", "14.47"]],
  ["civ", "engineering", "civil engineering", "토목공학", ["14.08"]],
  ["che", "engineering", "chemical engineering", "화학공학", ["14.07"]],
  ["bme", "engineering", "biomedical engineering", "의공학", ["14.05"]],
  ["aero", "engineering", "aerospace engineering", "항공우주공학", ["14.02"]],
  ["ie", "engineering", "industrial engineering", "산업공학", ["14.35", "14.37"]],
  ["mat", "engineering", "materials science", "재료공학", ["14.18", "40.10"]],
  ["enve", "engineering", "environmental engineering", "환경공학", ["14.14"]],
  ["ba", "business", "business administration", "경영학", ["52.01", "52.02"]],
  ["econ", "business", "economics", "경제학", ["45.06", "52.06"]],
  ["fin", "business", "finance", "금융학", ["52.08"]],
  ["acct", "business", "accounting", "회계학", ["52.03"]],
  ["mkt", "business", "marketing", "마케팅", ["52.14"]],
  ["mgmt", "business", "management", "경영관리", ["52.02", "52.10", "52.13"]],
  ["ib", "business", "international business", "국제경영", ["52.11"]],
  ["entr", "business", "entrepreneurship", "창업학", ["52.07"]],
  ["lit", "arts", "english literature", "영문학", ["23.01", "23.14"]],
  ["hist", "arts", "history", "역사학", ["54."]],
  ["phil", "arts", "philosophy", "철학", ["38.01"]],
  ["des", "arts", "design", "디자인", ["50.04"]],
  ["fa", "arts", "fine arts", "미술", ["50.07"]],
  ["mus", "arts", "music", "음악", ["50.09"]],
  ["film", "arts", "film", "영화", ["50.06"]],
  ["arch", "arts", "architecture", "건축학", ["04."]],
  ["ling", "arts", "linguistics", "언어학", ["16.01"]],
  ["pol", "arts", "political science", "정치학", ["45.10"]],
  ["psy", "arts", "psychology", "심리학", ["42."]],
  ["comm", "arts", "communications", "커뮤니케이션", ["09."]],
].map(([id, field, en, ko, cip]) => ({ id, field, en, ko, cip }));
export const MAJOR_KEYS = MAJORS.map((m) => m.id);
/** CIP 코드(예: "11.0701")가 어느 전공들에 속하는지. */
export const majorsOfCip = (cip) => MAJORS.filter((m) => m.cip.some((p) => String(cip).startsWith(p))).map((m) => m.id);

// 미국 인구조사국 4개 지역
const REGION_STATES = {
  northeast: "CT ME MA NH RI VT NJ NY PA",
  midwest: "IL IN MI OH WI IA KS MN MO NE ND SD",
  south: "DE DC FL GA MD NC SC VA WV AL KY MS TN AR LA OK TX",
  west: "AZ CO ID MT NV NM UT WY AK CA HI OR WA",
};
export const REGIONS = Object.keys(REGION_STATES);
export const regionOf = (state) => REGIONS.find((r) => REGION_STATES[r].split(" ").includes(state)) ?? "other";
/** 학부생 수 → 규모. 5천 명 미만 small, 1만 5천 명까지 medium, 그 이상 large. */
export const sizeOf = (ug) => (ug == null ? null : ug < 5000 ? "small" : ug <= 15000 ? "medium" : "large");
const settingOf = (set) => (set == null ? null : set === "town" || set === "rural" ? "town" : set);

/** 질문과 고를 수 있는 값. 'any'는 상관없음. budget은 직접 입력한 USD 금액. */
export const FIELDS = {
  major: MAJOR_KEYS,
  region: ["any", ...REGIONS],
  size: ["any", "small", "medium", "large"],
  setting: ["any", "city", "suburb", "town"],
  priority: ["balanced", "major", "budget", "region", "size", "setting"],
};
export const WEIGHTS = { major: 3, budget: 3, region: 2, size: 1, setting: 1 };

/**
 * 유학생 장학금(학교 자체 지원금). 학교 페이지로 확인한 schools.json aid가 먼저, 없으면 CDS H6(recommend.json ia).
 * has: true 있음 / false 없음 / null 정보 없음. avg: 받은 유학생 1인 평균(있을 때만).
 */
export function aidOf(s, x) {
  const a = s.aid;
  if (a && a.intl_aid != null) return { has: a.intl_aid, avg: a.intl_aid ? a.intl_avg || null : null, n: a.intl_n || null, full: a.intl_full_need === true, src: "site", year: a.cds_year ?? null };
  const i = x?.ia;
  if (i) return { has: i.h === 1, avg: i.a ?? null, n: i.n ?? null, full: false, need: !!i.nd, merit: !!i.mr, src: "cds", year: i.y ?? null };
  return { has: null, avg: null, n: null, full: false, src: null, year: null };
}
export const AID_KINDS = ["yes", "no", "unknown"];
export const aidKind = (aid) => (aid.has === true ? "yes" : aid.has === false ? "no" : "unknown");

/**
 * U.S. News 2027 Best Colleges 순위 (recommend.json us = [분류, 순위, 공동]). 분류: NU 전국 종합대, LAC 전국 리버럴 아츠,
 * RU·RC + N/S/M/W 지역 종합대·지역 칼리지(북·남·중서·서부). 순위가 숫자가 아니면 '#382-422'(하위 구간) 또는 'Unranked'.
 * 분류가 다르면 순위 숫자를 서로 비교할 수 없다 (지역 1위 ≠ 전국 1위).
 */
export function rankOf(x) {
  const u = x?.us;
  if (!Array.isArray(u)) return null;
  const [cat, r, tie] = u;
  const num = typeof r === "number" ? r : null;
  return { cat, num, label: num == null ? String(r) : null, tie: !!tie, national: cat === "NU" || cat === "LAC" };
}
// 순위순 정렬 열쇠: 전국(NU·LAC) 숫자 순위 → 지역 숫자 순위 → 하위 구간 → Unranked → 순위 자료 없음
const rankKey = (rk) => (!rk ? [5, 0] : rk.num != null ? [rk.national ? 0 : 1, rk.num] : [rk.label === "Unranked" ? 4 : rk.national ? 2 : 3, 0]);
/** 순위순 비교 함수. 같은 순위면 종합평가 점수가 높은 쪽. */
export const byRank = (p, q) => { const a = rankKey(p.rank), b = rankKey(q.rank); return a[0] - b[0] || a[1] - b[1] || q.ov.pts - p.ov.pts; };

/**
 * 종합평가. 적합도 + 합격 가능성(성적이 있을 때) + 비용(장학금이 필요하면 장학금까지)을 점수로 더해 4단계로 나눈다.
 * U.S. News 전국 순위(종합대·리버럴 아츠) 50위 안이면 +1.
 * grade 3 적극 추천(4점 이상) / 2 추천(2~3) / 1 고려(0~1) / 0 신중(음수). notes는 화면 문장 키(i18n)와 값.
 */
export function overall(r, a) {
  const notes = [];
  let pts = 0;
  const add = (p, k, v) => { pts += p; notes.push(v == null ? { k } : { k, v }); };
  if (r.score == null) add(0, "ov_fit_hold");
  else if (r.score >= 8) add(2, "ov_fit_high", r.score);
  else if (r.score >= 5) add(1, "ov_fit_mid", r.score);
  else add(-1, "ov_fit_low", r.score);
  if (!r.label) add(0, "ov_noscore");
  else if (r.label === "Safety") add(1, "ov_safety");
  else if (r.label === "Target") add(1, "ov_target");
  else if (r.label === "Reach") r.s.admit_rate < 0.15 ? add(-2, "ov_reach_sel", Math.round(r.s.admit_rate * 100)) : add(-1, "ov_reach");
  else add(0, "ov_label_unknown");
  if (r.rank?.national && r.rank.num != null && r.rank.num <= 50) add(1, r.rank.cat === "NU" ? "ov_rank_nu" : "ov_rank_lac", r.rank.num);
  if (r.cost == null) add(-1, "ov_cost_unknown");
  else if (r.cost <= a.budget) add(1, "ov_in_budget", a.budget - r.cost);
  else if (r.aid.full) add(0, "ov_full_need");
  else if (r.net != null) add(0, "ov_aid_closes", r.aid.avg);
  else add(-1, "ov_aid_amt_unknown");
  if (a.aid) {
    if (r.aid.has === true) { if (r.cost != null && r.cost <= a.budget) add(1, r.aid.avg ? "ov_aid_yes_avg" : "ov_aid_yes", r.aid.avg ?? undefined); }
    else if (r.aid.has === false) add(-1, "ov_no_aid");
    else add(-1, "ov_aid_unknown");
  }
  return { pts, grade: pts >= 4 ? 3 : pts >= 2 ? 2 : pts >= 0 ? 1 : 0, notes };
}

/**
 * 선호 적합도 순위. a = { major, budget(숫자), region, size, setting, priority, aid(장학금 필요 여부), scores({gpa,sat,act}) }.
 * 점수 = 맞는 가중치 ÷ 확인 가능한 가중치 × 10 (가장 중요한 조건은 ×1.5). 확인률 80% 미만이면 점수 보류(null).
 * 전공 과정이 없거나(전공 자료가 없는 학교 포함) 1년 정가가 예산을 넘는 학교는 뺀다. 조건을 몰래 완화하지 않는다.
 * 단, 장학금이 필요하다고 했고 그 학교가 유학생에게 장학금을 주면: 필요한 만큼 다 지원하거나(full need),
 * 평균 장학금을 빼면 예산 안이거나, 금액 자료가 없으면 남겨 두고 종합평가에서 따로 따진다.
 * 누구나 붙는 학교(전원 입학·합격률 100%)와 합격률 자료가 없는 학교도 뺀다.
 * classify(logic.js)를 주고 a.scores가 있으면 Reach/Target/Safety(label)를 붙인다. 순서는 종합평가 점수 → 적합도.
 */
export function fitRank(a, schools, extra, classify) {
  if (!MAJOR_KEYS.includes(a.major)) return { error: "majorRequired", rows: [] };
  if (!(Number(a.budget) > 0)) return { error: "budgetInvalid", rows: [] };
  const active = Object.keys(WEIGHTS).filter((k) => k === "major" || k === "budget" || (a[k] && a[k] !== "any" && FIELDS[k].includes(a[k])));
  const w = Object.fromEntries(active.map((k) => [k, WEIGHTS[k] * (a.priority === k ? 1.5 : 1)]));
  const total = Object.values(w).reduce((x, y) => x + y, 0);
  const scores = a.scores && ["gpa", "sat", "act"].some((k) => Number(a.scores[k]) > 0) ? a.scores : null;
  const rows = [];
  for (const s of schools) {
    if (s.open_admission || s.admit_rate == null || s.admit_rate >= 1) continue;
    const x = extra?.[s.id] ?? {};
    const grads = x.m?.[a.major] ?? 0;
    if (!grads) continue;
    const cost = x.tf && x.rb ? x.tf + x.rb : null;
    const aid = aidOf(s, x);
    const net = cost != null && aid.has && aid.avg ? Math.max(0, cost - aid.avg) : null;
    let budgetOk = cost == null ? null : cost <= a.budget;
    if (budgetOk === false) {
      if (!a.aid || aid.has !== true) continue;
      if (!aid.full && net != null && net > a.budget) continue;
      budgetOk = aid.full || net != null; // 금액을 모르면 '불일치'로 두고 종합평가에서 깎는다
    }
    const have = { major: true, budget: budgetOk, region: regionOf(s.state) === a.region, size: x.ug == null ? null : sizeOf(x.ug) === a.size, setting: x.set == null ? null : settingOf(x.set) === a.setting };
    let known = 0, earned = 0;
    const parts = active.map((k) => {
      const match = have[k];
      if (match != null) { known += w[k]; if (match) earned += w[k]; }
      return { key: k, match, weight: w[k] };
    });
    const coverage = known / total;
    const score = coverage >= 0.8 ? Math.round((100 * earned) / known) / 10 : null;
    const label = scores && classify ? classify(scores, s).label : null;
    const r = { s, parts, coverage, score, known, cost, net, aid, label, rank: rankOf(x), grads, ug: x.ug ?? null, set: x.set ?? null, region: regionOf(s.state) };
    r.ov = overall(r, a);
    rows.push(r);
  }
  // 종합평가 점수 → 적합도 → 확인률 → 그 전공 학사 졸업생이 많은 곳(과정이 큰 곳).
  rows.sort((p, q) => q.ov.pts - p.ov.pts || (q.score ?? -1) - (p.score ?? -1) || q.coverage - p.coverage || q.grads - p.grads || p.s.name.localeCompare(q.s.name));
  return { error: null, rows };
}

/**
 * 내 티어 리스트. 학교마다 특징값을 뽑아 가중치를 곱한 점수를 내고, 후보 안에서 순서대로 S(상위 5%)·A(~20%)·B(~50%)·C(~80%)·D로 나눈다.
 * 처음 가중치는 종합평가(overall)와 같은 기준이다. 사용자가 학교를 다른 티어로 옮기면 그 티어 학교들의 점수에 가까워지도록
 * 가중치를 고친다 (정규화 LMS, 온라인 선형 회귀).
 * ponytail: 브라우저 안의 작은 선형 모델이라 '내 취향'만 배운다. 합격 결과 자료가 쌓이면 서버에서 함께 학습하는 모델로.
 */
export const TIERS = ["S", "A", "B", "C", "D"];
const TIER_SHARE = [0.05, 0.2, 0.5, 0.8];
export const TIER_FEATURES = ["fit", "safety", "target", "reach", "selective", "rank50", "budget", "aid"];
export const tierWeights = (a) => ({ fit: 1, safety: 1, target: 1, reach: -1, selective: -1, rank50: 1, budget: 1, aid: a?.aid ? 1 : 0 });
export const tierFeatures = (r, a) => ({
  fit: r.score == null ? 0 : (r.score - 5) / 2.5,
  safety: +(r.label === "Safety"), target: +(r.label === "Target"), reach: +(r.label === "Reach"),
  selective: +(r.s.admit_rate < 0.15),
  rank50: +(!!r.rank?.national && r.rank.num != null && r.rank.num <= 50),
  budget: r.cost == null ? -1 : r.cost <= a.budget ? 1 : 0,
  aid: r.aid?.has === true ? 1 : r.aid?.has === false ? -1 : 0,
});
export const tierScore = (f, w) => TIER_FEATURES.reduce((s, k) => s + (w[k] ?? 0) * f[k], 0);
/** 점수 높은 순 i번째(0부터) 학교의 티어. n은 후보 수. */
export const tierAt = (i, n) => { const k = TIER_SHARE.findIndex((c) => i < Math.max(1, Math.round(c * n))); return TIERS[k < 0 ? 4 : k]; };
/** 이 학교 점수가 target(옮긴 티어 학교들의 가운데 점수)에 가까워지도록 가중치를 고친다. */
export function learnTier(w, f, target, rate = 0.5) {
  const err = target - tierScore(f, w);
  const norm = TIER_FEATURES.reduce((s, k) => s + f[k] * f[k], 0) || 1;
  return Object.fromEntries(TIER_FEATURES.map((k) => [k, Math.round(((w[k] ?? 0) + (rate * err * f[k]) / norm) * 1000) / 1000]));
}
