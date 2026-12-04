// node build-recommend.mjs <IPEDS csv 폴더>: 맞춤 대학 찾기(recommendation-demo.html)가 쓰는 recommend.json을 만든다.
// 필요한 IPEDS 파일 (https://nces.ed.gov/ipeds/datacenter/DataFiles.aspx 에서 zip을 받아 푼다):
//   C2024_A.csv  학위 수여 (전공별 학사 졸업생 수, AWLEVEL 5)
//   HD2024.csv   기관 정보 (LOCALE: 도시·교외·소도시·시골)
//   drvef2023.csv 등록 학생 (EFUG: 학부생 수, Fall 2023)
//   ic2023_ay.csv 학비 (CHG3AY3: 타주 학생 등록금+수수료, CHG5AY3: 기숙사·식비, 2023-24)
import fs from "node:fs";
import path from "node:path";
import { majorsOfCip, MAJOR_KEYS } from "./recommend.js";

const dir = process.argv[2];
if (!dir) throw new Error("usage: node build-recommend.mjs <ipeds csv dir>");
const find = (re) => {
  const f = fs.readdirSync(dir).find((n) => re.test(n));
  if (!f) throw new Error(`missing ${re} in ${dir}`);
  return path.join(dir, f);
};
// 따옴표 안의 쉼표만 조심하면 되는 IPEDS CSV
function* rows(file) {
  const lines = fs.readFileSync(file, "utf8").replace(/^﻿/, "").split(/\r?\n/);
  const split = (l) => { const out = []; let cur = "", q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === "," && !q) { out.push(cur); cur = ""; } else cur += ch; } out.push(cur); return out; };
  const head = split(lines[0]).map((h) => h.trim().toUpperCase());
  for (const l of lines.slice(1)) if (l.trim()) { const v = split(l); yield Object.fromEntries(head.map((h, i) => [h, v[i]])); }
}
const num = (v) => (v == null || v === "" || !/^-?\d+(\.\d+)?$/.test(v.trim()) || Number(v) < 0 ? null : Number(v));

const schools = JSON.parse(fs.readFileSync(new URL("./schools.json", import.meta.url), "utf8"));
const ids = new Set(schools.map((s) => s.id));
const out = Object.fromEntries([...ids].map((id) => [id, { m: {} }]));

// 전공: 첫째·둘째 전공 모두 센다 (MAJORNUM 1, 2). 총계 줄(CIPCODE 99)은 뺀다.
for (const r of rows(find(/^c2024_a\.csv$/i))) {
  if (r.AWLEVEL !== "5" || !ids.has(r.UNITID) || r.CIPCODE.startsWith("99")) continue;
  const n = num(r.CTOTALT) ?? 0;
  if (!n) continue;
  const o = out[r.UNITID];
  for (const k of majorsOfCip(r.CIPCODE)) o.m[k] = (o.m[k] ?? 0) + n;
}
const SET = { 1: "city", 2: "suburb", 3: "town", 4: "rural" };
for (const r of rows(find(/^hd2024\.csv$/i))) if (ids.has(r.UNITID)) { const s = SET[String(r.LOCALE ?? "")[0]]; if (s) out[r.UNITID].set = s; }
for (const r of rows(find(/^drvef2023\.csv$/i))) if (ids.has(r.UNITID) && num(r.EFUG) != null) out[r.UNITID].ug = num(r.EFUG);
for (const r of rows(find(/^ic2023_ay\.csv$/i))) {
  if (!ids.has(r.UNITID)) continue;
  if (num(r.CHG3AY3)) out[r.UNITID].tf = num(r.CHG3AY3);
  if (num(r.CHG5AY3)) out[r.UNITID].rb = num(r.CHG5AY3);
}
for (const o of Object.values(out)) if (!Object.keys(o.m).length) delete o.m;
// 유학생 장학금 (CDS H6, Quadfile 추출). schools.json의 aid(학교 페이지로 확인한 151곳)가 있으면 화면이 그쪽을 먼저 쓴다.
const H6 = "research/intl-aid-cds-h6-2026-12-03.json";
const h6 = JSON.parse(fs.readFileSync(new URL("./" + H6, import.meta.url), "utf8")).s;
for (const [id, r] of Object.entries(h6)) {
  if (!out[id] || r.has == null) continue;
  out[id].ia = { h: r.has ? 1 : 0, y: r.y, ...(r.need ? { nd: 1 } : {}), ...(r.merit ? { mr: 1 } : {}), ...(r.avg ? { a: r.avg, n: r.n } : {}) };
}

// U.S. News 2027 Best Colleges 순위 (U.S. News가 밝힌 IPEDS ID로 맞춤). [분류, 순위 또는 구간 글자, 공동 여부]
const USN = "research/usnews-best-colleges-2027.json";
for (const [id, r] of Object.entries(JSON.parse(fs.readFileSync(new URL("./" + USN, import.meta.url), "utf8")).s)) if (out[id]) out[id].us = r;

const meta = {
  built: new Date().toISOString().slice(0, 10),
  majors: MAJOR_KEYS,
  sources: {
    m: "IPEDS Completions 2023-24 (C2024_A), bachelor's degrees (AWLEVEL 5), first and second majors, by CIP code",
    set: "IPEDS Institutional Characteristics 2024 (HD2024) LOCALE",
    ug: "IPEDS Fall Enrollment 2023 derived (DRVEF2023) EFUG",
    tf: "IPEDS Institutional Characteristics 2023-24 (IC2023_AY) CHG3AY3, out-of-state tuition and fees",
    rb: "IPEDS Institutional Characteristics 2023-24 (IC2023_AY) CHG5AY3, on-campus room and board",
    us: "U.S. News & World Report 2027 Best Colleges rankings, see " + USN,
    ia: "CDS H6 institutional aid for nonresident undergraduates (H601 need-based, H602 non-need-based, H603 none; H604-H606 number, average, total), Quadfile extraction, see " + H6,
  },
  url: "https://nces.ed.gov/ipeds/datacenter/DataFiles.aspx",
};
fs.writeFileSync(new URL("./recommend.json", import.meta.url), JSON.stringify({ meta, s: out }));
const vals = Object.values(out);
console.log(JSON.stringify({ schools: vals.length, with_majors: vals.filter((o) => o.m).length, with_size: vals.filter((o) => o.ug != null).length, with_setting: vals.filter((o) => o.set).length, with_cost: vals.filter((o) => o.tf && o.rb).length, with_intl_aid: vals.filter((o) => o.ia).length, with_usnews: vals.filter((o) => o.us).length }));
