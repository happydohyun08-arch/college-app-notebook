// 학교별 공개 페이지(검색 유입용) 생성기: node scripts/build-school-pages.mjs
// schools.json → schools/<slug>.html (한국어), en/schools/<slug>.html (영어), 각 index.html, sitemap.xml
// 영어판 note는 scripts/school-notes-en.json(한국어 원문 → 영어)에서 가져온다. 번역이 없으면 멈춘다.
// 값은 schools.json 그대로만 쓰고, 없는 값은 줄을 빼거나 "미공개"로 둔다 (지어내지 않음).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { STR } from "../i18n.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = "https://happydohyun08-arch.github.io/college-app-notebook/";
const OUT = { ko: path.join(ROOT, "schools"), en: path.join(ROOT, "en", "schools") };
const DIR = { ko: "schools/", en: "en/schools/" };
const NOTE_EN = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts", "school-notes-en.json"), "utf8"));
const BEACON = `<!-- Cloudflare Web Analytics (cookie-free) --><script type='module' src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "f6f0c8549c80454281f9f06ebd463805"}'></script>`;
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
  ko: { required: "필수", optional: "선택", none: "없음", not_offered: "진행 안 함", blind: "반영 안 함 (test-blind)", not_considered: "반영 안 함" },
  en: { required: "Required", optional: "Optional", none: "None", not_offered: "Not offered", blind: "Not considered (test-blind)", not_considered: "Not considered" },
};

// 언어별 문구. 학교 자료 표의 이름은 i18n.js(STR)와 같은 뜻으로 맞춘다.
const W = {
  ko: {
    locale: "ko_KR", openApp: "앱 열기 →", app: "../",
    footer: (d) => `College App Manager · 무료 · 자료는 미국 교육부(IPEDS)와 각 대학 Common Data Set(CDS), 대학 공식 페이지에서 가져왔어요. 참고용이며 최종 확인은 대학 공식 입학처에서 해 주세요. 자료 페이지 생성일 ${d}.`,
    counts: (a, b) => `(지원 ${a}명 중 ${b}명 합격)`,
    admit: "합격률", sat: "SAT 중간 50% (25–75%)", act: "ACT 중간 50% (25–75%)", gpa: "평균 고교 GPA", agpa: "합격자 GPA 중간 50%",
    testSubmit: "SAT/ACT 제출", data: "자료",
    tRec: "교사 추천서", tRecVal: (n, max) => (n === 0 ? "필요 없음" : `${n}통${max ? ` (최대 ${max}통)` : ""}`), cRec: "카운슬러 추천서", tests: "SAT/ACT",
    english: "영어 시험 (유학생)", interview: "인터뷰", css: "CSS Profile", portfolio: "포트폴리오", midyear: "중간 성적 보고", supp: "보충 에세이 수", suppVal: (n) => `${n}개`,
    tuition: "학비+필수 수수료 (1년)", rb: "기숙사+식비 (1년)", intlAid: "유학생 교내 장학금", has: "있음", hasNot: "없음", people: (n) => `${n}명`, avg: (v) => `평균 ${v}`,
    intlPolicy: "유학생 입학 심사", fullNeed: "필요 금액 전액 지원", yes: "예", no: "아니요", merit: "성적 장학금 (1학년 전체)",
    bits: (s, sat, act) => [`합격률 ${pct(s.admit_rate)}`, sat && `SAT ${sat}`, act && `ACT ${act}`, s.gpa_avg && `평균 GPA ${s.gpa_avg}`],
    desc: (s, bits) => `${s.name} 입시 자료(${s.year}): ${bits}. 지원 요건과 유학생 장학금, 내 성적 기준 Reach·Target·Safety 분류까지 무료로 확인하세요.`,
    crumb: "대학별 입시 자료", h1: (n) => `${n} 합격률·SAT·ACT·GPA`, web: "학교 홈페이지 ↗", hStats: "입시 통계",
    hReq: "지원 요건", reqSrc: "출처:", reqSrcLink: "대학 공식 안내 ↗", checked: (d) => ` (${d} 확인)`,
    hAid: "학비와 유학생 장학금", aidLink: "학교 재정지원 안내 ↗",
    ctaH: (n) => `내 성적이면 ${n}은(는) Reach일까요?`,
    ctaP: (n) => `College App Manager에 GPA·SAT·ACT를 넣으면 이 학교를 포함한 ${n}개 대학을 Reach·Target·Safety로 나눠 보여 줘요. 지원 목록과 마감일 D-day, 에세이 피드백까지 한곳에서 관리할 수 있어요. 무료, 로그인 없이 써 볼 수 있어요.`,
    ctaBtn: "무료로 내 대학 분류 보기 →",
    title: (s) => `${s.name} 합격률·SAT·ACT·GPA·지원 요건 (${s.year}) | College App Manager`,
    iH1: (n) => `미국 대학 ${n}곳 합격률·SAT·ACT·GPA`,
    iSub: "미국 교육부(IPEDS)와 각 대학 Common Data Set(CDS) 기준. 합격률이 낮은 순서예요. 학교 이름을 누르면 지원 요건과 유학생 장학금 자료도 볼 수 있어요.",
    iPh: "학교 이름·도시·주(예: CA)로 찾기", iAria: "학교 찾기",
    iCtaH: "내 성적으로 대학을 나눠 보세요", iCtaP: "GPA·SAT·ACT를 넣으면 Reach·Target·Safety로 분류하고, 지원 목록·마감일·에세이 피드백까지 한곳에서 관리해요.", iCtaBtn: "무료로 시작하기 →",
    iTitle: (n) => `미국 대학 ${n}곳 합격률·SAT·ACT·GPA 한눈에 보기 | College App Manager`,
    iDesc: (n) => `미국 대학 ${n}곳의 합격률, SAT·ACT 점수 범위, 평균 GPA, 지원 요건을 공식 자료(IPEDS·CDS) 출처와 함께 무료로 확인하세요.`,
  },
  en: {
    locale: "en_US", openApp: "Open the app →", app: "../../?lang=en",
    footer: (d) => `College App Manager · Free · Data comes from the U.S. Department of Education (IPEDS), each college's Common Data Set (CDS) and official college pages. For reference only; please confirm final details with the college's admissions office. Page generated ${d}.`,
    counts: (a, b) => `(${b} admitted of ${a} applicants)`,
    admit: "Admit rate", sat: "SAT middle 50% (25th–75th)", act: "ACT middle 50% (25th–75th)", gpa: "Average high school GPA", agpa: "Admitted students' GPA middle 50%",
    testSubmit: "SAT/ACT submission", data: "Data",
    tRec: "Teacher recommendations", tRecVal: (n, max) => (n === 0 ? "Not required" : `${n}${max ? ` (up to ${max})` : ""}`), cRec: "Counselor recommendation", tests: "SAT/ACT",
    english: "English test (international)", interview: "Interview", css: "CSS Profile", portfolio: "Portfolio", midyear: "Midyear report", supp: "Supplemental essays", suppVal: (n) => `${n}`,
    tuition: "Tuition + required fees (1 year)", rb: "Room + board (1 year)", intlAid: "Institutional aid for international students", has: "Available", hasNot: "Not available", people: (n) => `${n} students`, avg: (v) => `avg ${v}`,
    intlPolicy: "International admission review", fullNeed: "Meets full demonstrated need", yes: "Yes", no: "No", merit: "Merit scholarships (all first-years)",
    bits: (s, sat, act) => [`admit rate ${pct(s.admit_rate)}`, sat && `SAT ${sat}`, act && `ACT ${act}`, s.gpa_avg && `average GPA ${s.gpa_avg}`],
    desc: (s, bits) => `${s.name} admissions data (${s.year}): ${bits}. See application requirements, aid for international students and a free Reach/Target/Safety check based on your scores.`,
    crumb: "College admissions data", h1: (n) => `${n} Admit Rate, SAT, ACT and GPA`, web: "College website ↗", hStats: "Admissions statistics",
    hReq: "Application requirements", reqSrc: "Source:", reqSrcLink: "Official college page ↗", checked: (d) => ` (checked ${d})`,
    hAid: "Cost and aid for international students", aidLink: "College financial aid page ↗",
    ctaH: (n) => `Is ${n} a reach for you?`,
    ctaP: (n) => `Enter your GPA, SAT and ACT in College App Manager to sort ${n} colleges, including this one, into Reach, Target and Safety. You can also keep your college list, deadline countdowns and essay feedback in one place. It's free, and you can try it without signing in.`,
    ctaBtn: "See my college fit for free →",
    title: (s) => `${s.name} Admit Rate, SAT, ACT, GPA & Requirements (${s.year}) | College App Manager`,
    iH1: (n) => `Admit Rates, SAT, ACT and GPA for ${n} U.S. Colleges`,
    iSub: "Based on the U.S. Department of Education (IPEDS) and each college's Common Data Set (CDS), sorted from lowest admit rate. Select a college to see its application requirements and aid for international students.",
    iPh: "Search by college, city or state (e.g. CA)", iAria: "Search colleges",
    iCtaH: "Sort colleges by your own scores", iCtaP: "Enter your GPA, SAT and ACT to sort colleges into Reach, Target and Safety, and keep your list, deadlines and essay feedback in one place.", iCtaBtn: "Start for free →",
    iTitle: (n) => `Admit Rates, SAT, ACT and GPA for ${n} U.S. Colleges | College App Manager`,
    iDesc: (n) => `Free admit rates, SAT and ACT score ranges, average GPA and application requirements for ${n} U.S. colleges, with official sources (IPEDS, CDS).`,
  },
};
const noteOf = (s, L) => {
  if (!s.note || L === "ko") return s.note;
  if (!NOTE_EN[s.note]) throw new Error(`scripts/school-notes-en.json에 번역이 없어요: ${s.note}`);
  return NOTE_EN[s.note];
};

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

// alt = { ko: 한국어 주소, en: 영어 주소 } → hreflang (x-default는 영어)
function page({ L, title, desc, canonical, alt, body, jsonld }) {
  const w = W[L];
  return `<!doctype html>
<html lang="${L}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(canonical)}">
<link rel="alternate" hreflang="ko" href="${esc(alt.ko)}">
<link rel="alternate" hreflang="en" href="${esc(alt.en)}">
<link rel="alternate" hreflang="x-default" href="${esc(alt.en)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="College App Manager">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:locale" content="${w.locale}">
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, "\\u003c")}</script>\n` : ""}<style>${CSS}</style>
</head>
<body>
<header><a class="brand" href="${w.app}">College App Manager</a><a href="${w.app}">${esc(w.openApp)}</a></header>
<main>
${body}
</main>
<footer>${esc(w.footer(today))}</footer>
${BEACON}
</body>
</html>
`;
}

const row = (k, v, cls = "") => (v == null || v === "" ? "" : `<tr><th>${esc(k)}</th><td${cls ? ` class="${cls}"` : ""}>${v}</td></tr>`);
const altOf = (file) => ({ ko: `${BASE}${DIR.ko}${file}`, en: `${BASE}${DIR.en}${file}` });

function schoolPage(s, L) {
  const w = W[L], T = STR[L], lv = (v) => LABEL[L][v] ?? v;
  const slug = slugOf.get(s.id);
  const alt = altOf(`${slug}.html`);
  const loc = [s.city && `${s.city}, ${s.state}`, T[s.control], s.kind && T[`k_${s.kind}`], s.hbcu && T.hbcu].filter(Boolean).join(" · ");
  const sat = s.sat25 && s.sat75 ? `${s.sat_approx ? "≈ " : ""}${s.sat25}–${s.sat75}` : null;
  const act = s.act25 && s.act75 ? `${s.act25}–${s.act75}` : null;
  const counts = s.applicants && s.admitted ? ` <span class="src">${esc(w.counts(num(s.applicants), num(s.admitted)))}</span>` : "";
  const r = s.reqs ?? {};
  const testPolicy = s.test_policy ? lv(s.test_policy) : r.tests ? lv(r.tests) : null;
  const src = safeUrl(s.source);

  const stats = [
    row(w.admit, `${pct(s.admit_rate)}${counts}`, "n"),
    row(w.sat, sat && esc(sat) + (s.sat_approx ? `<div class="src">${esc(T.sat_approx)}</div>` : ""), "n"),
    row(w.act, act && esc(act), "n"),
    row(w.gpa, s.gpa_avg != null ? esc(s.gpa_avg) : null, "n"),
    row(w.agpa, s.admitted_gpa25 && s.admitted_gpa75 ? esc(`${s.admitted_gpa25}–${s.admitted_gpa75}`) : null, "n"),
    row(w.testSubmit, testPolicy && esc(testPolicy)),
    row(w.data, src ? `<a href="${esc(src)}" rel="nofollow noopener" target="_blank">${esc(s.year)} ↗</a>` : esc(s.year)),
  ].join("");

  const reqRows = [
    row(w.tRec, r.teacher_recs != null ? w.tRecVal(r.teacher_recs, r.teacher_recs_max) : null),
    row(w.cRec, r.counselor_rec && lv(r.counselor_rec)),
    row(w.tests, r.tests && lv(r.tests)),
    row(w.english, r.english && lv(r.english)),
    row(w.interview, r.interview && lv(r.interview)),
    row(w.css, r.css_profile && lv(r.css_profile)),
    row(w.portfolio, r.portfolio && lv(r.portfolio)),
    row(w.midyear, r.midyear && lv(r.midyear)),
    row(w.supp, r.supplements != null ? w.suppVal(r.supplements) : null),
  ].join("");
  const reqSrc = safeUrl(r.source_url);

  const a = s.aid;
  const aidRows = a ? [
    row(w.tuition, a.tuition_fees != null ? usd(a.tuition_fees) : null, "n"),
    row(w.rb, a.room_board != null ? usd(a.room_board) : null, "n"),
    row(w.intlAid, a.intl_aid != null ? (a.intl_aid ? w.has : w.hasNot) + (a.intl_n != null ? ` · ${w.people(num(a.intl_n))}` : "") + (a.intl_avg != null ? ` · ${w.avg(usd(a.intl_avg))}` : "") : null),
    row(w.intlPolicy, a.intl_policy && esc(T[`aid_${a.intl_policy}`] ?? a.intl_policy)),
    row(w.fullNeed, a.intl_full_need != null ? (a.intl_full_need ? w.yes : w.no) : null),
    row(w.merit, a.merit_n != null || a.merit_avg != null ? [a.merit_n != null && w.people(num(a.merit_n)), a.merit_avg != null && w.avg(usd(a.merit_avg))].filter(Boolean).join(" · ") : null),
  ].join("") : "";
  const aidUrl = a && safeUrl(a.aid_url);

  const desc = w.desc(s, w.bits(s, sat, act).filter(Boolean).join(", "));
  const note = noteOf(s, L);

  const body = `<nav class="crumb"><a href="./">${esc(w.crumb)}</a> › ${esc(s.name)}</nav>
<h1>${esc(w.h1(s.name))}</h1>
<p class="sub">${esc(loc)}${safeUrl(s.web) ? ` · <a href="${esc(s.web)}" rel="nofollow noopener" target="_blank">${esc(w.web)}</a>` : ""}</p>
<h2>${esc(w.hStats)}</h2>
<table>${stats}</table>
${note ? `<p class="note">${esc(note)}</p>` : ""}
${reqRows ? `<h2>${esc(w.hReq)}</h2><table>${reqRows}</table>${reqSrc ? `<p class="src">${esc(w.reqSrc)} <a href="${esc(reqSrc)}" rel="nofollow noopener" target="_blank">${esc(w.reqSrcLink)}</a>${r.as_of ? esc(w.checked(r.as_of)) : ""}</p>` : ""}` : ""}
${aidRows ? `<h2>${esc(w.hAid)}</h2><table>${aidRows}</table><p class="src">${esc(T.aid_note.replace("{y}", a.cds_year))}${aidUrl ? ` <a href="${esc(aidUrl)}" rel="nofollow noopener" target="_blank">${esc(w.aidLink)}</a>` : ""}</p>` : ""}
<section class="cta">
<h2>${esc(w.ctaH(s.name))}</h2>
<p>${esc(w.ctaP(num(all.length)))}</p>
<a class="btn" href="${w.app}">${esc(w.ctaBtn)}</a>
</section>`;

  const jsonld = { "@context": "https://schema.org", "@type": "CollegeOrUniversity", name: s.name, url: safeUrl(s.web) ?? undefined,
    address: { "@type": "PostalAddress", addressLocality: s.city, addressRegion: s.state, addressCountry: "US" } };
  return { slug, html: page({ L, title: w.title(s), desc, canonical: alt[L], alt, body, jsonld }) };
}

function indexPage(list, L) {
  const w = W[L];
  const sorted = [...list].sort((a, b) => a.admit_rate - b.admit_rate || a.name.localeCompare(b.name));
  const items = sorted.map((s) => `<li data-n="${esc(`${s.name} ${s.city ?? ""} ${s.state}`.toLowerCase())}"><a href="${slugOf.get(s.id)}.html">${esc(s.name)}</a><span>${esc(s.state)} · ${pct(s.admit_rate)}</span></li>`).join("\n");
  const n = num(list.length);
  const body = `<nav class="crumb"><a href="${w.app}">College App Manager</a> › ${esc(w.crumb)}</nav>
<h1>${esc(w.iH1(n))}</h1>
<p class="sub">${esc(w.iSub)}</p>
<input id="q" type="search" placeholder="${esc(w.iPh)}" aria-label="${esc(w.iAria)}">
<ul class="list" id="list">
${items}
</ul>
<section class="cta"><h2>${esc(w.iCtaH)}</h2><p>${esc(w.iCtaP)}</p><a class="btn" href="${w.app}">${esc(w.iCtaBtn)}</a></section>
<script>const q=document.getElementById('q'),li=[...document.querySelectorAll('#list li')];q.addEventListener('input',()=>{const v=q.value.trim().toLowerCase();for(const n of li)n.hidden=!!v&&!n.dataset.n.includes(v)})</script>`;
  const alt = { ko: `${BASE}${DIR.ko}`, en: `${BASE}${DIR.en}` };
  return page({ L, title: w.iTitle(n), desc: w.iDesc(n), canonical: alt[L], alt, body });
}

for (const L of ["ko", "en"]) {
  fs.rmSync(OUT[L], { recursive: true, force: true });
  fs.mkdirSync(OUT[L], { recursive: true });
  for (const s of picked) {
    const { slug, html } = schoolPage(s, L);
    fs.writeFileSync(path.join(OUT[L], `${slug}.html`), html);
  }
  fs.writeFileSync(path.join(OUT[L], "index.html"), indexPage(picked, L));
}
const urls = [BASE, ...["ko", "en"].flatMap((L) => [`${BASE}${DIR[L]}`, ...picked.map((s) => `${BASE}${DIR[L]}${slugOf.get(s.id)}.html`)])];
fs.writeFileSync(path.join(ROOT, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `<url><loc>${esc(u)}</loc><lastmod>${today}</lastmod></url>`).join("\n")}
</urlset>
`);
console.log(`schools: ${picked.length} pages x 2 languages, sitemap: ${urls.length} urls`);
