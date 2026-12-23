// 가상 학생 프로필로 fitRank를 돌려 상위 10곳과 분포를 본다. fit-learning 스킬이 매일 쓴다.
// 사용: node scripts/fit-sim.mjs [--json]
import fs from "node:fs";
import { fitRank } from "../recommend.js";
import { classify, addEstimates } from "../logic.js";
const read = (f) => JSON.parse(fs.readFileSync(new URL("../" + f, import.meta.url), "utf8"));
const schools = addEstimates(read("schools.json")), extra = read("recommend.json").s;
export const PERSONAS = [
  ["P1 고스펙 CS·유학생 장학금 필수", { major: "cs", budget: 30000, region: "any", size: "any", setting: "any", priority: "budget", aid: true, scores: { gpa: "3.95", sat: "1550" } }],
  ["P2 중상위 기계공학·$45k 이하", { major: "me", budget: 45000, region: "any", size: "large", setting: "any", priority: "budget", aid: false, scores: { gpa: "3.6", sat: "1350" } }],
  ["P3 리버럴아츠 정치학·소규모 교외", { major: "pol", budget: 85000, region: "northeast", size: "small", setting: "suburb", priority: "size", aid: false, scores: { gpa: "3.8", sat: "1450" } }],
  ["P4 테스트 미제출 심리학 GPA만", { major: "psy", budget: 60000, region: "any", size: "medium", setting: "any", priority: "balanced", aid: false, scores: { gpa: "3.7" } }],
  ["P5 경제학·대도시·장학금 일부", { major: "econ", budget: 55000, region: "any", size: "any", setting: "city", priority: "setting", aid: true, scores: { gpa: "3.85", act: "32" } }],
  ["P6 데이터사이언스·서부·성적 미입력", { major: "ds", budget: 70000, region: "west", size: "any", setting: "any", priority: "region", aid: false }],
  ["P7 디자인·예산 넉넉·도시", { major: "des", budget: 95000, region: "any", size: "any", setting: "city", priority: "major", aid: false, scores: { gpa: "3.5", sat: "1300" } }],
  ["P8 중하위 경영·GPA 3.2·SAT 1100·$40k", { major: "ba", budget: 40000, region: "any", size: "any", setting: "any", priority: "balanced", aid: false, scores: { gpa: "3.2", sat: "1100" } }],
];
const count = (xs, f) => xs.reduce((m, r) => ((m[f(r)] = (m[f(r)] ?? 0) + 1), m), {});
export function run(a) {
  const { rows } = fitRank(a, schools, extra, classify);
  const top = rows.slice(0, 10);
  return {
    n: rows.length,
    grades: count(rows, (r) => r.ov.grade),
    labels: count(top, (r) => r.label ?? "-"),
    top: top.map((r) => ({ name: r.s.name, pts: r.ov.pts, fit: r.score, label: r.label, grads: r.grads, cost: r.cost, net: r.net, aid: r.aid.has, avg: r.aid.avg, admit: r.s.admit_rate })),
    topUnknownCost: top.filter((r) => r.cost == null).length,
    topSmallMajor: top.filter((r) => r.grads < 10).length,
  };
}
if (process.argv[1].endsWith("fit-sim.mjs")) {
  const out = PERSONAS.map(([name, a]) => ({ name, ...run(a) }));
  if (process.argv.includes("--json")) console.log(JSON.stringify(out, null, 1));
  else for (const p of out) {
    console.log(`\n== ${p.name}  후보 ${p.n}  등급분포 ${JSON.stringify(p.grades)}  상위10 라벨 ${JSON.stringify(p.labels)}  비용미확인 ${p.topUnknownCost}  졸업생<10 ${p.topSmallMajor}`);
    for (const r of p.top) console.log(`  ${r.pts} fit${r.fit} ${r.label ?? "-"} g${r.grads} $${r.cost ?? "?"} net${r.net ?? "-"} aid:${r.aid}/${r.avg ?? "-"} ar${r.admit}  ${r.name}`);
  }
}
