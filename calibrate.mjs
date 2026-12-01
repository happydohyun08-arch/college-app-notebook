// 채점 보정 검사: node calibrate.mjs [반복 횟수] [id들]
// 토큰 찾기가 어려우면 브라우저에서 calibrate.html을 연다 (로그인하고 버튼만 누르면 된다).
import { CASES, checkCase, caseBody } from "./calibrate-cases.js";
// 품질을 미리 알고 있는 연습용 에세이(직접 쓴 가짜 글)를 배포된 Worker로 보내
// 점수가 기대 범위 안에 드는지, 같은 글을 여러 번 보내면 점수가 얼마나 흔들리는지 본다.
// rubric.md를 고친 뒤 `npx wrangler deploy` → 이 검사 → 결과 비교.
// 주의: 한 번 실행에 (에세이 수 x 반복) 번 호출한다. 연습 에세이는 15편이라 계정당 하루 10회 제한을 넘는다.
// 이틀에 나눠 돌린다. 예: v8 추가분만 node calibrate.mjs 1 strong-community,savior-community,wrong-school,ps-recycle,strong-activity
// 일부만: node calibrate.mjs 1 strong-why-us,thesaurus
const WORKER = "https://college-essay-eval.personalcollegemanager.workers.dev";
// Worker는 Google 로그인한 사람만 받는다. 사이트에서 AI를 한 번 쓴 뒤 개발자 도구 Network 탭의 Worker 요청에서
// Authorization 헤더의 토큰을 복사해 GOOGLE_ID_TOKEN=... node calibrate.mjs 로 실행 (토큰은 1시간 유효).
// 'Bearer '까지 같이 복사했으면 떼어 낸다. 예시 글자(여기에토큰 등)를 그대로 넣었으면 알려 주고 멈춘다.
const TOKEN = String(process.env.GOOGLE_ID_TOKEN ?? "").trim().replace(/^Bearer\s+/i, "");
if (!TOKEN) { console.log("GOOGLE_ID_TOKEN 환경 변수가 필요합니다 (calibrate.mjs 위쪽 주석 참고)."); process.exit(1); }
if (!/^eyJ[\w-]+\.[\w-]+\.[\w-]+$/.test(TOKEN)) {
  console.log("토큰 모양이 아니에요. '여기에토큰' 자리에 개발자 도구에서 복사한 eyJ...로 시작하는 긴 글자를 넣어 주세요 (작은따옴표 안에).");
  process.exit(1);
}
const ORIGIN = "http://localhost:8000"; // wrangler.toml의 ALLOWED_ORIGIN과 같아야 한다

const runs = Math.max(1, Number(process.argv[2]) || 1);
const only = process.argv[3]?.split(",");
let fails = 0;
for (const c of CASES.filter((x) => !only || only.includes(x.id))) {
  const totals = [];
  for (let r = 0; r < runs; r++) {
    const res = await fetch(WORKER, {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN, authorization: `Bearer ${TOKEN}` },
      body: JSON.stringify(caseBody(c)),
    });
    const ev = await res.json().catch(() => ({}));
    if (!res.ok) { console.log(`${c.id}: HTTP ${res.status} ${ev.error ?? ""}`); fails++; break; }
    totals.push(ev.total);
    const { bad, line } = checkCase(c, ev, r + 1);
    console.log(line);
    if (bad.length) fails++;
  }
  if (totals.length > 1) console.log(`     spread ${Math.min(...totals)}-${Math.max(...totals)}`);
}
console.log(fails ? `${fails} check(s) failed` : "calibration passed");
process.exitCode = fails ? 1 : 0;
