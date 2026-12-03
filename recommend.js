// 맞춤 대학 찾기(recommendation-demo.html)의 계산. 화면과 상관없는 부분만 둔다. check.mjs가 검사한다.
// ponytail: 선호 적합도만 본다. 합격 가능성·순위·장학금은 계산에 넣지 않는다 (합격 가능성은 logic.js classify가 따로 표시).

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
 * 선호 적합도 순위. a = { major, budget(숫자), region, size, setting, priority }.
 * 점수 = 맞는 가중치 ÷ 확인 가능한 가중치 × 10 (가장 중요한 조건은 ×1.5). 확인률 80% 미만이면 점수 보류(null).
 * 전공 과정이 없거나(전공 자료가 없는 학교 포함) 1년 정가가 예산을 넘는 학교는 뺀다. 조건을 몰래 완화하지 않는다.
 * 누구나 붙는 학교(전원 입학·합격률 100%)와 합격률 자료가 없는 학교도 뺀다.
 */
export function fitRank(a, schools, extra) {
  if (!MAJOR_KEYS.includes(a.major)) return { error: "majorRequired", rows: [] };
  if (!(Number(a.budget) > 0)) return { error: "budgetInvalid", rows: [] };
  const active = Object.keys(WEIGHTS).filter((k) => k === "major" || k === "budget" || (a[k] && a[k] !== "any" && FIELDS[k].includes(a[k])));
  const w = Object.fromEntries(active.map((k) => [k, WEIGHTS[k] * (a.priority === k ? 1.5 : 1)]));
  const total = Object.values(w).reduce((x, y) => x + y, 0);
  const rows = [];
  for (const s of schools) {
    if (s.open_admission || s.admit_rate == null || s.admit_rate >= 1) continue;
    const x = extra?.[s.id] ?? {};
    const grads = x.m?.[a.major] ?? 0;
    if (!grads) continue;
    const cost = x.tf && x.rb ? x.tf + x.rb : null;
    if (cost != null && cost > a.budget) continue;
    const have = { major: true, budget: cost == null ? null : true, region: regionOf(s.state) === a.region, size: x.ug == null ? null : sizeOf(x.ug) === a.size, setting: x.set == null ? null : settingOf(x.set) === a.setting };
    let known = 0, earned = 0;
    const parts = active.map((k) => {
      const match = have[k];
      if (match != null) { known += w[k]; if (match) earned += w[k]; }
      return { key: k, match, weight: w[k] };
    });
    const coverage = known / total;
    const score = coverage >= 0.8 ? Math.round((100 * earned) / known) / 10 : null;
    rows.push({ s, parts, coverage, score, known, cost, grads, ug: x.ug ?? null, set: x.set ?? null, region: regionOf(s.state) });
  }
  // 점수가 같으면 확인률, 그다음 그 전공 학사 졸업생이 많은 곳(과정이 큰 곳)을 먼저.
  rows.sort((p, q) => (q.score ?? -1) - (p.score ?? -1) || q.coverage - p.coverage || q.grads - p.grads || p.s.name.localeCompare(q.s.name));
  return { error: null, rows };
}
