// 학교별 공개 페이지(검색 유입용) 생성기: node scripts/build-school-pages.mjs
// schools.json → schools/<slug>.html, schools/index.html, sitemap.xml
// 값은 schools.json 그대로만 쓰고, 없는 값은 줄을 빼거나 "미공개"로 둔다 (지어내지 않음).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { STR } from "../i18n.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = "https://happydohyun08-arch.github.io/college-app-notebook/";
const OUT = path.join(ROOT, "schools");
const T = STR.ko;
const BEACON = `<!-- Cloudflare Web Analytics (쿠키 없음) --><script type='module' src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "f6f0c8549c80454281f9f06ebd463805"}'></script>`;
const today = process.env.BUILD_DATE ?? new Date().toISOString().slice(0, 10);

const all = JSON.parse(fs.readFileSync(path.join(ROOT, "schools.json"), "utf8"));
// 합격률이 있고, 시험·GPA·요건·장학금 중 하나라도 있는 학교만 (빈 페이지 방지)
const picked = all.filter((s) => s.admit_rate != null && !s.open_admission &&
  (s.sat25 || s.act25 || s.gpa_avg || s.reqs || s.aid));

const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const safeUrl = (u) => (typeof u === "string" && /^https:\/\//.test(u) ? u : null);
const pct = (v) => `${Math.round(v * 1000) / 10}%`;
const usd = (v) => `$${v.toLocaleString("en-US")}`;
const num = (v) => v.toLocaleString("en-US");

// 슬러그: 이름 기준, 겹치면 주(州)·id를 붙인다. 같은 입력이면 항상 같은 주소.
const slugOf = new Map();
const base = (s) => s.name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const counts = new Map();
for (const s of picked) counts.set(base(s), (counts.get(base(s)) ?? 0) + 1);
const used = new Set();
for (const s of [...picked].sort((a, b) => a.id.localeCompare(b.id))) {
  let slug = base(s);
  if (counts.get(slug) > 1) slug = `${slug}-${s.state.toLowerCase()}`;
  if (used.has(slug)) slug = `${slug}-${s.id}`;
  used.add(slug);
  slugOf.set(s.id, slug);
}

const LABEL = {
  required: "필수", optional: "선택", none: "없음", not_offered: "진행 안 함", blind: "반영 안 함 (test-blind)",
  not_considered: "반영 안 함",
};
const lv = (v) => LABEL[v] ?? v;

const CSS = `:root{--bg:#fff;--bg2:#f5f5f7;--fg:#1d1d1f;--muted:#6e6e73;--line:#e8e8ed;--accent:#0071e3}
@media(prefers-color-scheme:dark){:root{--bg:#000;--bg2:#1c1c1e;--fg:#f5f5f7;--muted:#a1a1a6;--line:#2c2c2e;--accent:#2997ff}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.6 -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Segoe UI",sans-serif;letter-spacing:-.01em}
a{color:var(--accent)}main,header,footer{max-width:820px;margin:auto;padding:0 20px}
header{display:flex;justify-content:space-between;align-items:center;gap:12px;padding-top:18px;padding-bottom:18px;border-bottom:1px solid var(--line)}
header a.brand{font-weight:700;color:var(--fg);text-decoration:none}nav.crumb{font-size:13px;color:var(--muted);margin:22px 0 4px}
h1{font-size:clamp(26px,5vw,38px);line-height:1.2;letter-spacing:-.03em;margin:6px 0 8px;word-break:keep-all}h2{font-size:20px;margin:36px 0 10px}
.sub{color:var(--muted);margin:0 0 20px}table{width:100%;border-collapse:collapse;font-size:15px}th,td{text-align:left;padding:11px 8px;border-bottom:1px solid var(--line);vertical-align:top}
th{font-weight:600;width:42%;color:var(--muted)}td.n{font-variant-numeric:tabular-nums}.note{background:var(--bg2);border-radius:12px;padding:14px 16px;font-size:14px;color:var(--muted)}
.cta{margin:34px 0;padding:24px;border-radius:18px;background:var(--bg2)}.cta h2{margin-top:0}.btn{display:inline-block;background:var(--accent);color:#fff;text-decoration:none;border-radius:980px;padding:11px 20px;font-weight:600;margin-top:6px}
.src{font-size:13px;color:var(--muted)}ul.list{list-style:none;padding:0;columns:2 260px;column-gap:28px}ul.list li{break-inside:avoid;padding:6px 0;border-bottom:1px solid var(--line);font-size:15px}
ul.list span{color:var(--muted);font-size:13px;margin-left:6px}input{width:100%;padding:12px 14px;border:1px solid var(--line);border-radius:12px;font:inherit;background:var(--bg);color:var(--fg)}
footer{margin-top:48px;padding-top:20px;padding-bottom:40px;border-top:1px solid var(--line);font-size:13px;color:var(--muted)}`;

function page({ title, desc, canonical, body, jsonld, depth }) {
  const up = depth ? "../" : "";
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="College App Manager">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:locale" content="ko_KR">
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, "\\u003c")}</script>\n` : ""}<style>${CSS}</style>
</head>
<body>
<header><a class="brand" href="${up}">College App Manager</a><a href="${up}">앱 열기 →</a></header>
<main>
${body}
</main>
<footer>College App Manager · 무료 · 자료는 미국 교육부(IPEDS)와 각 대학 Common Data Set(CDS), 대학 공식 페이지에서 가져왔어요. 참고용이며 최종 확인은 대학 공식 입학처에서 해 주세요. 자료 페이지 생성일 ${today}.</footer>
${BEACON}
</body>
</html>
`;
}

const row = (k, v, cls = "") => (v == null || v === "" ? "" : `<tr><th>${esc(k)}</th><td${cls ? ` class="${cls}"` : ""}>${v}</td></tr>`);

function schoolPage(s) {
  const slug = slugOf.get(s.id);
  const url = `${BASE}schools/${slug}.html`;
  const loc = [s.city && `${s.city}, ${s.state}`, T[s.control], s.kind && T[`k_${s.kind}`], s.hbcu && T.hbcu].filter(Boolean).join(" · ");
  const sat = s.sat25 && s.sat75 ? `${s.sat_approx ? "≈ " : ""}${s.sat25}–${s.sat75}` : null;
  const act = s.act25 && s.act75 ? `${s.act25}–${s.act75}` : null;
  const counts = s.applicants && s.admitted ? ` <span class="src">(지원 ${num(s.applicants)}명 중 ${num(s.admitted)}명 합격)</span>` : "";
  const r = s.reqs ?? {};
  const testPolicy = s.test_policy ? lv(s.test_policy) : r.tests ? lv(r.tests) : null;
  const src = safeUrl(s.source);

  const stats = [
    row("합격률", `${pct(s.admit_rate)}${counts}`, "n"),
    row("SAT 중간 50% (25–75%)", sat && esc(sat) + (s.sat_approx ? `<div class="src">${esc(T.sat_approx)}</div>` : ""), "n"),
    row("ACT 중간 50% (25–75%)", act && esc(act), "n"),
    row("평균 고교 GPA", s.gpa_avg != null ? esc(s.gpa_avg) : null, "n"),
    row("합격자 GPA 중간 50%", s.admitted_gpa25 && s.admitted_gpa75 ? esc(`${s.admitted_gpa25}–${s.admitted_gpa75}`) : null, "n"),
    row("SAT/ACT 제출", testPolicy && esc(testPolicy)),
    row("자료", src ? `<a href="${esc(src)}" rel="nofollow noopener" target="_blank">${esc(s.year)} ↗</a>` : esc(s.year)),
  ].join("");

  const reqRows = [
    row("교사 추천서", r.teacher_recs != null ? (r.teacher_recs === 0 ? "필요 없음" : `${r.teacher_recs}통${r.teacher_recs_max ? ` (최대 ${r.teacher_recs_max}통)` : ""}`) : null),
    row("카운슬러 추천서", r.counselor_rec && lv(r.counselor_rec)),
    row("SAT/ACT", r.tests && lv(r.tests)),
    row("영어 시험 (유학생)", r.english && lv(r.english)),
    row("인터뷰", r.interview && lv(r.interview)),
    row("CSS Profile", r.css_profile && lv(r.css_profile)),
    row("포트폴리오", r.portfolio && lv(r.portfolio)),
    row("중간 성적 보고", r.midyear && lv(r.midyear)),
    row("보충 에세이 수", r.supplements != null ? `${r.supplements}개` : null),
  ].join("");
  const reqSrc = safeUrl(r.source_url);

  const a = s.aid;
  const aidRows = a ? [
    row("학비+필수 수수료 (1년)", a.tuition_fees != null ? usd(a.tuition_fees) : null, "n"),
    row("기숙사+식비 (1년)", a.room_board != null ? usd(a.room_board) : null, "n"),
    row("유학생 교내 장학금", a.intl_aid != null ? (a.intl_aid ? "있음" : "없음") + (a.intl_n != null ? ` · ${num(a.intl_n)}명` : "") + (a.intl_avg != null ? ` · 평균 ${usd(a.intl_avg)}` : "") : null),
    row("유학생 입학 심사", a.intl_policy && esc(T[`aid_${a.intl_policy}`] ?? a.intl_policy)),
    row("필요 금액 전액 지원", a.intl_full_need != null ? (a.intl_full_need ? "예" : "아니요") : null),
    row("성적 장학금 (1학년 전체)", a.merit_n != null || a.merit_avg != null ? [a.merit_n != null && `${num(a.merit_n)}명`, a.merit_avg != null && `평균 ${usd(a.merit_avg)}`].filter(Boolean).join(" · ") : null),
  ].join("") : "";
  const aidUrl = a && safeUrl(a.aid_url);

  const bits = [`합격률 ${pct(s.admit_rate)}`, sat && `SAT ${sat}`, act && `ACT ${act}`, s.gpa_avg && `평균 GPA ${s.gpa_avg}`].filter(Boolean).join(", ");
  const desc = `${s.name} 입시 자료(${s.year}): ${bits}. 지원 요건과 유학생 장학금, 내 성적 기준 Reach·Target·Safety 분류까지 무료로 확인하세요.`;

  const body = `<nav class="crumb"><a href="./">대학별 입시 자료</a> › ${esc(s.name)}</nav>
<h1>${esc(s.name)} 합격률·SAT·ACT·GPA</h1>
<p class="sub">${esc(loc)}${safeUrl(s.web) ? ` · <a href="${esc(s.web)}" rel="nofollow noopener" target="_blank">학교 홈페이지 ↗</a>` : ""}</p>
<h2>입시 통계</h2>
<table>${stats}</table>
${s.note ? `<p class="note">${esc(s.note)}</p>` : ""}
${reqRows ? `<h2>지원 요건</h2><table>${reqRows}</table>${reqSrc ? `<p class="src">출처: <a href="${esc(reqSrc)}" rel="nofollow noopener" target="_blank">대학 공식 안내 ↗</a>${r.as_of ? ` (${esc(r.as_of)} 확인)` : ""}</p>` : ""}` : ""}
${aidRows ? `<h2>학비와 유학생 장학금</h2><table>${aidRows}</table><p class="src">${esc(T.aid_note.replace("{y}", a.cds_year))}${aidUrl ? ` <a href="${esc(aidUrl)}" rel="nofollow noopener" target="_blank">학교 재정지원 안내 ↗</a>` : ""}</p>` : ""}
<section class="cta">
<h2>내 성적이면 ${esc(s.name)}은(는) Reach일까요?</h2>
<p>College App Manager에 GPA·SAT·ACT를 넣으면 이 학교를 포함한 ${num(all.length)}개 대학을 Reach·Target·Safety로 나눠 보여 줘요. 지원 목록과 마감일 D-day, 에세이 피드백까지 한곳에서 관리할 수 있어요. 무료, 로그인 없이 써 볼 수 있어요.</p>
<a class="btn" href="../">무료로 내 대학 분류 보기 →</a>
</section>`;

  const jsonld = { "@context": "https://schema.org", "@type": "CollegeOrUniversity", name: s.name, url: safeUrl(s.web) ?? undefined,
    address: { "@type": "PostalAddress", addressLocality: s.city, addressRegion: s.state, addressCountry: "US" } };
  return { slug, html: page({ title: `${s.name} 합격률·SAT·ACT·GPA·지원 요건 (${s.year}) | College App Manager`, desc, canonical: url, body, jsonld, depth: 1 }) };
}

function indexPage(list) {
  const sorted = [...list].sort((a, b) => a.admit_rate - b.admit_rate || a.name.localeCompare(b.name));
  const items = sorted.map((s) => `<li data-n="${esc(`${s.name} ${s.city ?? ""} ${s.state}`.toLowerCase())}"><a href="${slugOf.get(s.id)}.html">${esc(s.name)}</a><span>${esc(s.state)} · ${pct(s.admit_rate)}</span></li>`).join("\n");
  const body = `<nav class="crumb"><a href="../">College App Manager</a> › 대학별 입시 자료</nav>
<h1>미국 대학 ${num(list.length)}곳 합격률·SAT·ACT·GPA</h1>
<p class="sub">미국 교육부(IPEDS)와 각 대학 Common Data Set(CDS) 기준. 합격률이 낮은 순서예요. 학교 이름을 누르면 지원 요건과 유학생 장학금 자료도 볼 수 있어요.</p>
<input id="q" type="search" placeholder="학교 이름·도시·주(예: CA)로 찾기" aria-label="학교 찾기">
<ul class="list" id="list">
${items}
</ul>
<section class="cta"><h2>내 성적으로 대학을 나눠 보세요</h2><p>GPA·SAT·ACT를 넣으면 Reach·Target·Safety로 분류하고, 지원 목록·마감일·에세이 피드백까지 한곳에서 관리해요.</p><a class="btn" href="../">무료로 시작하기 →</a></section>
<script>const q=document.getElementById('q'),li=[...document.querySelectorAll('#list li')];q.addEventListener('input',()=>{const v=q.value.trim().toLowerCase();for(const n of li)n.hidden=!!v&&!n.dataset.n.includes(v)})</script>`;
  return page({ title: `미국 대학 ${num(list.length)}곳 합격률·SAT·ACT·GPA 한눈에 보기 | College App Manager`,
    desc: `미국 대학 ${num(list.length)}곳의 합격률, SAT·ACT 점수 범위, 평균 GPA, 지원 요건을 공식 자료(IPEDS·CDS) 출처와 함께 무료로 확인하세요.`,
    canonical: `${BASE}schools/`, body, depth: 1 });
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
for (const s of picked) {
  const { slug, html } = schoolPage(s);
  fs.writeFileSync(path.join(OUT, `${slug}.html`), html);
}
fs.writeFileSync(path.join(OUT, "index.html"), indexPage(picked));
const urls = [BASE, `${BASE}schools/`, ...picked.map((s) => `${BASE}schools/${slugOf.get(s.id)}.html`)];
fs.writeFileSync(path.join(ROOT, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `<url><loc>${esc(u)}</loc><lastmod>${today}</lastmod></url>`).join("\n")}
</urlset>
`);
console.log(`schools: ${picked.length} pages, sitemap: ${urls.length} urls`);
